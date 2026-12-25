"""Local browser app: `python -m sceneagents app`.

The page (sceneagents/web) draws, animates and edits scenes in the browser. Building and changing scenes runs the
AutoGen pipeline in this process. The server listens on 127.0.0.1 only, so nothing is reachable from other computers.
"""
from __future__ import annotations
import asyncio, base64, io, json, os, threading, uuid, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .engine import evaluate, normalize

WEB = Path(__file__).parent / "web"
FILES = {"/": "index.html", **{f"/{p.name}": p.name for p in WEB.iterdir() if p.suffix in (".html", ".js", ".css")}}
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8"}
MAX_BODY = 12 * 1024 * 1024
RUNS: dict[str, tuple] = {}


def model_status(config: str) -> dict:
    """Whether the agents can run, and why not. Never returns the key."""
    p = Path(config)
    if not p.exists():
        return dict(model=False, vision=False, note=f"No {p.name} yet. Copy config.example.json to {p.name} and fill in your model service, then restart. Examples and editing work without it.")
    try:
        cfg = json.loads(p.read_text(encoding="utf-8"))
        common = cfg.get("common", {}); env = common.get("api_key_env", "SCENE_API_KEY")
        missing = [t for t in ("light", "standard", "strong") if not {**common, **cfg.get(t, {})}.get("model")]
    except (ValueError, AttributeError) as e:
        return dict(model=False, vision=False, note=f"{p.name} is not valid JSON: {e}")
    if missing:
        return dict(model=False, vision=False, note=f"{p.name} has no model name for: {', '.join(missing)}.")
    if not os.environ.get(env):
        return dict(model=False, vision=False, note=f"Set the environment variable {env} to your API key, then restart. Examples and editing work without it.")
    names = {t: {**common, **cfg[t]}["model"] for t in ("light", "standard", "strong")}
    return dict(model=True, vision=bool({**common, **cfg["standard"]}.get("vision")), note=f"Models: light {names['light']}, standard {names['standard']}, strong {names['strong']}.")


def chat_options(path) -> dict:
    """Qwen models on DashScope may think for minutes. A limit keeps an answer on the page "Solve a problem" to about two minutes."""
    cfg = json.loads(Path(path).read_text(encoding="utf-8")); url = {**cfg.get("common", {}), **cfg.get("standard", {})}.get("base_url") or ""
    return {"extra_body": {"thinking_budget": 4000}} if "dashscope" in url else {}


def to_image(data_url: str | None):
    if not data_url: return None
    from PIL import Image as PILImage
    from autogen_core import Image
    raw = base64.b64decode(data_url.split(",", 1)[-1], validate=False)
    img = PILImage.open(io.BytesIO(raw)).convert("RGB"); img.thumbnail((1600, 1600))
    return Image(img)


