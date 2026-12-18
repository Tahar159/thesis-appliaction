/* Built-in example scenes, written by hand (not model output). */
const EXAMPLES = (() => {
const O=(id,type,label)=>({id,type,label});
const hex=(r,k)=>{const a=-Math.PI/2+k*Math.PI/3,s=v=>Math.round(v*4)/4;return {cx:s(15+r*Math.cos(a)),cy:s(14.5+r*Math.sin(a))};};
const six=[0,1,2,3,4,5];
return [
{name:'Tangent line', prompt:'Plot f(x) = x^3/6 - x^2/2 + 2 on axes. Slide a tangent line along the curve from x = -1.2 to x = 3.4 and show its slope live.', sir:{
 title:'The derivative is the slope of the tangent',
 semantic:{objects:[O('ax','axes','Axes'),O('f','curve','f(x)'),O('tan','tangent','Tangent line'),O('p','point','Point of contact'),O('title','text','Title'),O('read','text','Slope readout')],
  relations:[{type:'on',from:'f',to:'ax'},{type:'on',from:'p',to:'f'},{type:'on',from:'tan',to:'f'},{type:'above',from:'title',to:'ax'},{type:'right_of',from:'read',to:'ax'}],motion:'The tangent slides along the curve.'},
 geometric:{ax:{x:3,y:4,w:30,h:21,xmin:-2,xmax:4,ymin:-1,ymax:4},f:{axes:'ax',expr:'x^3/6 - x^2/2 + 2'},tan:{curve:'f',at:-1.2,len:13},p:{curve:'f',x:-1.2,r:.4},title:{x:3,y:2,size:1.5,align:'left',text:'The derivative is the slope of the tangent'},read:{x:40.5,y:12,size:1.7,text:'slope = {tan.slope}'}},
 visual:{theme:'board',styles:{f:{color:'#7cc7dd',width:4},tan:{color:'#e8615a',width:4},p:{color:'#f0b04f'},read:{color:'#e8615a'}}},
 timeline:[{action:'draw',target:'ax',start:0,dur:1},{action:'draw',target:'f',start:.8,dur:1.4},{action:'appear',target:'p',start:2,dur:.4},{action:'draw',target:'tan',start:2.2,dur:.6},{action:'appear',target:'read',start:2.4,dur:.5},{action:'tween',target:'tan',param:'at',from:-1.2,to:3.4,start:3,dur:6},{action:'tween',target:'p',param:'x',from:-1.2,to:3.4,start:3,dur:6}]}},
{name:'Bubble sort', prompt:'Animate bubble sort on the values 8, 3, 10, 5, 12, 1, 7, 4, 9, 2 as labelled bars.', sir:{
 title:'Bubble sort', semantic:{objects:[O('bars','bars','Values'),O('title','text','Title'),O('note','text','Explanation')],relations:[{type:'above',from:'title',to:'bars'},{type:'below',from:'note',to:'title'}],motion:'Adjacent bars are compared and swapped.'},
 geometric:{bars:{x:6,y:7,w:36,h:18,values:[8,3,10,5,12,1,7,4,9,2]},title:{x:24,y:2.5,size:2,text:'Bubble sort'},note:{x:24,y:5,size:1,text:'Compare neighbours; swap them when the left one is larger'}},
 visual:{theme:'paper',styles:{bars:{color:'#4a9fc4'}}},
 timeline:[{action:'draw',target:'bars',start:0,dur:1},{action:'appear',target:'title',start:0,dur:.6},{action:'appear',target:'note',start:.4,dur:.6},{action:'sort',target:'bars',algorithm:'bubble',start:1.5,dur:18}]}},
{name:'Benzene', prompt:'Build the benzene molecule C6H6 with alternating double bonds, then highlight the ring atoms one by one.', sir:{
 title:'Benzene, C6H6', semantic:{objects:[...six.map(i=>O('c'+i,'circle','Carbon '+(i+1))),...six.map(i=>O('h'+i,'circle','Hydrogen '+(i+1))),...six.map(i=>O('b'+i,'link','Ring bond '+(i+1))),...six.map(i=>O('s'+i,'link','C–H bond '+(i+1))),O('title','text','Title'),O('n1','text','Atom count'),O('n2','text','Bond count')],
  relations:[...six.map(i=>({type:'connected',from:'c'+i,to:'c'+(i+1)%6})),...six.map(i=>({type:'connected',from:'c'+i,to:'h'+i}))],motion:'Atoms appear, bonds draw, ring atoms light up in turn.'},
 geometric:{...Object.fromEntries(six.flatMap(i=>[['c'+i,{...hex(5.5,i),r:1.35,element:'C'}],['h'+i,{...hex(10,i),r:.9,element:'H'}],['b'+i,{from:'c'+i,to:'c'+(i+1)%6,order:i%2?1:2}],['s'+i,{from:'c'+i,to:'h'+i,order:1}]])),title:{x:37,y:9.5,size:2,text:'Benzene, C6H6'},n1:{x:37,y:13.5,size:1.1,text:'6 carbon and 6 hydrogen atoms'},n2:{x:37,y:16,size:1.1,text:'3 double and 3 single ring bonds'}},
 visual:{theme:'blueprint',styles:{}},
 timeline:[...six.flatMap(i=>[{action:'draw',target:'c'+i,start:i*.15,dur:.4},{action:'draw',target:'b'+i,start:1.2+i*.2,dur:.4},{action:'draw',target:'s'+i,start:2.6,dur:.4},{action:'draw',target:'h'+i,start:2.9,dur:.4},{action:'highlight',target:'c'+i,start:4+i*.6,dur:.9}]),{action:'appear',target:'title',start:.2,dur:.6},{action:'appear',target:'n1',start:3,dur:.6},{action:'appear',target:'n2',start:3.4,dur:.6}]}},
{name:'Pendulum', prompt:'Simulate a simple pendulum swinging from a ceiling, with the small-angle period formula next to it.', sir:{
 title:'Simple pendulum', semantic:{objects:[O('ceil','rect','Ceiling'),O('piv','circle','Pivot'),O('bob','circle','Bob'),O('rod','link','Rod'),O('rest','line','Rest position'),O('title','text','Title'),O('eq','text','Period'),O('eq2','text','Angle')],
  relations:[{type:'connected',from:'piv',to:'bob'},{type:'below',from:'bob',to:'ceil'},{type:'below',from:'eq',to:'title'}],motion:'The bob swings about its rest position.'},
 geometric:{ceil:{x:8,y:2,w:20,h:1.25},piv:{cx:18,cy:3.75,r:.4},bob:{cx:18,cy:18.75,r:1.6,text:'m'},rod:{from:'piv',to:'bob'},rest:{x1:18,y1:4.5,x2:18,y2:21},title:{x:38,y:9,size:1.8,text:'Simple pendulum'},eq:{x:38,y:13,size:1.6,text:'T = 2π √(L / g)'},eq2:{x:38,y:16.5,size:1.1,text:'valid for small angles'}},
 visual:{theme:'paper',styles:{ceil:{color:'#44525a',fill:.8},bob:{color:'#006a94'},rest:{color:'#9aa7ae',dash:true,width:2},eq:{color:'#d1422f'}}},
 timeline:[{action:'appear',target:'title',start:0,dur:.6},{action:'appear',target:'eq',start:.6,dur:.6},{action:'appear',target:'eq2',start:1,dur:.6},{action:'drive',target:'bob',start:0,dur:20,set:{cx:'18 + 15*sin(0.35*cos(1.9*t))',cy:'3.75 + 15*cos(0.35*cos(1.9*t))'}}]}}
];})();
if (typeof module!=='undefined') module.exports=EXAMPLES;