class Handler(BaseHTTPRequestHandler):
    server_version = "SceneAgents"
    config = "config.json"

    def log_message(self, fmt, *args):  # keep the terminal quiet except for errors
        if args and str(args[1])[:1] in "45": super().log_message(fmt, *args)

    def _host_ok(self):
        """Refuse requests whose Host is not this computer (protects against DNS rebinding).
        Sharing mode (SCENE_SHARE_PASSWORD set) also accepts a Cloudflare quick-tunnel address, behind a password."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0].strip("[]").lower()
        if host in ("127.0.0.1", "localhost", "::1"): return True
        return bool(os.environ.get("SCENE_SHARE_PASSWORD")) and host.endswith(".trycloudflare.com")

    def _auth_ok(self):
        """In sharing mode every request needs the password (HTTP Basic, any user name)."""
        pw = os.environ.get("SCENE_SHARE_PASSWORD")
        if not pw: return True
        import hmac
        got = self.headers.get("Authorization") or ""
        if got.startswith("Basic "):
            try: given = base64.b64decode(got[6:]).decode("utf-8", "replace").split(":", 1)[-1]
            except ValueError: return False
            return hmac.compare_digest(given.encode(), pw.encode())
        return False

    def _ask_auth(self):
        self.send_response(401); self.send_header("WWW-Authenticate", 'Basic realm="Scene agents", charset="UTF-8"')
        self.send_header("Content-Length", "0"); self.end_headers()

    def _send(self, code, body, ctype="application/json; charset=utf-8"):
        data = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(code); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store"); self.send_header("X-Content-Type-Options", "nosniff"); self.end_headers(); self.wfile.write(data)

    def do_GET(self):
        if not self._host_ok(): return self._send(403, {"error": "forbidden host"})
        if not self._auth_ok(): return self._ask_auth()
        path = self.path.split("?", 1)[0]
        if path == "/api/status": return self._send(200, model_status(self.config))
        name = FILES.get(path)
        if not name: return self._send(404, {"error": "not found"})
        self._send(200, (WEB / name).read_bytes(), TYPES[Path(name).suffix])

    def _body(self):
        # A JSON content type cannot be sent by a plain cross-site form, so other web pages cannot start paid runs.
        if not (self.headers.get("Content-Type") or "").startswith("application/json"): raise ValueError("expected application/json")
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY: raise ValueError("request too large")
        return json.loads(self.rfile.read(n) or b"{}")

    def do_POST(self):
        if not self._host_ok(): return self._send(403, {"error": "forbidden host"})
        if not self._auth_ok(): return self._ask_auth()
        try: body = self._body()
        except ValueError as e: return self._send(400, {"error": str(e)})
        path = self.path.split("?", 1)[0]
        if path == "/api/stop":
            run = RUNS.get(str(body.get("id")))
            if run: run[0].call_soon_threadsafe(run[1].cancel)
            return self._send(200, {"stopped": bool(run)})
        if path not in ("/api/build", "/api/edit", "/api/chat"): return self._send(404, {"error": "not found"})
        if not model_status(self.config)["model"]: return self._send(409, {"error": model_status(self.config)["note"]})
        if path == "/api/edit": return self._edit(body)
        if path == "/api/chat": return self._chat(body)
        self._build(body)

    def _edit(self, body):
        from .agents import edit, load_clients
        try:
            text = str(body.get("instruction") or "").strip()
            if not text: raise ValueError("Write a change first.")
            loop = asyncio.new_event_loop()
            try: sir = loop.run_until_complete(edit(load_clients(self.config), normalize(body.get("sir")), text))
            finally: _close(loop)
            self._send(200, {"sir": sir})
        except Exception as e:
            self._send(500, {"error": f"{type(e).__name__}: {e}"[:500]})

    def _chat(self, body):
        """One answer of the standard model for the page "Solve a problem". The key never leaves this computer."""
        from autogen_core.models import AssistantMessage, SystemMessage, UserMessage
        from .agents import load_clients
        try:
            raw = body.get("messages")
            if not isinstance(raw, list) or not raw or len(raw) > 40 or not all(isinstance(m, dict) and isinstance(m.get("content"), str) for m in raw): raise ValueError("expected a list of messages")
            img = to_image(body.get("image")); msgs = []
            for i, m in enumerate(raw):
                text = m["content"]
                if m.get("role") == "system": msgs.append(SystemMessage(content=text))
                elif m.get("role") == "assistant": msgs.append(AssistantMessage(content=text, source="teacher"))
                else: msgs.append(UserMessage(content=[text, img] if img and i == len(raw) - 1 else text, source="student"))
            loop = asyncio.new_event_loop()
            try: res = loop.run_until_complete(load_clients(self.config)["standard"].create(msgs, extra_create_args=chat_options(self.config)))
            finally: _close(loop)
            self._send(200, {"text": res.content if isinstance(res.content, str) else "", "tokens": res.usage.prompt_tokens + res.usage.completion_tokens})
        except Exception as e:
            self._send(500, {"error": f"{type(e).__name__}: {e}"[:500]})

    def _build(self, body):
        """Streams one JSON object per line: step, scene, done or error."""
        from .agents import Pipeline, load_clients
        self.send_response(200); self.send_header("Content-Type", "application/x-ndjson; charset=utf-8"); self.send_header("Cache-Control", "no-store"); self.end_headers()
        run_id, gone = uuid.uuid4().hex, False

        def emit(kind, **v):
            nonlocal gone
            if gone: return
            try: self.wfile.write((json.dumps(dict(kind=kind, **v), ensure_ascii=False, default=str) + "\n").encode("utf-8")); self.wfile.flush()
            except OSError:  # the page was closed or Stop was pressed: end the run
                gone = True; task.cancel()

        async def main():
            instruction = str(body.get("instruction") or "").strip()
            if not instruction: raise ValueError("Write an instruction first.")
            mode = body.get("mode") if body.get("mode") in ("single", "multi", "loop") else "loop"
            policy = "uniform" if mode == "single" else (body.get("policy") if body.get("policy") in ("adaptive", "uniform") else "adaptive")
            pipe = Pipeline(load_clients(self.config), mode, policy, on_step=lambda r, i: emit("step", role=r, **i), on_scene=lambda s: emit("scene", sir=s))
            return await pipe.run(instruction, to_image(body.get("image")))

        loop = asyncio.new_event_loop(); task = loop.create_task(main()); RUNS[run_id] = (loop, task)
        emit("start", id=run_id)
        try:
            res = loop.run_until_complete(task)
            emit("done", sir=res["sir"], first=res["first"], final=res["final"], record=res["record"])
        except asyncio.CancelledError:
            emit("error", error="Stopped.", stopped=True)
        except Exception as e:
            emit("error", error=f"{type(e).__name__}: {e}"[:500])
        finally:
            RUNS.pop(run_id, None); _close(loop)


def _close(loop):
    """Finish what AutoGen leaves open (stream generators, HTTP clients) before closing the loop, so nothing leaks."""
    try:
        rest = [t for t in asyncio.all_tasks(loop) if not t.done()]
        for t in rest: t.cancel()
        if rest: loop.run_until_complete(asyncio.gather(*rest, return_exceptions=True))
        loop.run_until_complete(loop.shutdown_asyncgens())
    finally:
        loop.close()


def serve(port=8765, config="config.json", open_browser=True):
    Handler.config = config
    ThreadingHTTPServer.request_queue_size = 64; httpd = ThreadingHTTPServer(("127.0.0.1", port), Handler); httpd.daemon_threads = True
    url = f"http://127.0.0.1:{httpd.server_address[1]}/"
    print(f"Scene agents is running at {url}\n{model_status(config)['note']}\nPress Ctrl+C to stop.")
    if open_browser: threading.Timer(.5, lambda: webbrowser.open(url)).start()
    try: httpd.serve_forever()
    except KeyboardInterrupt: print("Stopped.")
    finally: httpd.server_close()
