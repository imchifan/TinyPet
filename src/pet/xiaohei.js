// 小黑 2.5D renderer (TinyPet). Ported from the standalone preview page xiaohei-2.5d.html.
// Pure drawing + animation; no DOM UI. The host window feeds it input through the returned API.
// @ts-nocheck  (dense hand-tuned drawing code; typed facade lives in xiaohei.d.ts)

const STORE = 'xiaohei-wear';
// world-space box that the character (incl. desk, hats and tail) occupies
export // world framing; wide enough that G娘's wing tips stay inside while she leans toward a far key (user: the left wing got cut off
// at the canvas edge). Her art reaches x 65…793 at rest; a lean adds up to ~45 either way.
const BOX = [4, 96, 852, 1068];

function storageGet() {
  try {
    const w = JSON.parse(localStorage.getItem(STORE));
    if (w && !localStorage.getItem('xiaohei-hair-wolf')) { localStorage.setItem('xiaohei-hair-wolf', '1'); w.hair = 'wolf'; localStorage.setItem(STORE, JSON.stringify(w)); }
    return w;
  } catch (e) { return null; }
}

export function createXiaohei(cv, opts = {}) {
  const vw = () => cv.clientWidth || innerWidth, vh = () => cv.clientHeight || innerHeight;

  const gl=cv.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
  if(!gl)throw new Error('WebGL unavailable');
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o},pr=gl.createProgram();
  gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 p,u;uniform vec4 v,r;varying vec2 t;void main(){t=u;vec2 q=p-r.zw;q=vec2(r.x*q.x-r.y*q.y,r.y*q.x+r.x*q.y)+r.zw;gl_Position=vec4(q*v.xy+v.zw,0.,1.);}'));  // r: the whole scene turned (cos, sin) around a point (edge pose)
  gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,'precision mediump float;varying vec2 t;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,t);}'));
  gl.linkProgram(pr);gl.useProgram(pr);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  const pp=gl.createProgram();gl.attachShader(pp,sh(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 t;void main(){t=p*.5+.5;gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(pp,sh(gl.FRAGMENT_SHADER,`precision mediump float;varying vec2 t;uniform sampler2D s;uniform vec2 px;uniform float gr;
   void main(){float bv=1e9;vec4 ba=vec4(0.);
    for(int k=0;k<4;k++){vec2 o=k==0?vec2(-1.,-1.):k==1?vec2(1.,-1.):k==2?vec2(-1.,1.):vec2(1.,1.);vec4 m=vec4(0.);vec3 v=vec3(0.);
     for(int j=0;j<4;j++)for(int i=0;i<4;i++){vec4 c=texture2D(s,t+o*vec2(float(i),float(j))*px);m+=c;v+=c.rgb*c.rgb;}
     m/=16.;float var=dot(abs(v/16.-m.rgb*m.rgb),vec3(1.));if(var<bv){bv=var;ba=m;}}
    float n=fract(sin(dot(floor(gl_FragCoord.xy*.7),vec2(12.9898,78.233)))*43758.5453)-.5;
    gl_FragColor=vec4(ba.rgb*(1.+n*gr),ba.a);}`));
  gl.linkProgram(pp);if(!gl.getProgramParameter(pp,gl.LINK_STATUS))console.warn('post shader',gl.getProgramInfoLog(pp));const pP=gl.getAttribLocation(pp,'p'),pPx=gl.getUniformLocation(pp,'px'),pGr=gl.getUniformLocation(pp,'gr'),qb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,qb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  // outline pass (user: an optional slightly heavier line around her whole silhouette): every transparent pixel within r of
  // her takes the outline colour, sampled on 24 directions at r and r/2; the picture is laid over it (premultiplied alpha)
  const po=gl.createProgram();gl.attachShader(po,sh(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 t;void main(){t=p*.5+.5;gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(po,sh(gl.FRAGMENT_SHADER,`precision mediump float;varying vec2 t;uniform sampler2D s;uniform vec2 px;uniform float r;uniform vec4 oc;
   void main(){vec4 c=texture2D(s,t);float m=0.;
    for(int k=0;k<24;k++){float a=float(k)*.2618;vec2 d=vec2(cos(a),sin(a))*px;m=max(m,texture2D(s,t+d*r).a);m=max(m,texture2D(s,t+d*r*.55).a);}
    m=smoothstep(.4,.8,m)*oc.a;gl_FragColor=c+vec4(oc.rgb*m,m)*(1.-c.a);}`));
  gl.linkProgram(po);if(!gl.getProgramParameter(po,gl.LINK_STATUS))console.warn('outline shader',gl.getProgramInfoLog(po));
  const oP=gl.getAttribLocation(po,'p'),oPx=gl.getUniformLocation(po,'px'),oR=gl.getUniformLocation(po,'r'),oC=gl.getUniformLocation(po,'oc');
  const OUTL={w:0,c:[.24,.21,.36,1]};  // w = line width in CSS px (0 = off), c = colour (straight rgba)
  let fbo=null,ftx=null,fw=0,fh=0;
  function postBegin(){if(fw!==cv.width||fh!==cv.height){fw=cv.width;fh=cv.height;ftx=ftx||gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,ftx);for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,fw,fh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);fbo=fbo||gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,ftx,0)}
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,fw,fh)}
  function postEnd(){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.SCISSOR_TEST);gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.disable(gl.BLEND);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,ftx);const d=Math.min(2,devicePixelRatio||1),ol=OUTL.w>0,P=ol?oP:pP;
   if(ol){gl.useProgram(po);gl.uniform2f(oPx,1/fw,1/fh);gl.uniform1f(oR,OUTL.w*(cv.width/Math.max(1,cv.clientWidth)));gl.uniform4f(oC,OUTL.c[0],OUTL.c[1],OUTL.c[2],OUTL.c[3])}
   else{gl.useProgram(pp);gl.uniform2f(pPx,d*.9/fw,d*.9/fh);gl.uniform1f(pGr,.07)}
   gl.bindBuffer(gl.ARRAY_BUFFER,qb);gl.disableVertexAttribArray(aU);gl.vertexAttribPointer(P,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(P);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
   gl.enable(gl.BLEND);gl.useProgram(pr);gl.enableVertexAttribArray(aP);gl.enableVertexAttribArray(aU)}
  const aP=gl.getAttribLocation(pr,'p'),aU=gl.getAttribLocation(pr,'u'),uV=gl.getUniformLocation(pr,'v'),uR=gl.getUniformLocation(pr,'r'),N=18;gl.enableVertexAttribArray(aP);gl.enableVertexAttribArray(aU);
  const idx=[];for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=j*(N+1)+i;idx.push(a,a+1,a+N+1,a+1,a+N+2,a+N+1)}
  const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx),gl.STATIC_DRAW);
  const uvb=gl.createBuffer(),uv=[];for(let j=0;j<=N;j++)for(let i=0;i<=N;i++)uv.push(i/N,j/N);gl.bindBuffer(gl.ARRAY_BUFFER,uvb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(uv),gl.STATIC_DRAW);
  const vb=gl.createBuffer(),vd=new Float32Array((N+1)*(N+1)*2);
  function tex(){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);return t}
  const L={};
  // line style (look prototype): 'ink' = uniform thick black outline (sticker-like); 'thin' = thinner lines tinted per part, like anime line art
  const LOOK={line:'thin',post:'none'},LWD=Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype,'lineWidth'),SSD=Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype,'strokeStyle'),
   TINT={face:'#7c4a55',feat:'#3a2430',back_hair:'#1f1c3a',front_hair:'#221e40',ahoge:'#221e40',ear_l:'#221e40',ear_r:'#221e40',hat:'#2a2236',torso:'#1f1d30',collar:'#1f1d30',arms:'#1f1d30',low:'#2a2236',tail:'#1f1c3a',tailf:'#1f1c3a',desk:'#3a2a24'};
  // the line style for a canvas (n = which part it is)
  function styled(g,n){
   Object.defineProperty(g,'lineWidth',{get(){return LWD.get.call(g)},set(v){LWD.set.call(g,LOOK.line==='thin'?v*(n==='feat'?.85:.58):v)}});
   Object.defineProperty(g,'strokeStyle',{get(){return SSD.get.call(g)},set(v){SSD.set.call(g,LOOK.line==='thin'&&v===INK?(TINT[n||ALL.n]||'#2a2236'):v)}});return g}
  function dyn(n,x,y,w,h,k){const c=document.createElement('canvas'),g=styled(c.getContext('2d'),n);const l=L[n]={t:tex(),r:[x,y,w,h],c,g,k:0,
    // drawn at the resolution it is shown at (capped by k): a 150 pt pet doesn't need 3× world-size bitmaps every frame
    size(kk){kk=Math.min(k,kk);if(Math.abs(kk-l.k)<.02)return;l.k=kk;c.width=Math.max(1,Math.round(w*kk));c.height=Math.max(1,Math.round(h*kk))},
    begin(){const X=x*ALL.k+ALL.x,Y=y*ALL.k+ALL.y;if(ONE){l.x=Math.max(0,Math.floor(X));l.y=Math.max(0,Math.floor(Y));l.w1=Math.max(1,Math.min(ALL.c.width,Math.ceil(X+w*ALL.k))-l.x);l.h1=Math.max(1,Math.min(ALL.c.height,Math.ceil(Y+h*ALL.k))-l.y)}
     // straight onto the picture, when nothing has to be put under it or cut out of it afterwards
     if(ONE&&HERE){const q=ALL.g;ALL.n=n;q.save();q.setTransform(ALL.k,0,0,ALL.k,ALL.x,ALL.y);q.lineCap=q.lineJoin='round';return q}
     g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);if(ONE){const W1=l.w1,H1=l.h1;if(c.width!==W1||c.height!==H1){c.width=W1;c.height=H1}l.one=true;g.setTransform(ALL.k,0,0,ALL.k,ALL.x-l.x,ALL.y-l.y)}else{if(l.one){l.one=false;c.width=Math.max(1,Math.round(w*l.k));c.height=Math.max(1,Math.round(h*l.k))}g.setTransform(l.k,0,0,l.k,-x*l.k,-y*l.k)}g.lineCap=g.lineJoin='round';return g},
    end(){if(ONE){if(HERE)ALL.g.restore();return}gl.bindTexture(gl.TEXTURE_2D,this.t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c)}};l.size(k)}
  // G娘's layers are never warped, so they are put together on one canvas of exactly the pixels shown and go to the graphics card as ONE picture a frame
  // (each of them on its own took most of the time: ~600 MB a second). Not while she is turned at a screen edge, where more than the picture is needed.
  let ONE=false,HERE=false;const ALL=(()=>{const c=document.createElement('canvas');return{c,g:styled(c.getContext('2d'),''),t:tex(),k:1,x:0,y:0,n:''}})();
  function allSize(){ALL.k=sc*cv.width/Math.max(1,vw());ALL.x=ox*cv.width/Math.max(1,vw());ALL.y=oy*cv.height/Math.max(1,vh());if(ALL.c.width!==cv.width||ALL.c.height!==cv.height){ALL.c.width=cv.width;ALL.c.height=cv.height}}
  // …or not even that (`opts.direct`): handing a canvas to WebGL makes WebKit fetch its pixels back first, so the canvas itself is shown, right below the WebGL one,
  // which stays empty and takes the mouse. With an outline, or turned at an edge, WebGL draws as ever.
  let DIRECT=false,ALLP='',ALLS='',CLEARED=false;
  function direct(on){if(!opts.direct)return;if(!ALL.c.parentNode&&cv.parentNode){ALL.c.setAttribute('aria-hidden','true');if(cv.id)ALL.c.id=cv.id+'-pic';cv.before(ALL.c)}if(on!==DIRECT){DIRECT=on;ALL.c.style.visibility=on?'':'hidden'}
   const p=`${cv.offsetLeft}px ${cv.offsetTop}px ${cv.clientWidth}px ${cv.clientHeight}px`;if(p!==ALLP){ALLP=p;const[a,b,c,d]=p.split(' ');Object.assign(ALL.c.style,{position:'absolute',left:a,top:b,width:c,height:d,pointerEvents:'none',margin:0})}}
  // what is done to her canvas (fading, shrinking) is done to this one
  function directStyle(){if(!opts.direct)return;const c=cv.style,k=c.opacity+'|'+c.transform+'|'+c.transformOrigin+'|'+c.filter;if(k!==ALLS){ALLS=k;Object.assign(ALL.c.style,{opacity:c.opacity,transform:c.transform,transformOrigin:c.transformOrigin,filter:c.filter})}}
  function allClear(){const g=ALL.g;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,ALL.c.width,ALL.c.height)}
  function put(n){const l=L[n];if(l.one&&!l.off){ALL.g.setTransform(1,0,0,1,0,0);ALL.g.drawImage(l.c,l.x,l.y)}}
  function drawAll(){
   if(DIRECT)return;
   gl.bindTexture(gl.TEXTURE_2D,ALL.t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,ALL.c);
   const x0=-ALL.x/ALL.k,y0=-ALL.y/ALL.k,w=ALL.c.width/ALL.k,h=ALL.c.height/ALL.k;let k=0;for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){vd[k++]=x0+w*i/N;vd[k++]=y0+h*j/N}
   gl.bindBuffer(gl.ARRAY_BUFFER,uvb);gl.vertexAttribPointer(aU,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,vd,gl.DYNAMIC_DRAW);gl.vertexAttribPointer(aP,2,gl.FLOAT,false,0,0);gl.drawElements(gl.TRIANGLES,idx.length,gl.UNSIGNED_SHORT,0)}
  dyn('back_hair',130,290,572,400,2);dyn('face',215,320,402,290,2);dyn('front_hair',128,165,576,570,2.5);dyn('ear_l',165,60,215,280,2.5);dyn('ear_r',451,60,215,280,2.5);dyn('ahoge',330,85,120,120,2.5);dyn('feat',235,375,361,235,3);dyn('arms',-40,330,960,780,2);dyn('desk',4,700,1122,442,2);dyn('gptl',-86,96,1120,972,1.6);dyn('gtail',-86,490,1212,590,1.6);dyn('gtailf',-86,490,1212,590,1.6);dyn('wings',40,440,760,360,2);dyn('bub',4,700,1122,300,2);dyn('card',4,96,270,300,2);dyn('phone',-80,400,990,520,2);dyn('parm',180,420,560,520,2);dyn('party',-86,96,1212,972,1.6);dyn('gwing',300,330,760,738,1.6);dyn('tail',440,600,360,470,2);dyn('tailf',560,860,240,210,2);dyn('low',215,780,401,220,2);dyn('torso',255,580,321,300,2);dyn('collar',275,550,281,210,2);dyn('hat',165,20,501,280,2);dyn('shadow',180,890,470,90,1);
  const INK='#1b0f25',cl=(v,a,b)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a+(b-a)*t;
  // spring-smoothed state
  class Sp{constructor(f,z,v=0){this.w=f*6.283;this.z=z;this.x=v;this.v=0}to(t,dt){const n=4;for(let i=0;i<n;i++){this.v+=((t-this.x)*this.w*this.w-2*this.z*this.w*this.v)*dt/n;this.x+=this.v*dt/n}return this.x}}
  const S={yaw:new Sp(1.5,.85),pit:new Sp(1.5,.85),roll:new Sp(1.1,.7),sway:new Sp(1.5,.28),lift:new Sp(1.7,.3),earL:new Sp(3,.35),earR:new Sp(3,.35),aho:new Sp(2,.17),tail:new Sp(1,.4),bounce:new Sp(3.2,.35),gx:new Sp(4,1),gy:new Sp(4,1),shy:new Sp(2,1),sleep:new Sp(1,1),cover:new Sp(2.4,.9),lid:new Sp(5,1),seat:new Sp(1.6,.75,1),mo:new Sp(5,.8),fop:new Sp(3,1),fby:new Sp(3,1),fbt:new Sp(3,1),fbl:new Sp(2,1),flid:new Sp(4,1),tw:new Sp(1.5,1),fse:new Sp(5,1),turn:new Sp(1.3,.8),lx:new Sp(1.1,.85),ly:new Sp(1.1,.85),lz:new Sp(1.1,.85)};
  let pose='auto',lastAct=0,HO=null,HS=10,FX=null,BD=.15,B2=false,NODESK=false,DKV=1,EDGE=null,EPV=[415,520],EYE=null,TAP={t:-9,k:null,hit:true},TAPR=0,TAILTAPS=true;let T=0,mode='idle',mx=0,my=0,desk=true,blinkAt=2,pet=0,lastMouse=-9,lastKey=-9,energy=0,auto=false,fixed=null;
  // desk angles (user): always mouse on the screen-left under her right hand and keyboard on the screen-right (大肥鱼),
  // but the keyboard can sit at a different angle, and she turns her body to match; switching slides + rotates it over
  //  0 keyboard straight, body a little toward it   1 keyboard angled (right end lower), body turned well toward it
  //  2 keyboard angled the other way, body almost facing you
  const LAY=[{kc:517,mx:233,rot:0,turn:.16},{kc:509,mx:227,rot:.09,turn:.38},{kc:525,mx:239,rot:-.07,turn:-.04}],KY=993,MH=0;let MYc=962,KYd=993;
  let lay=0,KC=517,MXc=233,ROT=0,ROTb=0,DTn=.16;
  const ROW=['1234567890-=','QWERTYUIOP[]',"ASDFGHJKL;'\\",'ZXCVBNM,./⇧↵'],keys=[];
  // keyboard models (user: like KuroCat — boards with more keys and with fewer). Rows are listed far → near in her frame
  // (number / F row first, space row last) with their row position in key units; a token is label[:widthU[:rows]],
  // "_w" is a gap, "~" a blank key, "n…" a numpad key (shown without the n; input.rs sends the same ids). deskK mirrors them.
  const KBM={
   toy:{n:'经典小键盘'},
   '40':{n:'40% 迷你',U:33,rh:27,rows:[[0,'Tab Q W E R T Y U I O P ⌫:1.75'],[1,'Esc:1.25 A S D F G H J K L ; ↵:1.5'],[2,'⇧:1.75 Z X C V B N M , . / ⇧'],[3,'⌃:1.25 ⌥:1.25 ⌘:1.5 ␣:6.25 ⌘:1.25 ⌥:1.25']]},
   '60':{n:'60% 紧凑',U:31,rh:25,rows:[[0,'` 1 2 3 4 5 6 7 8 9 0 - = ⌫:2'],[1,'Tab:1.5 Q W E R T Y U I O P [ ] \\:1.5'],[2,"⇪:1.75 A S D F G H J K L ; ' ↵:2.25"],[3,'⇧:2.25 Z X C V B N M , . / ⇧:2.75'],[4,'⌃:1.25 ⌥:1.25 ⌘:1.25 ␣:6.25 ⌘:1.25 ⌥:1.25 Fn:1.25 ⌃:1.25']]},
   '65':{n:'65% 带方向键',U:31,rh:25,rows:[[0,'Esc 1 2 3 4 5 6 7 8 9 0 - = ⌫:2 Del'],[1,'Tab:1.5 Q W E R T Y U I O P [ ] \\:1.5 PU'],[2,"⇪:1.75 A S D F G H J K L ; ' ↵:2.25 PD"],[3,'⇧:2.25 Z X C V B N M , . / ⇧:1.75 ↑ End'],[4,'⌃:1.25 ⌥:1.25 ⌘:1.25 ␣:6.25 ⌘ ⌥ ⌃ ← ↓ →']]},
   '87':{n:'87 键 无数字区',U:29,rh:22,rows:[[0,'Esc _1 F1 F2 F3 F4 _.5 F5 F6 F7 F8 _.5 F9 F10 F11 F12 _.25 ~ ~ ~'],[1.25,'` 1 2 3 4 5 6 7 8 9 0 - = ⌫:2 _.25 Ins Hm PU'],[2.25,'Tab:1.5 Q W E R T Y U I O P [ ] \\:1.5 _.25 Del End PD'],[3.25,"⇪:1.75 A S D F G H J K L ; ' ↵:2.25"],[4.25,'⇧:2.25 Z X C V B N M , . / ⇧:2.75 _1.25 ↑'],[5.25,'⌃:1.25 ⌥:1.25 ⌘:1.25 ␣:6.25 ⌘:1.25 ⌥:1.25 Fn:1.25 ⌃:1.25 _.25 ← ↓ →']]},
   '108':{n:'108 键 全尺寸',U:28,rh:21,rows:[[0,'Esc _1 F1 F2 F3 F4 _.5 F5 F6 F7 F8 _.5 F9 F10 F11 F12 _.25 ~ ~ ~ _.25 ~ ~ ~ ~'],[1.25,'` 1 2 3 4 5 6 7 8 9 0 - = ⌫:2 _.25 Ins Hm PU _.25 Num n/ n* n-'],[2.25,'Tab:1.5 Q W E R T Y U I O P [ ] \\:1.5 _.25 Del End PD _.25 n7 n8 n9 n+:1:2'],[3.25,"⇪:1.75 A S D F G H J K L ; ' ↵:2.25 _3.5 n4 n5 n6"],[4.25,'⇧:2.25 Z X C V B N M , . / ⇧:2.75 _1.25 ↑ _1.25 n1 n2 n3 n↵:1:2'],[5.25,'⌃:1.25 ⌥:1.25 ⌘:1.25 ␣:6.25 ⌘:1.25 ⌥:1.25 Fn:1.25 ⌃:1.25 _.25 ← ↓ → _.25 n0:2 n.']]},
  };
  // short legends that stay readable on tiny keycaps (the key id c keeps the name input.rs sends)
  const KLB={Tab:'⇥',Del:'⌦',Hm:'↖',End:'↘',PU:'⇞',PD:'⇟',Esc:'esc',Ins:'ins',Num:'num'};
  let KBROT=.1,BX=BOX.slice(),KBX=0;
  // which way G娘's keyboard and mouse face (user): 'her' = turned toward her (mirrored, legends upside down to you, her left
  // mouse button on your right), 'user' = turned toward you like your own (Esc / number row far, space near you, upright legends)
  let KFACE='her';const kLy=k=>KFACE==='user'?KBB-74+(k.y0-KY):-(k.y0-KY),kDx=k=>KFACE==='user'?k.dx:-k.dx;
  // G娘 moves her whole body like KuroCat's 大肥鱼 (user, with its screenshots: left / middle / right): using the mouse she
  // slides well over to it, leans toward it and sinks a little; typing, she slides toward the key's half of the board and
  // leans that way. Scaled from 大肥鱼's numbers (mouse −38, typing ±13, dive 8 at a 262-wide figure) to G娘's ~740-wide art.
  // The canvas has GLEFT extra on the left so her left wing tip isn't cut during the mouse lean.
  const GMS=-107,GTA=37,GDIVE=22,GLEFT=84,GDV={x:0,v:0,t:0};
  // MQUIET: until then your mouse doesn't move her paw / body — all through a drag, and .7 s after you let go, so she first settles at her
  // desk and only then reaches for the mouse (user: 过早判定要进入跟随鼠标)
  let MQUIET=-9,MACC=0,MAT=0,LKB=false,GMU=false,GMT=-9,KDIP=0;/* LKB: the last key came while the mouse was in use too */const mouseCalm=t=>{MQUIET=t;lastMouse=MB.l=MB.r=-9};
  // handsOff: from the moment she is picked up until the keyboard and mouse are fully back AND she is no longer dizzy, her paws (and tail)
  // take no key — yours or the AI's — and no mouse; they just stay with her body (user: 进入晃悠状态手就不要跟随键盘，恢复且不晕眩时再恢复)
  const handsOff=()=>W.char==='gpt'&&(HELD||DIZ||NODESK||DKV<1||koOn());
  const letGo=()=>{for(const k of keys)if(k.held){k.held=false;k.up=T}for(const h of hand){h.held.clear();h.k=null}TAP={t:-9,k:null,hit:true};MB.l=MB.r=lastMouse=-9};
  // clicking the keys of HER keyboard with your mouse is typing, not using the mouse: both paws are at the keys, and she takes the mouse only once
  // you have stopped clicking (.6 s; 2.5 s while the cursor is still over the board, or the paw would run there and back between two clicks) and
  // move it on (user, with a video of KuroCat's 大肥鱼: 控制鼠标点击小人中的键盘的时候鼠标没有握住). KCLK: the last such click, KOV: the cursor is over her board
  let KCLK=-9,KOV=false;const kbClicking=()=>T-KCLK<(KOV?2.5:.6);
  // …and once you type on after the mouse has come to rest she lets go of it sooner (.45 s instead of .9; user: 不一定鼠标动的时候就一直握住)
  const gMouseBusy=()=>{if(OFR||CAT||handsOff()||mode==='cover'||phoneOut()||T<MQUIET||kbClicking()||JOY.tier===5||JOY.dy>34)return false;/* (worn out she leaves the mouse alone, and until she has sat up again: reaching for it from down there she was dragged over) */const m=Math.max(lastMouse,MB.l,MB.r);return T-m<(lastKey>m+.1?.45:.9)};
  // both at once — you type while you move the mouse: her mouse paw stays on the mouse, the other paw and the tail do all the typing, the tail
  // takes the far side (user). GBS: where her body is then, ARMX: the longest an arm gets for a key, art px; KTY: paws press from here at most (the lower rows are hit from just above them)
  // HB: where she sits while she types — in front of the letters, not where the board happens to begin (user, 2026-12-16: 人物很少用手去打字…一直是尾巴再打字感觉很奇怪: with a long
  // board turned toward her the letters are far to one side, and the tail had 82–96 % of the keys). TCX: the middle of what is being typed, starts at the letters and
  // follows slowly (a numpad). GLIM: how far over her body may go before her wing tip leaves the picture
  let HB=0,TCX=415;const GLIM=()=>Math.max(45,BX[2]-815),lettersX=()=>{let a=0,n=0;for(const k of keys)if(k.c.length===1&&k.c>='A'&&k.c<='Z'){a+=k.x;n++}return n?a/n:KC};
  function sitFor(k,gap){if(gap>1.8){const l=lettersX();TCX=Math.abs(k.x-l)<260?l:k.x}else TCX+=(k.x-TCX)*.05;HB=cl(TCX-CX-12,-60,GLIM()-12)}
  const GBS=-82,ARMX=176,KTY=892,gBoth=()=>W.char==='gpt'&&T-lastKey<(LKB?.7:.38)&&gMouseBusy();
  let KBID='toy',KBW=214,KBB=74,KBU=31.5,KBC=492,KBMX=163,KPOOL=[];
  function buildKb(id){const m=KBM[id]?KBM[id]:KBM.toy;KBID=KBM[id]?id:'toy';keys.length=0;
   if(!m.rows){ROW.forEach((r,j)=>[...r].forEach((c,i)=>{const p=(j+.5)/4.9,w=mix(30,33,p);keys.push({c,lb:c,dx:(i-5.5)*w,y0:943+j*25,x:KC+(i-5.5)*w,y:943+j*25,w:w-3,h:22,t:-9,held:false,up:-9,auto:0})}));keys.push({c:' ',lb:'',dx:0,y0:1043,x:KC,y:1043,w:160,h:22,t:-9,held:false,up:-9,auto:0});KBW=214;KBB=74;KBU=31.5}
   else{const U=KBU=m.U,RH=m.rh||21,R=m.rows[m.rows.length-1][0],PT=RH*.55;let tot=0,blank=0;
    const rows=m.rows.map(([ry,str])=>{let u=0;const ks=[];for(const tok of str.split(' ')){if(!tok)continue;if(tok[0]==='_'&&tok.length>1){u+=+tok.slice(1);continue}const[lb,w='1',h='1']=tok.split(':');ks.push({lb,u,w:+w,h:+h});u+=+w}tot=Math.max(tot,u);return{ry,ks}});
    for(const r of rows)for(const q of r.ks){const cy=r.ry+(q.h-1)/2,ly=-74+PT+(R-cy+.5)*RH,dx=(q.u+q.w/2-tot/2)*U;
     const c=q.lb==='␣'?' ':q.lb==='~'?'~'+(blank++):q.lb,lb=q.lb==='␣'||q.lb==='~'?'':/^n./.test(q.lb)?q.lb.slice(1):KLB[q.lb]||q.lb;
     keys.push({c,lb,dx,y0:KY-ly,x:KC+dx,y:KY-ly,w:q.w*U-3,h:q.h*RH-3,t:-9,held:false,up:-9,auto:0})}
    KBW=tot*U/2+9;KBB=-74+PT+(R+1)*RH+RH*.45}
   // where the board and the mouse sit: the board's left end stays where the classic board's is (≈ world 203), so the
   // mouse keeps its spot under her paw, and a long board (87 / 108) grows to the right, keys not shrunk (user: longer
   // to the right — growing it on both sides pushed the mouse off under her). The canvas grows to the right to fit it.
   {const HW=KBW*KDS*kdPersp(KBB);KBC=203+HW;KBMX=142;  // 142: clear of the tilted board's near left corner
   
    // the tilt (right end lower) is eased for a long board so its near right corner stays inside the canvas bottom
    const near=915+(KBB+11)*KDS;KBROT=Math.min(.1,Math.max(0,Math.asin(Math.min(1,Math.max(0,1062-near)/HW))));
    KBX=Math.min(270,Math.ceil(Math.max(60,KBC+HW*Math.cos(KBROT)+16-BOX[2])));  // ≥ 60: room on her right for her body to slide toward a far key without the wing tip being cut
   // room for her to sit in front of the letters, also when a long board is turned toward her and they are far over on the right (up to what the layers hold)
   {let a=0,n=0;for(const k of keys)if(k.c.length===1&&k.c>='A'&&k.c<='Z'){a+=k.dx;n++}KBX=Math.min(270,Math.max(KBX,Math.ceil(KBC+(KFACE==='user'?1:-1)*a/Math.max(1,n)*KDS+400-BOX[2])))}
   BX=[BOX[0]-GLEFT,BOX[1],BOX[2]+KBX,BOX[3]]}
   KPOOL=keys.filter(k=>k.c.length===1&&k.c!==' ');for(const h of hand){h.k=null;h.held.clear()}TAP={t:-9,k:null,hit:true}}
  const hand=[{x:305,y:806,t:-9,k:null,held:new Set(),sq:0},{x:526,y:806,t:-9,k:null,held:new Set(),sq:0}];
  // 大肥鱼-style typing feedback: per-key held state, body bob, keyboard bounce, key bubbles, tail ripples, a live desk mouse
  let BOB=0,KB=0,prevKey=-9,spaceSide=0;const BUB=[],RIP=[],DROPS=[],MO={x:0,y:0},MT=[0,0,0,0],MB={l:-9,r:-9,m:-9,lx:0};
  // a key goes down: it stays lit while held; the paw on its side goes there (or the tail, as a third hand)
  function press(ch,autoUp,show,ai){if(handsOff()||(mode==='cover'&&W.char==='gpt'))return;if(phoneOut()){PHONE.tap^=1;hand[PHONE.tap].pt=T;lastAct=T;return}  /* both paws hold the phone: her thumbs tap along on it */if(!ai)joyKey(JCH||(typeof ch==='object'&&ch?ch.c:ch));let k=typeof ch==='object'&&ch||keys.find(q=>q.c===ch)||KPOOL[(Math.random()*KPOOL.length)|0];const gap=T-prevKey;prevKey=T;lastKey=lastAct=T;energy=Math.min(ai?.6:1,energy+(ai?.08:.22));  // AI typing stays calm: no open-mouthed excitement
   k.t=T;k.held=true;k.up=-9;k.auto=autoUp?T+autoUp:0;KB=Math.min(1.2,KB+.45);BUB.push({c:show!=null?(show===' '?'␣':show):k.c===' '?'␣':k.lb||'·',t:T,x:k.x,r:(Math.random()-.5)*.08,ai:!!ai});if(BUB.length>6)BUB.shift();
   if(JOY.tier===5&&W.char==='gpt')return;  // worn out: the keys go down without her, neither paw nor tail moves
   const rightBusy=hand[1].held.size>0||T-hand[1].t<.135,bothBusy=hand[0].held.size>0&&hand[1].held.size>0;
   // G娘: a key near her tail (the board's screen-right part) is the tail's half the time, else the paw on that side takes it
   // (user; a busy tail hops on to the next key); 小黑 keeps the old rule
   const both=gBoth();LKB=both;
   if(W.char==='gpt'){if(!both){if(JCH==='⌘'){if(T-LTY>1.8)HB=0;/* a shortcut while she isn't typing: she stays where she sits */}else sitFor(k,Math.max(gap,T-LTY));}if(JCH!=='⌘')LTY=T;
    // who takes it: a paw only while its arm stays short (ARMX); everything further is the tail's (user: 人物的手不能为了敲远端的而伸的过长，把长手臂做的事情
    // 都用尾巴去做), and near the tail it takes half the keys anyway. The far left, which the tail can't get to, is a paw's: her body leans over there
    // instead of the arm getting longer. With the mouse in use the mouse paw doesn't type
    const nx=both?cl((k.x-KC)/(412*.46),-1,1):cl((k.x-CX-HB)/190,-1,1),q=ai?.4:1,ty=Math.min(k.y,KTY),s0=both?GBS:cl(HB+nx*GTA*.8*q,GMS-8,GLIM()),tl=both?-.07:nx*.095*q,dip=both?GDIVE*.7:cl((k.y-850)/60,0,1)*24,
     sh=n=>{const p=GM?GM.transformPoint(new DOMPoint(...GSH[n])):{x:n?479:353,y:672};return[p.x-GSW.x-(tl-GTL.x)*(p.y-965),p.y-GDV.x+dip]},S2=[sh(0),sh(1)],len=n=>Math.hypot(k.x-S2[n][0]-s0,ty-S2[n][1])/1.3;
    let n=both?1-MH:k.x<CX+HB+6?0:1;if(!both&&len(n)>ARMX&&len(1-n)<len(n)-25)n=1-n;/* her left side's keys are the left paw's, split near her own middle; the other one helps out where it is nearer */if(!both&&k.c===' '){spaceSide^=1;if(len(spaceSide)<=ARMX+12)n=spaceSide}
    const can=TAILTAPS&&desk&&!NODESK&&mode!=='cover'&&mode!=='sleep'&&k.x>(both?CX+GBS+30:Math.min(KC+10,560));  // (the middle is the paws': her body moves a little instead)
    /* the tail helps out: what no arm gets to, the keys at the end (↵ ⌫) half the time, others near it now and then or when that paw has only just hit another one */
    const far=n===1&&k.x>CX+HB+70,tch='↵⌫'.includes(k.c)||k.c==='Del'?.5:T-hand[1].t<.12?.3:.1;
    if(can&&(both?len(n)>ARMX||T-hand[n].t<.07&&k.x>CX+GBS+30:len(n)>ARMX+Math.max(0,GLIM()-s0)/1.3||far&&Math.random()<tch)){if(both)GSW.t=GBS;else{/* she leans over to that side with her tail as well, the further the key the more (user: 点击键盘最右侧的时候会稍微往那边靠; she used to lean away) */GTL.t=nx*.085*q;GSW.t=cl(HB+nx*GTA*q,GMS-8,GLIM())}
     BY='tail';TAP={t:T-TAP.t<.48?T-.035:T,k,hit:false};  /* still out from the last tap: it hops on to the next key */S.tail.v+=1.2;S.aho.v+=.8;return}
    // her body goes as far as it takes for the arm to stay short, within the canvas
    const dy=(ty-S2[n][1])/1.3,ok=Math.sqrt(Math.max(400,ARMX*ARMX-dy*dy))*1.3,dk=k.x-S2[n][0]-s0,more=Math.abs(dk)>ok?dk-Math.sign(dk)*ok:0;
    GSW.t=both?GBS:cl(s0+more,GMS-8,GLIM());GTL.t=tl;KDIP=dip;BY=n?'right':'left';
    const h=hand[n];h.k=k;h.t=T;h.held.add(k);h.sq=1;BOB=Math.min(1.1,BOB+.72);S.aho.v+=1.2;return}
   const tail=TAILTAPS&&desk&&!NODESK&&mode!=='cover'&&mode!=='sleep'&&T-TAP.t>.3&&k.x>600&&k.x>KC+110&&((k.c==='↵'&&(energy>.24||gap<.45))||bothBusy||(k.x>KC+180&&rightBusy));
   if(tail){TAP={t:T-TAP.t<.48?T-.035:T,k,hit:false};S.tail.v+=1.2;S.aho.v+=.8;return}
   const h=hand[k.c===' '?(spaceSide^=1):k.x<KC?0:1];h.k=k;h.t=T;h.held.add(k);h.sq=1;BOB=Math.min(1.1,BOB+.72);S.aho.v+=1.2}
  // 清理截图 (user, 2026-12-16: the snap of her fingers was 很奇怪, 能不能换别的思路，不奇怪不生硬的): nothing new to learn for her. ⌫ when her tail gets to it (that depends on the board and
  // which way it faces), else the next best on its side
  const WIPE_AT=.6;let WIP=-9;const wipeKey=()=>{const near=keys.filter(k=>k.x>KC+60&&k.c!=='~'),by=c=>near.find(k=>k.c===c);return by('⌫')||by('Del')||by('↵')||near.sort((a,b)=>b.x-a.x)[0]||keys[0]};
  // A heavy blow (user: 最后拍的那一下感觉效果不够重): the tail swings far up and hangs there trembling, then comes down hard — the board dips and tips, a flash, two big rings,
  // a wave of light running over all the keys, dust, and everything shakes for a moment. HVT: when it hit
  const wipeUp=()=>{if(WIP<0)return 0;const u=cl((T-WIP-.1)/.3,0,1),e=1-(1-u)**3;return e*235+(u>=1?Math.sin(T*55)*4:0)};
  // and the moment they are gone something sparkles out of the key (user: 清理截图的那个瞬间能不能稍微冒出来一些特效): little stars, dots and bubbles, up and away; no pictures flying about, that was 有点杂
  const POOF=[],PFC=['#a594f9','#ff9acb','#78bfff','#ffd36b','#c9bcff'];
  function poof(x,y){for(let i=0;i<26;i++){const a=-Math.PI/2-.22+(Math.random()-.5)*2.1,v=700+Math.random()*1150;POOF.push({k:i%5<3?'s':i%5===3?'d':'o',x:x+Math.cos(a)*26,y:y-14,vx:Math.cos(a)*v,vy:Math.sin(a)*v,c:PFC[i%5],z:i%5<3?24+Math.random()*18:9+Math.random()*8,t:T+Math.random()*.08,l:.8+Math.random()*.5,r:Math.random()*1.5})}
   // a few more twinkle up beside her head a little later
   for(const[px,py,d]of[[168,430,.16],[700,400,.22],[124,560,.3],[742,520,.12],[640,300,.34]])POOF.push({k:'s',x:px,y:py,vx:0,vy:-60,c:PFC[(px>>2)%5],z:36,t:T+d,l:.65,r:0})}
  function drawPoof(g){for(let i=POOF.length-1;i>=0;i--){const p=POOF[i],a=T-p.t;if(a<0)continue;if(a>p.l){POOF.splice(i,1);continue}const u=a/p.l,e=(1-Math.exp(-3.6*a))/3.6,nt=p.k==='n'||p.k==='m',x=p.x+p.vx*(nt?a:e),y=p.y+p.vy*(nt?a*.62:e)+(nt?0:60*a*a),z=p.z*(nt?.35+.65*Math.min(1,a/.55)*(2-Math.min(1,a/.55)):u<.2?u/.2:1-((u-.2)/.8)**2*.75);
    g.save();g.translate(x,y);g.globalAlpha=1-Math.max(0,(u-.55)/.45);
    if(p.k==='n'||p.k==='m'){const q=z/26;g.globalAlpha*=Math.min(1,a/.3);g.translate(Math.sin(a*2.4+p.r)*17-Math.sin(p.r)*17,0);g.rotate(Math.sin(a*2.4+p.r+.7)*.2);g.scale(q,q);g.lineCap=g.lineJoin='round';
     const two=p.k==='m',note=()=>{g.beginPath();g.ellipse(-9,17,9.5,7.2,-.35,0,7);if(two)g.ellipse(17,12,9.5,7.2,-.35,0,7);g.fill();g.stroke();g.beginPath();g.moveTo(-1,15);g.lineTo(-1,-21);if(two){g.lineTo(25,-26);g.lineTo(25,10)}else g.quadraticCurveTo(2,-9,14,-5);g.stroke()};
     g.fillStyle=g.strokeStyle='#fff';g.lineWidth=11;note();g.fillStyle=g.strokeStyle=p.c;g.lineWidth=5;note()}
    else if(p.k==='s'){g.rotate(p.r+a*1.6);g.beginPath();for(let j=0;j<4;j++){const b=j*Math.PI/2,c=b+Math.PI/4;j?0:g.moveTo(z,0);g.quadraticCurveTo(Math.cos(c)*z*.3,Math.sin(c)*z*.3,Math.cos(b+Math.PI/2)*z,Math.sin(b+Math.PI/2)*z)}g.closePath();g.lineJoin='round';g.lineWidth=5;g.strokeStyle='#fff';g.stroke();g.fillStyle=p.c;g.fill()}
    else if(p.k==='d'){g.fillStyle=p.c;g.beginPath();g.arc(0,0,z*.75,0,7);g.fill()}
    else{g.fillStyle='rgba(255,255,255,.5)';g.strokeStyle=p.c;g.lineWidth=2.6;g.beginPath();g.arc(0,0,z*1.15,0,7);g.fill();g.stroke();g.fillStyle='#fff';g.beginPath();g.arc(-z*.4,-z*.4,z*.24,0,7);g.fill()}
    g.restore()}}
  // A file held over her (user, 2026-12-16: 能不能不要用黄色的光…也优化一下特效; it was a yellow glow round her and the startled face): no glow — she holds out both paws for it, its way
  // a little, looks at it, a few stars rise from between them; let go it drops into her paws and she is glad. OFR: where it is (world), CAT: the moment it was let go
  let OFR=null,CAT=null,OFK=0,OSM=-9;const offering=()=>!!(OFR||CAT)&&W.char==='gpt'&&desk&&!handsOff()&&!phoneOut()&&!EDGE&&mode!=='cover'&&JOY.tier!==5&&!smashing();
  const CATCH=.27;
  /** the middle between her held-out paws, and half their distance */
  const ofAt=()=>{const q=OFR||CAT,k=CAT?cl((T-CAT.t)/CATCH,0,1):0,bx=CX+GSW.x;return[bx+cl((q.x-bx)*.3,-58,58)*(1-k*.7),756+GDV.x*.6+cl((q.y-640)*.12,-40,26)*(1-k)+(CAT&&k>=1?9*Math.exp(-9*(T-CAT.t-CATCH))*Math.cos(22*(T-CAT.t-CATCH)):Math.sin(T*5.2)*3),CAT?mix(50,34,k):50]};
  function offerStep(dt){if(CAT&&T-CAT.t>.95)CAT=null;if(CAT&&!CAT.hit&&T-CAT.t>=CATCH){CAT.hit=true;if(offering()){GDV.v+=190;S.aho.v+=3.5;S.earL.v+=1.5;S.earR.v+=1.5;GEX='happy';GEXT=OSM=T+1.3;const[x,y]=ofAt();
     for(let i=0;i<12;i++){const a=-Math.PI/2+(i/11-.5)*2.7,v=520+Math.random()*420;POOF.push({k:i%4===3?'o':'s',x:x+Math.cos(a)*30,y:y-20,vx:Math.cos(a)*v,vy:Math.sin(a)*v,c:PFC[i%3],z:i%4===3?11:22+Math.random()*14,t:T+Math.random()*.05,l:.65+Math.random()*.35,r:Math.random()})}}}
   if(OFR&&offering()&&(OFK-=dt)<0){OFK=.15+Math.random()*.12;const[x,y]=ofAt();POOF.push({k:Math.random()<.7?'s':'d',x:x+(Math.random()-.5)*110,y:y-34-Math.random()*20,vx:(Math.random()-.5)*60,vy:-190-Math.random()*130,c:PFC[(Math.random()*3)|0],z:18+Math.random()*12,t:T,l:.7+Math.random()*.3,r:Math.random()})}}
  /** a sheet of paper, centre at 0,0, 54 × 72 */
  const NFP=['#f6f2ff','#fff1f6','#eff7ff','#effbf6','#fff5ee'];
  function paper(g,C,tint){g.lineJoin=g.lineCap='round';g.beginPath();g.moveTo(-27,-36);g.lineTo(11,-36);g.lineTo(27,-20);g.lineTo(27,36);g.lineTo(-27,36);g.closePath();g.fillStyle=tint?NFP[NFC.indexOf(C)]:'#ffffff';g.fill();g.lineWidth=4.2;g.strokeStyle=C?C[2]:'#6f63b5';g.stroke();
   g.fillStyle=C?C[0]:'#d6ccff';g.beginPath();g.moveTo(11,-36);g.lineTo(11,-20);g.lineTo(27,-20);g.closePath();g.fill();g.stroke();g.lineWidth=4;g.strokeStyle=C?C[0]:'#b7a8f0';g.beginPath();for(const[ly,lx]of[[-6,14],[7,14],[20,3]]){g.moveTo(-15,ly);g.lineTo(lx,ly)}g.stroke()}
  // ⌘C / ⌘V (user, 2026-12-16: 对 command+C 和 command+V 等频繁用到的组合按键做一下专门的特效). Pressed hundreds of times a day, so short and small and nothing she does is
  // interrupted. The keyboard is like water: for ⌘C a little folder (another colour each time) leaps out of the keys beside her paw, turns over in one arc and dives back in;
  // for ⌘V it looks out of any key (随机某个键帽), a sheet springs out of it, flutters off, turns edge-on and is gone, and the folder sinks back (it flew away on two small wings: 不要加小翅膀). Nothing pops up or fades on the spot (user:
  // 冒出来的不够自然，而且消失的也不自然). It is in front of her (user: 文件的位置要比人物的图层优先显示), but where her hands are not (armSpots). NF: c = colour, j = leaps, f = folders looking out, each with its sheet
  const NFC=[['#a893f3','#cfc0ff','#6452b0'],['#f59cc0','#ffcfe1','#b25580'],['#86bdf8','#c3e1ff','#4779b8'],['#84d6b9','#c6f1e2','#3c8a6e'],['#f7b08f','#ffdcc8','#b76f51']];
  const NF={c:0,j:[],f:[],x:[],w:null,a:null},nfOn=()=>NF.j.length>0||NF.f.length>0||NF.x.length>0||!!NF.w||!!NF.a;let NFK=[],NFV=[];
  const ntFree=()=>W.char==='gpt'&&desk&&S.seat.x>.9&&DKV>=1&&!handsOff()&&!phoneOut()&&!EDGE&&mode!=='cover'&&!smashing()&&!BRK&&!offering();
  const ripple=(x,y,c)=>{RIP.push({x,y,t:T,c,k:.55})};
  /** never twice the same leap (user: 跳的随机一点，而不是固定一个落点): it dives into some other key, near or far, to either side, high or low, now and then with a somersault */
  function noteCopied(){if(!ntFree())return;nextC();const k=keys.find(q=>q.c==='C')||{x:KC,y:KYd},A=armSpots(),l=keys.filter(q=>q.c[0]!=='~'&&q.c!==' '),near=l.filter(q=>{const d=Math.hypot(q.x-k.x,(q.y-k.y)*1.2);return d>58&&d<300}),
    old=q=>NFK.some(c=>{const o=keys.find(z=>z.c===c);return o&&Math.hypot(o.x-q.x,(o.y-q.y)*.6)<40}),tries=[];
   for(let i=0;i<90&&near.length;i++){const a=near[(Math.random()*near.length)|0],b=l[(Math.random()*l.length)|0],d=Math.abs(a.x-b.x);if(d<70||d>235||old(b))continue;tries.push({a,b,H:112+Math.random()*78+d*.1})}
   const at=(t,u)=>[mix(t.a.x,t.b.x,u),mix(t.a.y,t.b.y,u)+14-4*u*(1-u)*t.H,42],c=tries.length?clearest(tries,t=>inWay([.06,.22,.36,.5,.64,.78,.94].map(u=>at(t,u)),A)+Math.hypot(t.a.x-k.x,t.a.y-k.y)*.02):{a:k,b:k,H:130};
   NFK.push(c.b.c);if(NFK.length>2)NFK.shift();const m=c.b.x<c.a.x?-1:1;if(NF.j.length>2)NF.j.shift();if(!c.a.held){c.a.t=T;c.a.held=true;c.a.auto=T+.1}
   NF.j.push({x:c.a.x,y:c.a.y+8,x1:c.b.x,y1:c.b.y+8,k:c.b,m,H:c.H,d:.56+c.H*.00085,a0:-.3-Math.random()*.35,a1:.4+Math.random()*.4+(Math.random()<.28?Math.PI*2:0),t:T,c:NF.c,n:0})}
  const NFS=.12,NFE=.46,NFD=1.02;  // seconds: the sheet starts, the folder begins to sink, all over
  // Where her arms are not (user, 2026-12-16: 展示这种小特效的时候尽量在没有手的那些键帽位置去做). armSpots: circles along both sleeves and the paws — a paw that has just been sent to a
  // key counts as being there already —, and, lighter, where the paws rest when they come back. inWay: how deep the circles [x, y, r] of an effect reach into them, 0 = clear
  function armSpots(){const o=[];for(const n of[0,1]){const h=hand[n],k=h.k&&T-h.t<.3?h.k:null,px=k?k.x:h.x,py=k?Math.min(k.y,KTY):h.y,S=GM?GM.transformPoint(new DOMPoint(...GSH[n])):{x:n?479:353,y:690};
    o.push([px,py,30,1]);for(const t of[.2,.4,.6,.8])o.push([mix(px,S.x,t),mix(py,S.y,t),26,1]);o.push([CX+(n?128:-92),KYd-122,27,.5])}return o}
  const inWay=(l,A)=>{let p=0;for(const[x,y,r]of l)for(const[ax,ay,ar,w]of A)p+=w*Math.max(0,r+ar-Math.hypot(x-ax,y-ay));return p};
  /** of `l` any one that is not really in the way; brushing a paw or a sleeve is fine (user: 稍微碰到手和袖子其实没关系的，不然限制太多了) */
  const clearest=(l,pen)=>{const p=l.map(pen),m=Math.min(...p),b=l.filter((_,i)=>p[i]<=Math.max(m+8,46));return b[(Math.random()*b.length)|0]};
  /** any key that is clear of her arms for an effect that takes up `room(key)`, not next to the one that was hit nor to the last two */
  function anyKey(c0,room){const v=keys.find(q=>q.c===c0)||{x:KC,y:KYd},all=keys.filter(q=>q.c[0]!=='~'&&q.c!==' '&&Math.hypot(q.x-v.x,q.y-v.y)>62&&q.x>KC-KBW*KDS*.88&&q.x<KC+KBW*KDS*.88),
    fresh=all.filter(q=>!NFV.some(c=>{const o=keys.find(z=>z.c===c);return o&&Math.hypot(o.x-q.x,(o.y-q.y)*.6)<44})),A=armSpots(),k=clearest(fresh.length?fresh:all.length?all:[v],q=>inWay(room(q),A));NFV.push(k.c);if(NFV.length>2)NFV.shift();return k}
  const nextC=()=>NF.c=(NF.c+1+(Math.random()*(NFC.length-1)|0))%NFC.length;
  function notePasted(){if(!ntFree())return;NF.c=(NF.c+1+(Math.random()*(NFC.length-1)|0))%NFC.length;const pc=Math.random()<.45?NF.c:(Math.random()*NFC.length)|0;  // (the folder another colour each time, the sheet in it often one of its own; user: 颜色也要稍微随机)
   const A=armSpots(),k=anyKey('V',q=>[[q.x,q.y-24,44],[q.x,q.y-92,36]]),x=k.x,y=k.y+8,w=3.4+Math.random()*2.2,tw=.16+Math.random()*.16,
     // and the sheet goes off where nothing is in its way either
     f=clearest([-1,1].flatMap(m=>[0,1,2,3,4,5,6].map(()=>({m,dx:m*(46+Math.random()*100),dy:30+Math.random()*96}))),q=>inWay([[x+q.m*12+q.dx*.5,y-104-q.dy*.6,34],[x+q.m*12+q.dx,y-96-q.dy,36],[x+q.m*12+q.dx*.8,y-104-q.dy*.85,36]],A));
   if(NF.f.length>3)NF.f.shift();NF.f.push({k,x,y,m:f.m,t:T,c:NF.c,pc,dx:f.dx,dy:f.dy,w,tw,px:x,py:y});ripple(x,y,NFC[NF.c][0]);if(!k.held){k.t=T;k.held=true;k.auto=T+.12}}
  // The other four (user, 2026-12-16: 接着做), by the same rules. ⌘X: a sheet leaps up, a small pair of scissors leaps across it and the halves dive back in, each into its own
  // place; ⌘S: a round badge with a tick spins up out of a key, faces you for a moment and falls back in; ⌘Z: the light runs back over the keys (⇧⌘Z
  // the other way; an arrow curling round beside her was too much: 没必要); ⌘A: one pale frame is drawn over the board from a
  // corner to the opposite one, as with the mouse, and gathers there (the whole board lit in all its colours was before that: 太花了)
  const XD={cut:.9,save:.84};
  function noteCombo(n){if(!ntFree())return false;
   if(n==='cut'){const k=anyKey('X',q=>[[q.x,q.y-24,44],[q.x,q.y-76,44],[q.x-82,q.y-20,24],[q.x+82,q.y-20,24]]);nextC();NF.x.push({n,t:T,x:k.x,y:k.y+8,c:NF.c,pc:(Math.random()*NFC.length)|0,m:Math.random()<.5?-1:1,d1:54+Math.random()*40,d2:54+Math.random()*40,r:.7+Math.random()*.6,s:0});ripple(k.x,k.y+8,NFC[NF.c][0]);if(!k.held){k.t=T;k.held=true;k.auto=T+.12}}
   else if(n==='save'){const k=anyKey('S',q=>[[q.x,q.y-16,40],[q.x,q.y-70,40],[q.x,q.y-124,40]]);nextC();NF.x.push({n,t:T,x:k.x,y:k.y+8,c:NF.c,m:Math.random()<.5?-1:1,H:112+Math.random()*40,s:0,k});ripple(k.x,k.y+8,NFC[NF.c][0]);if(!k.held){k.t=T;k.held=true;k.auto=T+.12}}
   else if(n==='undo'||n==='redo'){const d=n==='undo'?-1:1;if(!NF.w||T-NF.w.t>.2)NF.w={t:T,d,p:null};S.aho.v+=d*5;S.tail.v+=d*1.6;GTL.v+=d*.28}
   else if(n==='all'){nextC();NF.a={t:T,c:NF.c,u:Math.random()<.7?0:1,v:Math.random()<.5?0:1};S.aho.v+=1.4}
   else return false;if(NF.x.length>4)NF.x.shift();return true}
  const NFA=.74;
  /** a spot on the board, u 0…1 from left to right, v 0…1 from its far edge to the near one */
  const onBoard=(u,v)=>{const ly=mix(-70,KBB-4,v),lx=mix(-1,1,u)*(KBW-4)*kdPersp(ly),c=Math.cos(ROT),n=Math.sin(ROT);return[KC+(c*lx-n*ly)*KDS,KYd+(n*lx+c*ly)*KDS+KB*3]};
  /** the frame of ⌘A, lying on the board (so her paws rest on it) */
  function drawSelect(g){const q=NF.a;if(!q)return;const a=T-q.t,C=NFC[q.c],p=1-(1-cl(a/.3,0,1))**3,r0=cl((a-.46)/(NFA-.46),0,1),r=r0*r0*(3-2*r0),U=[mix(q.u,1-q.u,r),mix(q.u,1-q.u,p)],V=[mix(q.v,1-q.v,r),mix(q.v,1-q.v,p)];
   if(Math.abs(U[0]-U[1])<.012)return;g.save();g.lineJoin=g.lineCap='round';g.beginPath();[[0,0],[1,0],[1,1],[0,1]].forEach(([i,j],n)=>{const[x,y]=onBoard(U[i],V[j]);n?g.lineTo(x,y):g.moveTo(x,y)});g.closePath();
   g.globalAlpha=.2;g.fillStyle=C[0];g.fill();g.globalAlpha=1;g.lineWidth=8;g.strokeStyle='rgba(255,255,255,.9)';g.stroke();g.lineWidth=4;g.strokeStyle=C[0];g.stroke();
   const[x,y]=onBoard(U[1],V[1]);g.beginPath();g.arc(x,y,7.5,0,7);g.fillStyle='#fff';g.fill();g.lineWidth=4;g.strokeStyle=C[0];g.stroke();g.restore()}
  function comboStep(){
   if(NF.w){const u=(T-NF.w.t)/.36,x0=KC-KBW*KDS-30,x1=KC+KBW*KDS+30,e=cl(u,0,1),x=NF.w.d<0?mix(x1,x0,e):mix(x0,x1,e),p=NF.w.p==null?(NF.w.d<0?x1:x0):NF.w.p;for(const k of keys){const q=k.x+(k.y-915)*.3*NF.w.d;if(q>Math.min(p,x)&&q<=Math.max(p,x)&&!k.held){k.t=T;k.held=true;k.auto=T+.075}}NF.w.p=x;if(u>=1)NF.w=null}
   if(NF.a&&T-NF.a.t>NFA){const q=NF.a,[x,y]=onBoard(1-q.u,1-q.v);POOF.push({k:'s',x,y,vx:0,vy:-30,c:NFC[q.c][0],z:19,t:T,l:.34,r:.2});NF.a=null}
   NF.x=NF.x.filter(q=>{const u=T-q.t;if(q.n==='cut'&&q.s===0&&u>.34){q.s=1;S.earL.v+=.7;for(const v of[-1,1])POOF.push({k:'d',x:q.x+v*8,y:q.y-72,vx:v*150,vy:-90,c:NFC[q.pc][0],z:6,t:T,l:.32,r:0})}
    if(q.n==='cut'&&q.s===1&&u>.78){q.s=2;ripple(q.x+q.d1,q.y,NFC[q.pc][0]);ripple(q.x-q.d2,q.y,NFC[q.pc][0])}
    if(q.n==='save'&&q.s===0&&u>XD.save*.5){q.s=1;POOF.push({k:'s',x:q.x+26,y:q.y-q.H+4,vx:60,vy:-60,c:NFC[q.c][0],z:17,t:T,l:.34,r:.2})}
    if(q.n==='save'&&q.s===1&&u>XD.save*.93){q.s=2;ripple(q.x,q.y,NFC[q.c][0]);if(!q.k.held){q.k.t=T;q.k.held=true;q.k.auto=T+.1}}
    return u<XD[q.n]})}
  /** small scissors, the point to the right, `o` = how far open */
  function scissors(g,C,o){g.lineCap=g.lineJoin='round';for(const m of[-1,1]){g.save();g.rotate(m*o);g.beginPath();g.moveTo(-6,m*3.4);g.lineTo(31,m*.4);g.quadraticCurveTo(33,-m*1.6,30,-m*2.4);g.lineTo(-6,-m*2.4);g.closePath();g.fillStyle='#eef1fb';g.fill();g.lineWidth=2.8;g.strokeStyle=C[2];g.stroke();
    g.beginPath();g.ellipse(-19,-m*8.5,11.5,8,m*.35,0,7);g.lineWidth=9.4;g.strokeStyle=C[2];g.stroke();g.lineWidth=4.4;g.strokeStyle=C[0];g.stroke();g.restore()}
   g.fillStyle=C[2];g.beginPath();g.arc(0,0,2.8,0,7);g.fill()}
  function drawCombos(g){for(const q of NF.x){const a=T-q.t,C=NFC[q.c];
    if(q.n==='cut'){const P=NFC[q.pc],i=cl(a/.22,0,1),up=1+1.9*(i-1)**3+.9*(i-1)**2,cut=cl((a-.34)/.5,0,1);
     // the sheet, whole … in two halves
     if(a<.34){g.save();above(g,q.x,q.y);g.translate(0,46-up*118);g.rotate(q.m*.07);g.scale(1.1,1.1);paper(g,P,true);g.restore()}
     else for(const h of[1,-1]){const dx=h>0?q.d1:-q.d2,y=-72-70*cut*(1-cut)*(h>0?1.5:.8)*1.4+cut*cut*128;g.save();above(g,q.x,q.y);g.translate(dx*cut,y);g.rotate(q.m*.07+h*q.r*cut);g.scale(1.1,1.1);
       g.beginPath();if(h>0){g.moveTo(-40,-48);g.lineTo(44,-48);g.lineTo(44,-11);g.lineTo(-40,7)}else{g.moveTo(-40,7);g.lineTo(44,-11);g.lineTo(44,48);g.lineTo(-40,48)}g.closePath();g.clip();paper(g,P,true);g.lineWidth=7;g.strokeStyle=P[2];g.beginPath();g.moveTo(-27,4.2);g.lineTo(27,-7.4);g.stroke();g.restore()}
     // the scissors leap across, closing as they pass it
     const u=cl((a-.1)/.5,0,1);if(a>.1&&u<1){const s=-q.m,x=mix(-104,104,u)*s,y=40-4*u*(1-u)*116;g.save();above(g,q.x,q.y);g.translate(x,y);g.scale(s,1);g.rotate(mix(-.85,.85,u));g.scale(1.18,1.18);scissors(g,C,.06+.42*Math.abs(Math.cos(u*Math.PI*2.5)));g.restore()}}
    else if(q.n==='save'){const u=cl(a/XD.save,0,1),h=4*u*(1-u),w=(u-.5)*2,ph=Math.sign(w)*Math.abs(w)**2.6*Math.PI*2.5*q.m,c=Math.cos(ph),sx=Math.max(.09,Math.abs(c));g.save();above(g,q.x,q.y);g.translate(0,40-h*(q.H+40));g.rotate(q.m*w*.22);
     g.fillStyle=C[2];g.beginPath();g.ellipse(Math.sin(ph)*4,0,31*sx+2,32.5,0,0,7);g.fill();g.scale(sx,1);g.fillStyle=C[1];g.beginPath();g.arc(0,0,29,0,7);g.fill();g.lineWidth=4.4;g.strokeStyle=C[0];g.beginPath();g.arc(0,0,23.5,0,7);g.stroke();
     g.lineCap=g.lineJoin='round';if(c>0){for(const[l,k]of[[11,C[2]],[5.6,'#fff']]){g.lineWidth=l;g.strokeStyle=k;g.beginPath();g.moveTo(-11,1);g.lineTo(-3,9);g.lineTo(12,-9);g.stroke()}}g.restore()}}}
  /** nothing was copied or cut: she tilts her head */
  function huh(c){if(!ntFree())return;GTL.v+=.55;S.aho.v+=3.5;S.earR.v+=1.4;blinkAt=T+.05;BUB.push({c:'?',t:T,x:(keys.find(q=>q.c===c)||{x:KC}).x,r:0,ai:true,o:4})}
  const noBub=c=>{for(let i=BUB.length-1;i>=0;i--)if(BUB[i].c===c)BUB.splice(i,1)};
  function noteStep(){if(!nfOn())return;if(!ntFree()){NF.j.length=NF.f.length=NF.x.length=0;NF.w=NF.a=null;return}comboStep();
   for(const q of NF.j){const u=(T-q.t)/q.d;if(q.n===0&&u>.06){q.n=1;ripple(q.x,q.y,NFC[q.c][0])}if(q.n===1&&u>.88){q.n=2;const x=q.x1,y=q.y1;ripple(x,y,NFC[q.c][0]);if(!q.k.held){q.k.t=T;q.k.held=true;q.k.auto=T+.1}for(const v of[-1,0,1])POOF.push({k:'d',x:x+v*14,y:y-4,vx:v*120+q.m*50,vy:-230-Math.random()*90,c:NFC[q.c][0],z:7+Math.random()*3,t:T,l:.42,r:0})}}
   NF.j=NF.j.filter(q=>T-q.t<q.d);
   NF.f=NF.f.filter(q=>{if(T-q.t<NFD)return true;POOF.push({k:'s',x:q.px,y:q.py,vx:0,vy:-40,c:NFC[q.pc][0],z:22,t:T,l:.36,r:.3});return false})}
  /** a folder, the middle of its lower edge at 0,0, 74 × 58: back … front */
  function folderBack(g,C){g.beginPath();g.moveTo(-35,0);g.lineTo(-35,-51);g.quadraticCurveTo(-35,-58,-28,-58);g.lineTo(-13,-58);g.quadraticCurveTo(-9.5,-58,-7.5,-55);g.lineTo(-4,-50);g.lineTo(28,-50);g.quadraticCurveTo(35,-50,35,-43);g.lineTo(35,0);g.closePath();g.fillStyle=C[0];g.fill();g.lineWidth=3.6;g.strokeStyle=C[2];g.stroke()}
  function folderFront(g,C){g.beginPath();g.moveTo(-37,-31);g.quadraticCurveTo(-37,-38,-30,-38);g.lineTo(30,-38);g.quadraticCurveTo(37,-38,37,-31);g.lineTo(35,-6);g.quadraticCurveTo(34.5,0,28,0);g.lineTo(-28,0);g.quadraticCurveTo(-34.5,0,-35,-6);g.closePath();const q=g.createLinearGradient(0,-38,0,0);q.addColorStop(0,'#ffffff');q.addColorStop(.3,C[1]);q.addColorStop(1,C[1]);g.fillStyle=q;g.fill();g.lineWidth=3.6;g.strokeStyle=C[2];g.stroke()}
  /** only what is above the surface at x,y is seen */
  const above=(g,x,y)=>{g.translate(x,y);g.rotate(ROT);g.beginPath();g.rect(-400,-400,800,400);g.clip();g.rotate(-ROT)};
  function drawNotes(g){if(!nfOn())return;g.save();g.lineJoin=g.lineCap='round';drawCombos(g);
   for(const q of NF.j){const u=cl((T-q.t)/q.d,0,1),C=NFC[q.c],a=q.m*mix(q.a0,q.a1,u*u*(3-2*u)*.5+u*.5),h=4*u*(1-u),st=1+.07*Math.abs(1-2*u),up=u<.5;g.save();
    // (clipped at the key it comes out of, then at the one it goes into)
    above(g,up?q.x:q.x1,up?q.y:q.y1);g.translate(up?(q.x1-q.x)*u:(q.x1-q.x)*(u-1),44+(up?(q.y1-q.y)*u:(q.y1-q.y)*(u-1))-h*q.H);g.rotate(a);g.scale(1.14/st,1.14*st);g.translate(0,29);folderBack(g,C);folderFront(g,C);g.restore()}
   for(const q of NF.f){const a=T-q.t,C=NFC[q.c],ti=q.m*.13,i=cl(a/.17,0,1),o=cl((a-NFE)/.2,0,1),up=(1+2.2*(i-1)**3+1.2*(i-1)**2)*(1-o*o),b=a-NFS,pk=cl(b/.26,0,1),pop=1+2.5*(pk-1)**3+1.5*(pk-1)**2;
    // the folder; it gives a little when the sheet springs out
    if(o<1){g.save();above(g,q.x,q.y);g.rotate(ti);g.translate(0,72-up*60+(b>0&&b<.22?Math.sin(b/.22*Math.PI)*7:0));g.scale(1.14,1.14);folderBack(g,C);
     if(b>0&&pk<1){g.save();g.translate(0,-20-pop*70);g.scale(.92,.92);paper(g,NFC[q.pc],true);g.restore()}
     folderFront(g,C);g.restore()}
    if(pk>=1){const v=cl((b-.26)/(NFD-NFS-.26),0,1),e=1-(1-v)**2,s0=Math.sin(ti),c0=Math.cos(ti),turn=v<.5?1:Math.cos((v-.5)/.5*Math.PI/2);
     q.px=q.x+s0*90+q.dx*e+q.m*Math.sin(v*q.w)*9;q.py=q.y+12-c0*102.6-q.dy*e-14*Math.sin(v*Math.PI);
     g.save();g.translate(q.px,q.py);g.rotate(q.m*(.13+q.tw*Math.sin(v*q.w)*1.2));g.scale(1.05*Math.max(.05,turn),1.05*(1-.08*(1-turn)));paper(g,NFC[q.pc],true);g.restore()}}
   g.restore()}
  /** the sheet on its way into her paws (several: a little pile) */
  function drawCatch(g){const q=CAT||(OFR&&OFR.show?OFR:null);if(!q||!offering())return;const u=CAT?T-CAT.t:0,k=cl(u/CATCH,0,1),e=k*k,[hx,hy]=ofAt(),x=mix(q.x,hx,CAT?e:0),y=mix(q.y,hy-34,CAT?e:0),al=CAT?1-cl((u-.48)/.2,0,1):1,z=(CAT?mix(1.12,.95,k):1.12)*(u>.48?1-cl((u-.48)/.2,0,1)*.45:1);if(al<=0)return;
   g.save();g.globalAlpha=al;g.translate(x,y);g.rotate((1-k)*.16);g.scale(z,z);g.lineJoin=g.lineCap='round';for(let i=Math.min(q.n||1,3)-1;i>=0;i--){g.save();g.translate(i*8,-i*5);g.rotate(i*.11);g.beginPath();g.moveTo(-27,-36);g.lineTo(11,-36);g.lineTo(27,-20);g.lineTo(27,36);g.lineTo(-27,36);g.closePath();g.fillStyle=i?'#e9e4fa':'#ffffff';g.fill();g.lineWidth=4.2;g.strokeStyle='#6f63b5';g.stroke();
     if(!i){g.fillStyle='#d6ccff';g.beginPath();g.moveTo(11,-36);g.lineTo(11,-20);g.lineTo(27,-20);g.closePath();g.fill();g.stroke();g.lineWidth=4;g.strokeStyle='#b7a8f0';g.beginPath();for(const[ly,lx]of[[-6,14],[7,14],[20,3]]){g.moveTo(-15,ly);g.lineTo(lx,ly)}g.stroke()}g.restore()}g.restore()}
  // Another keyboard (or the same one turned round): the light of the slap runs over the desk from left to right and leaves the new board behind it
  // (user, 2026-12-16: 换键盘的时候可以有那个清理桌面的最后的键盘的那个效果去过渡)
  let SWP=null;const SWD=.62,bdPoly=()=>{const c=Math.cos(ROT),q=Math.sin(ROT),tw=KBW*kdPersp(-74)+2,bw=KBW*kdPersp(KBB)+2;return[[-tw,-76],[tw,-76],[bw,KBB+2],[-bw,KBB+2]].map(([x,y])=>[KC+(c*x-q*y)*KDS,KYd+(q*x+c*y)*KDS])};
  const swX=u=>{const e=u*u*(3-2*u)*.6+u*.4;return 130+e*(SWP.x1-130)};
  /** swap the board by `change`, with the light if she is sitting there quietly */
  function swapBoard(change){if(SWP&&SWP.z){for(const c of[cv,ALL.c])c.style.transformOrigin=c.style.scale=c.style.translate='';SWP.z=null}/* a second one before the first was through */
   const go=W.char==='gpt'&&T>1.5&&desk&&S.seat.x>.95&&DKV>=1&&!handsOff()&&mode!=='cover'&&!BRK&&!EDGE;if(!go){SWP=null;change();return}
   const k=Math.max(.3,(ONE?ALL.k:L.desk.k)||1),c=document.createElement('canvas');c.width=Math.ceil(1122*k);c.height=Math.ceil(442*k);const o=styled(c.getContext('2d'),'desk');o.setTransform(k,0,0,k,-4*k,-700*k);o.lineCap=o.lineJoin='round';SWP=null;deskK(o,true);
   const old=bdPoly(),a=[sc,ox,oy];change();KC=KBC;ROTb=KBROT;ROT=ROTb;const now=bdPoly();SWP={t:T,c,old,x1:Math.max(old[1][0],old[2][0],now[1][0],now[2][0])+70,n:0,px:130,z:null};KB=1.6;
   // in a picture of fixed size (表情 page) she gets smaller or bigger with another box: that glides too
   if(!opts.pin&&(Math.abs(a[0]/sc-1)>.002||Math.abs(a[1]-ox)>.5)){const r=a[0]/sc;SWP.z=[r,a[1]-ox*r,a[2]-oy*r]}swapView()}
  function swapView(){const z=SWP&&SWP.z;if(!z)return;const u=cl((T-SWP.t)/SWD,0,1),f=1-u*u*(3-2*u),r=1+(z[0]-1)*f,on=u<1;for(const c of[cv,ALL.c]){c.style.transformOrigin=on?'0 0':'';c.style.scale=on?r.toFixed(4):'';c.style.translate=on?`${(z[1]*f).toFixed(2)}px ${(z[2]*f).toFixed(2)}px`:''}if(!on)SWP.z=null}
  function swapStep(){if(!SWP)return;const u=(T-SWP.t)/SWD;swapView();if(u>=1){SWP=null;KB=Math.max(KB,1.1);return}const x=swX(u);
   for(const k of keys)if(k.x+(k.y-915)*.3<=x&&k.x+(k.y-915)*.3>SWP.px&&!k.held){k.t=T;k.held=true;k.auto=T+.11}SWP.px=x;
   if(u>.12&&u*9>SWP.n&&SWP.n<9){SWP.n++;POOF.push({k:SWP.n%3?'s':'d',x:x-10,y:840+Math.random()*90,vx:60+Math.random()*120,vy:-330-Math.random()*380,c:PFC[SWP.n%5],z:SWP.n%3?24+Math.random()*12:10,t:T,l:.6+Math.random()*.3,r:Math.random()})}}
  const swSide=(g,x,left)=>{g.beginPath();if(left){g.moveTo(-300,600);g.lineTo(x+94,600);g.lineTo(x-75,1165);g.lineTo(-300,1165)}else{g.moveTo(1500,600);g.lineTo(x+94,600);g.lineTo(x-75,1165);g.lineTo(1500,1165)}g.closePath();g.clip()};
  let HVT=-9,HVX=0,HVY=0,SHK=false,WU=0;
  const tailUp=()=>WU>.02||!!TAP.big&&T-TAP.t<.72;  // swung up for the big one: in front of her wing, which otherwise always covers it
 const hvy=()=>T-HVT,heavy=()=>hvy()<.9||POOF.length>0||!!OFR||!!CAT||nfOn();
  const tilt=()=>{const u=hvy();return u<.9?.062*Math.exp(-6.5*u)*Math.cos(24*u)*(HVX>KC?1:-1):0};
  function slam(k){poof(k.x,k.y);HVT=T;HVX=k.x;HVY=k.y;KB=9;BOB=1.1;GDV.v+=640;GTL.v+=HVX>KC?1.5:-1.5;S.aho.v+=8;S.earL.v+=2;S.earR.v+=2;k.t=T;k.held=true;k.auto=T+.5;
   for(let i=0;i<16;i++){const a=-Math.PI*(.06+.88*Math.random()),v=240+Math.random()*420;DROPS.push({x:k.x+Math.cos(a)*24,y:k.y-6,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:T})}}
  function heavyStep(dt){const u=hvy();if(u<.5)for(const k of keys){const d=Math.hypot(k.x-HVX,(k.y-HVY)*1.6);if(d<=u*1500&&d>(u-dt)*1500&&!k.held){k.t=T;k.held=true;k.auto=T+.07}}
   const on=u<.42;if(on||SHK){SHK=on;const a=on?17*sc*Math.exp(-8*u):0,v=on?`${(Math.sin(u*95)*a*.6).toFixed(2)}px ${(Math.cos(u*80)*a).toFixed(2)}px`:'';cv.style.translate=v;ALL.c.style.translate=v}}
  /** the flash, the rings and the dust of it, over everything */
  function drawHeavy(g){const u=hvy();if(u>.62)return;g.save();g.translate(HVX,HVY);g.lineCap=g.lineJoin='round';
   for(const[d,c,w]of[[0,'#8f7fe0',11],[.07,'#c9bcff',7]]){const v=(u-d)/.5;if(v>0&&v<1){const r=30+250*(1-(1-v)**3);g.globalAlpha=(1-v)**1.3;g.strokeStyle=c;g.lineWidth=w*(1-v*.7);g.beginPath();g.ellipse(0,0,r,r*.4,ROT,0,7);g.stroke()}}
   for(const m of[-1,1])for(let i=0;i<3;i++){const v=u/(.46+i*.06);if(v<1){const e=1-(1-v)**2,r=(11+i*4)*(.6+.7*v);g.globalAlpha=.85*(1-v);g.fillStyle='#f1eefb';g.strokeStyle='#b3a8da';g.lineWidth=2.4;g.beginPath();g.arc(m*(34+e*(70+i*34)),-4-i*9*e-e*8,r,0,7);g.fill();g.stroke()}}
   if(u<.2){const v=u/.2,R=84+96*Math.sqrt(v);g.globalAlpha=1-v*v;g.save();g.translate(0,-10);g.rotate(.2);g.beginPath();for(let i=0;i<20;i++){const a=i*Math.PI/10,q=i%2?R*.5:R*(i%4?.8:1);g.lineTo(Math.cos(a)*q,Math.sin(a)*q*.8)}g.closePath();g.fillStyle='#fffdf2';g.fill();g.lineWidth=5;g.strokeStyle='#a594f9';g.stroke();g.restore()}
   if(u<.3){const v=u/.3;g.globalAlpha=1-v;g.strokeStyle='#8f7fe0';g.lineWidth=8*(1-v*.6);for(let i=0;i<7;i++){const a=-Math.PI*(.08+.84*i/6),r0=112+150*v,r1=r0+80*(1-v)+10;g.beginPath();g.moveTo(Math.cos(a)*r0,Math.sin(a)*r0);g.lineTo(Math.cos(a)*r1,Math.sin(a)*r1);g.stroke()}}
   g.restore()}
  function wipeStep(){if(WIP<0||T-WIP<WIPE_AT)return;WIP=-9;if(handsOff()||phoneOut())return;const k=wipeKey();if(!TAILTAPS){press(k,.3,'⌫',true);slam(k);return}
   lastKey=lastAct=prevKey=T;const nx=cl((k.x-KC)/(412*.46),-1,1);GTL.t=nx*.12;GSW.t=cl(nx*GTA,-GTA,Math.max(GTA+8,BX[2]-910+GTA));TAP={t:T,k,hit:false,big:true};S.tail.v+=1.6;S.aho.v+=1.4;BUB.push({c:'⌫',t:T+.06,x:k.x,r:0,ai:true,z:1.5});if(BUB.length>6)BUB.shift()}
  function release(ch){for(const k of keys)if(k.c===ch&&k.held){k.held=false;k.up=T;for(const h of hand)h.held.delete(k)}}
  function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
  function table(g){const W1='#d9b48c',W2='#c79c72',W3='#a97d58',ln='rgba(120,80,52,.35)',top=()=>{g.beginPath();g.moveTo(100,908);g.lineTo(736,908);g.quadraticCurveTo(748,908,752,918);g.lineTo(790,1044);g.quadraticCurveTo(794,1058,780,1058);g.lineTo(56,1058);g.quadraticCurveTo(42,1058,46,1044);g.lineTo(84,918);g.quadraticCurveTo(88,908,100,908);g.closePath()};
   const TB=.85,TA=85;g.save();g.translate(TA,0);g.scale(TB,1); // table spans x 124…756 (about centred), not 46…790
   g.lineJoin='round';g.strokeStyle=INK;g.lineWidth=6;
   for(const x of[98,696]){g.fillStyle=W3;g.beginPath();g.moveTo(x,1066);g.lineTo(x+42,1066);g.lineTo(x+(x<400?31:36),1130);g.lineTo(x+(x<400?6:11),1130);g.closePath();g.fill();g.stroke()}
   g.fillStyle=W3;rr(g,45,1046,746,34,12);g.fill();g.stroke();
   top();const q=g.createLinearGradient(0,908,0,1058);q.addColorStop(0,W2);q.addColorStop(1,W1);g.fillStyle=q;g.fill();g.save();g.clip();g.lineWidth=2.5;g.strokeStyle=ln;
   for(const[y,a]of[[946,.4],[1000,1]]){g.beginPath();g.moveTo(30,y);g.lineTo(806,y);g.stroke()}
   for(const[x,y,w]of[[100,932,66],[640,928,70],[64,1022,52],[716,1026,58],[700,976,46],[300,1046,120],[520,1048,90]]){g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+w*.3,y-5,x+w*.6,y+4,x+w,y-1);g.stroke()}
   // soft contact shadows
   g.save();g.scale(1/TB,1);g.translate(-TA,0);if(SHADE){g.save();g.translate(CX+S.lx.x*.6,912);g.scale(1,.2);const rg=g.createRadialGradient(0,0,10,0,0,210);rg.addColorStop(0,'rgba(60,34,22,.34)');rg.addColorStop(1,'rgba(60,34,22,0)');g.fillStyle=rg;g.fillRect(-230,-230,460,460);g.restore()}g.fillStyle='rgba(80,48,34,.24)';g.save();g.translate(KC,KY+7);g.rotate(ROT);g.translate(-KC,-KY-7);rr(g,KC-212,930,424,142,20);g.fill();g.restore();g.restore();
   g.restore();top();g.lineWidth=6;g.strokeStyle=INK;g.stroke();g.restore();
   g.save();g.translate(MXc-142,MYc-994+12);g.fillStyle='#6f8580';g.lineWidth=5;g.beginPath();g.moveTo(104,938);g.lineTo(186,938);g.quadraticCurveTo(192,938,192,946);g.lineTo(190,1034);g.quadraticCurveTo(190,1042,182,1042);g.lineTo(82,1042);g.quadraticCurveTo(73,1042,75,1033);g.lineTo(95,945);g.quadraticCurveTo(97,938,104,938);g.closePath();g.fill();g.stroke();g.restore();
  }
  function drawDesk(){
   const g=L.desk.begin();if(W.char==='gpt'){if(S.seat.x>.02){const e=DKV*DKV*(3-2*DKV);g.save();g.globalAlpha=e;g.translate(0,(1-e)*170);deskK(g);drawSelect(g);g.restore()}L.desk.end();return}if(S.seat.x>.02){table(g);g.save();g.translate(0,KB*3);g.translate(KC,KY);g.rotate(ROT);g.translate(-KC,-KY);g.lineWidth=6;g.strokeStyle=INK;if(SHADE){g.fillStyle='#22252d';rr(g,KC-206,931,412,143,18);g.fill();g.stroke()}g.fillStyle='#3a3f4b';rr(g,KC-206,922,412,142,18);g.fill();g.stroke();
   g.textAlign='center';g.textBaseline='middle';g.font='600 11px sans-serif';for(const k of keys){const pa=k.held?1:Math.max(0,1-(T-k.up)*5),lit=pa>.14,kx=KC+k.dx,ky=k.y0,y=ky+pa*3;
    g.fillStyle=lit?'#b8792a':'#b9b6c4';rr(g,kx-k.w/2,ky-k.h/2+3,k.w,k.h,5);g.fill();g.fillStyle=lit?'#f2bf5e':'#f4f2f4';rr(g,kx-k.w/2,y-k.h/2,k.w,k.h-pa*3,5);g.fill();g.fillStyle=lit?'#4a3410':'#6a6576';if(k.lb)g.fillText(k.lb,kx,y+.5)}
   g.restore();g.save();g.translate(0,KB*3);
   // ripples and droplets where the tail hit
   for(let i=RIP.length-1;i>=0;i--){const r=RIP[i],a=T-r.t;if(a>.6){RIP.splice(i,1);continue}g.globalAlpha=Math.max(0,1-a/.6);g.strokeStyle='#f2bf5e';g.lineWidth=4;for(const k of[1,.45]){g.beginPath();g.ellipse(r.x,r.y,(14+a*150)*k,(14+a*150)*k*.55,0,0,7);g.stroke()}g.globalAlpha=1}
   for(let i=DROPS.length-1;i>=0;i--){const d=DROPS[i],a=T-d.t;if(a>.76){DROPS.splice(i,1);continue}g.globalAlpha=1-a/.76;g.fillStyle='#ffd98a';g.beginPath();g.arc(d.x+d.vx*a,d.y+d.vy*a+420*a*a,5.5,0,7);g.fill();g.globalAlpha=1}
   g.restore();
   // the mouse follows your cursor a little; a pressed button lights up
   const mxo=MXc+MO.x,myo=MYc+MO.y,lp=Math.max(0,1-(T-MB.l)*5.8),rp=Math.max(0,1-(T-MB.r)*5.8);if(SHADE){g.fillStyle='rgba(30,20,30,.22)';g.beginPath();g.ellipse(mxo+6,myo+9,32,42,0,0,7);g.fill();for(const h of hand)if(h.y>895&&desk){g.fillStyle='rgba(30,20,30,.2)';g.beginPath();g.ellipse(h.x+7,h.y+17,23,9,0,0,7);g.fill()}}g.fillStyle='#f4f2f4';g.lineWidth=5.5;g.beginPath();g.ellipse(mxo,myo,31,43,0,0,7);g.fill();
   for(const[p,sx,c]of[[lp,-1,'#f2bf5e'],[rp,1,'#f08f6a']])if(p>.02){g.save();g.beginPath();g.ellipse(mxo,myo,31,43,0,0,7);g.clip();g.globalAlpha=p;g.fillStyle=c;g.fillRect(sx<0?mxo-31:mxo,myo-43,31,40);g.restore()}
   g.strokeStyle=INK;g.lineWidth=5.5;g.beginPath();g.ellipse(mxo,myo,31,43,0,0,7);g.stroke();g.lineWidth=3;g.beginPath();g.moveTo(mxo,myo-40);g.lineTo(mxo,myo-16);g.stroke();
  }L.desk.end()}
  // the key you pressed pops up as a little bubble, beside the paw that pressed it, in front of everything
  function drawBub(){if(!BUB.length)return;const g=L.bub.begin();g.textAlign='center';g.textBaseline='middle';g.font='800 36px sans-serif';
   for(let i=BUB.length-1;i>=0;i--){const b=BUB[i],a=T-b.t;if(a>.94){BUB.splice(i,1);continue}const side=b.x<KC?-1:1,y=915-a*110,al=a<.08?a/.08:1-Math.max(0,(a-.6)/.34),sz=(a<.08?.7+Math.max(0,a)/.08*.3:1)*(b.z||1);
    g.save();const w=Math.max(54,g.measureText(b.c).width+26),x=Math.min(b.x+side*(b.o||44),(W.char==='gpt'?BX[2]:1e9)-w/2-8);g.globalAlpha=al;g.translate(x,y);g.rotate(b.r);g.scale(sz,sz);const hu=!b.ai&&W.char==='gpt'?keyHue(.5+(b.x-KC)/(2*KBW*KDS),1).join(','):null;rr(g,-w/2,-27,w,54,18);g.fillStyle=b.ai?'#f3f0ff':hu?'#ffffff':'#fffaf0';g.fill();g.lineWidth=6;g.strokeStyle=b.ai?'#8f83d6':hu?`rgb(${hu})`:INK;g.stroke();g.fillStyle=b.ai?'#5b4fb0':hu?`rgb(${hu})`:'#8a5a12';g.fillText(b.c,0,1);g.restore()}  // AI keys: lilac bubbles with what the AI is really working on
   L.bub.end()}
  // ---- done! (user: "烟花礼炮"): two party poppers at the desk's ends shoot confetti up over her, then three small
  // fireworks pop above her head. Particles in world coords on their own layer, drawn over everything.
  const PARTY=[],PCOL=['#a594f9','#ff8fb4','#ffc94d','#5fd4b0','#7cc0ff','#c084fc'];
  function celebrate(){
   for(const side of[-1,1]){const ox=side<0?120:730,oy=930;
    for(let i=0;i<30;i++){const a=(side<0?-1.22:-1.92)+(Math.random()-.5)*.5,sp=1050+Math.random()*500;
     PARTY.push({k:'c',x:ox,y:oy,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,r:Math.random()*6,vr:(Math.random()-.5)*16,w:12+Math.random()*9,h:6+Math.random()*4,c:PCOL[(Math.random()*PCOL.length)|0],t:0,life:1.9+Math.random()*.7,st:Math.random()<.25})}}
   [[250,280,.25],[610,250,.55],[430,215,.9]].forEach(([x,y,dl],i)=>PARTY.push({k:'f',x,y,t:-dl,c:PCOL[(i*2+1)%PCOL.length],c2:PCOL[(i*2+2)%PCOL.length]}))}
  function drawParty(dt){if(!PARTY.length&&!CAPS.length&&!heavy())return;const g=L.party.begin();drawCaps(g);drawHeavy(g);drawCatch(g);drawNotes(g);drawPoof(g);
   for(let i=PARTY.length-1;i>=0;i--){const q=PARTY[i];q.t+=dt;
    if(q.k==='f'){if(q.t<0)continue;// a firework: a flash, then a ring of sparks
     if(!q.boom){q.boom=1;for(let j=0;j<24;j++){const a=j/24*Math.PI*2+Math.random()*.12,sp=330+Math.random()*110;PARTY.push({k:'s',x:q.x,y:q.y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,c:j%2?q.c:q.c2,t:0,life:.85+Math.random()*.25,px:q.x,py:q.y})}}
     if(q.t<.18){g.save();g.globalAlpha=1-q.t/.18;g.fillStyle='#fff7d6';g.beginPath();g.arc(q.x,q.y,18+q.t*160,0,7);g.fill();g.restore()}else{PARTY.splice(i,1)}continue}
    if(q.t>q.life){PARTY.splice(i,1);continue}
    const al=Math.min(1,(q.life-q.t)/.4);
    if(q.k==='s'){q.px=q.x;q.py=q.y;q.vx*=Math.pow(.2,dt);q.vy=q.vy*Math.pow(.2,dt)+260*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;
     g.save();g.globalAlpha=al;g.strokeStyle=q.c;g.lineWidth=6.5;g.lineCap='round';g.beginPath();g.moveTo(q.px-(q.x-q.px)*2.2,q.py-(q.y-q.py)*2.2);g.lineTo(q.x,q.y);g.stroke();
     if(Math.sin(q.t*40+i)>.3){g.fillStyle='#fffbe8';g.beginPath();g.arc(q.x,q.y,3.2,0,7);g.fill()}g.restore();continue}
    // confetti: flies up, slows in the air, flutters down
    q.vx*=Math.pow(.3,dt);q.vy=q.vy*Math.pow(.45,dt)+620*dt;q.x+=q.vx*dt+Math.sin(q.t*7+i)*24*dt;q.y+=q.vy*dt;q.r+=q.vr*dt;
    g.save();g.globalAlpha=al;g.translate(q.x,q.y);g.rotate(q.r);g.scale(1,Math.cos(q.t*9+i));g.fillStyle=q.c;
    if(q.st){g.fillRect(-q.w*.9,-2,q.w*1.8,4)}else{g.fillRect(-q.w/2,-q.h/2,q.w,q.h)}g.restore()}
   L.party.end()}
  // ---- the AI's work, quietly (user: not the big props any more): a small faded card in her top-left corner
  const CARD={kind:null,shown:null,title:'',text:'',a:0};
  function cardFit(g,s,w){if(g.measureText(s).width<=w)return s;while(s.length>1&&g.measureText(s+'…').width>w)s=s.slice(0,-1);return s+'…'}
  function cardWrap(s,n){const out=[];for(const part of s.split('\n')){let p=part;do{out.push(p.slice(0,n));p=p.slice(n)}while(p.length)}return out}
  function drawCard(dt){// a new kind fades the old card out first, then the new one in
   if(CARD.kind!==CARD.shown){CARD.a=Math.max(0,CARD.a-dt*5);if(CARD.a<.02)CARD.shown=CARD.kind}else if(CARD.shown)CARD.a=Math.min(1,CARD.a+dt*4);
   if(CARD.a<.01||!CARD.shown)return;
   const g=L.card.begin(),a=CARD.a,e=a*a*(3-2*a),x=28,y=150+Math.sin(T*1.6)*3+(1-e)*14,k=CARD.shown;
   g.save();g.globalAlpha=e*.9;g.translate(x+100,y+70);g.scale(.92+.08*e,.92+.08*e);g.translate(-x-100,-y-70);g.lineJoin='round';g.lineCap='round';
   if(k==='run'){// a little terminal: three dots, "$ command" typed as she types it, a blinking cursor
    rr(g,x,y,200,140,16);g.fillStyle='#2f2b45';g.fill();g.save();g.clip();g.fillStyle='#4a4370';g.fillRect(x,y,200,26);g.restore();
    [['#f4a6b8',x+18],['#f3d58a',x+36],['#9fe0c0',x+54]].forEach(([c,cx])=>{g.fillStyle=c;g.beginPath();g.arc(cx,y+13,5.5,0,7);g.fill()});
    g.font='600 17px ui-monospace,Menlo,monospace';g.textBaseline='top';const ls=cardWrap('$ '+CARD.text,17).slice(-5);
    ls.forEach((l,i)=>{g.fillStyle=i===0&&l.startsWith('$')?'#b9f0d6':'#dcd6ff';g.fillText(l,x+14,y+36+i*20)});
    if(Math.sin(T*6)>0){const last=ls[ls.length-1]||'';g.fillStyle='#dcd6ff';g.fillRect(x+14+g.measureText(last).width+2,y+36+(ls.length-1)*20,9,17)}}
   else if(k==='list'){// a folder with its name; the papers inside peek out
    g.fillStyle='#b9aef0';g.beginPath();g.moveTo(x+14,y+30);g.lineTo(x+78,y+30);g.lineTo(x+92,y+44);g.lineTo(x+186,y+44);g.lineTo(x+186,y+122);g.lineTo(x+14,y+122);g.closePath();g.fill();
    const n=Math.min(3,1+(CARD.text.length/8|0));for(let i=0;i<n;i++){g.fillStyle='#fdfcff';g.save();g.translate(x+100,y+60);g.rotate((i-1)*.06);rr(g,-70+i*6,-22-i*4,140,60,6);g.fill();g.strokeStyle='#d6cff6';g.lineWidth=2;g.stroke();g.restore()}
    g.fillStyle='#d9d1fb';g.beginPath();g.moveTo(x+8,y+58);g.lineTo(x+192,y+58);g.lineTo(x+186,y+124);g.lineTo(x+14,y+124);g.closePath();g.fill();g.strokeStyle='#9d92dc';g.lineWidth=3;g.stroke();
    g.font='700 17px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#5b4fb0';g.fillText(cardFit(g,CARD.title,160),x+100,y+94)}
   else{// a page: the file name on top, the text she types appears in faint lines below
    g.fillStyle='#fdfcff';g.beginPath();g.moveTo(x+30,y+10);g.lineTo(x+148,y+10);g.lineTo(x+172,y+34);g.lineTo(x+172,y+138);g.lineTo(x+30,y+138);g.closePath();g.fill();g.strokeStyle='#bdb3ee';g.lineWidth=3;g.stroke();
    g.fillStyle='#e6e1fb';g.beginPath();g.moveTo(x+148,y+10);g.lineTo(x+148,y+34);g.lineTo(x+172,y+34);g.closePath();g.fill();g.stroke();
    g.font='700 15px sans-serif';g.textBaseline='top';g.fillStyle='#5b4fb0';g.fillText(cardFit(g,CARD.title,108),x+40,y+18);
    g.font='500 13px ui-monospace,Menlo,monospace';g.fillStyle='#8a84a6';cardWrap(CARD.text,15).slice(-5).forEach((l,i)=>g.fillText(l,x+40,y+46+i*17));
    g.strokeStyle='#ece8fb';g.lineWidth=2;for(let i=0;i<5;i++){g.beginPath();g.moveTo(x+40,y+62+i*17);g.lineTo(x+160,y+62+i*17);g.stroke()}}
   g.restore();L.card.end()}
  // the help panel opens (user: 小人要类似翻开一个手机): she pulls a small flip phone up in front of her chest, held in both paws from the sides (user: 放到正中间), and flips it open;
  // the panel itself is the same phone, big (menu.html). up: 0…1 pulled out, open: 0…1 flipped open. It hangs between her paws
  // a password is being typed somewhere (mode 'cover', after KuroCat's 大肥鱼, MIT): both paws over her eyes, a shy sway and blush, and a
  // frosted plate over her keyboard; PKEY = the last key press (never which one): three dots on the plate and a small shiver
  let PKEY=-9;const covering=()=>mode==='cover'&&W.char==='gpt'&&!EDGE&&!HELD;
  // Your mouse over the big phone (hx, hy: −1…1, null = not over it) → she works hers the same way (user: 伸向小手机, not toward the big
  // one): her small phone is the big one in miniature, so her fingertip is at the same spot of its screen — which faces her: we look at
  // the phone's back, so left and right are mirrored and her hand is behind it. One paw (screen-left) holds it, a little to that side; the
  // other slides / taps on the screen, on its own layer under the phone — the paw on the big phone is that hand, magnified. free 0…1: how far she has gone over to that
  const PHONE={pad:false,cx:415,cy:735,rot:0,hx:null,hy:0,fx:0,fy:0,u:0,gone:9,back:false,w:1,want:1,gx:415,gy:800,free:0,on:false,tap:0,t:-9,up:0,open:0,dx:0,dy:0,lx:0,ly:0,vx:0,x:0,y:0,r:0,rv:0},phoneOn=()=>PHONE.on&&!HAUL&&mode!=='cover'&&!handsOff(),phoneOut=()=>phoneOn()||PHONE.up>.4;
  // you drag the panel: hers goes the same way a little and tilts (user), more while it is moving, with a soft swing. x, y: −1…1 how far
  // (follows the panel's place smoothly), r: tilt (rad), lx / ly / vx: the smoothed place and speed (Moved events come unevenly)
  /** where her fingertip belongs on the small screen (world), and the direction from there back to her paw (from the lower right, like
   *  the paw on the big phone) */
  // The same, but a small tablet, held lengthways, and a pen: 镜头签 (user, 2026-12-16: 小人拿出来一个小平板，类似目前拿手机一样，然后小人在平板上笔划，对应电脑屏幕中就会出现
  // 相应的字). PAD: half its size (world), where the paw holding it belongs, and how the pen lies in the other one: up and outward, so that its end shows over
  // the tablet's upper edge while the hand is behind it
  const PAD={w:108,h:74,pen:[.62,-.785],out:74,len:84,low:42};
  function drawPen(g,hx,hy,D){const[ux,uy]=PAD.pen,a=Math.atan2(uy,ux*D);g.save();g.translate(hx,hy);g.rotate(a);g.lineJoin=g.lineCap='round';g.strokeStyle='#4a3a48';g.lineWidth=3.2;
   g.beginPath();g.moveTo(-PAD.out,0);g.lineTo(-PAD.out+15,-6.5);g.lineTo(-PAD.out+15,6.5);g.closePath();g.fillStyle='#8f7fe0';g.fill();g.stroke();
   rr(g,-PAD.out+15,-7,PAD.len+PAD.out-15,14,4);g.fillStyle='#fbf9ff';g.fill();g.stroke();g.fillStyle='#b9aaf0';g.fillRect(PAD.len-20,-5.4,9,10.8);g.restore()}
  function phoneTip(){if(PHONE.pad){const c=Math.cos(PHONE.rot),s=Math.sin(PHONE.rot),D=PHONE.w?1:-1,lx=-PHONE.fx*66+4*D,ly=PHONE.fy*32-24,[ux,uy]=PAD.pen;return[PHONE.cx+c*lx-s*ly,PHONE.cy+s*lx+c*ly,ux*D,uy]}const c=Math.cos(PHONE.rot),s=Math.sin(PHONE.rot),D=PHONE.w?1:-1,lx=8*D-PHONE.fx*(PHONE.fx*D<0?13:26),/* even with your mouse at the far left the phone covers a bit of her paw (user) */ly=PHONE.fy*74,x=PHONE.cx+c*lx-s*ly,y=PHONE.cy+s*lx+c*ly,dx=PHONE.cx+190*D-x,dy=PHONE.cy+34-y,l=Math.hypot(dx,dy)||1;return[x,y,dx/l,dy/l]}
  // the working hand: arm and the usual round paw, behind the phone (on the screen's side, so partly hidden by it, user). No finger like
  // the paw on the big phone has (user: 还是圆的，不好看)
  const ball=(g,h)=>{g.fillStyle='#fde9e0';g.strokeStyle='#4a3a48';g.lineWidth=3.4;g.beginPath();g.ellipse(h.x,h.y,25.5,25.5,0,0,7);g.fill();g.stroke();g.fillStyle='rgba(255,255,255,.72)';g.beginPath();g.arc(h.x-6.5,h.y-6.5,6.5,0,7);g.fill()};
  function drawPhoneHand(){if(!PHONE.back||PHONE.up<.02||!GM)return;const g=L.parm.begin(),h=hand[PHONE.w],inv=GM.inverse(),w=inv.transformPoint(new DOMPoint(h.x,h.y));
   g.save();g.transform(GM.a,GM.b,GM.c,GM.d,GM.e,GM.f);gptArm(g,PHONE.w,w.x,w.y);
   g.restore();if(PHONE.pad){drawPen(g,h.x,h.y,PHONE.w?1:-1);ball(g,h)}
   L.parm.end()}
  /** From holding it in both paws to working it with one and back (user: 瞬间切换还不够丝滑) is ONE reversible movement, u 0…1 in .46 s: the
   *  right paw lets go, swings out around the phone's edge and comes in behind it, while the phone settles into the other paw. It changes
   *  from in front of the phone to behind it (`back`) only where it is clear of it; that used to happen at once, with half the paw gone */
  // w: the paw that works the screen (1 = screen-right, her left one), the other one holds the phone: a setting (user). `want` takes over
  // while both paws hold it, so a change on the way first goes back to that
  function phoneStep(dt){if(PHONE.u<=0&&PHONE.w!==PHONE.want){PHONE.w=PHONE.want;PHONE.back=false;hand[0].g=hand[1].g=null}const work=phoneOn()&&PHONE.up>=1&&PHONE.w===PHONE.want;if(PHONE.hx!=null){PHONE.gone=0;if(PHONE.u<=0){PHONE.fx=PHONE.hx;PHONE.fy=PHONE.hy}}else PHONE.gone+=dt;
   {const q=1-Math.exp(-30*dt);if(PHONE.hx!=null){PHONE.fx+=(PHONE.hx-PHONE.fx)*q;PHONE.fy+=(PHONE.hy-PHONE.fy)*q}
    const go=work&&(PHONE.hx!=null||PHONE.u>0&&PHONE.gone<.22);/* (the mouse just slipped off: wait a moment) */PHONE.u=cl(PHONE.u+(go?dt/.46:-dt/(phoneOn()?.46:.22)),0,1);PHONE.free=PHONE.u*PHONE.u*(3-2*PHONE.u);
    const wh=hand[PHONE.w],side=((wh.x-PHONE.cx)*Math.cos(PHONE.rot)+(wh.y-PHONE.cy)*Math.sin(PHONE.rot))*(PHONE.w?1:-1);if(PHONE.back!==PHONE.u>.5&&(side>(PHONE.pad?PAD.w+22:90)||PHONE.u<=0||PHONE.u>=1))PHONE.back=PHONE.u>.5}
   const on=phoneOn(),q=1-Math.exp(-14*dt),ax=on?PHONE.dx:0,ay=on?PHONE.dy:0,ox0=PHONE.lx;
   PHONE.lx+=(ax-PHONE.lx)*q;PHONE.ly+=(ay-PHONE.ly)*q;if(dt>0)PHONE.vx+=((on?(PHONE.lx-ox0)/dt:0)-PHONE.vx)*(1-Math.exp(-18*dt));
   PHONE.x=Math.tanh(PHONE.lx/240);PHONE.y=Math.tanh(PHONE.ly/170);
   {const t=cl(PHONE.x*.2+cl(PHONE.vx*.00035,-.2,.2),-.34,.34),n=Math.max(1,Math.ceil(dt*240)),h=dt/n;for(let i=0;i<n;i++){PHONE.rv+=((t-PHONE.r)*130-PHONE.rv*13)*h;PHONE.r+=PHONE.rv*h}}
   if(on){PHONE.up=Math.min(1,PHONE.up+dt/.17);if(PHONE.up>.75)PHONE.open=Math.min(1,PHONE.open+dt/.22)}
   else{PHONE.open=Math.max(0,PHONE.open-dt/.14);if(PHONE.open<.3)PHONE.up=Math.max(0,PHONE.up-dt/.15)}}
  // the tablet from behind, in the phone's pale lilac glass: a polished frame, one small camera in the corner, the light of its screen around the edges
  function drawSlab(g,line){const w=PAD.w,h=PAD.h;g.shadowColor=`rgba(190,174,255,${(.34*PHONE.open).toFixed(2)})`;g.shadowBlur=14*(ONE?ALL.k:L.phone.k);
   const q=g.createLinearGradient(-w,0,w,0);for(const[t,c]of[[0,'#fbf9ff'],[.1,'#c6bde4'],[.3,'#f0ebfd'],[.75,'#d2c9ee'],[.92,'#fbf9ff'],[1,'#b9afdb']])q.addColorStop(t,c);g.fillStyle=q;rr(g,-w,-h,2*w,2*h,21);g.fill();g.shadowBlur=0;
   const b=g.createLinearGradient(-w,-h,w,h);b.addColorStop(0,'#f6f2ff');b.addColorStop(.55,'#e8e1fb');b.addColorStop(1,'#d8cef3');g.fillStyle=b;rr(g,-w+5.5,-h+5.5,2*w-11,2*h-11,16);g.fill();
   g.save();rr(g,-w+5.5,-h+5.5,2*w-11,2*h-11,16);g.clip();g.fillStyle='rgba(255,255,255,.42)';g.beginPath();g.moveTo(-w*.55,-h);g.lineTo(-w*.2,-h);g.lineTo(-w*.62,h);g.lineTo(-w*.97,h);g.closePath();g.fill();g.restore();
   rr(g,-w,-h,2*w,2*h,21);g.lineWidth=4.4;g.strokeStyle=line;g.stroke();
   g.beginPath();g.arc(w-26,-h+26,11.5,0,7);g.fillStyle='#efeafc';g.fill();g.lineWidth=2.2;g.strokeStyle='#8f84b8';g.stroke();g.beginPath();g.arc(w-26,-h+26,7.6,0,7);g.fillStyle='#211d35';g.fill();g.fillStyle='rgba(255,255,255,.85)';g.beginPath();g.arc(w-28.5,-h+23.5,2.2,0,7);g.fill()}
  function drawPhone(){if(PHONE.up<.02)return;const g=L.phone.begin(),[p0,p1]=hand,u=PHONE.up,k=.35+.65*(1-(1-u)**3),PW=136,HH=95,o=PHONE.open,f=o*o*(3-2*o),c=-Math.cos(Math.PI*f),
    snap=o>=1?Math.exp(-(T-PHONE.t-.35)*9)*Math.sin((T-PHONE.t-.35)*30)*.05:0,line='#5a4c8c';
   g.save();g.globalAlpha=cl(u*4,0,1);{const F=PHONE.free,wk=hand[PHONE.w],ho=hand[1-PHONE.w],D=PHONE.w?1:-1,push=Math.max(0,1-(T-(wk.pt||-9))/.16)*F,r2=PHONE.r-(.07+push*.03)*D,c2=Math.cos(r2),s2=Math.sin(r2),gr=PHONE.u>0&&phoneOut(),px=gr?PHONE.gx:wk.x,py=gr?PHONE.gy:wk.y;  // held in one paw it hangs on that paw alone; a tap pushes it a little
    const GW=PHONE.pad?PAD.w-3:67,GY=PHONE.pad?8:38,X=mix((ho.x+px)/2,ho.x+GW*D*c2,F),Y=mix((ho.y+py)/2,ho.y+GW*D*s2+push*3,F),R=mix(cl(Math.atan2((py-ho.y)*D,(px-ho.x)*D),-.45,.45),r2,F);g.translate(X,Y);g.rotate(snap+R);PHONE.rot=R;PHONE.cx=X+Math.sin(R)*GY;PHONE.cy=Y-Math.cos(R)*GY}  /* cx, cy: the hinge, the middle of the screen */{const z=k*(1+Math.max(0,1-(T-(hand[PHONE.w].pt||-9))/.16)*PHONE.free*.045);g.scale(z,z)}g.translate(0,PHONE.pad?-8:-38);if(PHONE.pad)drawSlab(g,line);else{
   // We see its back: the screen faces her (user: 不应该面向我们，我们相当于是从背面在看). Closed, the upper half is folded away behind the lower
   // one; it comes up from behind over the hinge and shows its outside too
   // After the iPhone Duo, but in lilac (user: 不要小星星，按照 iPhone Duo 去设计; looked up on apple.com), held upright so its crease is level,
   // like the big one. Outside: the upper half is the glass back with the camera plateau (a pill along one edge, two big lenses and the
   // flash), the lower half plain glass; a matt titanium hinge cover between them, a polished frame
   const half=up=>{// one half, from the hinge (y 0) down (up: mirrored above it); its hinge side is square
     g.save();if(up)g.scale(1,-1);const P=(d,R)=>{const a=PW/2-d,b=HH-d;g.beginPath();g.moveTo(-a,0);g.lineTo(a,0);g.lineTo(a,b-R);g.arcTo(a,b,a-R,b,R);g.lineTo(-a+R,b);g.arcTo(-a,b,-a,b-R,R);g.closePath()};
     P(0,22);const q=g.createLinearGradient(-PW/2,0,PW/2,0);for(const[t,c]of[[0,'#fbf9ff'],[.12,'#c6bde4'],[.3,'#f0ebfd'],[.72,'#d2c9ee'],[.9,'#fbf9ff'],[1,'#b9afdb']])q.addColorStop(t,c);g.fillStyle=q;g.fill();g.shadowBlur=0;
     // both halves the same lilac glass, like the big phone (user: 就搞成紫色的吧, then 太紫了: a pale lavender) (the real one has its dark outer display below: one black, one white looked bad, user)
     {P(5.5,17);const b=up?g.createLinearGradient(-PW/2,HH,PW/2,0):g.createLinearGradient(-PW/2,0,PW/2,HH);b.addColorStop(0,up?'#f6f2ff':'#ebe5fb');b.addColorStop(.6,up?'#ebe5fb':'#e3dbf8');b.addColorStop(1,up?'#e2daf8':'#d8cef3');g.fillStyle=b;g.fill()}
     if(!up){g.save();P(5.5,17);g.clip();g.fillStyle='rgba(255,255,255,.4)';g.beginPath();g.moveTo(-PW*.5,0);g.lineTo(-PW*.2,0);g.lineTo(-PW*.44,HH);g.lineTo(-PW*.74,HH);g.closePath();g.fill();g.restore()}
     P(0,22);g.lineWidth=4.4;g.strokeStyle=line;g.stroke();g.restore()};
   // the light of the screen on the other side: a glow around the edges once it is open
   const glow=()=>{if(o>.5){g.shadowColor=`rgba(190,174,255,${(.3*(o-.5)*2).toFixed(2)})`;g.shadowBlur=14*(ONE?ALL.k:L.phone.k)/* (faint: a strong one tinted her white sleeves wherever the phone went, user) */}};
   glow();half(false);g.shadowBlur=0;
   if(c>.02){g.save();g.scale(1,c);glow();half(true);g.shadowBlur=0;  /* (or the camera would glow onto the white back) */
    const X=PW/2-52;rr(g,X,-HH+11,41,HH-22,20);g.fillStyle='#ddd5f5';g.fill();g.lineWidth=2.6;g.strokeStyle='#a399cb';g.stroke();
    for(const y of[-HH+31,-HH+63]){g.beginPath();g.arc(X+20.5,y,15.2,0,7);g.fillStyle='#efeafc';g.fill();g.lineWidth=2.2;g.strokeStyle='#8f84b8';g.stroke();g.beginPath();g.arc(X+20.5,y,11.6,0,7);g.fillStyle='#211d35';g.fill();g.beginPath();g.arc(X+20.5,y,5.4,0,7);g.fillStyle='#4a4380';g.fill();g.fillStyle='rgba(255,255,255,.85)';g.beginPath();g.arc(X+16.5,y-4.5,2.6,0,7);g.fill()}
    g.fillStyle='#fff3d2';g.strokeStyle='#b9a98a';g.lineWidth=1.6;g.beginPath();g.arc(X+20.5,-15.5,3.4,0,7);g.fill();g.stroke();g.restore()}
   const A=g.globalAlpha;{const b=g.createLinearGradient(0,-6,0,6);b.addColorStop(0,'#b3a8dc');b.addColorStop(.5,'#d0c7ee');b.addColorStop(1,'#a398cf');g.fillStyle=b;rr(g,-PW/2-1.5,-6,PW+3,12,3);g.fill();g.lineWidth=2.6;g.strokeStyle=line;g.stroke()}
   // a little snap when it is open
   const q=T-PHONE.t-.33;if(o>.9&&q>0&&q<.35){g.strokeStyle='#fff6d0';g.lineWidth=6;g.globalAlpha=A*(1-q/.35);for(const a of[-2.3,-1.57,-.84]){const r=HH+14+q*60;g.beginPath();g.moveTo(Math.cos(a)*r*.8,Math.sin(a)*r);g.lineTo(Math.cos(a)*(r+18)*.8,Math.sin(a)*(r+18));g.stroke()}}
   }g.restore();
   // her sleeves come down behind the phone; the paws (same balls as gptArms) lie over its edges
   for(const h of hand){const wk=h===hand[PHONE.w];if(wk&&PHONE.back)continue;const m=h===p0?1:-1,grip=wk?cl(1-PHONE.free*3.2,0,1):1;if(wk&&PHONE.pad&&PHONE.free>.02){const A=g.globalAlpha;g.globalAlpha=A*cl(PHONE.free*6,0,1);drawPen(g,h.x,h.y,PHONE.w?1:-1);g.globalAlpha=A}g.save();g.translate(h.x,h.y);g.fillStyle='#fde9e0';g.strokeStyle='#4a3a48';g.lineWidth=3.4;g.beginPath();g.ellipse(0,0,25.5,25.5,0,0,7);g.fill();g.stroke();g.fillStyle='rgba(255,255,255,.72)';g.beginPath();g.arc(-6.5,-6.5,6.5,0,7);g.fill();/* exactly gptArm's paw under it, or its outline doubles and jumps when the paw goes behind the phone (user) */g.lineWidth=2.6;g.strokeStyle='rgba(120,88,96,.6)';g.lineCap='round';g.globalAlpha*=grip;for(const y of[-5,6]){g.beginPath();g.moveTo(m*13,y);g.lineTo(m*20,y);g.stroke()}g.restore()}
   L.phone.end()}
  let HAUL=null;  // {dip, hands, speed}: she ducks by dip and holds on to something at hands (world)
  /** the reach at which the resting paw's arm is as long as the mouse arm, whose length changes with your cursor's height (user: 手去摸鼠标的时候还是伸到差不多一样长吧) */
  function reachLike(m){if(!GM||W.char!=='gpt')return .34;const p=GM.transformPoint(new DOMPoint(...GSH[m])),L=Math.hypot(hand[m].x-p.x,hand[m].y-p.y)/GK,dx=GHAND[1][0]-GSH[1][0],dy=GHAND[1][1]-GSH[1][1],l=Math.hypot(dx,dy),vx=dx/l*34+22,vy=dy/l*34+15;
   let a=0,b=1;for(let i=0;i<9;i++){const q=(a+b)/2;Math.hypot(dx+vx*q,dy+vy*q)<L?a=q:b=q}return a}
  // two idle poses (user: 两个闲置的待机): 0 both arms equally short, 1 the mouse-side arm short and the other one long, its paw resting by the board.
  // She keeps the one she is in for as long as nothing happens; only when you start typing or move the mouse is it decided (half the time) whether
  // she comes back to the other one, so the change hides in what her paws do anyway (user: 闲置的时候一个手突然伸长进行切换就非常奇怪)
  const IDP={ph:0,k:0,x:0,was:false,at:-99,fix:null};
  function idleStep(dt){const busy=gMouseBusy()||T-lastKey<1.2;if(busy&&!IDP.was&&T-IDP.at>6){IDP.at=T;if(Math.random()<.5)IDP.k^=1}IDP.was=busy;
   const t=IDP.fix==null?IDP.k:IDP.fix;IDP.x+=(t-IDP.x)*(1-Math.exp(-PSP*dt));if(Math.abs(t-IDP.x)<.002)IDP.x=t}
  const PSP=30;  // 1/s: every paw move at her desk, out and back alike — there in ~.1 s like KuroCat's 大肥鱼 (26), no slow stretching (user: 不要这种柔和的拉伸，而是比较瞬时的)
  let OREACH=0;  // 0…1: how far both paws reach out while you type and use the mouse at once
  function drawArms(dt,only){const g=only?null:L.arms.begin(),br=Math.sin(T*1.9)*2;REACH=0;
   if(W.char==='gpt')idleStep(dt);const both=gBoth();{const on=handsOff()?0:both?1:gMouseBusy()?reachLike(MH):T-lastKey<.4?.34:0;OREACH=on}/* (no easing of its own: the paw's own speed is all, as on 大肥鱼) */  // (.34: while one paw works the other one comes along a little, or it looks stiff, user)
   hand.forEach((h,s)=>{const m=s?-1:1,X=x=>s?831-x:x,held=[...h.held].pop(),k=held||h.k,busy=!handsOff()&&!!k&&!(both&&s===MH)&&!(W.char==='gpt'&&s===MH&&gMouseBusy())&&(!!held||T-h.t<(both?.7:.38));let tx=X(314),ty=806+LOW-18+br,sp=9,own=false;if(desk){tx=X(318);ty=916+br}  // own: this paw rests on her own body (chest, idle, cheering), not on a key / the mouse / the screen edge
    const rest=desk&&!NODESK&&mode!=='cover'&&mode!=='sleep',btn=T-MB.l<.25?-1:T-MB.r<.25?1:0;
    const gi=W.char==='gpt',onMouse=rest&&s===MH&&(!gi||gMouseBusy());
    if(busy&&desk){const bx=CX+(W.char==='gpt'?GSW.x:0),dk=k.x-bx;if(Math.abs(dk)>140)REACH=Math.sign(dk)*Math.min(1,(Math.abs(dk)-140)/120);tx=cl(k.x,bx-235,bx+235);ty=(W.char==='gpt'?Math.min(k.y,KTY):930+(Math.min(k.y,1034)-950)*.42)+(k.held?3:0);sp=gi?PSP:26}
    else if(onMouse){if(gi){const up=KFACE==='user',pr=btn?Math.max(0,1-(T-(btn<0?MB.l:MB.r))/.12):0;tx=MXc+MO.x+btn*(up?20:-20);ty=MYc+MO.y+(up?-(btn?30:24):(btn?32:26))+pr*4;sp=btn?34:PSP}  /* G娘: the paw rests on the buttons between L and R (top of the mouse facing you, bottom facing her), a click moves it onto that button and presses it down (user) */else{tx=MXc+MO.x+btn*14;ty=MYc-28+MO.y+(btn?5:0);sp=btn?26:16}}
    else if(rest&&gi){if(GM){let ax=GHAND[s][0],ay=GHAND[s][1];if(s){const dx=ax-GSH[1][0],dy=ay-GSH[1][1],l=Math.hypot(dx,dy);const e=34*(gMouseBusy()?OREACH:Math.max(OREACH,IDP.x));ax+=dx/l*e;ay+=dy/l*e}  /* idle both arms are about equally long; only the paw in use reaches out — both only while you type and use the mouse at once (user: 用哪边就伸长哪边，只有两边都用的时候才两边都伸长) */
     // while the other paw is busy (mouse, keys, a tail tap) this one reaches out a little too, as on 大肥鱼, and draws back after (user)
     {const r=s?OREACH:Math.min(1,OREACH*1.5);ax+=(s?22:-17)*r;ay+=(s?15:17)*r;
      // and it answers what the other one does: a small nod with each key or click, a little sway with the mouse (user: 稍微有一定的反应)
      if(!handsOff()){const n=t=>{const a=(T-t)/.26;return a>=0&&a<1?Math.sin(a*Math.PI)*(1-a*.4):0},o=hand[1-s];ay+=5*Math.max(n(o.t),s!==MH?n(Math.max(MB.l,MB.r)):0,n(TAP.t)*.7);if(s!==MH&&gMouseBusy()){ax+=MO.x*.28;ay+=MO.y*.3}}}
     const p=GM.transformPoint(new DOMPoint(ax,ay));tx=p.x;ty=p.y;own=true}else{tx=s?CX+150:CX-92;ty=s?KYd-140:KYd-150}ty+=br*.5;sp=PSP}
    else if(rest){tx=cl(s?CX+82:CX-82,KC-180,KC+180);ty=934+br*.5;sp=14}
    if(HO&&HO[s]&&!handsOff()){tx=HO[s][0];ty=HO[s][1];sp=HS;own=false}
    // lifted off her desk (dragged): paws tucked in close in front of her chest, short arms, a small nervous wobble (user)
    if(gi&&NODESK&&GM){const w=Math.sin(T*6+s*2)*2;
     if(EDGE){// at the screen edge: both paws hold the edge line, one above and one below her head (user); chosen on screen, then turned back into her own frame
      const c=Math.cos(EA.x),sn=Math.sin(EA.x),hp=GM.transformPoint(new DOMPoint(270,225)),hx=hp.x-EPV[0],hy=hp.y-EPV[1],hcy=sn*hx+c*hy+EPV[1],ex=(EDGE==='left'?EDGEX.left+20:EDGEX.right-20)-ELS.x*(EDGE==='left'?1:-1),
       up=EDGE==='left'?s===0:s===1,sh=GM.transformPoint(new DOMPoint(GSH[s][0],GSH[s][1])),shy=sn*(sh.x-EPV[0])+c*(sh.y-EPV[1])+EPV[1],
       sy=hcy+(up?-EUP:EUP)+w*.6,X=ex-EPV[0],Y=sy-EPV[1];/* slanting from the real shoulders */tx=c*X+sn*Y+EPV[0];ty=-sn*X+c*Y+EPV[1];sp=14;
      // the paws go from her chest to the edge as she turns into the pose, not in one jump across her face
      {const t=cl(Math.abs(EA.x)/1.1,0,1),u=t*t*(3-2*t),p=GM.transformPoint(new DOMPoint(GSH[s][0]+(s?-6:6),GSH[s][1]+46));tx=mix(p.x,tx,u);ty=mix(p.y,ty,u)}
      GSHO[s]=null}
     else{GSHO[s]=null;const p=GM.transformPoint(new DOMPoint(GSH[s][0]+(s?-6:6),GSH[s][1]+46+w*.5));tx=p.x;ty=p.y;sp=18;own=true}}
    if(gi&&offering()&&GM){const[ox0,oy0,d]=ofAt();tx=ox0+(s?d:-d);ty=oy0;sp=22;own=true}
    else if(gi&&smashing()&&GM){const q=smUp(),[dx0,dy0]=smAt(s),p=GM.transformPoint(new DOMPoint(GSH[s][0]+(s?44:-44),GSH[s][1]-44));tx=mix(dx0,p.x,q);ty=mix(dy0,p.y,q);sp=90;own=false}
    else if(gi&&hum()&&s===1&&GM&&!busy&&!phoneOut()){ty+=9-15*humTap();sp=26}
    else if(gi&&huff()&&GM&&!busy&&!phoneOut()){const bob=Math.sin(T*15)*4.5*(s?-1:1)*(T-HUF<1.35||T-HUF>2.15?1:.25),p=GM.transformPoint(new DOMPoint(GSH[s][0]+(s?3:-3),GSH[s][1]+47+bob));tx=p.x;ty=p.y;sp=24;own=true}
    else if(gi&&gHappy()&&GM&&!busy){const cheer=Math.sin(T*16)*5*(s?-1:1),p=GM.transformPoint(new DOMPoint(GSH[s][0]+(s?20:-20),GSH[s][1]+30+cheer));tx=p.x;ty=p.y;sp=24;own=true}
    if(gi&&HAUL&&HAUL.hands){tx=HAUL.hands[s][0];ty=HAUL.hands[s][1];sp=HAUL.speed;own=false}  // lifting something heavy: paws on it, she bends down for it as a whole (no long arms)
    if(gi&&GM&&phoneOut()){const tap=Math.max(0,1-(T-(h.pt||-9))/.14),a=(s?1:-1)*((PHONE.pad?PAD.w/1.3-2:51.5)-tap*7),c=Math.cos(PHONE.r),sn=Math.sin(PHONE.r),p=GM.transformPoint(new DOMPoint(270+PHONE.x*24+a*c,(PHONE.pad?459+PAD.low:459)+(phoneOn()?0:16)+PHONE.y*(PHONE.y<0?42:24)+br*.4-tap*3+a*sn));tx=p.x;ty=p.y;sp=tap?30:24;own=true;
     {const F=PHONE.free,D=PHONE.w?1:-1;
      if(s!==PHONE.w){if(F>0){const q=GM.transformPoint(new DOMPoint(270-86*D+PHONE.x*24,(PHONE.pad?464+PAD.low:464)+PHONE.y*(PHONE.y<0?42:24)+br*.4));tx=mix(tx,q.x,F);ty=mix(ty,q.y,F)}}  // holds it, a bit to the side
      else{
       // g: where this paw holds the phone, kept while it is away (the phone's place hangs on it)
       if(PHONE.u<=0){PHONE.gx=h.x;PHONE.gy=h.y}
       if(h.b){const p=GM.transformPoint(h.g||h.b);PHONE.gx=p.x;PHONE.gy=p.y}{const q=1-Math.exp(-24*dt);PHONE.gx+=(tx-PHONE.gx)*q;PHONE.gy+=(ty-PHONE.gy)*q}h.g=GM.inverse().transformPoint(new DOMPoint(PHONE.gx,PHONE.gy));
       if(PHONE.u>0){const[fx,fy,ux,uy]=phoneTip(),c=Math.cos(PHONE.rot),n=Math.sin(PHONE.rot),oq=PHONE.pad?PAD.w+36:106,fo=PHONE.pad?PAD.out:57-tap*12,ox=PHONE.cx+c*oq*D-n*26,oy=PHONE.cy+n*oq*D+c*26,Fx=fx+ux*fo,Fy=fy+uy*fo,  /* far enough out that the paw shows half beside the phone */
         Cx=2*ox-(PHONE.gx+Fx)/2,Cy=2*oy-(PHONE.gy+Fy)/2,a=(1-F)*(1-F),b=2*F*(1-F),d=F*F;  // a curve from the grip to the screen, half way clear of the edge
        tx=a*PHONE.gx+b*Cx+d*Fx;ty=a*PHONE.gy+b*Cy+d*Fy;sp=tap?40:60-30*cl((PHONE.u-.8)*5,0,1)}
       else h.g=null}}}  // holding her phone from both sides
    const cv=cl(S.cover.x,0,1);if(gi){if(covering()&&GM){const q=T-PKEY<.26?Math.sin((T-PKEY)/.26*Math.PI)*3:0,p=GM.transformPoint(new DOMPoint((s?330:217)+(s?-q:q),286-q));tx=p.x;ty=p.y;sp=24;own=true}}else if(cv>.01){tx=mix(tx,X(319)+S.yaw.x*16,cv);ty=mix(ty,505+drop()+S.pit.x*9,cv)}
    // a paw resting on her body is carried along with it first (h.b: its spot in her own frame) and only eases inside that frame; chasing the
    // moving body from behind swung the short tucked arms 40…150°, up to 23° per frame, while she was shaken (user: 手臂抽搐)
    if(own&&h.b){const p=GM.transformPoint(h.b);h.x=p.x;h.y=p.y}
    // a new resting place on her body (tucked ↔ idle): start gently, full speed after .2 s
    {const kd=!own?0:NODESK?1:2;if(kd!==h.kd){if(kd===1||h.kd===1)h.kt=T;h.kd=kd}/* (only when her desk goes or comes back; from a key or the mouse the paw returns at once) */if(own)sp*=Math.min(1,.12+(T-(h.kt??-9))/.2)}
    const q=1-Math.exp(-sp*dt);h.x+=(tx-h.x)*q;h.y+=(ty-h.y)*q;h.cv=cv;
    // the body goes first: while it is still on its way the arm is no longer than it will be once the body is there (user: 手臂会被拉的特别长而不是先身体动过去)
    if(gi&&GM&&rest&&!own&&!HAUL&&(onMouse||busy)&&S.seat.x>.95){const p=GM.transformPoint(new DOMPoint(GSH[s][0],GSH[s][1])),fx=p.x+GSW.t-GSW.x-(GTL.t-GTL.x)*(p.y-965),fy=p.y+GDV.t-GDV.x,Lm=Math.min(busy?(ARMX+6)*1.3:999,Math.max(130,Math.hypot(tx-fx,ty-fy)+12)),dx=h.x-p.x,dy=h.y-p.y,d=Math.hypot(dx,dy);
     if(d>Lm){h.x=p.x+dx/d*Lm;h.y=p.y+dy/d*Lm}}if(gi&&GM)h.b=GM.inverse().transformPoint(new DOMPoint(h.x,h.y));if(!only)arm(g,h,s)});if(!only)L.arms.end()}
  function arm(g,h,s){const m=s?-1:1,V=h.cv||0,sx=CX-mix(54,72,V)*m+226*S.lx.x/430,sy=634+V*92+drop()+S.bounce.x*3+226*(.06*S.lz.x)+226*S.ly.x/430*.5,dx=h.x-sx,dy=h.y-sy,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d,ex=h.x-ux*14,ey=h.y-uy*14+(h.cv||0)*26,
   bow=cl(18-(d-160)*.08,5,18)*m,SB=cl(1-S.seat.x,0,1)*.6,qx=mix(mix(sx+(ex-sx)*.33-4*m,sx-30*m,SB),sx-20*m,V),qy=mix(mix(sy+(ey-sy)*.33,sy+10,SB),sy-34,V),cx=mix(mix(sx+(ex-sx)*.7-4*m,mix(sx,ex,.66)-bow,SB),ex-8*m,V),cy=mix(mix(sy+(ey-sy)*.7,mix(sy,ey,.6),SB),ey+46,V),A=[],B=[];let cxd,cyd;
   for(let i=0;i<=16;i++){const t=i/16,r=1-t,a=r*r*r,e=3*t*r*r,b=3*t*t*r,c=t*t*t,x=a*sx+e*qx+b*cx+c*ex,y=a*sy+e*qy+b*cy+c*ey;let vx=3*r*r*(qx-sx)+6*r*t*(cx-qx)+3*t*t*(ex-cx),vy=3*r*r*(qy-sy)+6*r*t*(cy-qy)+3*t*t*(ey-cy);const l=Math.hypot(vx,vy)||1;vx/=l;vy/=l;cxd=vx;cyd=vy;const wb=17+8*Math.sin(Math.min(1,t*1.5)*1.57)-(t>.8?(t-.8)*16:0),w=mix(mix(23-t*2,wb,SB),wb+(1-t)*7,V);A.push([x-vy*w,y+vx*w]);B.push([x+vy*w,y-vx*w])}
   const top=W.top,base=top==='vest'?'#f4f1f1':colOf('top'),sh=tone(base,top==='gown'?-.08:-.2),dk=tone(base,top==='vest'?-.28:-.36),big=1+(h.cv||0)*1.25;
   if((h.cv||0)>.05){g.strokeStyle=INK;g.lineWidth=6.5;g.fillStyle=SK;g.beginPath();g.ellipse(h.x,h.y,mix(18,21,h.cv||0)*big*(1+.14*(h.sq||0)),mix(17.5,19,h.cv||0)*big*(1-.1*(h.sq||0)),Math.atan2(cyd,cxd)+1.57*(h.cv||0),0,7);g.fill();g.stroke()}
   const gr=g.createLinearGradient(sx,sy,h.x,h.y);gr.addColorStop(0,tone(base,-.04));gr.addColorStop(.5,base);gr.addColorStop(1,tone(base,-.1));g.fillStyle=gr;
   const path=()=>{g.beginPath();g.moveTo(...A[0]);for(const p of A)g.lineTo(...p);const a=A[16],b=B[16];g.quadraticCurveTo((a[0]+b[0])/2+cxd*9,(a[1]+b[1])/2+cyd*9,b[0],b[1]);for(let i=16;i>=0;i--)g.lineTo(...B[i]);if(h.cv>.35)g.bezierCurveTo(B[0][0]-cl(cx-sx,-4,4),B[0][1]+26,A[0][0],A[0][1]+26,...A[0])};
   path();g.fill();g.save();g.clip();const at=(i,u)=>[mix(A[i][0],B[i][0],u),mix(A[i][1],B[i][1],u)],inn=s?.82:.18;
   g.globalAlpha=.5;g.fillStyle=sh;g.beginPath();g.moveTo(...at(0,s?1:0));const e0=s?1:0;for(let i=0;i<=16;i++)g.lineTo(...at(i,e0));for(let i=16;i>=0;i--)g.lineTo(...at(i,mix(e0,.5,.55)));g.fill();g.globalAlpha=1;
   if(!(h.cv>.35)){fold(g,[at(8,s?.98:.02),at(9,s?.74:.26),at(9,.48)],dk);fold(g,[at(11,s?.9:.1),at(11,.5)],dk)}
   if(top==='sweater')for(let i=2;i<13;i+=2)line(g,[at(i,.5),at(i+1,.38),at(i+2,.5)],2.6,sh);
   const r0=V>.05?14:12;g.fillStyle=top==='vest'?'#ffffff':tone(base,.2);g.beginPath();g.moveTo(...at(r0,-.1));g.quadraticCurveTo(at(r0,.5)[0]+cxd*8,at(r0,.5)[1]+cyd*8,...at(r0,1.1));g.lineTo(at(16,1.2)[0]+cxd*20,at(16,1.2)[1]+cyd*20);g.lineTo(at(16,-.2)[0]+cxd*20,at(16,-.2)[1]+cyd*20);g.fill();
   line(g,[at(r0,0),[at(r0,.5)[0]+cxd*4,at(r0,.5)[1]+cyd*4],at(r0,1)],3,dk);if(top!=='vest')for(const u of[.2,.35,.5,.65,.8])line(g,[[at(r0,u)[0]+cxd*6,at(r0,u)[1]+cyd*6],[at(16,u)[0]+cxd*5,at(16,u)[1]+cyd*5]],2.2,sh);
   if(SHADE){const L0=A[0][0]<B[0][0]?0:1,strip=(u0,u1,col)=>{g.fillStyle=col;g.beginPath();g.moveTo(...at(0,u0));for(let i=0;i<=16;i++)g.lineTo(...at(i,u0));for(let i=16;i>=0;i--)g.lineTo(...at(i,u1));g.fill()};strip(L0,mix(L0,.5,.45),'rgba(255,255,255,.11)');strip(1-L0,mix(1-L0,.5,.55),top==='gown'?'rgba(96,84,160,.12)':'rgba(6,4,20,.26)')}
   g.restore();path();g.lineWidth=6.5;g.strokeStyle=INK;g.stroke();
   if((h.cv||0)<=.05){const r=22,q=h.sq||0,hx=h.x+cxd*4,hy=h.y+cyd*4;g.save();g.translate(hx,hy);g.rotate(Math.atan2(cyd,cxd));g.beginPath();g.ellipse(0,0,r*(1-.08*q),r*(1+.12*q),0,0,7);g.fillStyle=SK;g.fill();g.lineWidth=6;g.strokeStyle=INK;g.stroke();
    g.globalAlpha=.55;g.fillStyle='#fff';g.beginPath();g.ellipse(-6,-7,7,5,-.5,0,7);g.fill();g.globalAlpha=.18;g.fillStyle='#b77';g.beginPath();g.ellipse(6,6,11,8,.3,0,7);g.fill();g.restore()}}
  // ---------- wardrobe: every garment is data + a draw function on one shared body ----------
  // LOW = how far the standing body sits down towards the feet (shorter legs), SEAT = same when seated
  const SEAT=156,LOW=58,drop=()=>mix(LOW,SEAT,S.seat.x),CX=415.5,hex=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),tone=(c,k)=>'rgb('+hex(c).map(v=>Math.round(k<0?v*(1+k):v+(255-v)*k)).join()+')';
  const SK='#fdeee6',SKD='#ecbdb6';
  const WEAR={top:{hoodie:{n:'连帽卫衣',c:'#3c4058',a:'#d9ec8c',len:0},sweater:{n:'麻花毛衣',c:'#efe6d6',a:'#c98f6b',len:-16},vest:{n:'衬衫马甲',c:'#6d7fa6',a:'#c8545c',len:-22},gown:{n:'白龙长裙',c:'#f6f5fb',a:'#b6acdf',len:4}},
   bottom:{shorts:{n:'短裤',c:'#565b70'},jogger:{n:'长裤',c:'#6f7688'},skirt:{n:'百褶裙',c:'#7a3f4d'},longskirt:{n:'及踝长裙',c:'#f6f5fb'}},
   hat:{none:{n:'不戴'},beanie:{n:'毛线帽',c:'#d8664f'},beret:{n:'贝雷帽',c:'#7a3f4d'},cap:{n:'棒球帽',c:'#4f6f9b'}}};
  const PAL=['#3c4058','#efe6d6','#d8664f','#7a3f4d','#6d7fa6','#6f8f72','#e3b04b','#e6a9b4'];
  // contact lenses: [iris top, iris middle, iris bottom, pupil, rim]; `r` = a different lens for the other eye
  const EYES={green:{n:'青柠绿',i:['#86bf72','#c2dd80','#f6f3a8','#2c6a4c','#657842']},amber:{n:'琥珀',i:['#c9813c','#eeb550','#fdeaa6','#7a3f1e','#8f6230']},blue:{n:'冰蓝',i:['#5f93cf','#93c8ea','#dcf5f8','#28507f','#4b6f97']},violet:{n:'紫藤',i:['#8169bd','#b39be0','#ecdcf8','#46306f','#66528f']},
   pink:{n:'樱粉',i:['#d06a8d','#f0a0b4','#fde0dc','#84304f','#a0566f']},red:{n:'绯红',i:['#a8323f','#dd6258','#f9bf9c','#5a1422','#80303a']},brown:{n:'茶棕',i:['#6e4a3e','#a47a60','#e2c3a0','#3b231e','#5e4236']},grey:{n:'雾灰',i:['#6d7788','#a3afbd','#e4ebee','#333a49','#596273']}};
  EYES.odd={n:'异色瞳',i:EYES.amber.i,r:EYES.blue.i};
  let W;
  const colOf=k=>W.col[k+W[k]]||WEAR[k][W[k]].c;
  const K=()=>cl(S.seat.x,0,1),lp=(a,b,t)=>a.map((p,i)=>[mix(p[0],b[i][0],t),mix(p[1],b[i][1],t)]);
  function curve(g,P,first=true){if(first)g.moveTo(...P[0]);else g.lineTo(...P[0]);for(let i=0;i<P.length-1;i++){const a=P[Math.max(0,i-1)],b=P[i],c=P[i+1],d=P[Math.min(P.length-1,i+2)];g.bezierCurveTo(b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,c[0]-(d[0]-b[0])/6,c[1]-(d[1]-b[1])/6,c[0],c[1])}}
  const both=f=>{for(const s of[0,1])f(s)},mir=(g,s)=>{g.save();if(s){g.translate(2*CX,0);g.scale(-1,1)}};
  const line=(g,P,w,c)=>{g.beginPath();curve(g,P);g.lineWidth=w;g.strokeStyle=c;g.stroke()};
  const fold=(g,P,c)=>line(g,P,3.2,c);
  // --- torso silhouette: hangs when standing; shortens, rounds out and rests on the lap when seated
  const SIDE_ST=[[-44,596],[-66,614],[-74,652],[-78,702],[-79,750],[-77,786],[-69,808]],SIDE_SI=[[-44,596],[-66,614],[-75,652],[-79,700],[-84,750],[-90,796],[-84,822]];
  function torsoPath(g,len){const k=K(),P=lp(SIDE_ST,SIDE_SI,k).map(p=>[CX+p[0],p[1]]);const n=P.length;len*=1-k;P[n-1][1]+=len;P[n-2][1]+=len;P[n-3][1]+=len*.5;const R=P.map(p=>[2*CX-p[0],p[1]]).reverse(),by=P[n-1][1],cy=by+mix(9,9,k);
   g.beginPath();curve(g,P);g.bezierCurveTo(CX-50,cy+mix(2,7,k),CX-34,cy+mix(2,-7,k),CX,cy+mix(2,-9,k));g.bezierCurveTo(CX+34,cy+mix(2,-7,k),CX+50,cy+mix(2,7,k),...R[0]);curve(g,R,false);g.closePath();return{P,by,cy}}
  function knot(g,x,y,r,line){g.save();g.translate(x,y);g.fillStyle='#ffffff';g.strokeStyle=line;g.lineWidth=2.2;g.beginPath();g.arc(0,0,r,0,7);g.fill();g.stroke();g.lineWidth=1.8;for(let i=0;i<4;i++){g.rotate(Math.PI/2);g.beginPath();g.arc(r*.35,0,r*.42,-1.9,1.2);g.stroke()}g.restore()}
  // ---- 大肥鱼 (blue whale maid): native/ layers of the MIT-licensed gpt-niang figure pack (public/characters/gpt-niang, see its LICENSE),
  // drawn as a puppet on one layer and driven by the same springs as 小黑 (gaze, blink, faces, sway)
  let GA=null;
  (async()=>{try{const base='/characters/gpt-niang/',m=await fetch(base+'model.json').then(r=>r.json()),n=m.native;
    const load=src=>new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src=base+src});
    const tex={},feat={};await Promise.all(n.parts.map(async q=>{tex[q.tex]=await load('native/tex/'+q.tex+'.png')}));
    await Promise.all(['eyeL_ball','eyeL_iris','eyeL_lash','eyeR_ball','eyeR_iris','eyeR_lash',...Object.keys(n.feat.sprites)].map(async k=>{feat[k]=await load('native/feat/'+k+'.png')}));
    GA={n,tex,feat}}catch(e){}})();
  const NOSTAND=true; // standing is disabled (user, 2026-12-14)
  const gptOn=()=>(W.char==='dafeiyu'&&!!GA)||(W.char==='gpt'&&!!GB);
  // ---- GPT (white dragon girl): head + body cut from CrossPet's art (public/characters/gpt, CC BY-NC-SA 4.0, see LICENSE.md);
  // eyes, arms and the dragon tail are vectors, like KuroCat's 大肥鱼. Art coords = the 569×640 source image.
  let GB=null;
  // the art's other expressions, eyes only (CrossPet frames asking / listening / hum / pat / proud / reading / stretch, aligned
  // onto the idle face, box GFB); mouths and blush stay drawn in code (user). GXC = which of them have closed eyes
  // kept (user, 2026-12-14): 平常 / 开心 / 害羞 / 伸懒腰; ponder / curious / pout / proud / focus / hum were cut too and dropped
  const GXN=['stretch'],GXC={stretch:1},GFB=[150,230];
  // the mouth that goes with each one (drawn, modelled on the art's own little mouths)
  const GXM={stretch:'puff',huff:'puff',happy:'grin',dizzy:'wavy'};
  let GEX=null,GEXT=-9;  // a shown expression (showcase window, head pat) wins until GEXT
  // for now (user) the art expressions show only when asked for in the 表情 / 动作 window; a click on her stays the happy cheer.
  // GXAUTO = true would also pick them by state / mode (faces.ts `art`, the hum / stretch beats, surprise / shy / meh)
  const GXAUTO=false;
  // picked up and dragged: shy, eyes on you (HELD); shaken left and right: dizzy (DIZ) (user)
  let DIZ=false,HELD=false;
  // Dragged she is shy, however long it takes; dizzy (DIZ) only when you shake her left-right-left-right, or the other way round (user; main.ts `shook`). Put down she stays so the
  // longer the longer it was, .3 s for each second, 3 at most. HT0: since when she is held; SHYU: shy until then
  let HT0=-9,SHYU=-9;
  // Dragged fast into the screen's edge, her head first. Two strengths (user: 撞击速度分两个档，第一个档撞一下就是三角眼即可，第二个档非常快才会撞断气): a knock is a flash, stars
  // and 三角眼 for a moment; a hard one (`hard`) is the whole story (user: 头被撞出来小包子然后断气的过程动画): a flash, > <, a bump like a little bun swells on her head (0 – .95 s), then
  // she gives up the ghost: × ×, slumped, the ghost with its halo floats off (– 2.45), slips back in, the bump goes down, she comes to (– 3.1). s: which side was hit
  const KO={t:-9,s:'top',hard:false,gh:0},KOL=3.1,koOn=()=>T-KO.t<(KO.hard?KOL:1.3);
  // SWG: held up, her body swings like a pendulum from the top when you move her (user)
  // EA: the edge pose's turn; ELS: leaning out when hovered at the edge; EDGEX: where the screen edge cuts her (world x, turned)
  const DRG={tx:0,ty:0,px:0,py:0,vx:0,vy:0,t:-9},SQ={x:0,v:0};let GRAB=[415,250],HSC=0;
  // her held silhouette, roughly (wing tips, hair ends, feet, tail, horns): used to keep the swing inside the canvas
  const HOLDPTS=[[60,620],[95,760],[140,930],[360,1062],[480,1062],[700,930],[800,620],[760,760],[800,840],[770,1010],[290,100],[545,100]];
  function swingLim(k=1){const out=[.62,.62];for(const sd of[1,-1]){let lo=0,hi=.62;for(let it=0;it<9;it++){const a=(lo+hi)/2*sd,c=Math.cos(a),sn=Math.sin(a);let ok=true;
    for(const[x,y]of HOLDPTS){const dx=(x-GRAB[0])*k,dy=(y-GRAB[1])*k,X=GRAB[0]+c*dx-sn*dy,Y=GRAB[1]+sn*dx+c*dy;if(X<BX[0]+6||X>BX[2]-6||Y<BX[1]-30||Y>BX[3]+12){ok=false;break}  /* sides strict; a horn / toe tip may brush past the top / bottom */}
    if(ok)lo=(lo+hi)/2;else hi=(lo+hi)/2}out[sd>0?0:1]=Math.max(.12,lo)}return out}
  const SWG={x:0,v:0},EA={x:0,v:0},ELS={x:0,t:0},EDGEX={left:255,right:585};
  // The edge pose without the window having to jump (user: 柔和自然一点): the whole scene slides by EDS so that her edge line lies on the real screen edge, wherever
  // that is in the window, as far as she has turned — turning and gliding over to the edge are one movement. EDT: where it has to go (world)
  let EDS=0,EDT=0;const edk=()=>{const u=cl(Math.abs(EA.x)/1.26,0,1);return u*u*(3-2*u)},edsh=()=>EDS*edk();
  let EAS=8,EUP=132;const GSHO=[null,null],GDL=6,ARMF=[.45,.62]/* (left, right; the right one a little fuller: it lies over the bodice's side) how full the inner side of an arm at rest is: 1 the curve, 0 a straight line (user, red lines: 内侧的黑线稍微收一丁点，不要那么粗的手臂) */,GSK=21,INK0=16,INK1=10;  // GSK: how far from her neck the skin goes  // EUP: both paws hold the edge this far above / below her head's centre, arms slanting from the real shoulders (user's final pick, after trying flat arms from stand-in shoulders)  // GSHO: a stand-in shoulder (art coords) for an arm in the edge pose
    // both paws hold the edge this far below their shoulders: the two arms run parallel and flat, cuffs alike (user)
  function gExpr(){if(koOn())return KO.hard?'ko':'daze';if(DIZ)return'dizzy';if(HELD||T<SHYU)return'shy';if(smashing())return'smash';if(T<GEXT)return GEX;if(gHappy()||JOY.tier===2||JOY.tier===1&&!JOY.open)return'happy';if(!GXAUTO)return null;if(S.fse.x>.5)return'happy';const a=FX&&FX.art;if(a)return a;
   return null}
  // the body: the art's without its own arms, sleeves and the panel beside her mouse (user, marked red in mark.html); made by scripts/bare-body.js
  // Until the pictures are here NOTHING of her is drawn (a vector stand-in, the one from before the art, flashed up for a frame or two at every start or
  // reload; user: 偶尔会卡帧出现这个一闪而过的画面). Each picture gets a few tries; only if the art can't be had at all the stand-in comes (GNO)
  let GNO=false;
  (async()=>{const one=f=>new Promise(res=>{const i=new Image();i.onload=()=>(i.decode?i.decode().catch(()=>{}):Promise.resolve()).then(()=>res(i));i.onerror=()=>res(null);i.src='/characters/gpt/'+f+'?v=40'}),
    ld=async(f,tries=6)=>{for(let n=0;n<tries;n++){const i=await one(f);if(i)return i;await new Promise(r=>setTimeout(r,250*(n+1)))}return null};
   const[head,bare,over,blink,wing,...xs]=await Promise.all([...['gpt_head.png','gpt_body_bare.png','gpt_eyes_over.png','gpt_blink.png','gpt_wing_r.png'].map(f=>ld(f)),...[...GXN,'happy','orig'].map(n=>ld('gpt_x_'+n+'.png',3))]);
   const x={};[...GXN,'happy','orig'].forEach((n,i)=>xs[i]&&(x[n]=xs[i]));const body=bare||await ld('gpt_body.png',2),happy=x.happy?null:await ld('gpt_happy.png',2);
   if(head&&body&&over&&blink)GB={head,body,over,blink,happy,x,wing};else GNO=true})();
  // a click on her (KuroCat 大肥鱼's happy reaction): ^ ^ eyes, a big open smile, blush, paws up at her chest bouncing
  let GBR=0,GORIG=false,GORIGU=0,OBK=-1,GORIGN=40+Math.random()*40;/* GORIGN: the art's own eyes not before then — once every 1–2 minutes (user: 太频繁了，要低频一点; it was 22 % of all blinks, ~ every 17 s) */  // the body's breathing offset this frame (the wing overlay follows it)
  // her right wing again, over the dragon tail: the wing always wins (user: the swaying tail slipped over it)
  function gptWing(){const g=L.gwing.begin();if(GB&&GB.wing&&GM){const st=cl(S.seat.x,0,1);g.save();if(st>.02&&DKV>.02)kdClip(g,st);g.transform(GM.a,GM.b,GM.c,GM.d,GM.e,GM.f);g.translate(0,-GBR*.6);g.drawImage(GB.wing,430,345);g.restore()}L.gwing.end()}
  // the faster you type, the happier she gets (user: 分成3个档位…类似大肥鱼那样). KuroCat's 大肥鱼 numbers (dafeiyuRenderer, MIT): keys per second over the
  // last 2.8 s → heat, which rises faster than it cools, → tier 0 as always, 1 happy (≈ 4.6 keys/s), 2 overjoyed (≈ 6.6); lower thresholds on the
  // way down and a minimum stay, so it never flickers. Only your own keys count, not what she types for the AI
  // Redone from how people really type (user, 2026-12-16: 判定和展示还不够丝滑, 从人日常打键盘的角度去设计): in bursts, with a breath after a sentence and a look at the candidates.
  // One running pace and two things that change slowly: v = keys a second over the last couple of seconds; j = her mood, 0…1, follows the pace and fades gently in a
  // pause; f = for how many seconds you have been typing really fast (from 6.2 keys a second), it runs back as you slow down or rest. The levels are read off them with
  // different limits up and down, one step at a time, each kept for a moment. While nothing is typed a frame costs nothing.
  const JOY={on:true,v:0,j:0,f:0,tier:0,at:-9,tw:-9,nx:-1,sw:-9,open:true,eo:0,sx:0,t0:-9,c0:-9,fast:false,demo:null,dy:0,a:0,k:0,gh:0,ck:0,sl:0,ha:0,hf:5,hp:0,hop:0,wf:1.4,wa:.12};
  const JSEC=[7,11,15];  // seconds of fast typing: sweating, a little tired, worn out (user, 2026-12-16)
  const JTAU=2.2;let JCH=null,BY='',LTY=-9;  // LTY: the last key that was typing, not part of a shortcut
   // JCH: the key you really pressed, also when her board doesn't have it
  /** a key of yours: ⇧ ⌘ … don't count, the arrows hardly, and taking things back is no fun */
  function joyKey(c){const s=typeof c==='string'?c:'a';if(s==='⌫'||s==='Del'){JOY.j*=.91;JOY.v+=.1/JTAU;return}if(JOY.v<.35&&!'⇧⌃⌥⌘⇪'.includes(s))JOY.t0=T;JOY.v+=('⇧⌃⌥⌘⇪'.includes(s)?0:'←→↑↓'.includes(s)?.3:1)/JTAU}
  const joyReset=()=>{JOY.v=JOY.j=JOY.f=0;JOY.tier=0;JOY.nx=-1;JOY.demo=null};
  /** the level that fits now, seen from the one she is on */
  function joyWant(){const L=JOY.tier,{j,f}=JOY;if(f>=JSEC[2]||L===5&&f>4.5)return 5;if(f>=JSEC[1]||L>=4&&f>7)return 4;if(f>=JSEC[0]||L>=3&&f>3)return 3;return j>=.8||f>=3.6||L===2&&j>.6?2:j>=.26||L>0&&j>.11?1:0}
  function joyStep(dt){const J=JOY;if(J.demo&&T>J.demo.until)J.demo=null;
   if((J.tier||J.v>.05)&&(!J.on||W.char!=='gpt'||handsOff()||phoneOut()||mode==='cover'||mode==='sleep'))joyReset();
   if(J.demo)J.v=J.j=J.f=0;else if(J.v>.02||J.j>.01||J.f>0){J.v*=Math.exp(-dt/JTAU);const q=cl((J.v-2)/5.4,0,1);J.j+=(q-J.j)*(1-Math.exp(-dt/(q>J.j?1.3:3.2)));
    // worn out she rests, whatever you do
    const on=T-J.t0,p=J.v/(1-Math.exp(-Math.max(.3,on)/JTAU)),was=J.fast;/* the pace without the running average's slow start */J.fast=on>.9&&p>(was?5.8:6.2)&&T-lastKey<.6;if(J.fast&&!was&&on<2&&J.c0!==J.t0){J.f+=on;J.c0=J.t0}/* (counted from the first key, once) */
    J.f=cl(J.f+dt*(J.tier===5?-1.05:J.fast?1:T-lastKey>.6?-3.4:-(.3+1.3*Math.max(0,1-p/6.2))),0,JSEC[2]+.3)}else{J.v=J.j=0;J.fast=false}
   let to=J.demo?J.demo.tier:joyWant();const L=J.tier;
   if(!J.demo&&to!==L){if(to>L)to=to>2&&L<3?3:L+1;else if(L>3)to=L-1;else if(L===3)to=Math.min(to,1);else to=L-1;if(T-J.at<(to>L?1.1:1.5))to=L}
   // the change itself: her mouth draws together, she blinks, and it is another face when the eyes open again
   if(to!==L&&J.nx<0){J.nx=to;J.sw=T;const shut=t=>t===2||t===1&&!J.open;if(!shut(L)){blinkAt=T;BD=.17;B2=false}}
   if(L===1&&!J.demo&&J.nx<0&&T>J.eo){if(J.open){J.open=false;J.eo=T+2.2+Math.random()*1.4}else{J.open=true;J.eo=T+9+Math.random()*7}}
   if(J.nx>=0&&T-J.sw>=.085){const n=J.nx;J.nx=-1;if(n!==L){J.tier=n;J.at=T;if(n===1&&!J.demo){J.open=!J.open;J.eo=T+(J.open?9+Math.random()*7:2.6)}/* two smiles, eyes closed and eyes open, by turns (user); decided on the way in */if(n>2&&L<3)J.tw=T;if(n>L&&n<3){S.bounce.v+=.8;S.aho.v+=2.4}if(n===5)for(const k of keys)if(k.held&&!k.auto)k.auto=T+.1;if(n===5)J.sx=T-lastKey<2?HB:0;/* she sinks down where she sits */if(L===5){S.bounce.v+=1.6;S.aho.v+=4}}}
   const N=J.tier,e=r=>1-Math.exp(-r*dt),busy=N&&N<4&&T-lastKey<.8;
   const off=offering()||hum();if(N||off||J.ck>.01||J.k>.01||J.ha>.1||J.dy>.1){J.ck+=(Math.max([0,.36,.5,.42,.42,.42][N],off?.36:0)-J.ck)*e(off?7:4);J.sl+=((N===2?1:0)-J.sl)*e(5);
    // she bobs along in your rhythm
    J.hf+=(cl(3.6+J.v*.48,4.4,9)-J.hf)*e(2.5);J.ha+=((busy?[0,10,22,7][N]:0)-J.ha)*e(busy?3:5);J.hp+=dt*J.hf;J.hop=-Math.abs(Math.sin(J.hp))*J.ha;
    const r=e(N===5?4:2.6);J.dy+=((N===5?68+Math.sin(T*2.3)*4:N===4?20+Math.sin(T*6.2)*5:N===3?5+Math.sin(T*8)*2:0)-J.dy)*r;J.a+=((N===5?.105:N===4?.03*Math.sin(T*1.7):0)-J.a)*r;J.k+=((N>2?1:0)-J.k)*e(3);J.gh+=((N===5&&T-J.at>.5?1:0)-J.gh)*e(N===5?2.2:7)}else J.hop=0;
   J.wf+=((N===2?4.2:N===1?2.8:N>3?.7:1.4)-J.wf)*e(3);J.wa+=((N===2?.34:N===1?.21:.12)-J.wa)*e(3)}
  /** her mouth while the face changes: drawn together, then open again with a little spring */
  const joyMouth=()=>{const u=T-JOY.sw;return u<0||u>.36?1:u<.085?1-.75*u/.085:(x=>1-.75*(1-x)**2*Math.cos(x*3.6))(Math.min(1,(u-.085)/.26))};
  const joyShut=()=>JOY.tier===4&&(T-JOY.at)%1.7>1.05;
  /** her tired face in art px: sweat running down beside it, panting breath, and worn out a little white ghost floating off (drawn after her mouth) */
  function drawTired(g){if(JOY.k<.02)return;const L=JOY.tier;g.save();g.lineJoin=g.lineCap='round';
   const drop=(x,y,k,al)=>{g.save();g.globalAlpha=al*JOY.k;g.translate(x,y);g.scale(k,k);g.beginPath();g.moveTo(0,-17);g.bezierCurveTo(5,-8,10.5,-2,10.5,5.5);g.arc(0,5.5,10.5,0,Math.PI);g.bezierCurveTo(-10.5,-2,-5,-8,0,-17);g.closePath();
    const q=g.createLinearGradient(0,-15,0,16);q.addColorStop(0,'#e9f6ff');q.addColorStop(1,'#86c8fb');g.fillStyle=q;g.fill();g.lineWidth=2.4;g.strokeStyle='#4f6ea8';g.stroke();g.fillStyle='rgba(255,255,255,.95)';g.beginPath();g.ellipse(-4,4,2.6,4.2,.3,0,7);g.fill();g.restore()};
   // one drop after another: it swells, then slides down and is gone
   const run=(x,y,per,off,k)=>{const u=((T-JOY.tw)/per+off)%1,d=cl((u-.3)/.7,0,1);drop(x+d*3,y+d*d*52,k*Math.min(1,u/.22),u>.82?(1-u)/.18:1)};
   run(352,222,L>3?1.25:1.6,0,1.15);if(L>3)run(186,232,1.5,.45,1);
   if(L===4){for(let i=0;i<2;i++){const u=((T-JOY.at)/1.01+i/2)%1;g.globalAlpha=JOY.k*.9*Math.min(1,u*6)*(1-u);g.fillStyle='#ffffff';g.strokeStyle='#8f86c4';g.lineWidth=2.6;const x=292+u*46,y=330+u*12,q=6+u*11;g.beginPath();g.arc(x,y,q,0,7);g.moveTo(x+q*1.9,y-q*.35);g.arc(x+q*1.1,y-q*.35,q*.8,0,7);g.stroke();g.fill()}}
   g.restore()}
  /** the ghost (world px), rising from her head; drawn over her, inside the canvas */
  function drawGhost(g){const u=Math.max(JOY.gh,KO.gh);if(u<.03||!GM)return;const h=GM.transformPoint(new DOMPoint(300,60)),x=h.x+52+Math.sin(T*1.6)*10,y=h.y+64-u*62+Math.sin(T*2.4)*8,w=Math.sin(T*3.1);g.save();g.globalAlpha=u*.94;g.translate(x,y);g.rotate(.1+Math.sin(T*1.6)*.07);g.scale(.7+.9*u,.7+.9*u);g.lineJoin=g.lineCap='round';
   g.beginPath();g.moveTo(-38,6);g.bezierCurveTo(-40,-50,40,-50,38,6);g.bezierCurveTo(37,30,22,44,-4+w*3,58);g.quadraticCurveTo(-18+w*5,66,-34+w*8,76);g.bezierCurveTo(-30,60,-34,40,-38,6);g.closePath();g.fillStyle='#fdfcff';g.fill();g.lineWidth=5;g.strokeStyle='#8a80c0';g.stroke();
   g.strokeStyle='#5a5478';g.lineWidth=4.6;g.beginPath();g.moveTo(-20,-7);g.quadraticCurveTo(-14,-2,-8,-7);g.moveTo(9,-7);g.quadraticCurveTo(15,-2,21,-7);g.stroke();g.fillStyle='#8f7fb5';g.beginPath();g.ellipse(.5,8,5,6.5+w,0,0,7);g.fill();g.fillStyle='rgba(250,150,175,.5)';for(const q of[-21,22]){g.beginPath();g.ellipse(q,4,6,3.6,0,0,7);g.fill()}
   if(KO.gh>.2){g.globalAlpha=u;g.beginPath();g.ellipse(0,-52+w*1.5,20,6.5,0,0,7);g.lineWidth=8;g.strokeStyle='#c99a3a';g.stroke();g.lineWidth=4.5;g.strokeStyle='#ffe28a';g.stroke()}g.restore()}
  // sleepy (user, 2026-12-15: 当30s不动会进入瞌睡状态，当90s不动就会进入睡觉状态). 1 drowsy: after a stretch she nods off again and again — long blinks, the eyes
  // fall shut, she sinks slowly, starts up; 2 asleep: lies low, breathes slowly, a bubble at her nose, Z z z. Any sign of you wakes her at once.
  // lid 1 = eyes shut, dy / a: how far she has sunk and leans, zz: how much of the Z z z shows
  const SLP={lv:0,t:-9,lid:0,dy:0,a:0,zz:0,bub:0,pop:-9};
  function sleepStep(dt){const lv=W.char!=='gpt'||handsOff()||phoneOut()||mode==='cover'?0:mode==='sleep'?2:SLP.lv,t=T-SLP.t,e=(k,x)=>1-Math.exp(-k*dt*(x||1));let lid=0,dy=0,a=0,k=9;
   if(lv===2){lid=1;dy=44+Math.sin(T*1.35)*7;a=.09;k=2.2}
   else if(lv===1&&t>2){const c=(t-2)%7.6,n=Math.floor((t-2)/7.6)%2?-1:1;  // one nod in 7.6 s, to one side and then the other. The eyes are the art's, open or
    // shut, nothing in between: a drawn half-closed lid left the art's lashes standing above it like thick brows (user: 眼睛翻动和眉毛好像有问题，有点假)
    if(c<1.3){dy=3*c;k=5}else if(c<1.75){lid=1;dy=7;k=5}                          // awake, then a long blink
    else if(c<2.7){dy=8+6*(c-1.75);k=5}                                           // open once more, already sinking
    else if(c<5.7){const u=(c-2.7)/3;lid=1;dy=14+26*u*u;a=.07*u*u*n;k=6}          // shut: she sinks, slowly and then faster …
    else if(c<6.05){dy=-8;a=-.012*n;k=20}                                         // … and starts up
    else{lid=c>6.5&&c<6.66?1:0;dy=0;k=8}}                                         // one quick blink, pretending nothing happened
   if(lv){blinkAt=Math.max(blinkAt,T+1);B2=false}  // no ordinary blinks in between: they made her eyes flutter
   SLP.lid=lid;SLP.dy+=(dy-SLP.dy)*e(k);SLP.a+=(a-SLP.a)*e(k);SLP.zz+=((lv===2?1:lv===1&&SLP.dy>16?.55:0)-SLP.zz)*e(lv?1.6:9);SLP.bub+=((lv===2&&t>2.5?1:0)-SLP.bub)*e(lv?1.2:14)}
  function drawZ(g){if(SLP.zz<.03||!GM)return;const h=GM.transformPoint(new DOMPoint(446,128));g.save();g.font='900 46px ui-rounded,"SF Pro Rounded",system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
   for(let i=0;i<3;i++){const u=(T/3.9+i/3)%1,sz=.6+u*.8,al=SLP.zz*Math.min(1,u*5)*Math.min(1,(1-u)*3.2);if(al<.02)continue;g.save();g.globalAlpha=al;g.translate(h.x+10+u*74+Math.sin(u*7+i)*9,h.y-u*120);g.rotate(.16+Math.sin(u*5+i)*.12);g.scale(sz,sz);g.lineWidth=13;g.strokeStyle='#ffffff';g.strokeText('Z',0,0);g.fillStyle='#8f83d6';g.fillText('Z',0,0);g.restore()}
   g.restore()}
  const slpBr=()=>.5+.5*Math.sin(T*1.35+.6);  // asleep: one breath, 0…1 — the bubble and her mouth go by it together
  /** the bubble at her nose, in art px: it grows and shrinks as she breathes */
  function drawNoseBub(g){const b=SLP.bub;if(b<.04)return;const r=(4.2+4.8*slpBr())*b,x=273.5+r*.72,y=319.5-r*.62;/* sitting on the corner of her mouth, 9 at its biggest (user: closer to the mouth, smaller) */g.save();const q=g.createRadialGradient(x-r*.3,y-r*.35,r*.1,x,y,r);q.addColorStop(0,'rgba(255,255,255,.85)');q.addColorStop(.55,'rgba(214,232,255,.5)');q.addColorStop(1,'rgba(168,200,246,.62)');g.fillStyle=q;g.strokeStyle='rgba(104,124,188,.8)';g.lineWidth=1.3;g.beginPath();g.arc(x,y,r,0,7);g.fill();g.stroke();g.fillStyle='#fff';g.beginPath();g.ellipse(x-r*.36,y-r*.4,r*.2,r*.13,-.6,0,7);g.fill();g.restore()}
  // 砸键盘 (user, 2026-12-16: 能不能加一个砸键盘的动作): both round paws go up beside her cheeks and come down on the keyboard together, faster and faster, the last one hardest;
  // an angry face (no > <, user), shouting, a little anger mark; the board jumps, a patch of keys lights up under each paw, and at the end a few key caps hop off
  const SMT=[.34,.66,.94,1.18,1.4,1.82],SML=3.4;let SMA=-9,SMN=0,BRK=null;const CAPS=[],smashing=()=>W.char==='gpt'&&T-SMA<SML&&!handsOff()&&!phoneOut()&&mode!=='cover';
  /** how high her paws are, 0 on the keys … 1 up */
  const smUp=()=>{const u=T-SMA;let a=0;for(const b of SMT){if(u<b){const p=(u-a)/(b-a);if(p<.55){const q=p/.55;return q*q*(3-2*q)}return p>.76?1-((p-.76)/.24)**2:1}a=b}return 0};
  /** where each paw comes down: a little elsewhere every time */
  const smAt=i=>[(i?524:348)+[0,-26,18,-12,24,4][SMN%6]*(i?-1:1),898+(SMN%2)*10];
  function smashStep(){if(!smashing()){SMN=SMT.length;return}if(SMN>=SMT.length||T-SMA<SMT[SMN])return;const last=SMN===SMT.length-1;lastAct=T;
   if(!BRK||SMN===0)BRK={t:T,gone:new Map,cracks:[],parts:null};BRK.t=T;
   const off=(k,up)=>{if(BRK.gone.has(k))return;BRK.gone.set(k,.3+Math.random()*.55);CAPS.push({c:k.lb,w:k.w*KDS,h:k.h*KDS,a:k.c.length===1&&'WASD↵'.includes(k.c),x:k.x,y:k.y,vx:(k.x-KC)*(1.1+Math.random()*1.3)+(Math.random()-.5)*300,vy:-up*(.62+Math.random()*.6)*(k.w>KBU*2.4?.5:1),t:T,r:(Math.random()-.5)*15})};
   for(const i of[0,1]){const[x,y]=smAt(i),near=keys.filter(k=>Math.hypot(k.x-x,k.y-y)<(last?92:66)).sort(()=>Math.random()-.5);for(const k of near.slice(0,last?8:4)){k.t=T;k.held=true;k.auto=T+.13}
    if(!last)for(const k of near.slice(0,2))off(k,900);
    RIP.push({x,y,t:T});for(let n=0;n<(last?9:4);n++)DROPS.push({x:x+(Math.random()-.5)*50,y:y-8,vx:(Math.random()-.5)*(last?560:280),vy:-190-Math.random()*(last?320:150),t:T});
    // the cracks start where the paw came down (in the board's own frame)
    const c=Math.cos(-ROT),q=Math.sin(-ROT),ux=(x-KC)/KDS,uy=(y-KYd)/KDS,lx=ux*c-uy*q,ly=ux*q+uy*c,a0=Math.random()*6.3;
    for(let n=0;n<5;n++){let a=a0+n*1.257+(Math.random()-.5)*.5,px=lx,py=ly;const p=[[px,py]];for(let m=0;m<3;m++){const d=(9+Math.random()*11)*(1+SMN*.13);px+=Math.cos(a)*d;py+=Math.sin(a)*d;p.push([px,py]);a+=(Math.random()-.5)*1.3}BRK.cracks.push(p)}}
   if(last){for(const k of keys)if(Math.random()<Math.min(.82,46/keys.length))off(k,1250);BRK.parts=shards();for(let n=0;n<12;n++)CAPS.push({c:null,z:7+Math.random()*9,x:KC+(Math.random()-.5)*KBW*2,y:KYd,vx:(Math.random()-.5)*900,vy:-500-Math.random()*700,t:T,r:(Math.random()-.5)*20})}
   KB=last?7:3.4;GDV.v+=last?520:250;GTL.v+=(SMN%2?1:-1)*(last?.2:.55);S.aho.v+=last?7:3.5;S.tail.v+=1.5;SMN++}
  /** the board in pieces (user, 2026-12-16: 键盘要被砸碎): four by two, with jagged edges that fit each other; m = where each one ends up */
  function shards(){const X=[0,.23,.49,.74,1],J=(n)=>(Math.random()-.5)*n,tw=KBW*kdPersp(-74),bw=KBW*kdPersp(KBB),at=(u,v)=>{const w=tw+(bw-tw)*v;return[-w+2*w*u,-74+(KBB+74)*v]},
    P=[0,1,2].map(r=>X.map((u,c)=>at(u+(c&&c<4?J(.09):0),r===1?.5+J(.22):r/2))),mid=(a,b,n)=>[(a[0]+b[0])/2+J(n),(a[1]+b[1])/2+J(n)],
    H=[0,1,2].map(r=>[0,1,2,3].map(c=>r===1?mid(P[r][c],P[r][c+1],20):mid(P[r][c],P[r][c+1],0))),V=[0,1].map(r=>X.map((_,c)=>c&&c<4?mid(P[r][c],P[r+1][c],20):mid(P[r][c],P[r+1][c],0))),out=[];
   for(let r=0;r<2;r++)for(let c=0;c<4;c++){const p=[P[r][c],H[r][c],P[r][c+1],V[r][c+1],P[r+1][c+1],H[r+1][c],P[r+1][c],V[r][c]],o=[p.reduce((a,q)=>a+q[0],0)/8,p.reduce((a,q)=>a+q[1],0)/8];out.push({p,o,m:[(c-1.5)*8+J(5),(r?7:-9)+J(5),J(.26)],h:26+Math.random()*34})}return out}
  /** the board while she is at it: cracks, holes where caps were, then pieces; 1.6 s after the last blow it comes together again and the caps are back */
  function brokenBoard(g,kept){const B=BRK;if(!kept&&!B.pic){/* with an outline there is no kept picture of the board: one for this time */const k=Math.max(.3,L.desk.k||1),c=document.createElement('canvas');c.width=Math.ceil(1122*k);c.height=Math.ceil(442*k);const o=styled(c.getContext('2d'),'desk');o.setTransform(k,0,0,k,-4*k,-700*k);o.lineCap=o.lineJoin='round';deskK(o,true);B.pic=c}
   const r=T-B.t-1.6;if(r>1.1){BRK=null}const back=cl(r/.45,0,1),f=1-back*back*(3-2*back),u=T-B.t,tw=KBW*kdPersp(-74),bw=KBW*kdPersp(KBB),l=L.desk,whole={p:[[-tw,-74],[tw,-74],[bw,KBB],[-bw,KBB]],o:[0,0],m:[0,0,0],h:0};
   const line=p=>{g.beginPath();p.forEach((q,n)=>n?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]))};
   for(const s of B.parts||[whole]){const e=B.parts?f*(1-Math.exp(-14*u)):0,hop=B.parts?s.h*Math.abs(Math.sin(Math.min(u/.34,1)*Math.PI))+s.h*.25*Math.abs(Math.sin(cl((u-.34)/.2,0,1)*Math.PI)):0;
    g.save();g.translate(KC,KYd+KB*3);g.rotate(ROT);g.scale(KDS,KDS);g.translate(s.o[0]+s.m[0]*e,s.o[1]+s.m[1]*e-hop);g.rotate(s.m[2]*e);g.translate(-s.o[0],-s.o[1]);
    if(e>.02){g.save();g.translate(0,5*e);line(s.p);g.closePath();g.fillStyle='#8d84b0';g.fill();g.restore()}
    line(s.p);g.closePath();g.save();if(B.parts)g.clip();
    g.save();g.scale(1/KDS,1/KDS);g.rotate(-ROT);g.translate(-KC,-KYd);if(kept)g.drawImage(KBB0.c,-(ALL.x-l.x)/ALL.k,-(ALL.y-l.y)/ALL.k,KBB0.c.width/ALL.k,KBB0.c.height/ALL.k);else g.drawImage(B.pic,4,700,1122,442);g.restore();
    for(const k of keys){const ly=kLy(k),ps=kdPersp(ly),kx=kDx(k)*ps,kw=k.w*ps,z=B.gone.get(k);if(B.parts&&Math.hypot(kx-s.o[0],ly-s.o[1])>KBW)continue;
     if(z!==undefined){const q=cl((r-z)/.16,0,1);if(q<1){g.globalAlpha=1-q;g.fillStyle='#d4cfe4';g.fillRect(kx-kw/2-1,ly-k.h/2-1,kw+2,k.h+4.6);g.fillStyle='#978eb8';rr(g,kx-kw/2+1,ly-k.h/2+1,kw-2,k.h,3.5);g.fill();g.fillStyle='#e6e1f3';g.fillRect(kx-4,ly-1.1,8,3.2);g.fillRect(kx-1.6,ly-3.5,3.2,8);g.globalAlpha=1}
      else{const w=1-cl((r-z-.16)/.22,0,1);if(w>0){g.globalAlpha=w*.8;g.fillStyle='#cdbfff';rr(g,kx-kw/2,ly-k.h/2,kw,k.h,4);g.fill();g.globalAlpha=1}}}
     else{const pa=k.held?1:Math.max(0,1-(T-k.up)*5);if(pa>.05){g.globalAlpha=pa*.6;g.fillStyle=`rgb(${keyHue(.5+kx/(2*tw)).join(',')})`;rr(g,kx-kw/2,ly-k.h/2,kw,k.h,4);g.fill();g.globalAlpha=1}}}
    if(f>0){g.globalAlpha=f;g.lineCap=g.lineJoin='round';for(const[o,w,c]of[[1.3,1.6,'rgba(255,255,255,.85)'],[0,2.1,'#4a4272']]){g.save();g.translate(o,o);g.lineWidth=w;g.strokeStyle=c;for(const p of B.cracks){line(p);g.stroke()}g.restore()}g.globalAlpha=1}
    g.restore();if(e>.02){line(s.p);g.closePath();g.globalAlpha=Math.min(1,e*2);g.lineWidth=2.6;g.strokeStyle='#3a3550';g.stroke();g.globalAlpha=1}g.restore()}}
  /** key caps and splinters in the air (user: 键帽不要只飞一丁点，可以多飞一点), over everything */
  function drawCaps(g){for(let i=CAPS.length-1;i>=0;i--){const c=CAPS[i],a=T-c.t,y=c.y+c.vy*a+950*a*a;if(a>1.7||y>1120){CAPS.splice(i,1);continue}g.save();g.globalAlpha=1-Math.max(0,(a-1.4)/.3);g.translate(c.x+c.vx*a*(1-.22*a),y);g.rotate(c.r*a);
   if(!c.c&&c.z){g.fillStyle='#cfc9e2';g.strokeStyle='#3a3550';g.lineWidth=2.4;g.beginPath();g.moveTo(-c.z,c.z*.6);g.lineTo(c.z*.9,c.z*.3);g.lineTo(-c.z*.1,-c.z);g.closePath();g.fill();g.stroke();g.restore();continue}
   const w=c.w,h=c.h;rr(g,-w/2,-h/2+4,w,h,7);g.fillStyle=c.a?'#8c7bcf':'#a9a2c2';g.fill();g.lineWidth=2.4;g.strokeStyle='#5d5488';g.stroke();rr(g,-w/2,-h/2,w,h,7);g.fillStyle=c.a?'#b9aaf0':'#fff';g.fill();
   if(c.c){g.fillStyle=c.a?'#fff':'#2f2b45';g.font=`800 ${(h*([...c.c].length>1?.45:.68)).toFixed(0)}px ui-rounded,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(c.c,0,1)}g.restore()}}
  /** the little red mark of comics, beside her horn (art px) */
  function drawAnger(g){if(!smashing())return;const u=T-SMA,k=cl((u-.1)/.14,0,1)*cl((SML-u)/.25,0,1);if(k<=0)return;const z=k*(1+.12*Math.max(0,KB)/3);g.save();g.translate(404,136);g.rotate(.12);g.scale(z,z);g.lineCap=g.lineJoin='round';
   for(const[w,c]of[[11,'#fff'],[5.6,'#ea5a72']]){g.lineWidth=w;g.strokeStyle=c;g.beginPath();for(let q=0;q<4;q++){const a=q*Math.PI/2,r=(x,y)=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)],p=r(6,21),m=r(6.5,6.5),e=r(21,6);g.moveTo(p[0],p[1]);g.quadraticCurveTo(m[0],m[1],e[0],e[1])}g.stroke()}g.restore()}
  let GHAP=-9;const gHappy=()=>W.char==='gpt'&&T<GHAP;const GPART=[];
  function gptParticles(g,dt){drawZ(g);{const t=T-KO.t;KO.gh+=((KO.hard&&t>1.15&&t<2.2?1:0)-KO.gh)*(1-Math.exp(-(t<2.2?3.4:11)*dt))}drawGhost(g);if((JOY.tier===3||JOY.tier===4)&&GM&&Math.random()<(JOY.tier===3?.05:.035)){/* a drop of sweat flies off */const sd=Math.random()<.5?-1:1,h=GM.transformPoint(new DOMPoint(270+sd*120,150+Math.random()*60));GPART.push({x:h.x,y:h.y,vx:sd*(70+Math.random()*50),vy:-70-Math.random()*50,t:.25,w:1,k:1.5})}
   if(DIZ){// dizzy stars circling over her head — the ring rides on her head (body transform GM: slide, tilt, swing, squash, dizzy sway), it used to stay at a fixed spot (user)
   const hc=GM?GM.transformPoint(new DOMPoint(270,28)):{x:415,y:215},ha=GM?Math.atan2(GM.b,GM.a):0,ca=Math.cos(ha),sa=Math.sin(ha);
   for(let i=0;i<3;i++){const a=T*3.2+i*2.094,ox=Math.cos(a)*150,oy=Math.sin(a)*34,x=hc.x+ca*ox-sa*oy,y=hc.y+sa*ox+ca*oy,k=.75+.25*Math.sin(a);
    g.save();g.translate(x,y);g.rotate(T*4+i);g.scale(k,k);g.beginPath();for(let j=0;j<10;j++){const r=j%2?7:17,b=j*Math.PI/5-Math.PI/2;j?g.lineTo(Math.cos(b)*r,Math.sin(b)*r):g.moveTo(Math.cos(b)*r,Math.sin(b)*r)}g.closePath();
    g.fillStyle='#ffd36e';g.fill();g.lineWidth=2.6;g.strokeStyle='#5a5478';g.lineJoin='round';g.stroke();g.restore()}}
   if(Math.random()<(gHappy()||JOY.tier>2?0:JOY.tier>1?.085:JOY.tier?.018:0)){const sd=Math.random()<.5?-1:1;GPART.push({x:415+GSW.x+sd*(120+Math.random()*130),y:330+Math.random()*130,vx:sd*(10+Math.random()*25),vy:-95-Math.random()*70,t:0,h:Math.random()>.3,s:JOY.tier>1&&Math.random()<.45,k:JOY.tier>1?1.7:1.35})}  /* beside her head, where they show against her white hair */
   if(gHappy()&&Math.random()<.09)GPART.push({x:415+(Math.random()-.5)*130,y:300+(Math.random()-.5)*40,vx:(Math.random()-.5)*20,vy:-70-Math.random()*60,t:0,h:Math.random()>.35});
   for(let i=GPART.length-1;i>=0;i--){const q=GPART[i];q.t+=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;if(q.t>1.2){GPART.splice(i,1);continue}
    g.save();g.globalAlpha=Math.min(1,(1.2-q.t)*2);g.translate(q.x,q.y);const k=(.9+.2*Math.sin(q.t*8))*(q.k||1);g.scale(k,k);g.lineWidth=2.4;g.strokeStyle='#5a5478';
    if(q.w){q.vy+=330*dt;g.beginPath();g.moveTo(0,-9);g.quadraticCurveTo(7,1,0,7);g.quadraticCurveTo(-7,1,0,-9);g.fillStyle='#a5d8ff';g.fill();g.strokeStyle='#4f6ea8';g.lineWidth=2;g.stroke()}
    else if(q.s){g.beginPath();for(let j=0;j<10;j++){const r=j%2?5:12,b=j*Math.PI/5-Math.PI/2+q.t;j?g.lineTo(Math.cos(b)*r,Math.sin(b)*r):g.moveTo(Math.cos(b)*r,Math.sin(b)*r)}g.closePath();g.fillStyle='#ffe08a';g.fill();g.stroke()}  // (a little star, only at the highest tier)
    else if(q.h){g.beginPath();g.moveTo(0,8);g.bezierCurveTo(-14,-2,-9,-14,0,-6);g.bezierCurveTo(9,-14,14,-2,0,8);g.closePath();g.fillStyle='#c8b6ff';g.fill();g.stroke();g.fillStyle='rgba(255,255,255,.8)';g.beginPath();g.arc(-5,-5,2.4,0,7);g.fill()}
    else{g.beginPath();g.moveTo(0,-9);g.quadraticCurveTo(7,1,0,7);g.quadraticCurveTo(-7,1,0,-9);g.fillStyle='#e4dcff';g.fill();g.stroke()}g.restore()}}
  const GK=1.3,GX=270,GPIV=[265,335],GSH=[[222,368],[319,368]],GST=[-1.92,-1.07],GAH=[[[247.4,343],[-.2,.98]],[[301,342.6],[.1,.995]]],SKE=[[[247.4,343],[244.8,353],[242.8,364]],[[301,342.6],[301.7,353],[303,364]]],GSL=[[[216,351.5],[236,344.3],[241,342.5],[247.5,341.6]],[[327.4,352.6],[309,342.6],[306.5,341.2],[303.6,341]]],GHAND=[[179,430],[374,430]],GBX=[158,240];
  // eye openings traced on the art (under the lashes) and where the art's iris sits in each
  const GSOCK=[{p:[[187,273],[193,269],[205,267],[220,265],[234,266],[238.5,268],[240.5,273],[241.2,280],[241,287.7],[240,291.9],[238,296.1],[235,299.5],[229,302.9],[220,304.6],[211,304.6],[204,302.9],[198.5,299.9],[194,296.1],[190.5,291.9],[188.3,287.3],[187.2,282]],i:[219.5,285,19.5,19.5],s:-1},
   {p:[[304,268],[312,265],[328,263],[345,263],[356,266],[360,272],[360,281],[357,290],[352,297],[343,302],[331,303],[320,301],[312,296],[307,288],[305,278]],i:[328.5,282.5,20.5,20],s:1}];
  const ASHR=[-20,170,600,480],ASH=[0,1].map(()=>{const c=document.createElement('canvas');return{c,g:c.getContext('2d'),q:''}});  // the arms' shadows; the piece of her art they can fall on
  function gptArm(g,i,hx,hy){// 大肥鱼's chubby arm (KuroCat drawChubbyArm) in GPT's white: round shoulder, plump sleeve, scalloped cuff, round paw
   const sh=GSHO[i]||GSH[i],sgn=i?1:-1,sx=sh[0],sy=sh[1],tx=hx,ty=hy;
   const dx=tx-sx,dy=ty-sy,len=Math.max(1,Math.hypot(dx,dy)),ux=dx/len,uy=dy/len,nx=-uy,ny=ux,ang=Math.atan2(dy,dx);
   const wd=Math.max(30,len-19),wx=sx+ux*wd,wy=sy+uy*wd,rSh=17.5,rC=19,ln='#3f3a5c',
    // the sleeve's plumpness goes with its length: folded short (her paw goes from holding the phone to working it, 106 → 56) a fixed bulge made
    // it a ball that pinched in at the cuff (user: 手臂靠近袖口的地方有点变形)
    K0=cl((wd-28)/34,0,1),KL=K0*K0*(3-2*K0),MW=18.6+5.4*KL,bw=5*KL,mx=(sx+wx)/2+nx*sgn*bw,my=(sy+wy)/2+ny*sgn*bw;
   const out=-sgn,pt=(o,t)=>{const u=1-t;return[u*u*(sx+o*nx*rSh)+2*u*t*(mx+o*nx*MW)+t*t*(wx+o*nx*rC),u*u*(sy+o*ny*rSh)+2*u*t*(my+o*ny*MW)+t*t*(wy+o*ny*rC)]},
    up=uy<.12&&PHONE.up<.02;  /* up: raised over her eyes / at the screen edge — a closed elbow (at her phone the whole shoulder stays drawn) */
   // the outer contour of the shoulder (user's red lines, 2026-12-15): ONE line from her neck along the shoulder, round the corner and down the
   // sleeve. The round top is a little fuller than the sleeve (GDL, at most) and runs into it by t = tQ; whatever is fuller is filled white too
   const oG=[Math.cos(GST[i]),Math.sin(GST[i])],a0=Math.atan2(out*ny,out*nx),oN=[out*nx,out*ny],tQ=cl(46/wd,.3,.7),turn=Math.hypot(oN[0]-oG[0],oN[1]-oG[1]),dl=GDL*(.4+.6*KL)*.6/Math.max(.6,turn),
    oP=t=>{const p=pt(out,t),q=cl(1-t/tQ,0,1),k=q*q*(3-2*q)*dl;return[p[0]+k*(oN[0]-oG[0]),p[1]+k*(oN[1]-oG[1])]},
    top=[];{let q=GST[i]-a0;while(q>Math.PI)q-=2*Math.PI;while(q<-Math.PI)q+=2*Math.PI;const cx=sx-dl*oG[0],cy=sy-dl*oG[1],R=rSh+dl;for(let k=14;k>=1;k--)top.push(oP(tQ*k/14));if(q*-sgn>0)for(let k=0;k<=12;k++){const b=a0+q*k/12;top.push([cx+R*Math.cos(b),cy+R*Math.sin(b)])}}
   // the inner contour, from beside her neck to the inner corner of the cuff. Arm hanging down or inward (typing, her phone): a STRAIGHT line (user: 内侧黑线幅度有点奇怪，
   // 感觉太往外括了，实在不行可以直线). Arm out to the side (at rest, on the mouse): almost straight too (one cubic with short handles), a little fuller
   // (the art's own armhole line and skin beside it are painted over in gpt_body_bare.png, `armholes` in scripts/bare-body.js). `cw` goes smoothly from one to the other with the arm's direction, so nothing jumps
   const by=-GBR*.6,N0=[GAH[i][0][0],GAH[i][0][1]+by],  /* (the body breathes by that much) */
    cw0=cl((ux*sgn-.12)/.36,0,1),cw=cw0*cw0*(3-2*cw0)*ARMF[i],
    // the first bit, beside the skin, is FIXED on her body (SKE) and the arm's line only begins at its lower end: the skin must not move or change its shape at
    // all, whatever the arm does (user: 肤色的位置就不要动，一点也不动). The same with her phone in her hands (user: 双手抱手机的时候肤色被改掉了，这个也不好).
    SKF=SKE[i].map(([x,y])=>[x,y+by]),B0=SKF[2],
    innPts=t1=>{const t3=cl(34/wd,.2,.62),E=pt(-out,t3),F=pt(-out,t3+.02),fl=Math.hypot(F[0]-E[0],F[1]-E[1])||1,D=Math.hypot(E[0]-B0[0],E[1]-B0[1]),nd=GAH[i][1],h1=D*.24,h2=D*.26,
      P1=[B0[0]+nd[0]*h1,B0[1]+nd[1]*h1],P2=[E[0]-(F[0]-E[0])/fl*h2,E[1]-(F[1]-E[1])/fl*h2],o=[];
     for(let k=0;k<=20;k++){const v=k/20,u=1-v,c0=u*u*u,c1=3*u*u*v,c2=3*u*v*v,c3=v*v*v;o.push([c0*B0[0]+c1*P1[0]+c2*P2[0]+c3*E[0],c0*B0[1]+c1*P1[1]+c2*P2[1]+c3*E[1]])}
     for(let k=1;k<=20;k++)o.push(pt(-out,t3+(t1-t3)*k/20));
     // the straight one, leaving the fixed bit without a corner
     const Z=pt(-out,1),L=Math.hypot(Z[0]-B0[0],Z[1]-B0[1])||1,vx=(Z[0]-B0[0])/L,vy=(Z[1]-B0[1])/L,q=L-(1-t1)*wd;let d=0;const A=o.map((p,k)=>k?d+=Math.hypot(p[0]-o[k-1][0],p[1]-o[k-1][1]):0);
     return[SKF[0],SKF[1],...o.map((p,k)=>{const z=q*A[k]/(d||1),e=z*Math.exp(-z/6);return[mix(B0[0]+vx*z+(nd[0]-vx)*e,p[0],cw),mix(B0[1]+vy*z+(nd[1]-vy)*e,p[1],cw)]})]};
   const round=()=>{g.beginPath();g.moveTo(sx+nx*rSh,sy+ny*rSh);g.quadraticCurveTo(mx+nx*MW,my+ny*MW,wx+nx*rC,wy+ny*rC);g.lineTo(wx-nx*rC,wy-ny*rC);g.quadraticCurveTo(mx-nx*MW,my-ny*MW,sx-nx*rSh,sy-ny*rSh);g.closePath();
    // the shoulder circle must wind the same way as the tube, or their overlap becomes a hole (the upper arm looked like glass)
    const A=[sx+nx*rSh,sy+ny*rSh],B=[wx+nx*rC,wy+ny*rC],C=[wx-nx*rC,wy-ny*rC],D=[sx-nx*rSh,sy-ny*rSh],ar=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0])+(C[0]-A[0])*(D[1]-A[1])-(C[1]-A[1])*(D[0]-A[0]);
    g.moveTo(sx+rSh,sy);g.arc(sx,sy,rSh,0,Math.PI*2,ar<0)};
   // (her arm is exactly what lies between its two contours, so no white and no line can stick out of the other; `round` only for the closed elbow)
   const tube=up?round:()=>{const l=GSL[i];g.beginPath();for(let k=0;k<=12;k++){const p=pt(out,1+(tQ-1)*k/12);k?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])}for(const p of top)g.lineTo(p[0],p[1]);
    g.lineTo(l[0][0],l[0][1]+by*.5);g.lineTo(l[1][0],l[1][1]+by);g.quadraticCurveTo(l[2][0],l[2][1]+by,l[3][0],l[3][1]+by);for(const p of innPts(1))g.lineTo(p[0],p[1]);g.closePath()};
   const skin=()=>{const l=GSL[i],sk=g.createRadialGradient(N0[0],N0[1],GSK,N0[0],N0[1],GSK+4);sk.addColorStop(0,'#fdeee6');sk.addColorStop(1,'rgba(253,238,230,0)');g.save();g.fillStyle=sk;g.beginPath();
    g.moveTo(l[3][0],l[3][1]+by);g.quadraticCurveTo(l[2][0],l[2][1]+by,l[1][0],l[1][1]+by);g.lineTo(l[0][0],l[0][1]+by);g.lineTo(l[0][0]+sgn*2,l[0][1]+18);g.lineTo(SKE[i][2][0]+sgn*15,SKE[i][2][1]+by+9);for(const k of[2,1,0])g.lineTo(SKE[i][k][0],SKE[i][k][1]+by);g.closePath();g.fill();g.restore()};
   if(up)skin();  /* a raised arm passes in front of it */
   // 1) a soft shadow on her body below the arm (light from the upper left), so the arm sits in the picture instead of floating
   // (blurring it anew for every picture was the most expensive thing about her: it is kept, and drawn again only when the arm has really changed against her body)
   {const k=Math.hypot(g.getTransform().a,g.getTransform().b),A=ASH[i],R=ASHR,q=[Math.round(hx/1.5),Math.round(hy/1.5),Math.round(sx),Math.round(sy),up,Math.round(k*200),Math.round(PHONE.up*6)].join();
    if(A.q!==q){A.q=q;const W1=Math.ceil(R[2]*k),H1=Math.ceil(R[3]*k),o=A.g;if(A.c.width!==W1||A.c.height!==H1){A.c.width=W1;A.c.height=H1}o.setTransform(1,0,0,1,0,0);o.clearRect(0,0,W1,H1);
     // (only the shadow: the shape itself lies far outside)
     const was=g;o.save();o.setTransform(k,0,0,k,-R[0]*k-4000,-R[1]*k);o.shadowColor='rgba(92,78,150,.30)';o.shadowBlur=9*k;o.shadowOffsetX=5*k+4000;o.shadowOffsetY=8*k;o.fillStyle='#fff';g=o;tube();g=was;o.fill();o.restore()}
    g.drawImage(A.c,R[0],R[1],R[2],R[3])}
   // 2) the sleeve, white with the art's lilac shade on the side away from the light
   const WH='#fdfcff';g.fillStyle=WH;tube();g.fill();
   // up to her neck everything between the two contours is solid (user: 那个地方也不要搞成透明的): the sleeve's white, and beside the neck a bit of skin
   // the skin: one fixed shape on her body, between the shoulder line and SKE, round at its outer end — never clipped by the arm's own lines
   if(!up)skin();
   g.save();tube();g.clip();
   // (no shade on the sleeve at all: plain white, user: 袖子好像目前还有一点紫色的部分，那个可以去掉了; shading also changed colour while she moved)
   // folds in the cloth, from the cuff up
   // they end at the band with the bead, and are shorter and fainter on a short sleeve (they used to run through the band, little crosses)
   {const e=wd-15;g.strokeStyle=`rgba(150,138,204,${(.15+.35*KL).toFixed(3)})`;g.lineWidth=1.5;g.lineCap='round';for(const[o,l0]of[[.35,.42],[-.25,.3]]){const l=Math.max(0,e)*l0,q=[sx+ux*(e-l)+nx*o*20,sy+uy*(e-l)+ny*o*20],z=[sx+ux*e+nx*o*rC*.9,sy+uy*e+ny*o*rC*.9];g.beginPath();g.moveTo(q[0],q[1]);g.quadraticCurveTo((q[0]+z[0])/2+nx*3*sgn*KL,(q[1]+z[1])/2+ny*3*sgn*KL,z[0],z[1]);g.stroke()}}
   g.restore();
   g.strokeStyle=ln;g.lineWidth=3;g.lineCap='round';

   const cvr=cl(S.cover.x,0,1),hap=gHappy()&&cvr<=.35;  // over her eyes (a password): the usual sleeve with its scalloped cuff, so the cuff sits under the paw (user, with a picture)
   if(!hap){const tr=wd-12;g.save();g.translate(sx+ux*tr,sy+uy*tr);g.rotate(ang+Math.PI/2);g.strokeStyle='rgba(176,168,216,.9)';g.lineWidth=2.6;g.beginPath();g.moveTo(-rC+4,0);g.lineTo(rC-4,0);g.stroke();
   g.fillStyle='#d9d6ea';g.beginPath();g.arc(0,0,3.2,0,7);g.fill();g.strokeStyle=ln;g.lineWidth=1.2;g.stroke();g.restore();
   g.save();g.translate(wx,wy);g.rotate(ang+Math.PI/2);g.fillStyle='#fbfaff';g.strokeStyle=ln;g.lineWidth=2.4;
   for(let k=-2;k<=2;k++){g.beginPath();g.arc(k*8.6,0,8.8,0,7);g.fill();g.stroke()}g.beginPath();g.ellipse(0,-1,19.5,6.8,0,0,7);g.fill();g.restore();}
   // happy (paws up at her chest, like 大肥鱼): the cuff is a frill that only peeks out just above and below the paw
   else{g.save();g.translate(tx,ty);g.fillStyle='#fbfaff';g.strokeStyle=ln;g.lineWidth=1.8;for(const sy of[-1,1]){g.beginPath();g.ellipse(0,sy*18.4,9.5,7.2,0,0,7);g.fill();g.stroke()}g.restore()}
   // (covering her eyes: the same round paw in her skin colour and the same size as when she is patted; fingers, a shaded and a
   // milky white one were all rejected, user: 要和皮肤是一个颜色，就用开心的那个手的动作，只不过遮住眼睛)
   const sq=Math.max(0,S.lift.x)*.3;g.save();g.translate(tx,ty);g.rotate(ang);g.fillStyle=cvr>.35?'#fdf1ec':'#fde9e0';/* #fdf1ec: sampled from her face */g.strokeStyle='#4a3a48';g.lineWidth=2.6;
   g.beginPath();g.ellipse(0,0,19.6*(1+sq*.14),19.6*(1-sq*.1),0,0,7);g.fill();g.stroke();g.rotate(-ang);/* the highlight stays upper left however the arm turns */g.fillStyle='rgba(255,255,255,.72)';g.beginPath();g.arc(-5,-5,5,0,7);g.fill();g.restore();
   // The shoulder: the arm has its own, round and as wide as the arm (user: 不要刻意把手臂的末端变细以兼容肩膀), and a circle that stays put however the arm
   // turns. Beside her neck a bit of the art's bare shoulder stays (user: 稍微留原来的肩膀，留一点点然后去拼接新的手); its line
   // (GSL, also in gpt_body_bare.png) runs onto this circle as a tangent at angle GST[i], and the outline below is drawn through both.
   const tE=hap?1:1-9/Math.max(wd,30);
   g.strokeStyle=ln;g.lineWidth=3;g.lineCap=g.lineJoin='round';g.beginPath();
   if(up){for(let k=16;k>=0;k--){const p=pt(out,tE*k/16);k<16?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])}
    const d=Math.atan2(-uy,-ux);let q=d-a0;while(q>Math.PI)q-=2*Math.PI;while(q<-Math.PI)q+=2*Math.PI;for(let k=1;k<12;k++){const b=a0+Math.sign(q)*Math.PI*k/12;g.lineTo(sx+rSh*Math.cos(b),sy+rSh*Math.sin(b))}for(let k=0;k<=16;k++){const p=pt(-out,tE*k/16);g.lineTo(p[0],p[1])}g.stroke();return}
   {const p=pt(out,tE);g.moveTo(p[0],p[1]);for(let k=11;k>=1;k--){const q=pt(out,tQ+(tE-tQ)*k/12);g.lineTo(q[0],q[1])}for(const q of top)g.lineTo(q[0],q[1]);
    const l=GSL[i];g.lineTo(l[0][0],l[0][1]+by*.5);g.lineTo(l[1][0],l[1][1]+by);g.quadraticCurveTo(l[2][0],l[2][1]+by,l[3][0],l[3][1]+by)}
   g.stroke();
   // the inner side has no black line beside her body (user: 内侧还是不要画黑线了, after trying one up to the neck), only a faint lilac edge; the ink
   // comes in softly further on. Its colour depends only on how far along the line it is from her neck, never on how the arm is bent, or it
   // changes colour while she moves (user)
   {const P=innPts(tE);let d=0;for(let k=1;k<P.length;k++){const a=P[k-1],b=P[k],l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(l/2));for(let j=0;j<n;j++){const q=cl((d+l*(j+.5)/n-INK0)/INK1,0,1),e=q*q*(3-2*q),m=(u,v)=>Math.round(u+(v-u)*e);
     g.strokeStyle=`rgb(${m(207,63)},${m(201,58)},${m(232,92)})`;g.lineWidth=2.4+.6*e;g.beginPath();g.moveTo(a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n);g.lineTo(a[0]+(b[0]-a[0])*(j+1)/n,a[1]+(b[1]-a[1])*(j+1)/n);g.stroke()}d+=l}g.strokeStyle=ln;g.lineWidth=3}}
  // G娘's eye motion, more like real eyes: a big change of target is a quick saccade with a little overshoot, small changes are
  // followed smoothly (pursuit), and while fixating there is a tiny microsaccade now and then
  const GZT=[0,0],EYF={x:0,y:0,next:0},EYS={x:new Sp(6.5,.55),y:new Sp(6.5,.55)};let EYT=-1;
  function gptEyeStep(){const dt=EYT<0?0:Math.min(.05,T-EYT);EYT=T;if(!dt)return;
   const dx=GZT[0]-EYF.x,dy=GZT[1]-EYF.y;
   if(Math.hypot(dx,dy*1.3)>.16){EYF.x=GZT[0];EYF.y=GZT[1];EYF.next=T+.5+Math.random()*.9}
   else{const q=1-Math.exp(-2.6*dt);EYF.x+=dx*q;EYF.y+=dy*q;
    if(T>EYF.next){EYF.x+=(Math.random()-.5)*.05;EYF.y+=(Math.random()-.5)*.04;EYF.next=T+.6+Math.random()*1.1}}
   EYS.x.to(EYF.x,dt);EYS.y.to(EYF.y,dt)}
  // the look of someone who has typed too long (user: 眼神能不能更换一下，不然感觉有点奇怪 — sweating with her calm everyday eyes). All inside the art's eye
  // openings, its lashes on top, so there are no drawn lids: 3 wide eyes with small trembling irises, 4 dull ones almost without a spark, sunk low, 5 slowly turning
  // spirals (tried beside it: squeezed shut, × ×, > <)
  function tiredEyes(g){const L=JOY.tier,pth=q=>{g.beginPath();const n=q.length;for(let k=0;k<=n;k++){const a=q[k%n],b=q[(k+1)%n],m=[(a[0]+b[0])/2,(a[1]+b[1])/2];k?g.quadraticCurveTo(a[0],a[1],m[0],m[1]):g.moveTo(m[0],m[1])}g.closePath()};
   for(const e of GSOCK){const[ex,ey,rx0,ry0]=e.i;g.save();pth(e.p);g.clip();const sg=g.createLinearGradient(0,262,0,308);sg.addColorStop(0,'#c9c4da');sg.addColorStop(.28,'#ece9f3');sg.addColorStop(1,'#fcfbfe');g.fillStyle=sg;g.fillRect(ex-42,256,84,58);
    if(L===3){const x=ex-e.s*2+Math.sin(T*31+e.s)*.8,y=ey+1.5+Math.sin(T*37)*.6,a=11.5,b=12.5;g.fillStyle='#4c4880';g.beginPath();g.ellipse(x,y,a,b,0,0,7);g.fill();const q=g.createLinearGradient(0,y-b,0,y+b);q.addColorStop(0,'#5a5690');q.addColorStop(.5,'#8a86c4');q.addColorStop(1,'#cfccec');g.fillStyle=q;g.beginPath();g.ellipse(x,y,a*.85,b*.86,0,0,7);g.fill();g.fillStyle='rgba(52,46,100,.95)';g.beginPath();g.ellipse(x,y,a*.36,b*.4,0,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(x-3.6,y-4.6,3,0,7);g.fill()}
    else if(L===4){const x=ex-e.s*1.5,y=ey+7,a=rx0*.96,b=ry0*.92;g.fillStyle='#544f88';g.beginPath();g.ellipse(x,y,a,b,0,0,7);g.fill();const q=g.createLinearGradient(0,y-b,0,y+b);q.addColorStop(0,'#625d98');q.addColorStop(.55,'#8f8ac0');q.addColorStop(1,'#c3bfe2');g.fillStyle=q;g.beginPath();g.ellipse(x,y,a*.9,b*.9,0,0,7);g.fill();g.fillStyle='rgba(72,66,120,.75)';g.beginPath();g.ellipse(x,y,a*.36,b*.42,0,0,7);g.fill();
     const d=g.createLinearGradient(0,262,0,290);d.addColorStop(0,'rgba(84,74,134,.42)');d.addColorStop(1,'rgba(84,74,134,0)');g.fillStyle=d;g.fillRect(ex-42,256,84,36);g.fillStyle='rgba(255,255,255,.5)';g.beginPath();g.arc(x-5,y-7,2.3,0,7);g.fill()}
    else{g.translate(ex,ey);g.rotate(T*1.6*e.s);g.strokeStyle='#7d74b8';g.lineWidth=2.8;g.lineCap='round';g.beginPath();for(let a=0;a<=Math.PI*5;a+=.15){const q=1.2+a*1.15;a?g.lineTo(Math.cos(a)*q,Math.sin(a)*q):g.moveTo(q,0)}g.stroke()}
    g.restore()}
   g.drawImage(GB.over,GBX[0],GBX[1])}
  // the face without eyes: the art's shut ones with skin over their lashes, for eyes that are drawn freely (nothing of the art's lashes is left above them)
  function bareEyes(g){g.drawImage(GB.blink,GBX[0],GBX[1]);for(const e of GSOCK){const x=e.i[0]+e.s*2,y=293;g.save();g.translate(x,y);g.scale(1,.43);const q=g.createRadialGradient(0,0,24,0,0,41);q.addColorStop(0,'#fdf1ec');q.addColorStop(.72,'#fdf1ec');q.addColorStop(1,'rgba(253,241,236,0)');g.fillStyle=q;g.beginPath();g.arc(0,0,41,0,7);g.fill();g.restore()}}
  // angry (user, 2026-12-16, for 砸键盘: 不要用三角眼，要用愤怒的表情): the upper lashes slant down toward her nose and cut into small glaring irises, brows the same way, a flush
  // 哼歌 (user, 2026-12-16: 能不能再加一个哼歌的表情; the first one, rocking like a metronome with her fists up, a note and an open mouth on every beat: 不够自然). Now as one hums to oneself:
  // a small slow sway that starts and ends softly, her head's lean a little behind her body; the tune has long and short notes (HMT) and her mouth goes with it; her paws stay
  // where they rest, one taps along; a note floats off only on the long ones; for a moment she opens her eyes and watches one go
  let HMU=-9,HMN=0,HMX=0,HMO=0;const HMB=.62,HMT=[.4,.7,1,1.65,2.25,2.55,2.85,3.45,4.2,4.5,4.8,5.45],HMF=[[.4,1,'n',36],[1.65,1,'m',40],[2.85,-1,'n',33],[3.5,1,'n',42],[4.8,-1,'m',37],[5.45,1,'n',34]],
   hum=()=>T<GEXT&&GEX==='hum',humOpen=()=>T-HMU>3.35&&T-HMU<4.75,sm=u=>{u=cl(u,0,1);return u*u*(3-2*u)},humEnv=()=>sm((T-HMU)/1)*sm((GEXT-T)/.8),humPh=()=>(T-HMU)/(HMB*4)*Math.PI*2;
  function humStep(dt){if(!hum()){HMX*=Math.exp(-5*dt);HMO=0;return}const u=T-HMU;HMX=Math.sin(humPh())*(.78+.22*Math.sin(u*.9+1))*humEnv();
   let on=-9,len=.3;for(let i=0;i<HMT.length;i++)if(HMT[i]<=u){on=HMT[i];len=(HMT[i+1]??6.1)-on}const a=u-on,want=on<0?0:(len>.5?1:.42)*sm(a/.1)*(1-sm((a-len*.45)/(len*.5)));HMO+=(want-HMO)*(1-Math.exp(-20*dt));
   while(HMN<HMF.length&&HMF[HMN][0]<=u){const[,sd,k,z]=HMF[HMN];POOF.push({k,x:415+GSW.x+sd*(192+Math.random()*20),y:565+Math.random()*24,vx:sd*(36+Math.random()*16),vy:-205-Math.random()*45,c:['#8d7ce6','#f08ab8','#6aaef2'][HMN%3],z,t:T,l:2.1,r:Math.random()*6});HMN++}}
  /** one paw taps along (0…1 up), not while she watches the note */
  const humTap=()=>{if(humOpen())return 0;const c=((T-HMU)/HMB)%1;return(c<.62?sm(c/.62):1-((c-.62)/.38)**2)*humEnv()};
  // 假装生气 (user, 2026-12-16: 再加一个装可爱的，假装生气的表情): not angry at all — her own eyes, only a little tilted, looking away (哼) and then stealing a look at you; puffed, pink
  // cheeks, a pout, both little fists shaking in front of her. HUF: since when, HGX: where her eyes are
  let HUF=-9,HGX=0,HGY=0;const huff=()=>T<GEXT&&GEX==='huff';
  function huffStep(dt){if(!huff())return;const u=T-HUF;const k=1-Math.exp(-15*dt),peek=u>1.35&&u<2.15;HGX+=((peek?.05:-.42)-HGX)*k;HGY+=((peek?-.12:.3)-HGY)*k}
  /** her brows: short, soft strokes drawn together, thick toward her nose; they twitch a little with each 哼 */
  function huffBrows(g,u=T-HUF,k=1){const w=cl(u/.16,0,1)*k,tw=Math.sin(T*15)*.6;g.save();g.lineJoin='round';for(const e of GSOCK){g.save();g.translate(e.i[0]-e.s*3,249+tw);g.scale(e.s,1);g.rotate(-.34*w);g.beginPath();g.moveTo(-16,-1.2);g.quadraticCurveTo(-15,-4,-9,-4.2);g.quadraticCurveTo(6,-4.6,18,1);g.quadraticCurveTo(5,-.4,-9,1.6);g.quadraticCurveTo(-15,2.4,-16,-1.2);g.closePath();g.fillStyle='#8a7fb4';g.fill();g.restore()}g.restore()}
  /** her cheeks blown up, and the little 哼 of breath beside her mouth (art px) */
  function drawHuff(g){if(!huff())return;const u=T-HUF,p=cl(u/.22,0,1)*cl((GEXT-T)/.15,0,1)*(1+.05*Math.sin(T*9));if(p<=0)return;g.save();g.lineCap=g.lineJoin='round';
   // round with light and a warm shade under them, no line and no gloss (user: 腮帮子…有点不自然); the flush is the one she always has, a little more of it
   for(const[x,y,m]of[[211,315,-1],[328,314,1]]){g.save();g.translate(x,y);g.scale(p,p);
    g.save();g.scale(1,.8);let q=g.createRadialGradient(0,-3,6,0,0,25);q.addColorStop(0,'rgba(255,250,247,.75)');q.addColorStop(.62,'rgba(255,244,239,.35)');q.addColorStop(.82,'rgba(240,184,176,.11)');q.addColorStop(1,'rgba(240,184,176,0)');g.fillStyle=q;g.beginPath();g.arc(0,0,25,0,7);g.fill();g.restore();
    g.save();g.translate(m*2,-2);g.scale(1,.62);q=g.createRadialGradient(0,0,0,0,0,23);q.addColorStop(0,'rgba(250,140,160,.52)');q.addColorStop(.5,'rgba(250,140,160,.3)');q.addColorStop(1,'rgba(250,140,160,0)');g.fillStyle=q;g.beginPath();g.arc(0,0,23,0,7);g.fill();g.restore();g.restore()}
   for(const t0 of[.18,2.3]){const v=(u-t0)/.75;if(v<=0||v>=1)continue;const e=1-(1-v)**2;g.globalAlpha=.95*Math.min(1,v*6)*(1-v**2);g.fillStyle='#fff';g.strokeStyle='#9d93cf';g.lineWidth=2.5;for(const[dx,dy,r]of[[0,0,7],[11,-5,9.5],[22,1,7]]){g.beginPath();g.arc(292+e*38+dx*(.6+e*.5),331+dy*(.7+e*.4),r*(.55+e*.6),0,7);g.stroke()}for(const[dx,dy,r]of[[0,0,7],[11,-5,9.5],[22,1,7]]){g.beginPath();g.arc(292+e*38+dx*(.6+e*.5),331+dy*(.7+e*.4),r*(.55+e*.6)-.6,0,7);g.fill()}}
   g.restore()}
  // dazed: 三角眼 as the user means it (with a picture: 三角眼是这种) — > < inside the art's own eye openings, its lashes on top; they tremble a little
  function dazeEyes(g){const pth=q=>{g.beginPath();const n=q.length;for(let k=0;k<=n;k++){const a=q[k%n],b=q[(k+1)%n],m=[(a[0]+b[0])/2,(a[1]+b[1])/2];k?g.quadraticCurveTo(a[0],a[1],m[0],m[1]):g.moveTo(m[0],m[1])}g.closePath()};
   for(const e of GSOCK){const m=e.s;g.save();pth(e.p);g.clip();const sg=g.createLinearGradient(0,262,0,308);sg.addColorStop(0,'#c9c4da');sg.addColorStop(.28,'#ece9f3');sg.addColorStop(1,'#fcfbfe');g.fillStyle=sg;g.fillRect(e.i[0]-42,256,84,58);
    g.translate(e.i[0]+Math.sin(T*9+m)*.7,e.i[1]+1);g.strokeStyle='#5f5890';g.lineWidth=5;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(m*11,-10);g.lineTo(-m*9,0);g.lineTo(m*11,10);g.stroke();g.restore()}
   g.drawImage(GB.over,GBX[0],GBX[1])}
  // knocked: > < while it hurts, × × while her ghost is out, shut for a moment before she comes to
  function koEyes(g){const t=T-KO.t;if(t>2.5){g.drawImage(GB.blink,GBX[0],GBX[1]);return}bareEyes(g);g.save();g.lineCap=g.lineJoin='round';g.strokeStyle='#3d3552';g.lineWidth=5.4;
   for(const e of GSOCK){const x=e.i[0]+e.s*2,y=286,m=e.s,j=t<.95?Math.sin(T*40+m)*.9:0;g.beginPath();if(t<.95){g.moveTo(x+m*16+j,y-12);g.quadraticCurveTo(x,y-5,x-m*15+j,y);g.quadraticCurveTo(x,y+4,x+m*16+j,y+12)}else{g.moveTo(x-12,y-12);g.lineTo(x+12,y+12);g.moveTo(x+12,y-12);g.lineTo(x-12,y+12)}g.stroke()}g.restore()}
  /** the bump on her head, a little bun (art px), and at first the flash where she was hit */
  function drawBump(g){if(!koOn())return;const t=T-KO.t,s=KO.s,u=Math.max(0,t-.14),k=t<.14?0:t<2.5?1-Math.exp(-6.5*u)*Math.cos(13*u):Math.max(0,1-((t-2.5)/.4)**2),[bx,by,br]=s==='right'?[322,92,.42]:s==='left'?[212,96,-.42]:[262,72,-.04];
   g.save();g.lineJoin=g.lineCap='round';
   if(KO.hard&&k>.02){g.save();g.translate(bx,by);g.rotate(br);const w=1+.04*Math.sin(T*7);g.scale(1.25*k*w,1.25*k*(2-w));g.beginPath();g.moveTo(-30,9);g.bezierCurveTo(-37,-24,-17,-42,0,-42);g.bezierCurveTo(17,-42,37,-24,30,9);g.quadraticCurveTo(0,19,-30,9);g.closePath();
    const q=g.createLinearGradient(0,-42,0,12);q.addColorStop(0,'#ff9fac');q.addColorStop(.5,'#ffc9c6');q.addColorStop(1,'#fff0ea');g.fillStyle=q;g.fill();g.lineWidth=3;g.strokeStyle='#9a5f72';g.stroke();
    g.lineWidth=2.2;g.strokeStyle='rgba(176,92,112,.75)';g.beginPath();for(const a of[-1,0,1]){g.moveTo(a*3,-36);g.quadraticCurveTo(a*11,-31,a*14,-20)}g.stroke();g.fillStyle='rgba(255,255,255,.8)';g.beginPath();g.ellipse(-15,-16,4.4,8,.5,0,7);g.fill();
    if(t<1.5){g.strokeStyle='#f0708a';g.lineWidth=3.4;g.globalAlpha=Math.min(1,(1.5-t)*3);for(const a of[-.75,0,.75]){const q0=50+3*Math.sin(T*18);g.beginPath();g.moveTo(Math.sin(a)*q0,-Math.cos(a)*q0);g.lineTo(Math.sin(a)*(q0+10),-Math.cos(a)*(q0+10));g.stroke()}}g.restore()}
   if(t<.3){const v=t/.3,[x,y]=s==='right'?[418,120]:s==='left'?[116,120]:[268,42],R=(30+62*Math.sqrt(v));g.globalAlpha=1-v*v;g.translate(x,y);g.rotate(.3);g.beginPath();for(let i=0;i<20;i++){const a=i*Math.PI/10,q=i%2?R*.52:R*(i%4?.82:1);g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}g.closePath();g.fillStyle='#fff6cf';g.fill();g.lineWidth=4;g.strokeStyle='#f2b64c';g.stroke()}
   g.restore()}
  function gptEyes(g){gptEyeStep();// KuroCat's 大肥鱼 eyes: the art's lashes/outline stay; a moving iris is painted inside each opening, recoloured silver-lilac
   const shut=Math.max(cl(S.lid.x,0,1),mode==='sleep'?1:cl(S.sleep.x,0,1),SLP.lid>.8||joyShut()?1:0);
   const ex=gExpr();
   if(ex==='dizzy'){// @_@: white eyes with a turning spiral each, the art's lashes on top
    const pth=q=>{g.beginPath();const n=q.length;for(let k=0;k<=n;k++){const a=q[k%n],b=q[(k+1)%n],m=[(a[0]+b[0])/2,(a[1]+b[1])/2];k?g.quadraticCurveTo(a[0],a[1],m[0],m[1]):g.moveTo(m[0],m[1])}g.closePath()};
    for(const e of GSOCK){g.save();pth(e.p);g.clip();g.fillStyle='#fbfaff';g.fillRect(e.i[0]-40,250,80,70);
     g.translate(e.i[0],e.i[1]);g.rotate(T*7*e.s);g.strokeStyle='#6d62b8';g.lineWidth=2.6;g.lineCap='round';g.beginPath();
     for(let a=0;a<=Math.PI*5.2;a+=.15){const r=1.2+a*1.15;a?g.lineTo(Math.cos(a)*r,Math.sin(a)*r*1.05):g.moveTo(r,0)}g.stroke();g.restore()}
    g.drawImage(GB.over,GBX[0],GBX[1]);return}
   if(ex==='ko'){koEyes(g);return}if(ex==='daze'){dazeEyes(g);return}if(ex==='smash'&&!(shut>.5)){openEyes(g,0,.12,false);huffBrows(g,T-SMA,1.12);return}if(ex==='hum'){if(humOpen()&&!(S.lid.x>.5)){const w=sm((T-HMU-3.45)/1.1);openEyes(g,.12+.4*w,.1-.72*w,false)}else if(GB.x.happy)g.drawImage(GB.x.happy,GFB[0],GFB[1]);else g.drawImage(GB.blink,GBX[0],GBX[1]);return}if(ex==='huff'&&!(shut>.5)){openEyes(g,HGX,HGY,false);huffBrows(g);return}
   if(ex==='happy'&&(GB.x.happy||GB.happy)){GB.x.happy?g.drawImage(GB.x.happy,GFB[0],GFB[1]):g.drawImage(GB.happy,GBX[0],GBX[1]);return}  // gpt_x_happy: recut like the others (the old patch broke the bangs / side locks, user)
   if(ex&&GB.x[ex]&&(GXC[ex]||!(shut>.5))){g.drawImage(GB.x[ex],GFB[0],GFB[1]);return}
   if(JOY.tier>2&&!ex&&!joyShut()&&!(shut>.5&&T-JOY.sw<.2)){tiredEyes(g);return}  /* (a blink while the face changes; tired eyes don't blink otherwise) */
   if(shut>.5||S.fse.x>.5){g.drawImage(GB.blink,GBX[0],GBX[1]);return}
   if(GORIG&&GB.x.orig&&!ex&&mode!=='surprise'){g.drawImage(GB.x.orig,GFB[0],GFB[1]);return}  // now and then: the art's own eyes (they don't follow the cursor)
   openEyes(g,cl(EYS.x.x,-1.08,1.08),cl(EYS.y.x,-1.08,1.08),mode==='surprise')}
  /** her everyday eyes, open: the art's lashes, our irises looking toward gx0, gy0 */
  function openEyes(g,gx0,gy0,sur){const gx=gx0*13,gy=gy0*(gy0<0?6:5);
   const path=q=>{g.beginPath();const n=q.length;for(let k=0;k<=n;k++){const a=q[k%n],b=q[(k+1)%n],m=[(a[0]+b[0])/2,(a[1]+b[1])/2];k?g.quadraticCurveTo(a[0],a[1],m[0],m[1]):g.moveTo(m[0],m[1])}g.closePath()};
   for(const e of GSOCK){g.save();path(e.p);g.clip();
    const sg=g.createLinearGradient(0,262,0,308);sg.addColorStop(0,'#c4bfd6');sg.addColorStop(.3,'#e9e6f1');sg.addColorStop(.6,'#f7f6fb');sg.addColorStop(1,'#fbfafd');g.fillStyle=sg;g.fillRect(e.i[0]-40,258,80,54);
    const k=sur?.84:1,out=gx0*e.s>0?Math.min(1,Math.abs(gx0)):0,cx=e.i[0]+gx0*(gx0*e.s>0?(e.s<0?17:8):6),cy=e.i[1]+gy-(e.s<0?out*2:0),rx=e.i[2]*k*(1-.13*Math.min(1,Math.abs(gx0))),ry=e.i[3]*k*(1-.04*Math.min(1,Math.abs(gx0)))*(1-.06*Math.min(1,Math.abs(gy0))),hx=cx-gx0*2.5,hy=cy-(gy0>0?gy0*2:gy0*1.5);// catchlights: the same spot on both irises (light from the upper left), lagging the gaze a little
    g.fillStyle='#4c4880';g.beginPath();g.ellipse(cx,cy,rx,ry,0,0,7);g.fill();
    const ig=g.createLinearGradient(cx,cy-ry*.92,cx,cy+ry*.92);ig.addColorStop(0,'#5a5690');ig.addColorStop(.36,'#7a76b4');ig.addColorStop(.66,'#a7a4d8');ig.addColorStop(.88,'#e2e0f6');ig.addColorStop(1,'#c6c3e4');
    g.fillStyle=ig;g.beginPath();g.ellipse(cx,cy,rx*.91,ry*.91,0,0,7);g.fill();
    g.fillStyle='rgba(232,230,252,.6)';g.beginPath();g.ellipse(cx,cy+ry*.44,rx*.62,ry*.3,0,0,7);g.fill();
    const px=cx+gx*.22,py=cy+gy*.22-1;g.fillStyle='rgba(78,72,130,.85)';g.beginPath();g.ellipse(px,py,rx*.38,ry*.46,0,0,7);g.fill();
    g.fillStyle='rgba(56,50,104,.9)';g.beginPath();g.ellipse(px,py,rx*.2,ry*.24,0,0,7);g.fill();
    g.fillStyle='rgba(60,54,110,.34)';g.beginPath();g.ellipse(cx,cy-ry*.72,rx*.95,ry*.48,0,0,7);g.fill();
    g.fillStyle='rgba(255,255,255,.97)';g.beginPath();g.arc(hx-4,hy-ry*.5,4.6,0,7);g.fill();
    g.fillStyle='rgba(250,250,255,.8)';g.beginPath();g.arc(hx+6,hy+ry*.32,2,0,7);g.fill();g.restore()}
   g.drawImage(GB.over,GBX[0],GBX[1]);
   // only a very faint lower edge: in anime eyes the eye white has no line at the bottom (user, with references)
   for(const e of GSOCK){const lo=e.s<0?[[187.2,280],[187.6,284],[188.3,287.3],[190.5,291.9],[194,296.1],[198.5,299.9],[204,302.9],[211,304.6],[220,304.6],[229,302.9],[235,299.5],[238,296.1],[240,291.9],[241,287.7],[241.2,281]]:[[360,274],[360,281],[357,290],[352,297],[343,302],[331,303],[320,301],[312,296],[307,288],[305,279]];
    const a0=lo[0],a1=lo[lo.length-1],lg=g.createLinearGradient(a0[0],a0[1],a1[0],a1[1]);lg.addColorStop(0,'rgba(150,140,190,0)');lg.addColorStop(.25,'rgba(150,140,190,.2)');lg.addColorStop(.75,'rgba(150,140,190,.2)');lg.addColorStop(1,'rgba(150,140,190,0)');
    g.save();g.strokeStyle=lg;g.lineWidth=1.2;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(lo[0][0],lo[0][1]);for(let k=1;k<lo.length-1;k++){const m=[(lo[k][0]+lo[k+1][0])/2,(lo[k][1]+lo[k+1][1])/2];g.quadraticCurveTo(lo[k][0],lo[k][1],m[0],m[1])}g.lineTo(a1[0],a1[1]);g.stroke();g.restore()}}
  const y0g=566;
  function gptMouth(g){// 小黑's mouth shapes (drawFace), scaled onto GPT's face where the art has its tiny mouth
   g.save();g.translate(269,322);g.scale(.78,.78*joyMouth());g.translate(-415.5,-566);g.lineCap=g.lineJoin='round';
   const ex=gExpr(),xm=ex&&(GXAUTO&&FX&&FX.art===ex||!(FX&&(FX.mouth||FX.mo)))?GXM[ex]:null;
   // asleep: her mouth stands open a little and goes up and down with the bubble (user: 稍微张嘴而且要跟泡泡大小一样有起伏)
   if(SLP.bub>.05&&!ex){const b=SLP.bub,u=slpBr(),rx=4.4+(1+2.6*u)*b,ry=1.5+(1+5.2*u)*b;g.beginPath();g.ellipse(415.5,566+ry*.35,rx,ry,0,0,7);g.fillStyle='#b9656f';g.fill();g.save();g.clip();g.fillStyle='#ee9aa2';g.beginPath();g.ellipse(415.5,566+ry*1.25,rx*.85,ry*.7,0,0,7);g.fill();g.restore();g.strokeStyle='#8f555d';g.lineWidth=2.5;g.beginPath();g.ellipse(415.5,566+ry*.35,rx,ry,0,0,7);g.stroke();g.restore();return}
   // a file held out to her, and when she has it: a small closed smile (user: 接文件的时候嘴巴不要张那么开)
   if(offering()&&!ex||ex==='happy'&&T<OSM){const y=566;g.strokeStyle='#94606a';g.lineWidth=2.7;g.beginPath();g.moveTo(404.5,y-.5);g.quadraticCurveTo(409.5,y+4,415.5,y+3.6);g.quadraticCurveTo(421.5,y+4,426.5,y-1);g.stroke();g.restore();return}
   if(ex==='hum'){const o=HMO,y=565+o*.6,w=9.6-4.6*o,up=3.2*(1-o),d=3.4+3.6*o;g.beginPath();g.moveTo(415.5-w,y-up*.5);g.bezierCurveTo(415.5-w*.5,y+3.2*(1-o)-3.6*o,415.5+w*.5,y+3.2*(1-o)-3.6*o,415.5+w,y-up*.5);g.bezierCurveTo(415.5+w*.95,y+d,415.5-w*.95,y+d,415.5-w,y-up*.5);g.closePath();if(o>.08){g.fillStyle=`rgba(214,128,140,${Math.min(1,o*2)})`;g.fill()}g.strokeStyle='#8f5560';g.lineWidth=2.5;g.stroke();g.restore();return}
   if(ex==='huff'){const y=565+Math.sin(T*9)*.5;g.strokeStyle='#8f5560';g.lineWidth=3;g.beginPath();g.moveTo(405.5,y+5);g.quadraticCurveTo(409,y-3.5,415.5,y-3.5);g.quadraticCurveTo(422,y-3.5,425.5,y+5);g.stroke();g.lineWidth=2.2;g.strokeStyle='rgba(176,106,118,.8)';g.beginPath();g.moveTo(412,y+10.5);g.quadraticCurveTo(415.5,y+12,419,y+10.5);g.stroke();g.restore();return}
   if(ex==='smash'){const y=566,u=T-SMA;if(u>SMT[5]+.16){/* puffing after it */g.strokeStyle='#8a5a60';g.lineWidth=2.8;g.beginPath();g.moveTo(404,y+3);g.quadraticCurveTo(415.5,y-6,427,y+3);g.stroke();g.restore();return}
    if(smUp()<.45){const p=()=>rr(g,401,y-6,29,15,6);p();g.fillStyle='#fffdfc';g.fill();g.strokeStyle='#8a4a55';g.lineWidth=2.5;g.stroke();g.lineWidth=1.5;g.beginPath();g.moveTo(402,y+1.5);g.lineTo(429,y+1.5);for(const x of[408.5,415.5,422.5]){g.moveTo(x,y-5);g.lineTo(x,y+8)}g.stroke();g.restore();return}
    const b=.35+.65*smUp(),p=()=>{g.beginPath();g.moveTo(403,y-5);g.quadraticCurveTo(415.5,y-9,428,y-5);g.quadraticCurveTo(433,y+4+7*b,430,y+7+8*b);g.quadraticCurveTo(415.5,y+11+9*b,401,y+7+8*b);g.quadraticCurveTo(398,y+4+7*b,403,y-5);g.closePath()};p();g.fillStyle='#b4505c';g.fill();g.save();g.clip();g.fillStyle='#f39aa5';g.beginPath();g.ellipse(415.5,y+13+7*b,11,7,0,0,7);g.fill();g.fillStyle='#fffdfc';g.fillRect(398,y-10,36,6.5);g.restore();p();g.strokeStyle='#8a4a55';g.lineWidth=2.6;g.stroke();g.restore();return}
   if(ex==='ko'||ex==='daze'){const y=566,t=T-KO.t;if(ex==='ko'&&t<.95){const b=.5+.5*Math.sin(T*22),p=()=>{g.beginPath();g.moveTo(405,y+9+b*3);g.quadraticCurveTo(404,y-6,415.5,y-7);g.quadraticCurveTo(427,y-6,426,y+9+b*3);g.quadraticCurveTo(415.5,y+13+b*3,405,y+9+b*3);g.closePath()};p();g.fillStyle='#b4505c';g.fill();g.save();g.clip();g.fillStyle='#f39aa5';g.beginPath();g.ellipse(415.5,y+13,8,6,0,0,7);g.fill();g.restore();p();g.strokeStyle='#8a4a55';g.lineWidth=2.6;g.stroke()}
    else if(ex==='ko'&&t<2.5){g.fillStyle='#f39aa5';g.strokeStyle='#8a5a60';g.lineWidth=2.3;g.beginPath();g.moveTo(417,y);g.bezierCurveTo(416,y+11,428,y+11,427,y-1);g.closePath();g.fill();g.stroke();g.lineWidth=2.8;g.beginPath();g.moveTo(402,y+1);g.bezierCurveTo(406,y-4,411,y-3,415,y);g.quadraticCurveTo(422,y+2.5,430,y-2);g.stroke()}
    else{g.strokeStyle='#8a5a60';g.lineWidth=2.7;g.beginPath();g.moveTo(404,y+1);g.bezierCurveTo(407,y-4,411,y-4,414,y);g.bezierCurveTo(417,y+4,421,y+4,424,y);g.bezierCurveTo(426,y-3,428,y-3,430,y-1);g.stroke()}g.restore();return}
   if(xm&&xm!=='grin'&&xm!=='smile'){const y=566;g.strokeStyle='#8a5a60';g.lineWidth=2.4;g.beginPath();
    if(xm==='tent'){g.moveTo(410.5,y+2);g.quadraticCurveTo(415.5,y-3.5,420.5,y+2)}                       // a tiny ʌ (asking, reading)
    else if(xm==='puff'){g.moveTo(408,y+2.5);g.quadraticCurveTo(411,y-.5,413,y-1.5);g.quadraticCurveTo(415.5,y-4,418,y-1.5);g.quadraticCurveTo(420,y-.5,423,y+2.5)} // a pouty ε, ends flicked out (pat)
    else if(xm==='cat'){g.moveTo(401,y-1);g.quadraticCurveTo(408,y+5,414,y+1.5);g.quadraticCurveTo(417,y+.5,419,y+2);g.quadraticCurveTo(425,y+5,431,y-3.5)} // a smug, slightly wavy smile (proud)
    else if(xm==='wavy'){g.moveTo(404,y+1);g.bezierCurveTo(407,y-4,411,y-4,414,y);g.bezierCurveTo(417,y+4,421,y+4,424,y);g.bezierCurveTo(426,y-3,428,y-3,430,y-1)} // a wobbly mouth (dizzy)
    else if(xm==='o'){g.fillStyle='#e7a0a4';g.beginPath();g.ellipse(415.5,y,4.6,4,0,0,7);g.fill();g.lineWidth=2}          // a little round "o" (listening)
    g.stroke();g.restore();return}
   // the two joyful typing faces, after two pictures of 大肥鱼 the user gave: 1 a thin, shallow smile; 2 an open laugh with a strip of teeth and a tongue
   if(JOY.tier>2&&!gHappy()&&!ex){const y=566;
    if(JOY.tier===5){g.strokeStyle='#8a5a60';g.lineWidth=2.8;g.beginPath();g.moveTo(402,y+1);g.bezierCurveTo(405.5,y-5,410,y-5,413,y);g.bezierCurveTo(416.5,y+5,421,y+5,424,y);g.bezierCurveTo(426.5,y-4,429,y-4,431,y-1);g.stroke()}
    else{const b=JOY.tier===4?.5+.5*Math.sin(T*6.2):.5+.5*Math.sin(T*9),rx=JOY.tier===4?8.2+b:5.4,ry=JOY.tier===4?4.2+4.6*b:2+2*b,p=()=>{g.beginPath();g.ellipse(415.5,y+ry*.4,rx,ry,0,0,7)};p();g.fillStyle='#b9656f';g.fill();g.save();g.clip();g.fillStyle='#f0a0a6';g.beginPath();g.ellipse(415.5,y+ry*1.3,rx*.85,ry*.75,0,0,7);g.fill();g.restore();p();g.strokeStyle='#8a5560';g.lineWidth=2.5;g.stroke()}
    g.restore();return}
   if(JOY.tier&&JOY.tier<3&&!gHappy()&&(ex==='happy'||!ex&&JOY.open&&mode==='idle')){const y=566;
    if(JOY.tier===1){g.strokeStyle='#94606a';g.lineWidth=2.7;g.beginPath();g.moveTo(401.5,y-.5);g.bezierCurveTo(406,y+3.6,411,y+3.9,415,y+3.2);g.bezierCurveTo(421,y+3.6,426,y+1.6,430,y-2.6);g.stroke()}
    else{const p=()=>{g.beginPath();g.moveTo(398.5,y-5);g.quadraticCurveTo(415.5,y-2,432.5,y-6);g.bezierCurveTo(433.5,y+8,426,y+17.5,416,y+17.5);g.bezierCurveTo(405,y+17.5,398,y+8,398.5,y-5);g.closePath()};
     p();g.fillStyle='#c0808a';g.fill();g.save();g.clip();g.fillStyle='#f2a5a8';g.beginPath();g.ellipse(416,y+15,11.5,9.5,0,0,7);g.fill();g.fillStyle='#fffdfc';g.beginPath();g.moveTo(396,y-8);g.lineTo(435,y-8);g.lineTo(433,y-.5);g.quadraticCurveTo(415.5,y+3,398,y+.5);g.closePath();g.fill();g.restore();
     p();g.strokeStyle='#8a5560';g.lineWidth=2.5;g.stroke()}
    g.restore();return}
   if(gHappy()||xm==='grin'){g.fillStyle='#b4505c';g.strokeStyle='#8a4a55';g.lineWidth=2.6;g.beginPath();g.moveTo(403,y0g-3);g.quadraticCurveTo(415.5,y0g,428,y0g-3);g.bezierCurveTo(427,y0g+12,421,y0g+18,415.5,y0g+18);g.bezierCurveTo(410,y0g+18,404,y0g+12,403,y0g-3);g.closePath();g.fill();
    g.save();g.clip();g.fillStyle='#f39aa5';g.beginPath();g.ellipse(415.5,y0g+17,8,6,0,0,7);g.fill();g.restore();g.stroke();g.restore();return}
   const y=566,o=Math.max(cl(S.mo.x,0,1),mode==='surprise'?.35:0),shy=mode==='shy'?cl(S.shy.x,0,1):0,fm=S.fse.x>.5?'grin':mode==='idle'&&FX&&FX.mouth;g.strokeStyle='#9c5a60';g.lineWidth=3.8;
   if(o>.12){g.beginPath();g.ellipse(415.5,y,9+o*2,3+o*8,0,0,7);g.fillStyle='#b45f68';g.fill();g.save();g.clip();if(o>.6){g.fillStyle='#f08a94';g.beginPath();g.ellipse(415.5,y+10,9,6,0,0,7);g.fill()}g.restore();g.beginPath();g.ellipse(415.5,y,9+o*2,3+o*8,0,0,7);g.stroke()}
   else{g.beginPath();if(fm==='smile'){g.moveTo(407,y-2);g.quadraticCurveTo(415.5,y+6,424,y-2)}else if(fm==='grin'){g.moveTo(403,y-3);g.quadraticCurveTo(415.5,y+15,428,y-3);g.quadraticCurveTo(415.5,y+1,403,y-3);g.fillStyle='#b45f68';g.fill()}
    else if(fm==='hmm'){g.moveTo(405,y+3);g.quadraticCurveTo(415,y+2,426,y-4)}else if(fm==='pout'){g.moveTo(408,y+3);g.quadraticCurveTo(415.5,y-4,423,y+3)}else if(fm==='smirk'){g.moveTo(405,y);g.quadraticCurveTo(414,y+3,427,y-4)}
    else if(fm==='wavy'||mode==='meh'){g.moveTo(401,y+2);g.bezierCurveTo(405,y-5,411,y-5,415.5,y);g.bezierCurveTo(420,y+5,426,y+5,430,y-2)}else if(shy>.4||xm==='smile'){g.moveTo(404,y-2);g.quadraticCurveTo(415.5,y+7,427,y-2)}else{g.lineWidth=3.2;g.moveTo(411,y+1);g.lineTo(420,y+1)}g.stroke()  /* resting mouth: a short flat line, corners not turned up (user) */}
   g.restore()}
  let GM=null;
  // ---- GPT at the keyboard, KuroCat 大肥鱼 style (dafeiyuRenderer / catEngine, MIT): no table, body cut by an invisible line
  // just below the keyboard's far edge, a white trapezoid keyboard seen from her side, a round mouse left of it, a slapping tail
  const KDS=1.3,KDM=1.7,kdPersp=ly=>.96+.08*(ly+74)/148,GSW={x:0,v:0,t:0},GTL={x:0,v:0,t:0},GTT={x:0,y:0,ok:false};let TK=0,WPH=0;  // WPH: the spade's own wag phase — changing a sin(t·f)'s f while t is large made it twitch (user)
  buildKb('toy');
    // TK: how far the tail is tucked away behind her (idle, user)
  // using the mouse (KuroCat mouseShift): her whole upper body slides and tilts toward it, so the paw doesn't stretch across
  function gswStep(dt){const mu=gMouseBusy(),both=gBoth(),idle=T-lastKey>.55;
   // to the mouse at once, also right after a key: her body goes there and takes the paw along (it used to wait .8 s while the arm stretched, user)
   if(both){if(!LKB||T-lastKey>.3)GSW.t=GBS;GTL.t=-.07}else if(mu){GSW.t=GMS;GTL.t=-.1}else if(idle){GSW.t=T-lastKey<1.8&&!phoneOn()?HB:-30*IDP.x;GTL.t=-.05*IDP.x+SLP.a}/* with one arm long she leans a little over to her mouse (user) */GDV.t=mu?(both?GDIVE*.7:GDIVE):idle?5*IDP.x+SLP.dy+(phoneOn()?0:(SLP.lv===2||mode==='sleep'?.15:1)*Math.sin(IDP.ph+=dt*Math.PI*2/(2.5+.45*Math.sin(T*.37)))*6.35):KDIP+JOY.hop;  // idle she goes gently up and down, not from side to side (user: 闲置的时候把从左右晃动改成上下)
  
   // (the lean of it is added further down, never to GTL.t itself: while you type nothing sets that anew, so it grew frame by frame and she toppled over, user: 像有几帧会让人物倒下去)
   let jt=0;if(JOY.k>.01){if(JOY.tier===5){GSW.t=JOY.sx;GTL.t=0}GDV.t=(JOY.tier===5?0:GDV.t)+JOY.dy;jt=JOY.a}  // tired: sinking, worn out: on the board
   // to the mouse and back her body is as quick as the paw it carries (GSF: 3.4 × the spring, ~.12 s); typing sways as before
   if(mu!==GMU){GMU=mu;GMT=T}const GSF=T-GMT<.5&&!DIZ&&!HELD?3.4:1;
   // still dizzy after being put back at her desk: she sways in slow, uneven circles until it wears off (user)
   if(DIZ&&!HELD){GTL.t=Math.sin(T*2.3)*.075+Math.sin(T*3.7)*.02;GSW.t=Math.sin(T*1.15)*16;GDV.t=Math.max(0,Math.sin(T*2.3+1.2))*6}
   // lying against a screen edge: no mouse lean / typing slide / dizzy sway — they moved her face under her own paws (left edge) or away from them (right edge) (user)
   // held up: none of them either — the press that starts a drag is also a mouse click, so the mouse lean slid her away from under the cursor
   if(phoneOn()&&idle&&!DIZ){GSW.t=PHONE.x*12;GTL.t=PHONE.x*.022+Math.sin(T*2.6)*.008}  /* leaning along a little with her phone */if(covering()&&!DIZ){GSW.t=0;GDV.t=0;GTL.t=Math.sin(T*1.5)*.01+(T-PKEY<.24?Math.sin(T*40)*.016:0)}  /* she holds still, hardly more than breathing (user: 不要像开心那样晃动) */if(EDGE||HELD){GSW.t=0;GTL.t=0;GDV.t=0}
   if(EDGE||HELD||DIZ||covering()||koOn())jt=0;
   if(koOn()){const t=KO.hard?T-KO.t:Math.min(.94,(T-KO.t)*1.1),d=KO.s==='left'?1:KO.s==='right'?-1:.6;GSW.t=0;GDV.t=t<.95?6:t<2.4?50+Math.sin(T*2.1)*3:0;GTL.t=t<.95?.045*d+Math.sin(T*34)*.018*Math.max(0,1-t*1.6):t<2.4?.105*d:0}smashStep();if(hum()&&!phoneOut()){GSW.t=HMX*24;GTL.t=Math.sin(humPh()-.55)*.06*humEnv();GDV.t=3.4*humEnv()*Math.cos(humPh()*2-.5)+2}if(huff()&&!phoneOut()){GSW.t=HGX*12;GTL.t=HGX*.05;GDV.t+=-Math.abs(Math.sin(T*7.5))*(T-HUF<.9?9:0)}if(WIP>0){const u=cl((T-WIP-.1)/.3,0,1);GDV.t=-13*u;GTL.t=-.05*u*(wipeKey().x>KC?1:-1)}if(smashing()){GSW.t=0;GTL.t=0;GDV.t=T-SMA>SMT[5]?16:mix(14,-7,smUp())}if(HAUL){GDV.x=GDV.t=HAUL.dip;GDV.v=0}const n=Math.max(1,Math.ceil(dt*240)),h=dt/n;
   for(let i=0;i<n;i++){GSW.v+=((GSW.t-GSW.x)*GSF*160-GSW.v*Math.sqrt(GSF)*18)*h;GSW.x+=GSW.v*h;GTL.v+=((GTL.t+jt-GTL.x)*GSF*180-GTL.v*Math.sqrt(GSF)*17)*h;GTL.x+=GTL.v*h;GDV.v+=((GDV.t-GDV.x)*GSF*100-GDV.v*Math.sqrt(GSF)*20)*h;GDV.x+=GDV.v*h}}
  // the invisible line: everything of her (body, the tail behind her) is cut along the keyboard's tilted far edge
  const dke=()=>DKV*DKV*(3-2*DKV);  // the desk coming back, eased in and out
  function kdClip(g,st){const c=Math.cos(ROT),sn=Math.sin(ROT),ly=(-74+16)*KDS+(1-st)*600+(1-dke())*340,P=x=>[KC+c*x-sn*ly,KYd+KB*3+sn*x+c*ly],l=P(-KBW*kdPersp(-74)*KDS),rr=P(KBW*kdPersp(-74)*KDS),
    // left of the board the cut runs lower, through the mouse's lower half, so her body goes down behind the mouse instead of ending above it (user); fixed — it doesn't follow the mouse's wiggle (user)
    ll=l[1]+Math.max(0,MYc+(KFACE==='user'?4:28)/* facing you: level with the top of the ⇪ key (user: 挪到⬆️的上面) */-(KYd+KB*3-sn*KBW*kdPersp(-74)*KDS+c*(-74+16)*KDS));
   g.beginPath();g.moveTo(-1200,ll);g.lineTo(l[0]-4,ll);g.lineTo(l[0],l[1]);g.lineTo(rr[0],rr[1]);g.lineTo(1400,rr[1]);g.lineTo(1400,-2000);g.lineTo(-1200,-2000);g.closePath();g.clip()}
  // a pressed key lights up in her colours, by where it is on the board: pink on the left over violet to sky blue on the right (user: the orange
  // didn't go with her); `deep` = the same hue for the key's side, the bubble's border and text. Gives [r, g, b]
  const HUES=[[0,[255,150,200],[206,84,146]],[.5,[170,136,255],[112,82,208]],[1,[112,190,255],[52,128,206]]];
  function keyHue(u,deep){u=cl(u,0,1);const i=u<.5?0:1,a=HUES[i],b=HUES[i+1],t=(u-a[0])/.5,k=deep?2:1;return[0,1,2].map(j=>mix(a[k][j],b[k][j],t)|0)}
  const hex3=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),blend=(h,c,t)=>{const a=hex3(h);return`rgb(${a.map((v,i)=>mix(v,c[i],t)|0).join(',')})`};
  // The board with its letters is kept as a picture (KBB0) and drawn anew only when the board itself changes; keys that are lit are drawn over it. Writing all the
  // letters for every picture took two thirds of the graphics work, each time the mouse moved (user: 这个画图能不能不要实时的…缓存优化)
  const KBB0=(()=>{const c=document.createElement('canvas');return{c,g:styled(c.getContext('2d'),'desk'),q:''}})();
  function deskK(g,base=false){const ln='#3a3550',kept=ONE&&!base,swp=!!SWP&&!base&&!BRK,swx=swp?swX(cl((T-SWP.t)/SWD,0,1)):0;
   if(swp){g.save();swSide(g,swx,false);g.drawImage(SWP.c,4,700+KB*3,1122,442);g.restore();g.save()}
   if(kept){const l=L.desk,q=[ALL.k,ALL.x-l.x,ALL.y-l.y,l.w1,l.h1,KFACE,KBID,KC.toFixed(2),KYd.toFixed(2),ROT.toFixed(5)].join();
    if(q!==KBB0.q){KBB0.q=q;const o=KBB0.g;if(KBB0.c.width!==l.w1||KBB0.c.height!==l.h1){KBB0.c.width=l.w1;KBB0.c.height=l.h1}o.setTransform(1,0,0,1,0,0);o.clearRect(0,0,KBB0.c.width,KBB0.c.height);o.setTransform(ALL.k,0,0,ALL.k,ALL.x-l.x,ALL.y-l.y);o.lineCap=o.lineJoin='round';deskK(o,true)}
    if(swp)swSide(g,swx,true);
    if(!BRK){const m=g.getTransform();g.save();g.setTransform(1,0,0,1,0,0);g.drawImage(KBB0.c,m.e-(ALL.x-l.x),m.f-(ALL.y-l.y)+KB*3*ALL.k);g.restore()}}
   if(swp&&!kept)swSide(g,swx,true);
   const brk=!!BRK&&!base;if(brk)brokenBoard(g,kept);
   g.save();g.translate(KC,KYd+(base?0:KB*3));g.rotate(ROT);g.scale(KDS,KDS);
   const tw=KBW*kdPersp(-74),bw=KBW*kdPersp(KBB),body=(e=0)=>{g.beginPath();g.moveTo(-tw-e,-74-e);g.lineTo(tw+e,-74-e);g.lineTo(bw+e,KBB+e);g.lineTo(-bw-e,KBB+e);g.closePath()};
   // (no shadow under the board or the mouse, user: 把键盘和鼠标的阴影都去掉; the board's lower side face went too, it read as one)
   const bg=g.createLinearGradient(0,-74,0,KBB);bg.addColorStop(0,'#dcd8ea');bg.addColorStop(1,'#d0cbe1');if(!kept&&!brk){body();g.fillStyle=bg;g.fill();g.lineWidth=4;g.strokeStyle=ln;g.stroke()}
   // keycaps like KuroCat's: white tops on a darker plate, a thin side face, small gaps, no outlines, and a bold dark legend
   // filling ~70 % of the cap (user: the old fine keys were unreadable)
   g.textAlign='center';g.textBaseline='middle';const FONT='ui-rounded,"SF Pro Rounded",-apple-system,"PingFang SC",system-ui,sans-serif';  /* ui-rounded: macOS WebKit's rounded system font, clearer digits */
   if(!brk)for(const k of keys){const pa=base?0:k.held?1:Math.max(0,1-(T-k.up)*5);if(kept&&pa<=0)continue;const lit=pa>.14,ly=kLy(k),ps=kdPersp(ly),kx=kDx(k)*ps,kw=k.w*ps,y=ly+pa*2.6,r=Math.min(4.5,k.h*.22),
     n=[...k.lb].length,mod=n>1||k.w>KBU*1.3||'⇧⌃⌥⌘⇪⌫↵⇥⌦'.includes(k.lb||'_');
    const acc=(k.c.length===1&&'WASD↵'.includes(k.c))||k.c==='n↵';  // W A S D + Enter (main and numpad): lilac accent keys (user: 偏紫色一点; KuroCat has orange ones)
    if(kept){g.fillStyle=bg;g.fillRect(kx-kw/2-.7,ly-k.h/2-.7,kw+1.4,k.h+4)}  // the kept picture shows it up
    const u=.5+kx/(2*tw),hu=lit?keyHue(u):null,e=cl(pa*1.25,0,1);  // fades back smoothly
    g.fillStyle=lit?blend(acc?'#8c7bcf':'#a9a2c2',keyHue(u,1),e):acc?'#8c7bcf':'#a9a2c2';rr(g,kx-kw/2,ly-k.h/2+2.6,kw,k.h,r);g.fill();
    if(lit){g.save();g.shadowColor=`rgba(${hu.join(',')},${(.95*e).toFixed(2)})`;g.shadowBlur=13*(ONE?ALL.k:L.desk.k)*KDS}  // a soft glow around it
    g.fillStyle=lit?blend(acc?'#b9aaf0':mod?'#efecf8':'#ffffff',hu,e):acc?'#b9aaf0':mod?'#efecf8':'#ffffff';rr(g,kx-kw/2,y-k.h/2,kw,k.h-pa*2.6,r);g.fill();if(lit)g.restore();
    if(k.lb){const dg=/^[0-9]$/.test(k.lb),f=Math.min(Math.min(k.h*(dg?.8:.72),KBU*(dg?.66:.58))*(n>2?.62:n>1?.8:1),kw*.92/(n*.6));  // digits a size up (user: 数字不够清晰)
     g.save();g.translate(kx,y-pa*1.3+.4);if(KFACE!=='user')g.rotate(Math.PI);g.font=`800 ${f.toFixed(1)}px ${FONT}`;g.fillStyle=g.strokeStyle=lit?blend(acc?'#ffffff':'#2f2b45',[255,255,255],cl(e*1.6-.3,0,1)):acc?'#ffffff':'#2f2b45';g.lineWidth=f*.075;g.lineJoin='round';g.strokeText(k.lb,0,0);g.fillText(k.lb,0,0);g.restore()}}  /* a thin stroke in the same colour thickens the tiny glyphs */
   if(base){g.restore();return}
   {const c=cl(S.cover.x,0,1);if(c>.03){// the frosted plate (KuroCat: 'privacy.keys_hidden'), in her lilac; always readable for you
     const iw=tw-5,jw=bw-5;g.globalAlpha*=c;g.beginPath();g.moveTo(-iw,-69);g.lineTo(iw,-69);g.lineTo(jw,KBB-5);g.lineTo(-jw,KBB-5);g.closePath();const pg=g.createLinearGradient(0,-69,0,KBB);pg.addColorStop(0,'rgba(122,108,196,.80)');pg.addColorStop(1,'rgba(98,84,172,.86)');g.fillStyle=pg;g.fill();g.lineWidth=3;g.strokeStyle='rgba(226,217,255,.9)';g.stroke();
     g.save();g.clip();g.fillStyle='rgba(255,255,255,.13)';g.beginPath();g.moveTo(-iw*.72,-74);g.lineTo(-iw*.38,-74);g.lineTo(-iw*.62,KBB);g.lineTo(-iw*.96,KBB);g.closePath();g.fill();g.restore();
     const my=(KBB-74)/2,dots=T-PKEY<.35;const zt=1.3;g.save();g.translate(0,my);g.scale(zt,zt);g.translate(0,-my);g.font=`800 25px ${FONT}`;const tx0='不偷看',tw0=g.measureText(tx0).width,wd=34+tw0,x0=-wd/2;g.fillStyle=g.strokeStyle='#ffffff';
     rr(g,x0,my-5,22,17,4);g.fill();g.lineWidth=3.6;g.beginPath();g.arc(x0+11,my-6,6.5,Math.PI,0);g.stroke();g.fillStyle='#7466bd';g.beginPath();g.arc(x0+11,my+3,2.6,0,7);g.fill();
     g.fillStyle='#ffffff';g.textAlign='left';g.fillText(tx0,x0+34,my+1);if(dots)for(let i=0;i<3;i++){g.beginPath();g.arc(x0+34+tw0+14+i*13,my+1,3.8,0,7);g.fill()}g.restore()}}
   g.restore();
   if(swp){g.restore();g.save();g.translate(0,KB*3);g.beginPath();for(const p of[SWP.old,bdPoly()]){p.forEach((q,n)=>n?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath()}g.clip();
    const X=swx+94-.3*(915-600),gr=g.createLinearGradient(X-75,915-22,X+62,915+18);gr.addColorStop(0,'rgba(165,148,249,0)');gr.addColorStop(.45,'rgba(190,172,255,.75)');gr.addColorStop(.62,'rgba(255,255,255,.96)');gr.addColorStop(.78,'rgba(150,205,255,.6)');gr.addColorStop(1,'rgba(150,205,255,0)');g.fillStyle=gr;g.fillRect(-100,700,1400,460);g.restore()}
   g.save();g.translate(0,KB*3);
   for(let i=RIP.length-1;i>=0;i--){const r=RIP[i],a=T-r.t;if(a>.6){RIP.splice(i,1);continue}g.globalAlpha=Math.max(0,1-a/.6);g.strokeStyle=r.c||'#b7a8f0';g.lineWidth=r.k?3.4:4;for(const k of r.k?[r.k]:[1,.45]){g.beginPath();g.ellipse(r.x,r.y,(14+a*150)*k,(14+a*150)*k*.55,0,0,7);g.stroke()}g.globalAlpha=1}
   for(let i=DROPS.length-1;i>=0;i--){const d=DROPS[i],a=T-d.t;if(a>.76){DROPS.splice(i,1);continue}g.globalAlpha=1-a/.76;g.fillStyle='#d6ccff';g.beginPath();g.arc(d.x+d.vx*a,d.y+d.vy*a+420*a*a,5.5,0,7);g.fill();g.globalAlpha=1}
   g.restore();
   // round mouse, buttons on her side (top), so her left button is on the screen right
   const mx=MXc+MO.x,my=MYc+MO.y,lp=Math.max(0,1-(T-MB.l)*5.8),rp=Math.max(0,1-(T-MB.r)*5.8),rx=27,ry=35;
   g.save();g.translate(mx,my);g.rotate(ROT*.5);g.scale(KDM,KDM);
   // drawn as your own mouse (buttons away from you, L on the left); turned toward her it is the same mouse turned round (user: 鼠标方向也要同步)
   if(KFACE!=='user')g.rotate(Math.PI);
   const egg=()=>{g.beginPath();g.ellipse(0,0,rx,ry,0,0,7)};egg();const mg=g.createLinearGradient(-rx,-ry,rx,ry);mg.addColorStop(0,'#ffffff');mg.addColorStop(1,'#e4e1ee');g.fillStyle=mg;g.fill();
   g.save();egg();g.clip();for(const[p,sx,c]of[[lp,-1,'#ff9acb'],[rp,1,'#78bfff']])if(p>.02){g.globalAlpha=.75*p;g.fillStyle=c;g.fillRect(sx>0?0:-rx,-ry,rx,ry-4)}g.globalAlpha=1;
   g.strokeStyle='rgba(60,54,90,.45)';g.lineWidth=1.6;g.beginPath();g.moveTo(-rx,-3);g.quadraticCurveTo(0,1,rx,-3);g.moveTo(0,-ry);g.lineTo(0,-2);g.stroke();
   g.fillStyle='#3a3d48';rr(g,-3.5,-26,7,13,3.5);g.fill();g.fillStyle='#8a8f9e';rr(g,-2.3,-25,4.6,10,2.3);g.fill();
   g.font='800 11px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=rp>.16?'#ffffff':'rgba(54,58,68,.5)';g.fillText('R',12,-13);g.fillStyle=lp>.16?'#ffffff':'rgba(54,58,68,.5)';g.fillText('L',-12,-13);g.restore();
   egg();g.lineWidth=3;g.strokeStyle=ln;g.stroke();g.restore()}
  // the tail (KuroCat drawWhaleTail, as a white dragon tail): root behind her right hip; idle it peeks out on her right,
  // a slap arcs it up over her hair and down onto the key; the arc + spade tip are redrawn in front of the keyboard
  // Lifted off her desk (dragged) it is the same tail (user: 类似敲键盘那样的尾巴 — neither the fat vector one nor the art's own big one): `FR` 0…1
  // takes root, bend and tip over to a tail that comes out from behind her dress and hangs DOWN (user: 不要拎起来的时候朝上), mostly hidden, only its end and the spade peeking out (user: 不要刻意漏出来这么多尾巴), all of it behind her. Her body is then
  // `gpt_body_free.png`: the art's dress hem, hair lock and wing edge complete, where `gpt_body.png` ends in a cut the desk and tail hide
  function gptTailK(dt){wipeStep();const fr0=1-dke(),FR=fr0*fr0*(3-2*fr0),ta=T-TAP.t,TE=TAP.big?.5:.26,R=TAPR=ta<.065?ta/.065*(2-ta/.065):ta<TE?1:ta<TE+.22?1-((ta-TE)/.22)**2:0;
   if(!TAP.hit&&ta>=.065&&TAP.k){const k=TAP.k;if(TAP.big)slam(k);k.t=T;k.held=true;k.auto=T+(TAP.big?.5:.2);TAP.hit=true;BOB=Math.min(1.1,BOB+.5);KB=Math.max(KB,Math.min(1.2,KB+.45));RIP.push({x:k.x,y:k.y,t:T});for(let i=0;i<3;i++)DROPS.push({x:k.x,y:k.y-8,vx:(Math.random()-.5)*160,vy:-150-Math.random()*120,t:T});S.roll.v-=.3}
   const gb=L.gtail.begin(),gf=L.gtailf.begin();
   if(GM){const hp=gHappy(),rt=GM.transformPoint(new DOMPoint(mix(392,424,FR),mix(438,500,FR))),wag=Math.sin(WPH+=dt*(hp?4.2:JOY.wf)*(1.6-.9*TK))*(hp?.34:JOY.wa)+S.tail.x*.3,c0=Math.cos(ROT),s0=Math.sin(ROT),lx=Math.min(KBW*.82*KDS,492+175*KDS-KC),/* standby over the board, but no further out than on the classic board */lyy=-30*KDS,ix=KC+c0*lx-s0*lyy,iy=KYd+s0*lx+c0*lyy-26+Math.sin(tailPh)*7-wipeUp(),
     tuckOn=FR>0||T-TAP.t>1.2&&WIP<0&&!hp;/* also while her paws type: it only comes out when it has something to hit */TK+=((tuckOn?1:0)-TK)*(1-Math.exp(-(tuckOn?3:14)*dt));const sw=Math.sin(tailPh*.7),ix2=mix(ix,rt.x+160+sw*16,TK),iy2=mix(iy,rt.y+4+Math.cos(tailPh*.7)*7-Math.abs(sw)*6,TK),  /* idle: the tucked tail sways (user) */  /* tucked: a short arch beside her wing, the tip peeking out (user: not all hidden) */
     
     sf=Math.sin(tailPh*.9),ft=GM.transformPoint(new DOMPoint(485+sf*6,566-Math.abs(sf)*2)),fc=GM.transformPoint(new DOMPoint(478+sf*2,508)),
     tx=mix(TAP.k&&R>0?mix(ix2,TAP.k.x,R):mix(ix2,rt.x+150,WIP>0?wipeUp()/235:0),ft.x,FR),ty=mix(TAP.k&&R>0?mix(iy2,TAP.k.y,R):iy2,ft.y,FR),q=1-Math.exp(-(TAP.big&&ta<.5?95:36)*dt);
    if(!GTT.ok){GTT.x=tx;GTT.y=ty;GTT.ok=true}GTT.x+=(tx-GTT.x)*q;GTT.y+=(ty-GTT.y)*q;tailPh+=dt*(hp?4.2:1.4);
    WU+=(wipeUp()/235-WU)*(1-Math.exp(-70*dt));if(WU<.004)WU=0;
    const X=GTT.x,Y=GTT.y,cx=mix(mix(mix(Math.min(BX[2]-70,Math.max(rt.x+120+cl(rt.x+80-X,0,90)*.6,X+46)),rt.x+112+Math.sin(tailPh*.7-.6)*10,TK),rt.x+186,WU),fc.x,FR),cy=mix(mix(mix(Math.min(rt.y-46,Y-118),rt.y-78,TK),rt.y+34,WU),fc.y,FR),P=[];
    for(let i=0;i<=14;i++){const t=i/14*.94,u=1-t,x=u*u*rt.x+2*u*t*cx+t*t*X,y=u*u*rt.y+2*u*t*cy+t*t*Y,dx=2*u*(cx-rt.x)+2*t*(X-cx),dy=2*u*(cy-rt.y)+2*t*(Y-cy),l=Math.hypot(dx,dy)||1;
     P.push({x,y,nx:-dy/l,ny:dx/l,r:t<.14?24+t/.14*9:33*(1-(t-.14)/.86*.5)})}
    const ang=Math.atan2(Y-cy,X-cx)+wag*(1-R)*(1+TK*1.5)-.08*R;
    const draw=(g,from,tip)=>{const ln='#3a3550';g.save();g.lineCap=g.lineJoin='round';
      if(tip&&R>.25){g.fillStyle='rgba(40,30,70,.2)';g.beginPath();g.ellipse(X,Y+8,40,18,0,0,7);g.fill()}
      const sg=g.createLinearGradient(rt.x,rt.y,X,Y);sg.addColorStop(0,'#d8d3ec');sg.addColorStop(.3,'#f4f2fb');sg.addColorStop(1,'#ffffff');
      g.beginPath();g.moveTo(P[from].x+P[from].nx*P[from].r,P[from].y+P[from].ny*P[from].r);for(let i=from+1;i<P.length;i++)g.lineTo(P[i].x+P[i].nx*P[i].r,P[i].y+P[i].ny*P[i].r);for(let i=P.length-1;i>=from;i--)g.lineTo(P[i].x-P[i].nx*P[i].r,P[i].y-P[i].ny*P[i].r);g.closePath();g.fillStyle=sg;g.fill();
      g.save();g.clip();g.strokeStyle='rgba(140,128,196,.5)';g.lineWidth=2;for(let i=Math.max(2,from);i<P.length-1;i++){const p=P[i],a=Math.atan2(p.ny,p.nx)-Math.PI/2;for(const j of[-.45,.45]){g.beginPath();g.arc(p.x+p.nx*p.r*j,p.y+p.ny*p.r*j,p.r*.42,a+.5,a+Math.PI-.5);g.stroke()}}
       g.fillStyle='rgba(150,140,200,.22)';g.beginPath();for(let i=from;i<P.length;i++)g.lineTo(P[i].x-P[i].nx*P[i].r,P[i].y-P[i].ny*P[i].r);for(let i=P.length-1;i>=from;i--)g.lineTo(P[i].x-P[i].nx*P[i].r*.3,P[i].y-P[i].ny*P[i].r*.3);g.fill();g.restore();
      g.strokeStyle=ln;g.lineWidth=3.6;for(const sd of[1,-1]){g.beginPath();for(let i=Math.max(1,from);i<P.length;i++){const x=P[i].x+sd*P[i].nx*P[i].r,y=P[i].y+sd*P[i].ny*P[i].r;i===Math.max(1,from)?g.moveTo(x,y):g.lineTo(x,y)}g.stroke()}
      g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=5;g.beginPath();for(let i=Math.max(2,from);i<P.length;i++){const x=P[i].x+P[i].nx*P[i].r*.4,y=P[i].y+P[i].ny*P[i].r*.4;i===Math.max(2,from)?g.moveTo(x,y):g.lineTo(x,y)}g.stroke();
      if(tip){g.translate(X,Y);g.rotate(ang);const s=1.35+R*.15;g.scale(s,s);g.beginPath();g.moveTo(-10,-8);g.quadraticCurveTo(4,-28,22,-20);g.quadraticCurveTo(30,-9,44,0);g.quadraticCurveTo(30,9,22,20);g.quadraticCurveTo(4,28,-10,8);g.closePath();
       const fg=g.createRadialGradient(4,0,2,10,0,40);fg.addColorStop(0,'#ffffff');fg.addColorStop(1,'#d9d3f0');g.fillStyle=fg;g.fill();g.lineWidth=2.6;g.strokeStyle=ln;g.stroke();
       g.strokeStyle='rgba(150,138,206,.6)';g.lineWidth=1.4;g.beginPath();g.moveTo(-4,-3);g.quadraticCurveTo(12,-12,24,-14);g.moveTo(-4,3);g.quadraticCurveTo(12,12,24,14);g.moveTo(0,0);g.lineTo(34,0);g.stroke()}
      g.restore()};
    let fr;{const mx=Math.max(...P.map(q=>q.x))-rt.x,th=WU>.02?58:T-TAP.t<.5?Math.min(96,mx*.75):96;fr=mx>20?P.findIndex(q=>q.x>rt.x+th):-1}  /* tapping a key close to her it still comes round in front, or you don't see who hit it */
    L.gtailf.off=fr<0||DKV<.5;if(L.gtailf.off){draw(gb,0,true);L.gtail.end();L.gtailf.end();return}  // tucked away behind her: nothing in front
    if(fr<1)fr=1;draw(gb,0,false);draw(gf,fr,true);
    // the front part starts softly where the tail leaves her hair (the back part continues it underneath)
    {const a=P[fr],b=P[Math.min(P.length-1,fr+3)],fg=gf.createLinearGradient(a.x,a.y,b.x,b.y);fg.addColorStop(0,'rgba(0,0,0,1)');fg.addColorStop(1,'rgba(0,0,0,0)');
     gf.save();gf.globalCompositeOperation='destination-out';gf.fillStyle=fg;gf.beginPath();gf.arc(a.x,a.y,70,0,7);gf.fill();gf.restore()}}
   L.gtail.end();L.gtailf.end()}
  function gptArms(dt){if(!EDGE)GSHO[0]=GSHO[1]=null;drawArms(dt,true);const g=L.arms.begin();if(GM){const inv=GM.inverse(),st=cl(S.seat.x,0,1);g.save();g.transform(GM.a,GM.b,GM.c,GM.d,GM.e,GM.f);
    for(const i of[0,1]){if(i===PHONE.w&&PHONE.back&&PHONE.up>=.02)continue;/* (in front of her phone: drawPhoneHand) */const h=hand[i],w=inv.transformPoint(new DOMPoint(h.x,h.y)),r=GHAND[i],sgn=i?1:-1,rx=r[0]+Math.sin(T*1.3+i)*.6*sgn,ry=r[1]+Math.sin(T*1.9)*.6-S.lift.x*2;
     gptArm(g,i,mix(rx,w.x,st),mix(ry,w.y,st))}g.restore()}L.arms.end()}
  function drawGptB(g,dt){const br=Math.sin(T*1.9),K=GK,base=g.getTransform(),st=cl(S.seat.x,0,1);
   g.save();if(st>.02&&DKV>.02)kdClip(g,st);
   {const py=965;g.translate(415+GSW.x*st,py+GDV.x*st);g.rotate(GTL.x*st);g.translate(-415,-py)}
   // held up by the head: a pendulum hanging from where you grabbed her (GRAB). The window's position (DRG, logical pt) is
   // smoothed by a critically damped follower, and its acceleration and speed drive the swing — she lags behind when you
   // speed up, trails a little while you move, swings back and settles when you stop — and stretches / squashes a little when
   // you lift / lower her (user: dragging should feel soft and smooth; the old per-event kicks were jerky)
   {HSC+=((HELD&&NODESK?1:0)-HSC)*(1-Math.exp(-7*dt));const hk=1-.1*HSC,sa=swingLim(hk);  // lifted: she eases down to 90 % around the grab point, room to swing
    const n=Math.max(1,Math.ceil(dt*240)),h=dt/n,w=26,on=HELD&&T-DRG.t<1.5;for(let i=0;i<n;i++){
     const ax=w*w*(DRG.tx-DRG.px)-2*w*DRG.vx,ay=w*w*(DRG.ty-DRG.py)-2*w*DRG.vy;DRG.vx+=ax*h;DRG.vy+=ay*h;DRG.px+=DRG.vx*h;DRG.py+=DRG.vy*h;
     // near the canvas edge (per side, from swingLim) a soft wall pushes back and soaks up speed, so a hard swing slows and bounces instead of leaving the window
     const lim=SWG.x>0?sa[0]:sa[1],over=Math.max(0,Math.abs(SWG.x)-lim*.75)*Math.sign(SWG.x);
     SWG.v+=(-SWG.x*30-SWG.v*(HELD?2.6:5)-over*320-(over*SWG.v>0?SWG.v*10:0)+(on?cl(ax*.0014+DRG.vx*.004,-18,18):0))*h;SWG.x+=SWG.v*h;
     SQ.v+=(-SQ.x*150-SQ.v*12+(on?cl(-DRG.vy*.016-ay*.0004,-14,14):0))*h;SQ.x+=SQ.v*h}  /* dragged up: a little taller, down: a little flatter, for as long as she moves (speed) with a small bounce on starts / stops (acceleration); diagonal = both with the swing (user) */
    SWG.x=cl(SWG.x,-sa[1],sa[0]);SQ.x=cl(SQ.x,-.09,.09);
    // at her desk (it stays while you drag her, user) she doesn't hang: her upper body, rooted behind the keyboard, lags the other way round —
    // the head stays behind when you set off — and stretches / ducks a little when you go up / down
    if(DKV>.5&&!EDGE){if(Math.abs(SWG.x)>1e-4||Math.abs(SQ.x)>1e-4){const a=.15*Math.tanh(SWG.x*3.2);g.translate(415,985);g.rotate(-a);g.scale(1-SQ.x*.3,1+SQ.x*.6);g.translate(-415,-985)}}
    else if(Math.abs(SWG.x)>1e-4||Math.abs(SQ.x)>1e-4||HSC>.002){g.translate(GRAB[0],GRAB[1]);g.rotate(SWG.x);g.scale((1-SQ.x*.5)*hk,(1+SQ.x)*hk);g.translate(-GRAB[0],-GRAB[1])}}
   g.save();g.translate(415-GX*K+S.lx.x,1010-640*K+(drop()-LOW)*.2+S.lz.x*4);g.scale(K,K);
   g.translate(GPIV[0],640);g.rotate(S.roll.x*.15);g.translate(-GPIV[0],-640);g.translate(S.sway.x*.5,S.bounce.x*1.2);
   GM=base.inverse().multiply(g.getTransform());
     // standing, or lifted off her desk (dragged): the free tail behind her
   g.save();g.translate(0,-br*.6);g.drawImage(GB.body,0,0);g.restore();GBR=br;
   const head=()=>{};  // the head stays put on her body: turning / tilting / bobbing the cut-out head looked odd (user)
   g.save();head();g.drawImage(GB.head,0,0);
   const ex0=gExpr(),hapX=ex0==='happy',bl=hapX?0:Math.max(cl(S.cover.x,0,1)*.55,mode==='shy'?cl(S.shy.x,0,1):0,cl(S.fbl.x,0,1),ex0==='shy'?1:0);  // not the petting 'shy' (it outlasts the happy face and left a blush behind, user)  // the happy eyes from the art bring their own blush: no drawn one on top (user: two blushes)
   const shyX=ex0==='shy';  // 害羞: a bigger, deeper flush with /// hatches (drawn, user)
   if(bl>.02)for(const[x,y]of[[201,311],[339,309]]){const R=shyX?25:19,A=shyX?.62:.42*bl,rg=g.createRadialGradient(x,y,0,x,y,R);rg.addColorStop(0,`rgba(246,132,156,${A})`);rg.addColorStop(.55,`rgba(246,132,156,${A*.6})`);rg.addColorStop(1,'rgba(246,132,156,0)');
    g.save();g.translate(x,y);g.scale(1,.5);g.translate(-x,-y);g.fillStyle=rg;g.beginPath();g.arc(x,y,R,0,7);g.fill();g.restore();
    const hl=shyX?.75:bl>.55?(bl-.55)*1.3:0;if(hl>0){g.strokeStyle=`rgba(208,92,120,${hl})`;g.lineWidth=shyX?1.4:1.1;g.lineCap='round';const n=shyX?[-1.5,-.5,.5,1.5]:[-1,0,1],L=shyX?3.4:2.5;for(const k of n){g.beginPath();g.moveTo(x+k*5.5-L*.6,y+L);g.lineTo(x+k*5.5+L*.6,y-L);g.stroke()}}}
   gptEyes(g);
   if(JOY.ck>.02&&!gHappy()&&(ex0==='happy'||!ex0))for(const[x,y]of ex0?[[205,304],[333,302]]:[[203,314],[336,312]]){  // the pink cheeks of the pictures, right on the art's own faint blush; /// on them at tier 2
    const A=JOY.ck,rg=g.createRadialGradient(x,y,0,x,y,21);rg.addColorStop(0,`rgba(250,140,160,${A})`);rg.addColorStop(.5,`rgba(250,140,160,${A*.55})`);rg.addColorStop(1,'rgba(250,140,160,0)');g.save();g.translate(x,y);g.scale(1,.6);g.translate(-x,-y);g.fillStyle=rg;g.beginPath();g.arc(x,y,21,0,7);g.fill();g.restore();
    if(JOY.sl>.03){g.strokeStyle=`rgba(226,98,122,${.8*JOY.sl})`;g.lineWidth=1.7;g.lineCap='round';for(const k of[-1,0,1]){g.beginPath();g.moveTo(x+k*5.6-1.9,y+3.2);g.lineTo(x+k*5.6+1.9,y-3.2);g.stroke()}}}
   gptMouth(g);drawNoseBub(g);drawTired(g);drawBump(g);drawAnger(g);drawHuff(g);
   g.restore();
   g.restore();g.restore();
   // beside the keyboard nothing covers the cut: hair and wings fade out above it instead of ending in a hard edge
   if(st>.02&&DKV>.02){const ly=-74+16+(1-st)*600/KDS+(1-dke())*340/KDS,tw=KBW*kdPersp(-74);g.save();g.translate(KC,KYd+KB*3);g.rotate(ROT);g.scale(KDS,KDS);g.globalCompositeOperation='destination-out';
    const fg=g.createLinearGradient(0,ly-54,0,ly);fg.addColorStop(0,'rgba(0,0,0,0)');fg.addColorStop(1,'rgba(0,0,0,1)');g.fillStyle=fg;
    for(const sd of[])for(let i=0;i<=12;i++){const e=tw-8+i*5,x0=i<12?e:e,x1=i<12?e+5:1400;g.globalAlpha=Math.min(1,i/12);const lo=sd>0?x0:-x1,hi=sd>0?x1:-x0;g.fillRect(lo,ly-54,hi-lo,54)}g.globalAlpha=1;
    g.restore()}}
  function drawGpt(g){const n=GA.n,P=n.pivots,KS=3.6,br=Math.sin(T*1.9),F=n.feat;
   const part=id=>n.parts.find(q=>q.id===id),put=id=>{const q=part(id),im=q&&GA.tex[q.tex];if(im){const[x,y,w,h]=q.box;g.drawImage(im,x,y,w,h)}};
   const src=(b)=>[(b[0]-650)*.19+128,(b[1]-1363)*.19+256,(b[2]-b[0])*.19,(b[3]-b[1])*.19],spr=(k,b)=>{const im=GA.feat[k];if(im){const[x,y,w,h]=src(b);g.drawImage(im,x,y,w,h)}};
   const rotAt=(pv,a)=>{g.translate(pv[0],pv[1]);g.rotate(a);g.translate(-pv[0],-pv[1])};
   g.save();g.translate(415-128*KS+S.lx.x,1010-256*KS);g.scale(KS,KS);
   rotAt(P.body,S.roll.x*.45+S.lx.x*.002);g.translate(S.sway.x*.6,S.bounce.x*1.2);
   const head=()=>{rotAt(P.neck,S.roll.x*.7+S.yaw.x*.05);g.translate(S.yaw.x*3.2+S.turn.x*2,S.pit.x*2.6-br*.25)};
   const sway=(pv,k)=>rotAt(pv,(S.sway.x*.05+Math.sin(T*1.1)*.008)*k);
   // back hair and tail behind the body
   g.save();head();sway(P.head,1);put('hair_back');g.restore();
   g.save();rotAt(P.tail,S.tail.x*.45+Math.sin(tailPh)*.07);put('tail');g.restore();
   g.save();head();sway(P.head,1.4);put('hair_back_curl');g.restore();
   put('leg_front');put('leg_back');
   g.save();rotAt(P.armFar,Math.sin(T*1.3+1)*.03);put('arm_far');g.restore();
   g.save();g.translate(0,-br*.3);put('torso_up');g.restore();
   g.save();head();sway(P.head,1.6);put('hair_front_right');g.restore();
   g.save();rotAt(P.armFar,Math.sin(T*1.3+1)*.03);put('arm_far_end_front');g.restore();
   put('skirt');
   g.save();head();sway(P.head,1.6);put('hair_front_left');g.restore();
   put('waist_bow_front');
   g.save();rotAt(P.armNear,Math.sin(T*1.3)*.035);put('arm_near');g.restore();
   // head
   g.save();head();
   g.save();rotAt(P.finFar,S.earR.x*.5+Math.sin(T*.9)*.02);put('fin_far');g.restore();
   g.save();sway(P.head,.6);put('sidelocks');g.restore();
   put('face');
   // face: blush, eyes (white, moving iris, lashes; or an expression sprite), mouth
   const bl=Math.max(cl(S.shy.x,0,1),cl(S.fbl.x,0,1));if(bl>.02){g.fillStyle=`rgba(250,140,150,${.35*bl})`;for(const[x,y]of[[124,141],[163,140]]){g.beginPath();g.ellipse(x,y,6,2.6,0,0,7);g.fill()}}
   const sleepy=mode==='sleep'||S.sleep.x>.5,closed=S.lid.x>.55,happy=S.fse.x>.5,sur=mode==='surprise';
   const S2=F.sprites;
   if(sleepy||closed){spr('sleep_eyeL',S2.sleep_eyeL);spr('sleep_eyeR',S2.sleep_eyeR)}
   else if(happy){spr('happy_eyeL',S2.happy_eyeL);spr('happy_eyeR',S2.happy_eyeR)}
   else if(sur){spr('surprised_eyeL',S2.surprised_eyeL);spr('surprised_eyeR',S2.surprised_eyeR)}
   else for(const e of['eyeL','eyeR']){const E=F.eyes[e],[bx,by,bw,bh]=src(E.ball);spr(e+'_ball',E.ball);g.save();g.beginPath();g.ellipse(bx+bw/2,by+bh/2,bw*.5,bh*.5,0,0,7);g.clip();
     g.translate(cl(S.gx.x,-1,1)*bw*.16,cl(S.gy.x,-1,1)*bh*.12);spr(e+'_iris',E.iris);g.restore();spr(e+'_lash',E.lash)}
   put('eye_creases');put('brows');
   const mo=cl(S.mo.x,0,1);spr(sur||mo>.35?'surprised_mouth':happy||(FX&&/smile|grin/.test(FX.mouth||''))?'happy_mouth':sleepy?'sleep_mouth':'neutral_mouth',S2[sur||mo>.35?'surprised_mouth':happy||(FX&&/smile|grin/.test(FX.mouth||''))?'happy_mouth':sleepy?'sleep_mouth':'neutral_mouth']);
   g.save();rotAt(P.finNear,-S.earL.x*.5+Math.sin(T*.9+1)*.02);put('fin_near');g.restore();
   put('headdress');
   g.save();sway(P.head,.5);put('bangs');g.restore();
   put('bow');
   g.save();rotAt(P.ahoge,S.aho.x*.7);put('ahoge');g.restore();
   g.restore();
   g.restore()}
  let wingKey='';
  function drawWings(){if(wingKey===W.char)return;wingKey=W.char;const g=L.wings.begin();if(W.char==='gpt')both(s=>{mir(g,s);
    const R=[CX-46,660],P=new Path2D(`M ${R[0]} ${R[1]} C ${CX-90} 600 ${CX-170} 556 ${CX-232} 548 C ${CX-262} 546 ${CX-290} 566 ${CX-300} 600 C ${CX-276} 600 ${CX-262} 616 ${CX-262} 640 C ${CX-240} 630 ${CX-220} 646 ${CX-216} 676 C ${CX-196} 664 ${CX-170} 672 ${CX-160} 704 C ${CX-130} 690 ${CX-96} 700 ${CX-70} 724 Z`);
    const q=g.createLinearGradient(CX-300,560,CX-60,720);q.addColorStop(0,'#ffffff');q.addColorStop(1,'#e6e2f4');g.fillStyle=q;g.fill(P);
    g.strokeStyle='rgba(140,128,196,.6)';g.lineWidth=2.4;for(const[x,y]of[[CX-300,600],[CX-262,640],[CX-216,676],[CX-160,704]]){g.beginPath();g.moveTo(CX-232,552);g.quadraticCurveTo((CX-232+x)/2+6,(552+y)/2+4,x,y);g.stroke()}
    g.beginPath();g.moveTo(...R);g.quadraticCurveTo(CX-150,590,CX-232,552);g.lineWidth=5;g.strokeStyle='rgba(140,128,196,.75)';g.stroke();
    g.lineWidth=4.5;g.strokeStyle=INK;g.stroke(P);g.restore()});L.wings.end()}
  function drawTorso(){const g=L.torso.begin(),t=WEAR.top[W.top],c=colOf('top'),k=K(),m=W.top,len=t.len;
   const o=torsoPath(g,len),gr=g.createLinearGradient(0,600,0,850);gr.addColorStop(0,tone(c,-.08));gr.addColorStop(.45,c);gr.addColorStop(1,tone(c,-.12));g.fillStyle=gr;g.fill();g.save();g.clip();
   const wht=m==='gown',sh=tone(c,wht?-.07:-.2),dk=tone(c,wht?-.22:-.36),li=tone(c,.1);
   // side shade + belly light
   both(s=>{mir(g,s);g.fillStyle=sh;g.globalAlpha=.55;g.beginPath();curve(g,[[300,640],[349,650],[343,720],[338,790],[348,860]]);g.lineTo(250,860);g.closePath();g.fill();g.restore()});
   g.globalAlpha=.5;g.fillStyle=li;g.beginPath();g.ellipse(CX-8,716,30,56,0,0,7);g.fill();g.globalAlpha=1;
   if(m==='sweater'){g.lineWidth=3;g.strokeStyle=sh;for(const x of[-54,0,54])for(let y=640;y<850;y+=22){g.beginPath();g.moveTo(CX+x-11,y);g.quadraticCurveTo(CX+x+13,y+7,CX+x+11,y+18);g.moveTo(CX+x+11,y);g.quadraticCurveTo(CX+x+2,y+4,CX+x-1,y+7);g.moveTo(CX+x-5,y+11);g.quadraticCurveTo(CX+x-13,y+15,CX+x-11,y+22);g.stroke()}for(const x of[-27,27]){g.beginPath();g.moveTo(CX+x,620);g.lineTo(CX+x*1.1,850);g.stroke()}}
   if(m==='vest'){both(s=>{mir(g,s);g.fillStyle='#f6f3f2';g.beginPath();g.moveTo(CX,700);g.lineTo(CX-46,600);g.lineTo(CX,600);g.fill();line(g,[[CX-50,600],[CX-27,655],[CX+2,706]],9,tone(c,.28));line(g,[[CX-58,600],[CX-34,658],[CX,718]],3,dk);g.restore()});
    g.strokeStyle=tone(c,.16);g.lineWidth=2.5;for(let i=-5;i<=5;i++){g.beginPath();g.moveTo(CX+i*26,728);g.lineTo(CX+i*26+13,748);g.lineTo(CX+i*26+26,728);g.stroke()}}
   if(m==='gown'){const ac=t.a;g.fillStyle=ac;for(const y of[640,676,712]){g.beginPath();g.moveTo(CX,y-7);g.lineTo(CX+4.5,y);g.lineTo(CX,y+7);g.lineTo(CX-4.5,y);g.closePath();g.fill()}
    g.strokeStyle=tone(ac,-.1);g.lineWidth=2;g.beginPath();g.moveTo(CX,600);g.lineTo(CX,736);g.stroke()}
   // hem rib follows the hem curve
   if(m!=='gown'){const h=m==='hoodie'?24:20;g.save();g.translate(0,-h);torsoPath(g,len);g.restore();g.lineWidth=3;g.strokeStyle=dk;g.stroke();
   for(let x=-118;x<=118;x+=m==='hoodie'?17:12)line(g,[[CX+x,o.by-h+9],[CX+x*1.01,o.by+14]],2.2,sh)}
   if(m==='hoodie'){const y=mix(748,744,k),q=0,a=mix(27,30,k),b=mix(47,54,k),d=mix(44,50,k);g.beginPath();g.moveTo(CX-a,y-26);g.lineTo(CX+a,y-26);g.quadraticCurveTo(CX+a+6,y-6,CX+b,y+8);g.lineTo(CX+d,y+26+q);g.quadraticCurveTo(CX,y+32+q,CX-d,y+26+q);g.lineTo(CX-b,y+8);g.quadraticCurveTo(CX-a-6,y-6,CX-a,y-26);g.closePath();g.fillStyle=tone(c,-.06);g.fill();g.lineWidth=3.2;g.strokeStyle=dk;g.stroke()}
   // folds: gravity folds standing, compressed waist folds seated
   both(s=>{mir(g,s);g.globalAlpha=1-k;fold(g,[[332,748],[342,770],[343,790]],dk);fold(g,[[346,690],[343,714]],dk);g.globalAlpha=k;fold(g,[[334,742],[350,751],[368,749]],dk);fold(g,[[330,766],[348,778],[370,778]],dk);fold(g,[[344,690],[350,708]],dk);g.restore()});g.globalAlpha=1;
   if(SHADE){const sc2=wht?'96,84,160':'6,4,20';let q=g.createLinearGradient(260,0,580,0);q.addColorStop(0,'rgba(255,255,255,.1)');q.addColorStop(.45,'rgba(255,255,255,0)');q.addColorStop(1,`rgba(${sc2},${wht?.14:.32})`);g.fillStyle=q;g.fillRect(200,560,440,330);q=g.createRadialGradient(CX+10,598,10,CX+10,598,150);q.addColorStop(0,`rgba(${sc2},${wht?.18:.4})`);q.addColorStop(1,`rgba(${sc2},0)`);g.fillStyle=q;g.fillRect(250,560,340,200)}
   g.restore();torsoPath(g,len);g.lineWidth=6.5;g.strokeStyle=INK;g.stroke();
   if(m==='gown'){const ac=t.a,ln=tone(ac,-.35);g.strokeStyle=ln;g.lineWidth=2.6;g.beginPath();g.moveTo(CX-74,786);g.quadraticCurveTo(CX,800,CX+74,786);g.stroke();
    for(const[x,len2]of[[-30,40],[0,54],[30,40]]){const y0=792+Math.abs(x)*.05;g.strokeStyle=ln;g.lineWidth=2;g.beginPath();g.moveTo(CX+x,y0);g.lineTo(CX+x,y0+len2*.45);g.stroke();
     g.fillStyle=ac;g.beginPath();g.moveTo(CX+x,y0+len2*.45-6);g.lineTo(CX+x+5,y0+len2*.45);g.lineTo(CX+x,y0+len2*.45+6);g.lineTo(CX+x-5,y0+len2*.45);g.closePath();g.fill();
     g.fillStyle='#ffffff';g.beginPath();g.moveTo(CX+x-5,y0+len2*.62);g.lineTo(CX+x+5,y0+len2*.62);g.lineTo(CX+x+6,y0+len2);g.lineTo(CX+x-6,y0+len2);g.closePath();g.fill();g.lineWidth=1.8;g.stroke()}
    knot(g,CX-62,784,10,ln);knot(g,CX+62,784,10,ln)}
   L.torso.end()}
  function drawCollar(){const g=L.collar.begin();g.translate(CX,0);g.scale(.84,1);g.translate(-CX,0);const c=colOf('top'),t=WEAR.top[W.top],m=W.top,sh=tone(c,-.2),dk=tone(c,-.36);
   g.strokeStyle=INK;g.lineWidth=6;
   // neck
   g.fillStyle=m==='hoodie'?tone(c,-.5):m==='vest'?'#dcd6da':sh;g.beginPath();g.ellipse(CX,594,m==='hoodie'?92:58,26,0,0,7);g.fill();
   g.fillStyle=SKD;g.beginPath();g.moveTo(CX-36,560);g.lineTo(CX-37,598);g.quadraticCurveTo(CX-30,612,CX,m==='sweater'?612:636);g.quadraticCurveTo(CX+30,612,CX+37,598);g.lineTo(CX+36,560);g.fill();
   if(m==='hoodie'){both(s=>{mir(g,s);g.beginPath();curve(g,[[CX+1,640],[CX-30,614],[CX-64,594],[CX-92,578],[CX-112,584],[CX-116,606],[CX-100,630],[CX-66,650],[CX-30,660],[CX+1,663]]);g.closePath();const q=g.createLinearGradient(0,580,0,662);q.addColorStop(0,tone(c,.07));q.addColorStop(1,tone(c,-.12));g.fillStyle=q;g.fill();g.restore()});
    both(s=>{mir(g,s);line(g,[[CX+1,640],[CX-30,614],[CX-64,594],[CX-92,578],[CX-112,584],[CX-116,606],[CX-100,630],[CX-66,650],[CX-30,660],[CX+1,663]],6,INK);fold(g,[[CX-96,598],[CX-78,618],[CX-52,632]],dk);
     const sw=S.sway.x*7*(s?-1:1);line(g,[[CX-25,650],[CX-26+sw*.4,690],[CX-27+sw,733]],13,INK);line(g,[[CX-25,651],[CX-26+sw*.4,690],[CX-27+sw,726]],6.5,t.a);line(g,[[CX-27+sw,731],[CX-27+sw,737]],7,tone(t.a,-.35));g.fillStyle=INK;g.beginPath();g.arc(CX-25,648,6,0,7);g.fill();g.restore()})}
   else if(m==='sweater'){g.beginPath();g.moveTo(CX-62,588);g.quadraticCurveTo(CX-66,622,CX-48,630);g.quadraticCurveTo(CX,648,CX+48,630);g.quadraticCurveTo(CX+66,622,CX+62,588);g.quadraticCurveTo(CX,622,CX-62,588);g.closePath();g.fillStyle=tone(c,.06);g.fill();g.stroke();for(let i=-4;i<=4;i++)line(g,[[CX+i*13,609-Math.abs(i)*2.2],[CX+i*11.5,633-Math.abs(i)*1.8]],2.4,sh)}
   else if(m==='gown'){const ac=t.a,ln=tone(ac,-.35);g.beginPath();g.moveTo(CX-40,572);g.quadraticCurveTo(CX,588,CX+40,572);g.lineTo(CX+42,598);g.quadraticCurveTo(CX,614,CX-42,598);g.closePath();g.fillStyle='#ffffff';g.fill();g.lineWidth=4;g.strokeStyle=INK;g.stroke();
    g.strokeStyle=ac;g.lineWidth=2;g.beginPath();g.moveTo(CX-38,590);g.quadraticCurveTo(CX,604,CX+38,590);g.stroke();g.fillStyle=ac;g.beginPath();g.moveTo(CX,606);g.lineTo(CX+6,616);g.lineTo(CX,628);g.lineTo(CX-6,616);g.closePath();g.fill();g.lineWidth=1.6;g.strokeStyle=ln;g.stroke()}
   else{both(s=>{mir(g,s);g.beginPath();g.moveTo(CX,626);g.lineTo(CX-20,600);g.quadraticCurveTo(CX-40,590,CX-60,588);g.lineTo(CX-68,622);g.lineTo(CX-34,648);g.closePath();g.fillStyle='#fbf9f8';g.fill();g.stroke();g.restore()});
    both(s=>{mir(g,s);g.beginPath();g.moveTo(CX,638);g.bezierCurveTo(CX-20,616,CX-42,622,CX-40,640);g.bezierCurveTo(CX-40,660,CX-18,656,CX,642);g.fillStyle=t.a;g.fill();g.lineWidth=5;g.stroke();g.beginPath();g.moveTo(CX-4,646);g.lineTo(CX-20,682);g.lineTo(CX-4,676);g.closePath();g.fill();g.stroke();fold(g,[[CX-30,636],[CX-16,640]],tone(t.a,-.35));g.restore()});g.fillStyle=tone(t.a,.12);g.lineWidth=5;g.strokeStyle=INK;rr(g,CX-9,630,18,20,6);g.fill();g.stroke()}
   L.collar.end()}
  // --- legs: slim and straight when standing; knees drawn up together, shins behind the keyboard, when seated
  let tailPh=0;
  function drawTail(dt,onlyReach){const g=L.tail.begin(),shy=cl(S.shy.x,0,1),sl=cl(S.sleep.x,0,1),n=64,len=318,st=len/n;tailPh+=dt*mix(mix(1.35,4.4,shy),.7,sl)*(1+Math.max(-.6,S.tw.x)*1.4);
   const ta=T-TAP.t,R=TAPR=ta<.065?ta/.065*(2-ta/.065):ta<.26?1:ta<.48?1-((ta-.26)/.22)**2:0,press=ta>.05&&ta<.26?1:0;if(!TAP.hit&&ta>=.065&&TAP.k){const k=TAP.k;k.t=T;k.held=true;k.auto=T+.2;TAP.hit=true;BOB=Math.min(1.1,BOB+.5);KB=Math.min(1.2,KB+.45);RIP.push({x:k.x,y:k.y,t:T});for(let i=0;i<3;i++)DROPS.push({x:k.x,y:k.y-8,vx:(Math.random()-.5)*160,vy:-150-Math.random()*120,t:T});S.roll.v-=.5}
   if(onlyReach&&R<=.03){L.tail.end();return}
   let x=CX+44,y=798;const C=[[x,y]];for(let i=1;i<=n;i++){const t=i/n,e=t*t*(3-2*t),base=mix(-.3,1.72,Math.min(1,e*1.12))-Math.max(0,t-.7)*5.4,wave=Math.sin(tailPh-t*2.3)*mix(.15,.25,shy)*(1+Math.max(-.5,S.tw.x)*.7)*Math.pow(t,.8)+S.tail.x*.5*t-S.yaw.v*.02*t,a0=base*mix(1,.42,sl)+wave,reach=-.05+(-1.4-.08*press+.05)*Math.pow(e,1.3),a=a0+(reach-a0)*R,sl2=st*(1+.08*R);x+=Math.cos(a)*sl2;y-=Math.sin(a)*sl2;C.push([x,y])}
   const A=[],B=[];C.forEach((p,i)=>{const q=C[Math.min(n,i+1)],o=C[Math.max(0,i-1)],dx=q[0]-o[0],dy=q[1]-o[1],l=Math.hypot(dx,dy)||1,t=i/n,w=(W.char==='gpt'?mix(26,15,t):mix(15,12.5,t))*(t>.955?Math.sqrt(Math.max(0,1-((t-.955)/.0452)**2)):1);A.push([p[0]-dy/l*w,p[1]+dx/l*w]);B.push([p[0]+dy/l*w,p[1]-dx/l*w])});
   const path=()=>{g.beginPath();curve(g,A);curve(g,[...B].reverse(),false);g.closePath()};path();const q=g.createLinearGradient(470,820,640,620);q.addColorStop(0,HC.tail[0]);q.addColorStop(1,HC.tail[1]);g.fillStyle=q;g.fill();
   g.save();g.clip();line(g,C.slice(12,n-6).map((p,i)=>[mix(p[0],B[i+12][0],.45),mix(p[1],B[i+12][1],.45)]),4,'rgba(143,152,196,.4)');
    if(W.char==='gpt'){g.strokeStyle='rgba(140,128,196,.5)';g.lineWidth=2;for(let i=6;i<n-3;i+=3){const p=C[i],q2=C[i+1],o2=C[i-1],a=Math.atan2(q2[1]-o2[1],q2[0]-o2[0]),w=mix(26,15,i/n);for(const j of[-.45,.45]){g.beginPath();g.arc(p[0]-Math.sin(a)*w*j,p[1]+Math.cos(a)*w*j,w*.42,a+.5,a+Math.PI-.5);g.stroke()}}}
    g.restore();path();const gi=W.char==='gpt';g.lineWidth=gi?4:6.5;g.strokeStyle=gi?'#3a3550':INK;g.stroke();
    const fin=f=>{const p=C[n],o2=C[n-3],a=Math.atan2(p[1]-o2[1],p[0]-o2[0]);f.save();f.translate(p[0],p[1]);f.rotate(a);f.beginPath();f.moveTo(-8,-6);f.quadraticCurveTo(10,-26,30,-30);f.quadraticCurveTo(18,-14,22,-6);f.quadraticCurveTo(34,0,24,10);f.quadraticCurveTo(14,16,-6,8);f.closePath();f.fillStyle='#ffffff';f.fill();f.lineWidth=3.5;f.strokeStyle='#3a3550';f.stroke();f.restore()};
    if(gi)fin(g);
   L.tail.end();
   // while tapping a key, the part of the tail over the desk is drawn again in front of it
   if(R>.03){const f=L.tailf.begin();let j0=C.findIndex(p=>p[1]>884);if(j0>0&&j0<n-2){const A2=A.slice(j0),B2=B.slice(j0),fp=()=>{f.beginPath();curve(f,A2);curve(f,[...B2].reverse(),false);f.closePath()};fp();f.fillStyle=HC.tail[2];f.fill();
     if(gi){f.save();fp();f.clip();f.strokeStyle='rgba(140,128,196,.5)';f.lineWidth=2;for(let i=j0;i<n-2;i+=3){const p=C[i],q2=C[i+1],o2=C[i-1],a=Math.atan2(q2[1]-o2[1],q2[0]-o2[0]),w=mix(26,15,i/n);for(const j of[-.45,.45]){f.beginPath();f.arc(p[0]-Math.sin(a)*w*j,p[1]+Math.cos(a)*w*j,w*.42,a+.5,a+Math.PI-.5);f.stroke()}}
      f.fillStyle='rgba(150,140,200,.22)';f.beginPath();for(let i=0;i<B2.length;i++)f.lineTo(B2[i][0],B2[i][1]);for(let i=B2.length-1;i>=0;i--)f.lineTo(mix(C[j0+i][0],B2[i][0],.4),mix(C[j0+i][1],B2[i][1],.4));f.fill();f.restore()}
     fp();f.lineWidth=gi?4:6.5;f.strokeStyle=gi?'#3a3550':INK;f.stroke();f.fillStyle=HC.tail[2];f.fillRect(Math.min(A2[0][0],B2[0][0])-2,C[j0][1]-4,Math.abs(A2[0][0]-B2[0][0])+4,5);if(gi)fin(f)}L.tailf.end()}}
  function drawLow(){const g=L.low.begin(),k=K(),b=W.bottom,c=colOf('bottom'),dk=tone(c,-.34),sh=tone(c,-.18);g.strokeStyle=INK;
   {both(s=>{mir(g,s);const x=CX-32,y=Math.min(872,800+drop()),w=20,seg=(a,z,e,e2,col)=>{g.beginPath();g.moveTo(x-w-e,a);g.lineTo(x-w+2-e2,z);g.quadraticCurveTo(x,z+5,x+w-2+e2,z);g.lineTo(x+w+e,a);g.closePath();g.fillStyle=col;g.fill();g.lineWidth=6;g.strokeStyle=INK;g.stroke()};
     const q=g.createLinearGradient(0,872,0,909);q.addColorStop(0,SKD);q.addColorStop(1,SK);const wh=b==='longskirt';g.fillStyle=wh?'#f8f7fc':'#3a3240';g.strokeStyle=wh?'#8a83ad':'#3a3240';g.lineWidth=4;g.beginPath();g.moveTo(x-14,916);g.lineTo(x+14,916);g.lineTo(x+15.5,931);g.quadraticCurveTo(x+15.5,936,x+10,936);g.lineTo(x-10,936);g.quadraticCurveTo(x-15.5,936,x-15.5,931);g.closePath();g.fill();g.stroke();if(b!=='jogger')seg(y,925,0,0,q);
     if(b==='shorts'){seg(y,891,2,5,c);line(g,[[x-w-2,884],[x,888],[x+w+2,884]],2.8,dk)}
     if(b==='jogger'){const t=g.createLinearGradient(x-w,0,x+w,0);t.addColorStop(0,sh);t.addColorStop(.5,c);t.addColorStop(1,tone(c,-.06));seg(y,925,2,1,t)}
     g.restore()});
    if(b==='skirt'){const d=k*14,q=1-.34*cl(k*1.8,0,1);skirt(g,[76*q,844+d,98*q,899+d,7],c,dk,sh)}
    // ankle-length gown skirt with a wider, wavier over-layer at the sides
    if(b==='longskirt'){const d=k*14,q=1-.3*cl(k*1.8,0,1);skirt(g,[90*q,800+d,140*q,918+d,13],'#ebe9f4',tone(c,-.2),tone(c,-.08));skirt(g,[78*q,798+d,114*q,910+d,8],c,tone(c,-.18),tone(c,-.06))}}
   L.low.end()}
  function skirt(g,[x0,y0,x1,y1,n],c,dk,sh,sit){const e=q=>sit?y1+7*Math.abs(Math.sin(q*3.1416))-4:y1+6*(1-q*q);g.beginPath();g.moveTo(CX-x0,y0+(sit?12:0));g.quadraticCurveTo(CX-x1+(sit?-4:2),(y0+y1)/2,CX-x1,e(-1));for(let i=0;i<n;i++){const a=-1+2*(i+1)/n,m=-1+2*(i+.5)/n;g.quadraticCurveTo(CX+x1*m,e(m)+8,CX+x1*a,e(a))}g.quadraticCurveTo(CX+x1+(sit?4:-2),(y0+y1)/2,CX+x0,y0+(sit?12:0));if(sit)g.bezierCurveTo(CX+x0-16,y0-9,CX+12,y0-6,CX,y0+8),g.bezierCurveTo(CX-12,y0-6,CX-x0+16,y0-9,CX-x0,y0+12);g.closePath();
   const q=g.createLinearGradient(0,y0,0,y1);q.addColorStop(0,sit?tone(c,.08):sh);q.addColorStop(1,sit?tone(c,-.08):tone(c,.06));g.fillStyle=q;g.fill();for(let i=1;i<n;i++){const a=-1+2*i/n;line(g,[[CX+x0*a*(sit?.95:1),y0+(sit?14:2)],[CX+x1*a,e(a)]],2.8,dk)}
   g.beginPath();g.lineWidth=6;g.strokeStyle=INK;g.moveTo(CX-x0,y0+(sit?12:0));g.quadraticCurveTo(CX-x1+(sit?-4:2),(y0+y1)/2,CX-x1,e(-1));for(let i=0;i<n;i++){const a=-1+2*(i+1)/n,m=-1+2*(i+.5)/n;g.quadraticCurveTo(CX+x1*m,e(m)+8,CX+x1*a,e(a))}g.quadraticCurveTo(CX+x1+(sit?4:-2),(y0+y1)/2,CX+x0,y0+(sit?12:0));if(sit)g.bezierCurveTo(CX+x0-16,y0-9,CX+12,y0-6,CX,y0+8),g.bezierCurveTo(CX-12,y0-6,CX-x0+16,y0-9,CX-x0,y0+12);g.stroke()}
  function drawHat(){const g=L.hat.begin(),h=W.hat;if(h!=='none'){const c=colOf('hat'),sh=tone(c,-.2),dk=tone(c,-.36);g.strokeStyle=INK;g.lineWidth=6.5;
   const grad=(a,b)=>{const q=g.createLinearGradient(0,a,0,b);q.addColorStop(0,tone(c,.1));q.addColorStop(1,tone(c,-.12));return q},pts=P=>P.map(p=>[CX+p[0],p[1]]),sym=P=>[...P,...P.slice(0,-1).reverse().map(p=>[-p[0],p[1]])];
   const shell=(P,low)=>{g.beginPath();curve(g,pts(P));g.quadraticCurveTo(CX,low,CX+P[0][0],P[0][1]);g.closePath()};
   if(h==='beanie'){const P=sym([[-226,262],[-224,205],[-211,148],[-192,96],[-172,78],[-148,88],[-104,110],[0,98]]);
    g.fillStyle='#f7f1ea';g.beginPath();g.arc(CX,72,33,0,7);g.fill();g.stroke();for(const[x,y]of[[-14,62],[8,56],[-4,78],[17,74],[-20,82]])line(g,[[CX+x-5,y],[CX+x,y+4],[CX+x+6,y+1]],2.6,'#d8c9bb');
    shell(P,190);g.fillStyle=grad(80,250);g.fill();g.save();g.clip();for(let i=-7;i<=7;i++)line(g,[[CX+i*17,90],[CX+i*27,160],[CX+i*33,270]],3,sh);both(s=>{mir(g,s);line(g,[[CX-112,116],[CX-146,134],[CX-196,186]],3.4,dk);g.restore()});g.restore();shell(P,190);g.lineWidth=6.5;g.strokeStyle=INK;g.stroke();
    g.beginPath();g.moveTo(CX-230,236);g.quadraticCurveTo(CX,142,CX+230,236);g.quadraticCurveTo(CX+242,264,CX+229,292);g.quadraticCurveTo(CX,186,CX-229,292);g.quadraticCurveTo(CX-242,264,CX-230,236);g.closePath();g.fillStyle=tone(c,.08);g.fill();g.stroke();for(let i=-14;i<=14;i++){const x=i*15.5,y=189+47*(x/230)**2;line(g,[[CX+x,y+9],[CX+x*1.004,y+43+5*(x/230)**2]],2.6,dk)}}
   if(h==='beret'){const P=[[-214,244],[-243,204],[-232,146],[-158,94],[-20,72],[120,84],[212,126],[242,184],[222,238]],pa=()=>{g.beginPath();curve(g,pts(P));g.bezierCurveTo(CX+130,176,CX-120,178,CX-214,244);g.closePath()};
    line(g,pts([[-16,76],[-12,56],[-2,46]]),13,INK);line(g,pts([[-16,76],[-12,57],[-3,48]]),6,c);pa();g.fillStyle=grad(72,240);g.fill();g.save();g.clip();g.globalAlpha=.55;g.fillStyle=sh;g.beginPath();g.moveTo(CX-260,270);g.bezierCurveTo(CX-150,150,CX+150,146,CX+260,262);g.fill();g.globalAlpha=1;line(g,pts([[-170,126],[-110,104],[-50,96]]),5,tone(c,.26));fold(g,pts([[176,132],[204,160],[212,190]]),dk);g.restore();pa();g.lineWidth=6.5;g.strokeStyle=INK;g.stroke()}
   if(h==='cap'){const P=sym([[-226,272],[-225,214],[-200,156],[-140,112],[0,92]]);shell(P,200);g.fillStyle=grad(92,260);g.fill();g.save();g.clip();line(g,[[CX,92],[CX,260]],3,dk);both(s=>{mir(g,s);line(g,[[CX-12,96],[CX-104,146],[CX-146,262]],3,dk);g.fillStyle=dk;g.beginPath();g.ellipse(CX-160,168,6,4,-.6,0,7);g.fill();g.restore()});g.restore();shell(P,200);g.lineWidth=6.5;g.strokeStyle=INK;g.stroke();
    g.fillStyle=tone(c,-.1);g.beginPath();g.arc(CX,92,9,0,7);g.fill();g.lineWidth=5;g.stroke();g.lineWidth=6.5;
    g.beginPath();g.moveTo(CX-172,238);g.quadraticCurveTo(CX,168,CX+172,238);g.bezierCurveTo(CX+204,282,CX+108,298,CX,296);g.bezierCurveTo(CX-108,298,CX-204,282,CX-172,238);g.closePath();g.fillStyle=tone(c,-.14);g.fill();g.stroke();fold(g,pts([[-152,262],[-70,280],[0,282],[70,280],[152,262]]),tone(c,.22));
    g.fillStyle='#f6f1ea';for(const[x,y,w]of[[0,170,13],[-17,152,6.5],[0,145,6.5],[17,152,6.5]]){g.beginPath();g.ellipse(CX+x,y,w*1.15,w,0,0,7);g.fill()}}
   }L.hat.end()}

  // ---------- head: hair styles and eye shapes are data; everything is vector ----------
  // hair palettes per character: base colours, the shade tone (rgb), highlight / sweep / tint tones and the line colour
  const HCS={xiaohei:{hi:'#555b7c',top:'#3b3f5c',mid:'#33364f',tip:'#3f3e66',dab:'#8f98c4',back:'#26233a',inner:'110,102,214',sh:'14,9,34',r1:'92,100,152',r2:'118,126,178',sw:'150,160,222',tint:'120,132,210',line:'#221e40',bline:'#1f1c3a',tail:['#2c2e44','#42466a','#34375a']},
   gpt:{hi:'#ffffff',top:'#fafbff',mid:'#eef0f8',tip:'#e6e2f6',dab:'#ffffff',back:'#dddeec',inner:'200,188,244',sh:'150,140,200',r1:'214,226,255',r2:'255,255,255',sw:'255,255,255',tint:'176,160,236',line:'#6a6490',bline:'#6a6490',tail:['#e2e2ee','#ffffff','#eeeef6']}};
  let HC=HCS.xiaohei;
  const TOPARC='C 158 440 164 350 192 290 C 222 214 312 166 416 166 C 520 166 610 214 640 290 C 668 350 674 440 ';
  const HAIR={
   wave:{n:'长卷发',f:'M 300 566 C 290 600 300 640 284 676 C 274 700 270 716 258 734 C 250 716 238 706 226 712 C 214 700 196 684 188 650 C 180 616 194 580 182 540 C 172 500 160 450 164 400 C 164 340 180 306 192 290 C 222 214 312 166 416 166 C 520 166 610 214 640 290 C 652 306 667 340 667 400 C 671 450 659 500 649 540 C 637 580 651 616 643 650 C 635 684 617 700 605 712 C 593 706 581 716 573 734 C 561 716 557 700 547 676 C 531 640 541 600 531 566 C 556 546 568 512 562 478 C 552 446 522 416 486 388 C 486 430 472 468 448 500 C 448 490 446 482 441 474 C 436 494 426 510 410 520 C 408 504 403 492 394 482 C 393 492 388 501 379 508 C 358 476 346 434 346 388 C 310 416 280 446 270 478 C 262 510 270 542 300 566 Z',
    l:[[[346,390],[342,336],[362,268],[398,214]],[[486,390],[490,336],[470,268],[434,214]],[[394,484],[386,440],[388,392]],[[441,476],[447,432],[444,388]],[[262,700],[254,640],[268,580],[252,500]],[[578,700],[586,640],[572,580],[588,500]]],
    b:'M 200 300 L 196 520 C 188 600 208 680 196 762 C 230 772 258 754 286 762 C 330 774 372 760 416 768 C 460 760 502 774 545 762 C 573 754 601 772 635 762 C 623 680 643 600 635 520 L 630 300 Z',a:'M 404 190 C 392 160 366 148 350 122 C 344 110 350 98 362 98 C 396 98 426 130 430 190 Z'},
   clump:{n:'垂束碎发',f:'M 300 566 C 302 582 317 591 312 598 C 298 594 287 589 284 578 C 286 589 255 595.2 250 600 C 236 596 225 591.9 222 582 C 224 584 197 585.1 192 586 C 181.2 576 163 538 165 512 '+'C 160 470 160 428 166 392 C 171 352 180 316 192 290 C 222 214 312 166 416 166 C 520 166 610 214 640 290 C 652 318 664 356 667 402 C 670 450 670 488 666 520 C 668 546 652.2 572 643 582 C 638 581.6 613 581 615 580 C 612 593.2 601 600 587 604 C 582 598.7 547 592 549 580 C 546 592.1 535 598 521 602 C 516 594.1 529 584 531 566 C 556 546 568 512 562 478 C 552 446 522 416 486 388 C 486 430 472 468 448 500 C 448 490 446 482 441 474 C 436 494 426 510 410 520 C 408 504 403 492 394 482 C 393 492 388 501 379 508 C 358 476 346 434 346 388 C 310 416 280 446 270 478 C 264 512 276 546 300 566 Z',
    l:[[[346,390],[342,336],[362,268],[398,214]],[[486,390],[490,336],[470,268],[434,214]],[[270,478],[246,418],[250,330],[296,246]],[[562,478],[586,418],[582,330],[536,246]],[[394,484],[386,440],[388,392]],[[441,476],[447,432],[444,388]],[[250,558],[212,500],[200,420],[214,340]],[[582,558],[620,500],[632,420],[618,340]]],
    b:'M 206 300 L 204 480 C 208 526 236 554 290 562 C 340 568 380 570 416 570 C 452 570 492 568 541 562 C 595 554 623 526 627 480 L 626 300 Z',a:'M 404 190 C 392 160 366 148 350 122 C 344 110 350 98 362 98 C 396 98 426 130 430 190 Z'},
   hime:{n:'齐刘海',f:'M 296 606 C 274 608 250 604 232 596 C 232 614 234 628 238 642 C 214 648 190 642 174 630 C 166 596 164 560 166 520 '+TOPARC+'666 520 C 668 560 666 596 658 630 C 642 642 618 648 594 642 C 598 628 600 614 600 596 C 582 604 558 608 536 606 C 552 560 558 506 553 434 C 538 440 516 445 494 447 C 493 434 489 422 482 412 C 482 426 480 438 475 449 C 450 452 424 453 400 452 C 400 438 396 426 389 416 C 388 430 385 442 380 451 C 362 450 348 449 336 447 C 336 436 333 426 327 418 C 326 428 323 437 318 445 C 304 442 290 439 279 434 C 274 506 280 560 296 606 Z',
    l:[[[389,418],[384,370],[394,290],[410,214]],[[482,414],[486,370],[470,290],[430,214]],[[279,436],[258,390],[268,310],[320,236]],[[553,436],[574,390],[564,310],[512,236]],[[327,420],[324,396],[330,352]],[[232,596],[216,520],[206,430],[216,340]],[[600,596],[616,520],[626,430],[616,340]],[[436,451],[440,430],[438,396]]],
    b:'M 206 300 L 198 560 C 200 620 206 640 216 654 C 280 664 552 664 616 654 C 626 640 632 620 634 560 L 626 300 Z',a:'M 402 190 C 408 164 400 140 378 124 C 372 118 376 110 386 110 C 416 114 432 148 430 190 Z'},
   wolf:{n:'侧分狼尾',f:'M 292 562 C 274 568 258 562 246 550 C 252 580 266 602 286 616 C 254 624 226 610 210 586 C 200 612 178 628 148 632 C 162 612 168 596 168 576 C 160 582 150 584 140 582 C 156 566 164 544 164 520 '+TOPARC+'668 520 C 668 544 676 566 692 582 C 682 584 672 582 664 576 C 664 596 670 612 684 632 C 654 628 632 612 622 586 C 606 610 578 624 546 616 C 566 602 580 580 586 550 C 574 562 558 568 540 562 C 562 542 570 508 566 474 C 563 456 557 442 548 430 C 547 450 538 466 522 478 C 520 456 512 436 498 418 C 494 448 481 474 459 494 C 460 468 452 440 436 416 C 430 452 412 484 382 504 C 390 466 378 418 344 378 C 312 404 280 440 270 476 C 262 510 270 542 292 562 Z',
    l:[[[344,380],[340,330],[346,270],[366,206]],[[436,418],[420,360],[392,290],[372,206]],[[498,420],[480,350],[436,270],[384,204]],[[548,432],[546,360],[500,270],[420,206]],[[270,476],[244,418],[250,330],[300,240]],[[566,474],[592,410],[586,320],[530,236]],[[246,550],[212,500],[198,420],[212,340]],[[586,550],[620,500],[634,420],[620,340]]],
    b:'M 206 300 L 200 540 C 206 610 196 650 170 676 C 220 680 262 668 290 644 C 320 668 350 668 380 648 L 452 648 C 482 668 512 668 542 644 C 570 668 612 680 662 676 C 636 650 626 610 632 540 L 626 300 Z',a:'M 366 192 C 352 168 350 138 372 112 C 380 104 390 110 388 120 C 384 146 390 168 400 188 Z'}};
  for(const k in HAIR){const h=HAIR[k];h.F=new Path2D(h.f);h.B=new Path2D(h.b);h.A=new Path2D(h.a)}
  const DAB=[[-168,318,15,34,.42],[-142,302,7,22,.36],[-108,296,9,26,.24],[-30,290,20,34,.04],[0,292,12,28,0],[22,290,6,16,0],[96,294,10,28,-.22],[122,302,7,18,-.3],[162,314,14,32,-.42]];
  const FACE=new Path2D('M 235 330 C 227 420 226 486 244 522 C 262 558 314 587 368 594.5 C 399 598.5 432 598.5 463 594.5 C 517 587 569 558 587 522 C 605 486 604 420 596 330 Z');
  // the outline of an SVG path drawn as pen strokes: one tapered stroke per segment (M/L/C/Q/Z)
  function inkPath(g,d,wMax,wMin,col){const T=d.match(/[MLCQZ]|-?\d*\.?\d+/g);let i=0,cur=[0,0],start=[0,0],cmd='';const num=()=>+T[i++],segs=[];
   while(i<T.length){if(/[MLCQZ]/.test(T[i]))cmd=T[i++];if(cmd==='M'){cur=[num(),num()];start=cur;cmd='L';continue}
    if(cmd==='L'){const b=[num(),num()];segs.push([cur,cur,b,b]);cur=b}else if(cmd==='C'){const c1=[num(),num()],c2=[num(),num()],b=[num(),num()];segs.push([cur,c1,c2,b]);cur=b}
    else if(cmd==='Q'){const c=[num(),num()],b=[num(),num()];segs.push([cur,[cur[0]+(c[0]-cur[0])*2/3,cur[1]+(c[1]-cur[1])*2/3],[b[0]+(c[0]-b[0])*2/3,b[1]+(c[1]-b[1])*2/3],b]);cur=b}
    else if(cmd==='Z'){segs.push([cur,cur,start,start]);cur=start}}
   g.fillStyle=col;for(const[a,c1,c2,b]of segs){const pt=t=>{const u=1-t;return[u*u*u*a[0]+3*u*u*t*c1[0]+3*u*t*t*c2[0]+t*t*t*b[0],u*u*u*a[1]+3*u*u*t*c1[1]+3*u*t*t*c2[1]+t*t*t*b[1]]};
    if(Math.hypot(b[0]-a[0],b[1]-a[1])<.5)continue;const A=[],B=[];for(let k=0;k<=14;k++){const t=k/14,p=pt(t),q=pt(Math.min(1,t+.02)),o=pt(Math.max(0,t-.02)),dx=q[0]-o[0],dy=q[1]-o[1],l=Math.hypot(dx,dy)||1,nx=-dy/l,ny=dx/l,shade=1+.35*Math.max(0,(dx+dy)/l*.7),w=(wMin+(wMax-wMin)*Math.sin(Math.PI*t)**.7)*shade/2;A.push([p[0]+nx*w,p[1]+ny*w]);B.push([p[0]-nx*w,p[1]-ny*w])}
    g.beginPath();g.moveTo(...A[0]);for(const p of A)g.lineTo(...p);for(let k=B.length-1;k>=0;k--)g.lineTo(...B[k]);g.closePath();g.fill()}}
  const strand=(g,[a,c1,c2,b],w,col)=>{const pt=t=>{const u=1-t;return[u*u*u*a[0]+3*u*u*t*c1[0]+3*u*t*t*c2[0]+t*t*t*b[0],u*u*u*a[1]+3*u*u*t*c1[1]+3*u*t*t*c2[1]+t*t*t*b[1]]},A=[],B=[];
   for(let k=0;k<=20;k++){const t=k/20,p=pt(t),q=pt(Math.min(1,t+.02)),o=pt(Math.max(0,t-.02)),dx=q[0]-o[0],dy=q[1]-o[1],l=Math.hypot(dx,dy)||1,ww=w*Math.sin(Math.PI*Math.min(1,t*1.15))**.6/2;A.push([p[0]-dy/l*ww,p[1]+dx/l*ww]);B.push([p[0]+dy/l*ww,p[1]-dx/l*ww])}
   g.beginPath();g.moveTo(...A[0]);for(const p of A)g.lineTo(...p);for(let k=B.length-1;k>=0;k--)g.lineTo(...B[k]);g.closePath();g.fillStyle=col;g.fill()};
  const taper=(g,P,w,c)=>{const C=[];for(let i=0;i<=24;i++){const t=i/24*(P.length-1),j=Math.min(P.length-2,t|0),u=t-j,q=k=>P[cl(k,0,P.length-1)],f=d=>{const a=q(j-1)[d],b=q(j)[d],e=q(j+1)[d],h=q(j+2)[d];return .5*(2*b+(e-a)*u+(2*a-5*b+4*e-h)*u*u+(3*b-a-3*e+h)*u*u*u)};C.push([f(0),f(1)])}
   const A=[],B=[];C.forEach((p,i)=>{const n=C[Math.min(24,i+1)],o=C[Math.max(0,i-1)],dx=n[0]-o[0],dy=n[1]-o[1],l=Math.hypot(dx,dy)||1,h=w*(1-i/24)/2+.3;A.push([p[0]-dy/l*h,p[1]+dx/l*h]);B.unshift([p[0]+dy/l*h,p[1]-dx/l*h])});g.fillStyle=c;g.beginPath();for(const p of[...A,...B])g.lineTo(...p);g.fill()};
  let headKey='',SHADE=true,HAIR2=true,CEL=true,CROWN='blobs', // CEL: anime cel-shaded hair (hard shadow shapes, hard highlight shards)
   REACH=0; // REACH: −1…1 how far a paw stretches for a key (she leans after it) // SHADE: 2.5D light from the upper left (form shading, rim light, contact shadows)
  function drawHead(){if(headKey===W.hair+W.hat+W.char+SHADE+HAIR2+CEL+CROWN)return;headKey=W.hair+W.hat+W.char+SHADE+HAIR2+CEL+CROWN;HC=HCS[W.char]||HCS.xiaohei;TINT.front_hair=TINT.ahoge=TINT.ear_l=TINT.ear_r=HC.line;TINT.back_hair=TINT.tail=TINT.tailf=HC.bline;const H=HAIR[W.hair];let g,q;
   const hg=(g,a,b)=>{const q=g.createLinearGradient(0,a,0,b);q.addColorStop(0,HC.top);q.addColorStop(.55,HC.mid);q.addColorStop(1,HC.tip);return q},out=(g,p,w=6.5)=>{g.lineWidth=w;g.strokeStyle=INK;g.stroke(p)};
   g=L.back_hair.begin();g.fillStyle=HC.back;g.fill(H.B);const backInk=CEL;if(SHADE){g.save();g.clip(H.B);q=g.createLinearGradient(300,300,580,700);q.addColorStop(0,`rgba(${HC.sh},0)`);q.addColorStop(1,`rgba(${HC.sh},.18)`);g.fillStyle=q;g.fillRect(120,280,600,560);g.restore()}
   // inner colour: the hair underneath turns blue-violet toward the ends (shows below and behind the side locks)
   g.save();g.clip(H.B);const hb=W.hair==='wave'?780:690;q=g.createLinearGradient(0,380,0,hb);q.addColorStop(0,`rgba(${HC.inner},0)`);q.addColorStop(.45,`rgba(${HC.inner},.4)`);q.addColorStop(.75,`rgba(${HC.inner},.72)`);q.addColorStop(1,`rgba(${HC.inner},.88)`);g.fillStyle=q;g.fillRect(120,360,600,480);g.restore();if(backInk)inkPath(g,HAIR[W.hair].b,6.2,1.1,LOOK.line==='thin'?TINT.back_hair:INK);else out(g,H.B);L.back_hair.end();
   g=L.face.begin();g.fillStyle='#fff1e9';g.fill(FACE);g.save();g.clip(FACE);
   g.save();g.translate(0,11);g.fillStyle='#f2c9c2';g.fill(H.F);g.restore();
   for(const x of[306,526]){q=g.createRadialGradient(x,0,2,x,0,44);q.addColorStop(0,'rgba(250,140,140,.46)');q.addColorStop(1,'rgba(250,140,140,0)');g.save();g.translate(0,556);g.scale(1,.46);g.fillStyle=q;g.beginPath();g.arc(x,0,46,0,7);g.fill();g.restore()}
   if(SHADE){q=g.createLinearGradient(330,0,600,0);q.addColorStop(0,'rgba(214,120,128,0)');q.addColorStop(1,'rgba(214,120,128,.24)');g.fillStyle=q;g.fillRect(215,320,402,290);q=g.createLinearGradient(0,560,0,612);q.addColorStop(0,'rgba(214,120,128,0)');q.addColorStop(1,'rgba(214,120,128,.18)');g.fillStyle=q;g.fillRect(215,540,402,80)}
   g.restore();out(g,FACE,6);L.face.end();
   both(s=>{const l=L[s?'ear_r':'ear_l'];g=l.begin();mir(g,s);
    if(W.char==='gpt'){const HN=new Path2D('M 262 224 C 232 198 212 152 220 110 C 224 94 236 84 250 82 C 244 104 246 130 258 152 C 274 180 302 196 336 198 Z');
     q=g.createLinearGradient(240,96,320,210);q.addColorStop(0,'#ffffff');q.addColorStop(1,'#e2dff2');g.fillStyle=q;g.fill(HN);
     g.save();g.clip(HN);g.fillStyle='rgba(150,138,206,.32)';g.beginPath();g.moveTo(250,82);g.bezierCurveTo(246,130,272,176,336,198);g.lineTo(336,214);g.bezierCurveTo(290,200,256,172,240,128);g.closePath();g.fill();
     g.strokeStyle='rgba(120,110,176,.55)';g.lineWidth=2.6;for(const[a,b,c,d,e,f2]of[[256,204,282,190,306,196],[240,178,258,162,282,170],[230,150,244,136,264,144],[226,124,236,112,252,116]]){g.beginPath();g.moveTo(a,b);g.quadraticCurveTo(c,d,e,f2);g.stroke()}g.restore();
     g.lineWidth=4;g.strokeStyle=HC.line;g.stroke(HN);g.restore();l.end();return}
    const E=new Path2D('M 190 320 C 176 240 188 160 214 112 C 220 101 232 100 242 107 C 290 138 334 172 366 214 L 366 330 Z'),I=new Path2D('M 212 290 C 200 226 208 176 228 141 C 264 164 298 192 322 222 Z');
    g.fillStyle=hg(g,100,460);g.fill(E);q=g.createLinearGradient(0,150,0,260);q.addColorStop(0,'#f3a3ad');q.addColorStop(1,'#fbd0cc');g.fillStyle=q;g.fill(I);g.save();g.clip(I);g.fillStyle='rgba(196,92,116,.35)';g.beginPath();g.moveTo(228,141);g.quadraticCurveTo(206,190,212,290);g.lineTo(224,290);g.quadraticCurveTo(220,200,240,150);g.fill();g.restore();
    g.fillStyle=HC.top;g.strokeStyle=INK;g.lineWidth=4;g.beginPath();g.moveTo(344,212);g.quadraticCurveTo(306,196,284,190);g.quadraticCurveTo(298,202,302,212);g.quadraticCurveTo(280,206,262,208);g.quadraticCurveTo(278,218,282,232);g.quadraticCurveTo(262,232,248,242);g.lineTo(250,320);g.lineTo(350,320);g.closePath();g.fill();g.stroke();
    out(g,E);g.save();g.clip(E);q=g.createLinearGradient(0,190,0,300);q.addColorStop(0,`rgba(${HC.sh},0)`);q.addColorStop(1,`rgba(${HC.sh},.42)`);g.fillStyle=q;g.fillRect(170,180,210,160);g.restore();g.restore();l.end()});
   g=L.ahoge.begin();g.fillStyle=hg(g,90,320);g.fill(H.A);out(g,H.A,6);L.ahoge.end();
   g=L.front_hair.begin();g.fillStyle=hg(g,178,640);g.fill(H.F);g.save();g.clip(H.F);
   q=g.createRadialGradient(CX-30,250,10,CX-30,250,210);q.addColorStop(0,'rgba(116,124,168,.42)');q.addColorStop(1,'rgba(116,124,168,0)');g.fillStyle=q;g.fillRect(150,170,540,400);
   // inner shade where the side hair turns away
   both(s=>{mir(g,s);g.fillStyle=`rgba(${HC.sh},.26)`;g.beginPath();g.moveTo(150,300);g.bezierCurveTo(206,340,186,480,232,600);g.lineTo(240,660);g.lineTo(130,660);g.closePath();g.fill();g.restore()});
   if(CEL){
    // (a shadow band under the crown was tried — triangle teeth, then waves — and looked odd to the user; dropped)
    // side locks: the half turned away is in shadow (hard edge)
    both(s=>{mir(g,s);g.fillStyle=`rgba(${HC.sh},.24)`;g.beginPath();g.moveTo(168,340);g.bezierCurveTo(176,430,186,520,214,640);g.lineTo(232,800);g.lineTo(140,800);g.lineTo(140,340);g.closePath();g.fill();g.restore()});
    // crevices between clumps: sharp dark wedges up from the tips
    for(const P of H.l)taper(g,P.slice(0,Math.max(2,P.length-1)).map(([x,y])=>[x+(x<CX?5:-5),y+2]),8,`rgba(${HC.sh},.26)`);
    // the two sides differ (user: not mirror images, like 大肥鱼): own strand lines per side
    for(const P of[[[236,604],[208,524],[202,436],[222,352]],[[290,604],[256,552],[238,468],[248,384]]])taper(g,P,2.6,`rgba(${HC.sh},.35)`);
    for(const P of[[[606,690],[624,600],[630,500],[612,380]],[[560,626],[580,548],[592,452]]])taper(g,P,2.4,`rgba(${HC.sh},.33)`);
    // where one lock of the outline meets the next, a short separation runs from the dent into the hair
    if(W.hair==='clump')for(const P of[[[166,430],[174,464],[186,494],[200,520]],[[668,440],[661,474],[650,502],[638,526]]])strand(g,P,3,`rgba(${HC.sh},.75)`);
    // sweeping strands (a touch of 藤本树's ink style): groups of thin strokes following the flow, mostly light like
    // the white lines left in black ink hair, one darker in each group; uneven lengths
    {const sweep=(a,c,b,offs)=>{for(const[dx,len,col,w]of offs){const P=[];for(let i=0;i<=10;i++){const t=i/10*len,u=1-t;P.push([u*u*a[0]+2*u*t*c[0]+t*t*b[0]+dx*(1-t*.4),u*u*a[1]+2*u*t*c[1]+t*t*b[1]])}taper(g,P.reverse(),w,col)}},L=`rgba(${HC.sw},.4)`,D=`rgba(${HC.sh},.4)`;
     sweep([360,234],[328,300],[316,404],[[-10,.82,L,1.4],[0,1,L,1.6],[9,.66,D,1.5]]);
     sweep([402,222],[390,300],[394,418],[[-6,.7,L,1.3],[5,.9,L,1.5]]);
     sweep([468,238],[492,312],[500,396],[[-8,.75,D,1.5],[0,1,L,1.6],[9,.8,L,1.3]]);
}
    // inner colour on the inside of the side locks, toward the ends
    both(s=>{mir(g,s);q=g.createLinearGradient(0,476,0,610);q.addColorStop(0,`rgba(${HC.inner},0)`);q.addColorStop(1,`rgba(${HC.inner},.5)`);g.fillStyle=q;g.beginPath();g.moveTo(196,470);g.bezierCurveTo(206,540,214,600,236,660);g.lineTo(248,800);g.lineTo(300,800);g.lineTo(272,660);g.bezierCurveTo(258,600,250,540,246,470);g.closePath();g.fill();g.restore()});
    // ends: cool tint
    q=g.createLinearGradient(0,450,0,W.hair==='wave'?750:612);q.addColorStop(0,`rgba(${HC.tint},0)`);q.addColorStop(1,`rgba(${HC.tint},.34)`);g.fillStyle=q;g.fillRect(120,450,600,360);
    // angel ring: CROWN 'crescent' = one soft crescent of sheen tapering at both ends, cut by a few strand notches;
    // 'shards' = hard highlight shards; 'plain' = none
    // 'blobs' (大肥鱼-style): a row of soft rounded highlight patches along the crown, uneven in size and spacing,
    // each turned along the hair flow; plus root lines curving out from the parting
    if(CROWN==='blobs'){
     // angel ring like 大肥鱼's: only a little lighter than the hair (same hue, low contrast), a scatter of soft dabs of
     // different sizes stretched along the hair flow, unevenly spaced along an upward-opening "∪" — no bright white band
     const Y=x=>262-((x-416)/176)**2*58,top=[416,140];g.save();g.filter='blur('+(1.1*(L.front_hair.k||1))+'px)';
     for(let[x,dy,len,wid,al]of[[258,8,22,11,.5],[292,2,30,15,.75],[318,10,14,8,.45],[366,0,38,18,.85],[401,4,26,13,.7],[455,1,32,15,.65],[486,6,18,10,.45],[538,9,20,10,.35],[566,14,10,6,.25]]){
      len*=1.4;wid*=1.4;const y=Y(x)+dy,ang=Math.atan2(y-top[1],x-top[0]);g.save();g.translate(x,y+len*.25);g.rotate(ang);
      g.fillStyle=`rgba(${HC.r1},${al})`;g.beginPath();g.ellipse(0,0,len/2,wid/2,0,0,7);g.fill();
      g.fillStyle=`rgba(${HC.r2},${al*.75})`;g.beginPath();g.ellipse(-len*.08,-wid*.08,len*.3,wid*.28,0,0,7);g.fill();g.restore()}
     g.restore();
     // the parting: a touch darker, with a few root lines curving down and out from it
     q=g.createRadialGradient(416,176,2,416,176,60);q.addColorStop(0,`rgba(${HC.sh},.28)`);q.addColorStop(1,`rgba(${HC.sh},0)`);g.fillStyle=q;g.fillRect(350,150,140,90);
     for(const P of[[[410,176],[396,196],[372,226],[350,250]],[[422,176],[440,198],[462,226],[482,248]],[[404,182],[392,206],[382,232]],[[428,182],[444,210],[452,232]]])taper(g,P,3,`rgba(${HC.sh},.6)`)}
    if(CROWN==='crescent'){const cx=416,cy=392,a0=Math.PI+.34,a1=2*Math.PI-.42,N=110,U=[],D=[],cuts=[[.15,.7,.022],[.31,1,.03],[.43,.45,.016],[.6,.9,.026],[.79,.6,.02]];
     const wv=u=>.75+.25*Math.sin(u*17.3+1.1)+.12*Math.sin(u*41+.4);
     for(let i=0;i<=N;i++){const u=i/N,t=a0+(a1-a0)*u;let k=1;for(const[c0,dep,wid]of cuts)k=Math.min(k,1-dep*Math.max(0,1-Math.abs(u-c0)/wid));const w=Math.sin(u*Math.PI)**.7*21*wv(u)*k*(1.12-.3*u),c=Math.cos(t),sn=Math.sin(t);U.push([cx+212*c,cy+150*sn+(1-k)*4]);D.push([cx+(212-w*.3)*c,cy+150*sn+w])}
     g.beginPath();g.moveTo(...U[0]);for(const p of U)g.lineTo(...p);for(let i=N;i>=0;i--)g.lineTo(...D[i]);g.closePath();
     q=g.createLinearGradient(220,0,610,0);q.addColorStop(0,'rgba(206,214,250,.9)');q.addColorStop(.55,'rgba(176,186,236,.72)');q.addColorStop(1,'rgba(150,160,220,.42)');g.fillStyle=q;g.fill();
     g.fillStyle='rgba(225,230,255,.8)';for(const[u,r,dy]of[[.24,3.2,28],[.55,2.4,30],[.7,2,24]]){const t=a0+(a1-a0)*u;g.beginPath();g.ellipse(cx+205*Math.cos(t),cy+150*Math.sin(t)+dy,r*1.6,r,0,0,7);g.fill()}}
    if(CROWN==='shards'){const cx=416,cy=392,a0=Math.PI+.5,a1=2*Math.PI-.5,N=30;for(let i=0;i<N;i++){if(i%5===4)continue;const t0=a0+(a1-a0)*i/N,t1=a0+(a1-a0)*(i+.92)/N,tm=(t0+t1)/2,rx=212,ry=150,w=[16,24,12,20][i%4];
      const p0=[cx+rx*Math.cos(t0),cy+ry*Math.sin(t0)],p1=[cx+rx*Math.cos(t1),cy+ry*Math.sin(t1)],pm=[cx+rx*Math.cos(tm),cy+ry*Math.sin(tm)],up=[pm[0]+(pm[0]-cx)*.02,pm[1]-w*.35],dn=[pm[0]+(pm[0]-cx)*.05,pm[1]+w];
      g.fillStyle='rgba(120,130,192,.85)';g.beginPath();g.moveTo(...p0);g.lineTo(...up);g.lineTo(...p1);g.lineTo(...dn);g.closePath();g.fill();
      g.fillStyle='rgba(206,212,248,.9)';g.beginPath();g.moveTo(mix(p0[0],pm[0],.4),mix(p0[1],pm[1],.4));g.lineTo(up[0],up[1]+3);g.lineTo(mix(p1[0],pm[0],.4),mix(p1[1],pm[1],.4));g.lineTo(mix(pm[0],dn[0],.45),mix(pm[1],dn[1],.45));g.closePath();g.fill()}}
    // a thin hard rim light along the lit (upper left) edge
    q=g.createLinearGradient(170,170,430,420);q.addColorStop(0,'rgba(170,182,240,.9)');q.addColorStop(.6,'rgba(170,182,240,0)');g.strokeStyle=q;g.lineWidth=7;g.stroke(H.F);
   }else if(HAIR2){
    // clump depth: a soft dark band beside every strand line
    for(const P of H.l)taper(g,P.map(([x,y])=>[x+(x<CX?6:-6),y+3]),13,`rgba(${HC.sh},.24)`);
    // more strands in the side hair
    both(s=>{mir(g,s);for(const P of[[[236,604],[208,524],[202,436],[222,352]],[[290,604],[256,552],[238,468],[248,384]]])taper(g,P,3.2,`rgba(${HC.sh},.6)`);g.restore()});

    // ends: a cool, slightly translucent tint
    q=g.createLinearGradient(0,470,0,660);q.addColorStop(0,'rgba(120,130,200,0)');q.addColorStop(1,'rgba(120,130,200,.3)');g.fillStyle=q;g.fillRect(120,470,600,200);
    // angel ring: a band of sheen around the crown, its lower edge broken by the strands
    {const cx=416,cy=372,N=44,a0=Math.PI+.42,a1=2*Math.PI-.42,P=[],Q=[];for(let i=0;i<=N;i++){const t=a0+(a1-a0)*i/N,c=Math.cos(t),sn=Math.sin(t);P.push([cx+214*c,cy+156*sn]);const tooth=[0,16,5,0,11,2][i%6];Q.push([cx+206*c,cy+126*sn+tooth])}
     const band=(dy,k)=>{g.beginPath();g.moveTo(P[0][0],P[0][1]+dy);for(const p of P)g.lineTo(p[0],p[1]+dy);for(let i=N;i>=0;i--)g.lineTo(Q[i][0],mix(P[i][1],Q[i][1],k)+dy);g.closePath()};
     q=g.createLinearGradient(200,0,632,0);q.addColorStop(0,'rgba(150,160,218,0)');q.addColorStop(.22,'rgba(150,160,218,.5)');q.addColorStop(.45,'rgba(160,170,226,.62)');q.addColorStop(.78,'rgba(150,160,218,.38)');q.addColorStop(1,'rgba(150,160,218,0)');g.fillStyle=q;band(0,1);g.fill();
     q=g.createLinearGradient(200,0,632,0);q.addColorStop(0,'rgba(225,230,255,0)');q.addColorStop(.35,'rgba(225,230,255,.55)');q.addColorStop(.6,'rgba(225,230,255,.25)');q.addColorStop(1,'rgba(225,230,255,0)');g.fillStyle=q;band(4,.35);g.fill();}
   }else{   g.fillStyle=HC.dab;for(const[x,y,w,h,r]of DAB){g.save();g.translate(CX+x,y+18);g.rotate(r);g.globalAlpha=.62;g.beginPath();g.moveTo(-w*.5,-h*.36);g.quadraticCurveTo(-w*.1,-h*.62,w*.5,-h*.42);g.quadraticCurveTo(w*.56,h*.12,w*.2,h*.5);g.quadraticCurveTo(-w*.1,h*.36,-w*.34,h*.3);g.quadraticCurveTo(-w*.6,0,-w*.5,-h*.36);g.fill();g.restore()}}
   if(SHADE&&!CEL){q=g.createLinearGradient(250,190,590,600);q.addColorStop(0,'rgba(255,255,255,.13)');q.addColorStop(.45,'rgba(255,255,255,0)');q.addColorStop(1,`rgba(${HC.sh},.36)`);g.fillStyle=q;g.fillRect(120,160,600,500);
    q=g.createLinearGradient(170,170,470,430);q.addColorStop(0,'rgba(205,214,255,.6)');q.addColorStop(1,'rgba(205,214,255,0)');g.strokeStyle=q;g.lineWidth=18;g.stroke(H.F)}
   for(const P of H.l)CEL?taper(g,P.slice(0,Math.max(2,P.length-1)),3,`rgba(${HC.sh},.72)`):taper(g,P,5,INK);
   g.restore();
   // outer contour as pen strokes: thin where strokes meet (tips, corners), fuller along each curve, heavier on the shadow side
   if(CEL)inkPath(g,HAIR[W.hair].f,6.2,1.1,LOOK.line==='thin'?(TINT.front_hair):INK);else out(g,H.F);
   // two loose strands (thin, curved — not spikes)
   if(CEL&&W.hat==='none'){g.lineCap='round';g.lineWidth=2.4;g.strokeStyle=INK;g.beginPath();g.moveTo(302,190);g.bezierCurveTo(290,178,272,176,262,186);g.stroke();
    g.beginPath();g.moveTo(646,430);g.bezierCurveTo(660,452,662,478,654,500);g.stroke()}
   L.front_hair.end()}
  // eye shapes. lid = [inner end, peak, outer end] heights; hw half width; iw/ih iris; slit = cat pupil
  const LOOKS={cool:{n:'清冷半睁',lid:[-21,-28,-22],hw:50,iw:36,ih:47,wing:[12,3],th:13,crease:1,brow:-1},round:{n:'圆润大眼',lid:[-27,-47,-29],hw:48,iw:36,ih:50,wing:[10,2],th:12,crease:0,brow:3},cat:{n:'上挑猫瞳',lid:[-13,-31,-35],hw:51,iw:35,ih:46,wing:[17,-13],th:13,crease:1,brow:-5,slit:1}};
  let EC=319;const EY=503;
  function drawFace(){const g=L.feat.begin(),c=cl(S.lid.x,0,1),shy=cl(S.shy.x,0,1),gd=cl(S.gy.x,0,1),gx=S.gx.x*22,gy=cl(S.gy.x*14,-14,9)+gd*15,gm=Math.min(1,Math.abs(S.gx.x)),gyI=gy+gm*15*(1-gd*.6),isc=1-Math.max(.18*gm,.2*gd),K=LOOKS[W.look];
   const bl=Math.max(shy,cl(S.fbl.x,0,1));if(bl>.02){g.save();g.clip(FACE);for(const x of[308,523]){const q=g.createRadialGradient(x,560,2,x,560,38);q.addColorStop(0,`rgba(250,110,130,${.5*bl})`);q.addColorStop(1,'rgba(250,110,130,0)');g.fillStyle=q;g.fillRect(x-46,516,92,84);g.strokeStyle=`rgba(224,84,112,${.6*bl})`;g.lineWidth=2.6;for(const k of[-12,0,12]){g.beginPath();g.moveTo(x+k+4,555);g.lineTo(x+k-4,568);g.stroke()}}g.restore();g.lineWidth=6;g.strokeStyle=INK;g.stroke(FACE)}
   for(const s of[0,1]){g.save();if(s){g.translate(831,0);g.scale(-1,1)}g.translate(EC,EY);
    if(S.fse.x>.5&&c<.85){const hw=K.hw;g.lineCap=g.lineJoin='round';g.strokeStyle='#1f1228';g.lineWidth=7.5;g.beginPath();g.moveTo(-hw+2,26);g.quadraticCurveTo(-6,-16,hw-6,22);g.stroke();g.lineWidth=5;g.beginPath();g.moveTo(-hw+5,23);g.quadraticCurveTo(-hw-5,24,-hw-11,31);g.stroke();
     const by=-80+S.fby.x,bt=S.fbt.x;g.strokeStyle='rgba(58,40,62,.8)';g.lineWidth=4;g.beginPath();g.moveTo(-20,by-K.brow+bt*.3);g.quadraticCurveTo(2,by-6-bt*.3,23,by+K.brow-bt);g.stroke();g.restore();continue}
    const E=EYES[W.eye],ic=s&&E.r||E.i,d=s?-1:1,hw=K.hw,op=(mode==='meh'?16:mode==='surprise'?-13:shy>.4?3:0)+S.fop.x+S.gy.x*(S.gy.x<0?9:3),sm=mode==='surprise'?.84:1;
    // x runs outer(-) to inner(+); the lid is a tapered filled shape, never a plain line
    const yi=mix(K.lid[0]+op*.6,26,c),yp=mix(K.lid[1]+op,43,c),yo=mix(K.lid[2]+op*.75,24,c),cp=2*yp-(yi+yo)/2,lidc=t=>[mix(-hw,hw,t),(1-t)**2*yo+2*t*(1-t)*cp+t*t*yi];
    if(c<.85){g.save();g.beginPath();g.moveTo(-hw,yo);g.quadraticCurveTo(0,cp,hw,yi);g.lineTo(hw+4,70);g.lineTo(-hw-4,70);g.closePath();g.clip();
     g.beginPath();g.moveTo(-hw,yo-40);g.lineTo(hw-3,yi-40);g.lineTo(hw-3,yi);g.bezierCurveTo(hw-1,38,30,52,0,52);g.bezierCurveTo(-30,52,-hw+1,36,-hw,yo);g.closePath();const wh=g.createLinearGradient(0,-40,0,46);wh.addColorStop(0,'#d9cfe2');wh.addColorStop(.5,'#fffdfd');g.fillStyle=wh;g.fill();g.save();g.clip();
     g.save();g.translate(gx*d+3,gyI-1);g.scale(sm*isc,sm*isc);const iris=()=>{g.beginPath();g.ellipse(0,0,K.iw,K.ih,0,0,7)};
     iris();const ir=g.createLinearGradient(0,-K.ih,0,K.ih);ir.addColorStop(0,ic[3]);ir.addColorStop(.3,ic[3]);ir.addColorStop(.56,ic[0]);ir.addColorStop(.8,ic[1]);ir.addColorStop(1,ic[2]);g.fillStyle=ir;g.fill();g.save();iris();g.clip();
     g.fillStyle=ic[2];g.globalAlpha=.85;g.beginPath();g.ellipse(0,K.ih-9,K.iw*.62,11,0,0,7);g.fill();g.globalAlpha=1;
     g.fillStyle=tone2(ic[3],-.45);g.beginPath();if(K.slit){g.moveTo(0,-26);g.quadraticCurveTo(12,2,0,27);g.quadraticCurveTo(-12,2,0,-26)}else g.ellipse(0,-1,11,16,0,0,7);g.fill();
     g.strokeStyle=ic[1];g.globalAlpha=.55;g.lineWidth=2.6;g.beginPath();g.ellipse(0,1,K.iw*.66,K.ih*.62,0,.5,2.64);g.stroke();g.globalAlpha=1;g.restore();
     iris();g.lineWidth=3.4;g.strokeStyle=tone2(ic[3],-.25);g.stroke();g.restore();
     g.fillStyle='rgba(40,22,56,.34)';g.beginPath();g.moveTo(-hw-9,yo-30);g.lineTo(hw+9,yi-30);g.lineTo(hw+4,yi+10);g.quadraticCurveTo(0,cp+14,-hw-4,yo+12);g.fill();
     // highlights: inside the eye white only, fading as the lid comes down (no sparkles poking out of half-shut eyes)
     // narrowed eyes keep a smaller, crisp sparkle; it only fades when the eye is nearly shut or mid-blink
     {const shut=cl((yp-K.lid[1])/34,0,1),hk=1-shut*.55,ha=cl(1-c*2.2,0,1)*cl((.75-shut)/.2,0,1);if(ha>.02){g.globalAlpha=ha;g.fillStyle='#fff';const hy=Math.max(gyI*.7-19,yp+18*hk);g.beginPath();g.ellipse(gx*d+(-11)*d+3,hy,8.5*hk,10.5*hk,-.2*d,0,7);g.fill();g.beginPath();g.arc(gx*d+14*d+3,gyI*.7+21,4.2*hk,0,7);g.fill();g.globalAlpha=1}}
     g.restore();g.restore();
     // lower lash: just the outer corner
     g.strokeStyle='#6b3a48';g.lineWidth=3.2;g.beginPath();g.moveTo(-hw+3,24);g.quadraticCurveTo(-34,42,-16,47.5);g.stroke()}
    // lid
    const th=mix(K.th,8,c),wx=-hw-K.wing[0],wy=mix(yo+K.wing[1],yo-7,c),lg=g.createLinearGradient(-hw-14,0,hw,0);lg.addColorStop(0,'#5a2b3c');lg.addColorStop(.3,'#1f1228');lg.addColorStop(.8,'#1f1228');lg.addColorStop(1,'#5a2b3c');g.fillStyle=lg;
    g.beginPath();g.moveTo(hw+3,yi+3);g.quadraticCurveTo(4,cp-th*1.05,-hw+2,yo-th*.62);g.quadraticCurveTo(-hw-6,yo-4,wx,wy);g.quadraticCurveTo(-hw-5,yo+th*.5,-hw+5,yo+th*.55);g.quadraticCurveTo(0,cp+th*.5,hw+3,yi+3);g.closePath();g.fill();
    // one extra lash spike under the wing
    g.beginPath();g.moveTo(-hw+8,yo);g.quadraticCurveTo(-hw-4,yo+5,-hw-K.wing[0]*.72,yo+mix(11,-1,c)+K.wing[1]*.3);g.quadraticCurveTo(-hw+2,yo+12,-hw+10,yo+5);g.fill();
    if(K.crease&&c<.5){g.strokeStyle='rgba(176,104,108,.75)';g.lineWidth=2.6;g.beginPath();g.moveTo(-hw+12,yo-15);g.quadraticCurveTo(-2,cp-15,hw-18,(yi+yp)/2-12);g.stroke()}
    // brow: short, thin, sits in the gap of the fringe
    const by=-74+(mode==='surprise'?-9:mode==='meh'?7:0)+S.fby.x,bt=S.fbt.x;g.strokeStyle='rgba(58,40,62,.8)';g.lineWidth=4;g.beginPath();g.moveTo(-20,by-K.brow+bt*.3);g.quadraticCurveTo(2,by-6-bt*.3,23,by+K.brow-bt);g.stroke();g.restore()}
   g.fillStyle='rgba(214,128,128,.6)';g.beginPath();g.ellipse(415.5,546,3,1.8,0,0,7);g.fill();
   const y=566,o=cl(S.mo.x,0,1);g.strokeStyle='#9c5a60';g.lineWidth=3;
   if(o>.12){g.beginPath();g.ellipse(415.5,y,9+o*2,3+o*8,0,0,7);g.fillStyle='#b45f68';g.fill();g.save();g.clip();if(o>.6){g.fillStyle='#f08a94';g.beginPath();g.ellipse(415.5,y+10,9,6,0,0,7);g.fill()}g.restore();g.beginPath();g.ellipse(415.5,y,9+o*2,3+o*8,0,0,7);g.lineWidth=3;g.stroke()}
   else{g.beginPath();const fm=mode==='idle'&&FX&&FX.mouth;if(fm==='smile'){g.moveTo(407,y-2);g.quadraticCurveTo(415.5,y+6,424,y-2)}else if(fm==='grin'){g.moveTo(403,y-3);g.quadraticCurveTo(415.5,y+15,428,y-3);g.quadraticCurveTo(415.5,y+1,403,y-3);g.fillStyle='#b45f68';g.fill()}else if(fm==='hmm'){g.moveTo(405,y+3);g.quadraticCurveTo(415,y+2,426,y-4)}else if(fm==='pout'){g.moveTo(408,y+3);g.quadraticCurveTo(415.5,y-4,423,y+3)}else if(fm==='smirk'){g.moveTo(405,y);g.quadraticCurveTo(414,y+3,427,y-4)}else if(fm==='wavy'||mode==='meh'){g.moveTo(401,y+2);g.bezierCurveTo(405,y-5,411,y-5,415.5,y);g.bezierCurveTo(420,y+5,426,y+5,430,y-2)}else if(shy>.4){g.moveTo(404,y-2);g.quadraticCurveTo(415.5,y+7,427,y-2)}else{g.moveTo(409.5,y);g.quadraticCurveTo(415.5,y+2.5,421.5,y)}g.stroke()}
   L.feat.end()}
  const tone2=tone;
  const rot=(p,cx,cy,a)=>{const s=Math.sin(a),c=Math.cos(a),x=p[0]-cx,y=p[1]-cy;p[0]=cx+x*c-y*s;p[1]=cy+x*s+y*c};
  // forehead: HT = how far the crown comes down, HF = how far the fringe tips come down (fades out along the side locks)
  let HT=52,HF=21;const crown=y=>y<140?HT:y<425?mix(HT,HF,(y-140)/285):HF*cl((600-y)/175,0,1);
  const DEPTH={back_hair:-13,face:13,feat:15,front_hair:23,hat:25,ear_l:17,ear_r:17,ahoge:15};
  // leaning: the upper body pivots at her hips (y 860, seated) — the higher a point, the further it goes; forward = a little shorter + lower
  function leanBody(p,y0){const h=Math.max(0,860-y0);p[0]+=h*S.lx.x/430;p[1]+=h*(.06*S.lz.x)+h*S.ly.x/430*.5}
  function warp(n,p){const x0=p[0],y0=p[1],br=Math.sin(T*1.9);
   if(n==='gptl'||(n==='arms'&&W.char==='gpt'))return;  // (her arms are drawn in the body's own frame, GM: 小黑's turn warp moved them off her shoulders by several px whenever she looked aside)
   if(n in DEPTH){
    if(n==='hat')p[1]+=crown(y0);
    if(n==='front_hair'){const w=cl((y0-330)/300,0,1)**2;p[0]+=S.sway.x*w*15;p[1]+=S.lift.x*w*8}
    if(n==='back_hair')p[0]+=S.sway.x*cl((y0-400)/230,0,1)*13;
    const ek=W.char==='gpt'?.15:1;if(n==='ear_l')rot(p,262,235,S.earL.x*ek*cl((270-y0)/150,0,1));if(n==='ear_r')rot(p,570,235,S.earR.x*ek*cl((270-y0)/150,0,1));
    if(n==='ahoge')rot(p,408,190,S.aho.x*cl((190-y0)/80,0,1));
    const nx=(x0-415)/265,ny=(y0-385)/290,b=Math.sqrt(Math.max(0,1-nx*nx*.9-ny*ny*.8)),d=DEPTH[n]*(.3+.7*b);
    const tu=S.turn.x;p[0]+=S.yaw.x*(d+5)-S.yaw.x*S.yaw.x*nx*7+tu*(d<0?14-d*1.3:d*2.1+14)-tu*nx*(nx*tu>0?20:4);p[1]+=S.pit.x*d*.75+S.bounce.x*5-br*1.6+S.sleep.x*9;
    rot(p,415,600,S.roll.x);{const z=1+S.lz.x*.04;p[0]=415+(p[0]-415)*z;p[1]=430+(p[1]-430)*z}leanBody(p,y0)
   }else if(n==='torso'||n==='collar'){const k=cl((842-y0)/240,0,1.2);leanBody(p,y0);p[0]+=S.yaw.x*5*k+(x0-415)*(br*.006+S.bounce.x*.012)-(x0-415)*Math.abs(S.turn.x)*.2+S.turn.x*16;p[1]+=(-br*1.6+S.bounce.x*4)*k}

   else if(n==='arms'){p[0]+=S.yaw.x*4*cl((882-y0)/240,0,1)-(x0-415)*Math.abs(S.turn.x)*.16+S.turn.x*12}
   else if(n==='low'||n==='tail'||n==='tailf'){p[0]+=-(x0-415)*Math.abs(S.turn.x)*.16+S.turn.x*(n==='low'?8:-10)}
   if(n==='wings'){const sd=x0<CX?1:-1,fl=Math.sin(T*1.6)*.05+S.lift.x*.08;rot(p,CX-sd*46,660,fl*sd);p[1]+=drop()+BOB*10}
   if(n==='desk'||n==='bub')p[1]+=(1-cl(S.seat.x/.72,0,1))*300;
   if(n in DEPTH||n==='torso'||n==='collar'){p[1]+=drop()+BOB*10;p[0]+=(x0-415)*BOB*.022}
   if(n==='tail')p[1]+=mix(LOW-12,SEAT*.66,S.seat.x);
  }
  let VW=832,VH=1060,sc=1,ox=0,oy=0;
  /** a point in canvas CSS px → direction −1…1 from a spot on her (world y), soft curve so the whole screen reads */
  function toward(x,y,wy=430){const c=Math.cos(EA.x),sn=Math.sin(EA.x),qx=415-EPV[0],qy=wy+drop()-EPV[1],hx=ox+(c*qx-sn*qy+EPV[0]+edsh())*sc,hy=oy+(sn*qx+c*qy+EPV[1])*sc,dx=x-hx,dy=y-hy,R=Math.max(520,700*sc),f=(d,r)=>{const u=d/r;return cl(2*u/(1+Math.abs(u)),-1,1)};return[f(c*dx+sn*dy,R),f(-sn*dx+c*dy,R*.6)]}  // (turned back from the edge pose)
  function draw(n){const l=L[n],[x,y,w,h]=l.r;let k=0;for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const p=[x+w*i/N,y+h*j/N];warp(n,p);vd[k++]=p[0];vd[k++]=p[1]}
   gl.bindTexture(gl.TEXTURE_2D,l.t);gl.bindBuffer(gl.ARRAY_BUFFER,uvb);gl.vertexAttribPointer(aU,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,vd,gl.DYNAMIC_DRAW);gl.vertexAttribPointer(aP,2,gl.FLOAT,false,0,0);gl.drawElements(gl.TRIANGLES,idx.length,gl.UNSIGNED_SHORT,0)}
  function resize(){const d=Math.min(2,devicePixelRatio||1),w=cv.clientWidth||innerWidth,h=cv.clientHeight||innerHeight;cv.width=Math.round(w*d);cv.height=Math.round(h*d);gl.viewport(0,0,cv.width,cv.height);const B=opts.box||BX;sc=opts.pin?h/(B[3]-B[1]):Math.min(w/(B[2]-B[0]),h/(B[3]-B[1]));ox=opts.pin?-B[0]*sc:(w-(B[2]-B[0])*sc)/2-B[0]*sc;oy=(h-(B[3]-B[1])*sc)/2-B[1]*sc;for(const n in L)L[n].size(Math.max(.35,sc*d*1.5));headKey=null;wingKey=''}
  let pvx=0;
  function step(dt){T+=dt;{const KD=W.char==='gpt',LY=KD?{kc:KBC,mx:KBMX,rot:KBROT,turn:.08}:LAY[lay],q=1-Math.exp(-3.2*dt);KC+=(LY.kc-KC)*q;MXc+=(LY.mx-MXc)*q;ROTb+=(LY.rot-ROTb)*q;ROT=ROTb+tilt();DTn+=(LY.turn-DTn)*q;const c=Math.cos(ROT),sn=Math.sin(ROT);
   MYc+=((KD?(KFACE==='user'?868:838):962)-MYc)*q;  /* facing you the mouse sits lower, so the arm on it is as long as the other one; facing her it stays (user) */KYd+=((KD?915:KY)-KYd)*q;
   for(const k of keys){let dx=k.dx,dy=k.y0-KY;if(KD){dy=kLy(k);dx=kDx(k)*kdPersp(dy)*KDS;dy*=KDS}k.x=KC+c*dx-sn*dy;k.y=KYd+sn*dx+c*dy}}
   heavyStep(dt);swapStep();offerStep(dt);noteStep();huffStep(dt);humStep(dt);if(W.char==='gpt')joyStep(dt);sleepStep(dt);gswStep(dt);
   BOB*=Math.exp(-12*dt);KB*=Math.exp(-15*dt);for(const h of hand)h.sq*=Math.exp(-14*dt);
   for(const k of keys)if(k.held&&((k.auto&&T>k.auto)||T-k.t>4)){k.held=false;k.up=T;for(const h of hand)h.held.delete(k)}
   {const q=1-Math.exp(-9*dt);MO.x+=((W.char==='gpt'?(MT[0]-1)*12:MT[0]*18)-MO.x)*q;  /* G娘: the mouse only moves left of its spot, never into the board */MO.y+=(MT[1]*13-MO.y)*q}
   if(!fixed)desk=!(W.char==='dafeiyu'&&GA)&&(NOSTAND||pose==='sit'||(pose==='auto'&&T-lastAct<12));S.seat.to(desk?1:0,dt);energy*=Math.exp(-dt*1.1);if(auto){if(T-lastKey>.16+Math.random()*.2&&T%9<4.5)press(null,.09);mx=Math.sin(T*.8)*.9;my=Math.sin(T*.55)*.5;lastMouse=T}
   const sl=mode==='sleep',co=mode==='cover';let tx=mx,ty=my;if(T-lastKey<1.8&&!fixed){tx*=.35;ty=.45}if(sl||SLP.lv){tx=0;ty=.8}if(fixed){tx=fixed[0];ty=fixed[1]}const ph=phoneOn();if(ph){tx=0;ty=.6}  // her phone is out: head and eyes stay on it, not on your mouse (user)
   if(pet>0)pet-=dt;const shy=mode==='shy'||pet>0;
   S.yaw.to(tx,dt);S.pit.to(ty,dt);S.roll.to(tx*.035+(sl?.07+Math.sin(T*.9)*.015:0)+(shy?.045:0)+Math.sin(T*.7)*.008+(FX&&FX.roll||0)+(desk&&T-Math.max(MB.l,MB.r)<.35?-.05:0),dt);{/* on the phone: a slow read along its lines */GZT[0]=sl||SLP.lv||HELD?0:ph?PHONE.hx!=null?-PHONE.hx*.3-(PHONE.w?.1:-.1)+PHONE.x*.3:Math.sin(T*1.1)*.13+PHONE.x*.3:EYE?EYE[0]:tx;GZT[1]=sl?0:SLP.lv?.55:HELD?.04:ph?.95+Math.min(0,PHONE.y)*.45:EYE?EYE[1]:ty}S.gx.to(GZT[0],dt);S.gy.to(GZT[1],dt);
   S.sway.to(-S.yaw.v*.07-S.roll.v*.5+Math.sin(T*1.3)*.05,dt);S.lift.to(-S.pit.v*.2,dt);S.bounce.to(0,dt);
   const tw=Math.sin(T*.83)>.985?.22:0;S.earL.to((sl||co?-.2:0)+(shy?-.13:0)-tw+S.yaw.v*.02+(FX&&FX.earL||0),dt);S.earR.to((sl||co?.2:0)+(shy?.13:0)+(Math.sin(T*.61+2)>.985?.22:0)+S.yaw.v*.02-(FX&&FX.earR||0),dt);
   S.aho.to(-S.yaw.v*.12+Math.sin(T*1.6)*.07+(sl?.35:0)+(FX&&FX.aho||0),dt);S.fop.to(FX&&FX.op||0,dt);S.fby.to(FX&&FX.by||0,dt);S.fbt.to(FX&&FX.bt||0,dt);S.fbl.to(FX&&FX.blush||0,dt);S.flid.to(FX&&FX.lid||0,dt);S.fse.to(FX&&FX.smileEyes||0,dt);S.turn.to((FX&&!ph&&FX.turn||0)+DTn*cl(S.seat.x,0,1),dt);{const ln=!ph&&FX&&FX.lean;S.lx.to((ln?ln[0]:0)+REACH*16,dt);S.ly.to(ln?ln[1]:0,dt);S.lz.to((ln?ln[2]:0)+Math.abs(REACH)*.5,dt)};S.tw.to(FX&&FX.tail||0,dt);S.tail.to(Math.sin(T*(shy?4.2:1.5))*(shy?.2:.13)*(sl?.35:1),dt);S.shy.to(shy?1:0,dt);S.sleep.to(sl?1:0,dt);S.cover.to(co?1:0,dt);
   // now and then a blink swaps her painted, moving eyes for the art's own eyes (gpt_x_orig) for under 1 s (0.5–0.85 s + the blink back), then a blink swaps them back (user)
   if(T>blinkAt+BD*.5&&OBK!==blinkAt&&T<blinkAt+BD){OBK=blinkAt;if(GORIG){if(T>GORIGU)GORIG=false}else if(W.char==='gpt'&&T>GORIGN){GORIGN=T+55+Math.random()*65;GORIG=true;GORIGU=T+.5+Math.random()*.35}}
   if(GORIG&&T>GORIGU&&(blinkAt>T||T>blinkAt+BD)){blinkAt=T;BD=.15;B2=false}  // its time is up: blink now and swap back at that blink (user: 1 s 以内); blinkAt > T = the next blink is only scheduled (waiting for that one made it last 2–5 s)
   if(T>blinkAt+BD){if(B2){blinkAt=T+.1;B2=false}else{blinkAt=T+1.8+Math.random()*3.4;BD=.15}}S.lid.x=0;const bl=T>blinkAt&&T<blinkAt+BD?Math.sin((T-blinkAt)/BD*Math.PI)*1.25:0;S.lid.x=fixed&&!sl&&!co&&!(FX&&FX.lid)?0:cl(Math.max(bl,S.sleep.x,S.cover.x,S.flid.x),0,1);
   /* G娘: the open "o" while typing only in fast bursts and only part of the time (user: 敲键盘的时候嘟嘴的频率少一点) */S.mo.to(mode==='surprise'?1:FX&&FX.mo!=null&&mode==='idle'?FX.mo:(W.char==='gpt'?!JOY.tier&&energy>.9&&Math.sin(T*.7)>.35:energy>.75)&&mode==='idle'?.45:sl?.2+.15*Math.sin(T*1.9):0,dt)}
  function render(dt){if(W.char==='gpt'&&!GB&&!GNO){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);return}
   {ONE=W.char==='gpt'&&!!GB&&!EDGE&&Math.abs(EA.x)<.0015&&Math.abs(EA.v)<.01;if(ONE)allSize();direct(ONE&&!(OUTL.w>0)&&LOOK.post!=='paint')}
   if(gptOn()){const g=L.gptl.begin();if(W.char==='gpt'){drawGptB(g,dt);gptParticles(g,dt)}else drawGpt(g);L.gptl.end();DKV=NODESK?Math.max(0,DKV-dt/(EDGE?.34:.15)):Math.min(1,DKV+dt/.3);  /* the desk goes in 0.15 s (user: faster), comes back in 0.3 s */  /* goes and comes back over 0.3 s each, eased (dke) (user) */  /* the keyboard and mouse slide away / come back (user: no popping) */if(ONE){
    // from back to front: tail, body, desk, the tail's tip, her wing, the arms, then whatever is out now
    const gd=S.seat.x>.02&&DKV>.02,gt=gd&&DKV>=.5;gptTailK(dt);allClear();if(gt||DKV<.5)put('gtail');put('gptl');
    if(gd){HERE=true;drawDesk();HERE=false}const tu=tailUp();if(gt&&!tu)put('gtailf');HERE=true;if(gd)gptWing();if(gt&&tu){HERE=false;put('gtailf');HERE=true}phoneStep(dt);gptArms(dt);HERE=false;
    drawPhone();drawPhoneHand();drawCard(dt);if(gd)drawBub();drawParty(dt);
    if(PHONE.up>=.02){if(PHONE.back)put('parm');put('phone')}if(BUB.length&&DKV>.5)put('bub');if(CARD.a>.01)put('card');if(PARTY.length||CAPS.length||heavy())put('party');
   }else if(W.char==='gpt'&&S.seat.x>.02&&DKV>.02){gptTailK(dt);gptWing();drawDesk();drawBub()}else if(W.char==='gpt')gptTailK(dt);else tailPh+=dt*1.4;if(W.char==='gpt'&&!ONE){phoneStep(dt);gptArms(dt);drawPhone();drawPhoneHand();drawCard(dt)}if(!ONE)drawParty(dt)}else{drawWings();drawHead();drawTorso();drawCollar();drawHat();drawDesk();drawBub();drawTail(dt);drawLow();drawArms(dt);drawFace()}if(LOOK.post==='paint'||OUTL.w>0)postBegin();if(!(DIRECT&&CLEARED)){gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)}CLEARED=DIRECT;ELS.x+=((EDGE?ELS.t:0)-ELS.x)*(1-Math.exp(-dt*7));const lsx=(EDGE==='right'?-1:1)*ELS.x;  // hovered at the edge: she leans out toward you (user)
   gl.uniform4f(uV,2*sc/vw(),-2*sc/vh(),2*(ox+(lsx+edsh())*sc)/vw()-1,1-2*oy/vh());
   {const ta=EDGE==='left'?1.26-ELS.x*.0025:EDGE==='right'?-1.26+ELS.x*.0025:0;  /* ~72°, not a full 90: she peeks in at a slant (user) */EDS=EDGE&&edk()<.02?EDT:EDS+(EDT-EDS)*(1-Math.exp(-28*dt));{const h=Math.min(dt,.05)/3;for(let i=0;i<3;i++){EA.v+=((ta-EA.x)*46-EA.v*11.5)*h;EA.x+=EA.v*h}}  /* soft: there in about half a second */if(EDGE)EPV=EDGE==='left'?[415,520]:[440,520];
    gl.uniform4f(uR,Math.cos(EA.x),Math.sin(EA.x),EPV[0],EPV[1]);
    // nothing of her shows past the screen edge (another monitor might be there)
    if(EDGE&&Math.abs(EA.x)>.3){const ex=(ox+((EDGE==='left'?EDGEX.left:EDGEX.right)+EDT)*sc)*cv.width/vw();gl.enable(gl.SCISSOR_TEST);EDGE==='left'?gl.scissor(Math.round(ex),0,cv.width,cv.height):gl.scissor(0,0,Math.round(ex),cv.height)}else gl.disable(gl.SCISSOR_TEST)}
   const up=S.cover.x>.3||(HO&&HO.some(h=>h&&h[1]<820)),sit=S.seat.x>.5,order=[...(sit?[]:['shadow']),...(W.char==='gpt'?['wings']:[]),'tail','back_hair','low','torso',...(S.seat.x>.02&&!NODESK?['desk']:[]),...(TAPR>.03?['tailf']:[]),...(up?[]:['arms']),'collar','face','feat',...(W.hat==='none'?['ahoge','ear_l','ear_r','front_hair']:['front_hair','hat']),...(up?['arms']:[]),...(BUB.length&&S.seat.x>.5&&!NODESK?['bub']:[])];
   const gd=S.seat.x>.02&&DKV>.02,gt=gd&&DKV>=.5,gord=W.char==='gpt'?[...(sit?[]:['shadow']),...(gt||DKV<.5?['gtail']:[]),'gptl',...(gd?['desk']:[]),...(tailUp()?[...(gd?['gwing']:[]),...(gt?['gtailf']:[])]:[...(gt?['gtailf']:[]),...(gd?['gwing']:[])]),'arms',...(PHONE.up>=.02?[...(PHONE.back?['parm']:[]),'phone']:[]),...(BUB.length&&sit&&DKV>.5?['bub']:[]),...(CARD.a>.01?['card']:[]),...(PARTY.length||CAPS.length||heavy()?['party']:[])]:[...(sit?[]:['shadow']),'gptl',...(PARTY.length||CAPS.length||heavy()?['party']:[])];
   if(ONE)drawAll();else for(const n of(gptOn()?gord:order))draw(n);if(LOOK.post==='paint'||OUTL.w>0)postEnd()}

  // ---- wear validation / persistence ----
  function readWear(s) {
    const w = { char: 'gpt', top: 'hoodie', bottom: 'shorts', hat: 'none', eye: 'amber', hair: 'wolf', look: 'cool', col: {} };
    if (s && typeof s === 'object') {
      for (const k of ['top', 'bottom', 'hat']) if (s[k] && WEAR[k][s[k]]) w[k] = s[k];
      if (s.char === 'dafeiyu') w.char = s.char; // 'xiaohei' is disabled (user, 2026-12-14): it falls back to GPT
      if (EYES[s.eye]) w.eye = s.eye;
      if (HAIR[s.hair]) w.hair = s.hair;
      if (LOOKS[s.look]) w.look = s.look;
      if (s.col && typeof s.col === 'object') for (const k in s.col) if (/^#[0-9a-f]{6}$/i.test(s.col[k])) w.col[k] = s.col[k] === '#3a414d' ? '#3c4058' : s.col[k];
    }
    return w;
  }
  function setWear(s, persist = true) {
    W = readWear(s);
    if (persist && opts.storage !== false) try { localStorage.setItem(STORE, JSON.stringify(W)); } catch (e) {}
    S.bounce.v += 1.6; S.aho.v += 2;
  }
  if (opts.storage !== false) addEventListener('storage', e => { if (e.key === STORE) setWear(storageGet(), false); });

  W = readWear(opts.storage !== false ? storageGet() : null);
  {
    const g = L.shadow.begin();
    g.fillStyle='rgba(60,50,90,.16)';g.beginPath();g.ellipse(415,938,128,19,0,0,7);g.fill();
    L.shadow.end();
  }
  resize();

  // ---- public API ----
  const toWorld = (x, y) => { const X = (x - ox) / sc - edsh() - EPV[0], Y = (y - oy) / sc - EPV[1], c = Math.cos(-EA.x), s = Math.sin(-EA.x); return [c * X - s * Y + EPV[0], s * X + c * Y + EPV[1]]; };
  let running = false, raf = 0, last = 0;
  // She is drawn 60 times a second only while something about her really moves, 30 while she follows your mouse in small steps; floating up and down (a few px a second) 20 times look just the same and cost
  // a third (user, 2026-12-15: 把G娘的CPU占用优化一下). What moves is measured after each picture (`moved`), effects that can't be seen that way are listed.
  let FAST = 0, MID = 0, WAS = null, PACE = 0, DRAWN = 0;
  function moved(dt) {
    if (!GM || dt <= 0) return;
    const a = [GM.a * 100 + GM.c * 80 + GM.e, GM.b * 100 + GM.d * 80 + GM.f, GM.a * 450 + GM.c * 600 + GM.e, GM.b * 450 + GM.d * 600 + GM.f, hand[0].x, hand[0].y, hand[1].x, hand[1].y, S.gx.x * 20, S.gy.x * 14, GTT.x, GTT.y, KC, KYd, ROT * 260, MXc + MO.x, MYc + MO.y, S.lid.x * 30, S.mo.x * 16, S.cover.x * 60, PHONE.up * 80, PHONE.open * 80, PHONE.x * 40, PHONE.y * 40, SLP.lv * 10];
    if (WAS) { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - WAS[i])); const v = m * sc * 2 / dt; if (v > 150) FAST = T + .25; if (v > 24) MID = T + .25; }
    WAS = a;
  }
  const brisk = () => W.char !== 'gpt' || !GB || T < FAST || PACE === 60 || T - lastKey < .7 || T - TAP.t < .6 || T - MB.l < .3 || T - MB.r < .3 || T - PKEY < .5 || T < GHAP + 1 || huff() || hum() || nfOn() || pet > 0
    || RIP.length || DROPS.length || BUB.length || CAPS.length || WIP > 0 || heavy() || SWP || BRK || smashing() || PARTY.length || HELD || DIZ || koOn() || JOY.tier > 0 || JOY.ck > .02 || JOY.k > .02 || (DKV > 0 && DKV < 1) || Math.abs(EA.v) > .01 || (T > blinkAt - .07 && T < blinkAt + BD + .06) || keys.some(k => k.held || T - k.up < .25);
  // at most this many pictures a second (the user's choice, 30 / 45 / 60: 改成最多每秒30，45，60张，而不是固定)
  let MOST = 60, due = 0, soonest = 0, timer = 0;
  const NEXT = []; // the mind's turn comes before each picture (pet.next): one loop for both
  const gap = () => brisk() ? 1000 / MOST : Math.max(1000 / MOST, T < MID || T - lastMouse < .3 ? 33 : 50);
  // between two pictures far apart nothing runs at all: asking for every refresh of the screen kept the whole program busy without anything being drawn
  function plan() {
    if (!running) return;
    const wait = due - performance.now();
    if (wait > 20) timer = setTimeout(() => { timer = 0; loop(performance.now()); }, wait - 2);
    else raf = requestAnimationFrame(n => { raf = 0; loop(n); });
  }
  const loop = n => {
    if (n < due - 4) return plan();
    for (const f of NEXT.splice(0)) f();
    directStyle();
    const dt = cl((n - last) / 1000, 0, .06);
    last = n;
    if (!fixed) { step(dt); render(dt); moved(dt); DRAWN++; }
    const w = gap(), q = 1000 / MOST;
    soonest = Math.max(soonest + q, n + q * .4);
    due = w > q + 1 ? Math.max(soonest, n + w) : soonest;
    plan();
  };
  // something happened to her: not a moment later than the next refresh
  function wake() { if (due <= soonest) return; due = soonest; if (timer) { clearTimeout(timer); timer = 0; plan(); } }
  // which part of her a point (world) is on. The art itself says where she is: a small mask of her head and body, a few px generous
  let MASK = null;
  function inArt(X, Y) {
    if (!GB) return false;
    if (!MASK) { const c = document.createElement('canvas'); c.width = 72; c.height = 80; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(GB.body, 0, 0, 72, 80); g.drawImage(GB.head, 0, 0, 72, 80); MASK = g.getImageData(0, 0, 72, 80).data; }
    const i = Math.floor(X * 72 / 569), j = Math.floor(Y / 8);
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const u = i + a, v = j + b; if (u >= 0 && v >= 0 && u < 72 && v < 80 && MASK[(v * 72 + u) * 4 + 3] > 40) return true; }
    return false;
  }
  function partAt(X, Y) {
    if (W.char !== 'gpt' || !GM) return Y < 620 + drop() ? { part: 'head' } : { part: 'body' };
    const board = S.seat.x > .5 && !NODESK && DKV > .9 && !EDGE;
    if (board) {
      const c = Math.cos(ROT), s = Math.sin(ROT), dx = X - KC, dy = Y - KYd, lx = (c * dx + s * dy) / KDS, ly = (c * dy - s * dx) / KDS;
      if (ly > -78 && ly < KBB + 10 && Math.abs(lx) < KBW * kdPersp(ly) + 4) {
        // the key under the point, or the nearest one when it is between two
        let k = null, d = 1e9;
        for (const q of keys) { const qy = kLy(q), ps = kdPersp(qy), u = Math.max(0, Math.abs(lx - kDx(q) * ps) - q.w * ps / 2), v = Math.max(0, Math.abs(ly - qy) - q.h / 2), e = u * u + v * v; if (e < d) { d = e; k = q; } }
        return { part: 'key', key: k.c, k };
      }
      if (Math.hypot((X - MYX()) / 34, (Y - MYc) / 48) < 1) return { part: 'mouse' };
      if (Y > KYd) return null; // (her body ends behind the board)
    }
    const p = GM.inverse().transformPoint(new DOMPoint(X, Y));
    if (inArt(p.x, p.y)) return { part: p.y < 345 && p.x > 95 && p.x < 445 ? 'head' : 'body' };
    // an arm reaching out beside her
    for (const n of [0, 1]) { const b = hand[n].b; if (!b) continue; const [ax, ay] = GSH[n], vx = b.x - ax, vy = b.y - ay, t = cl(((p.x - ax) * vx + (p.y - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1); if (Math.hypot(p.x - ax - vx * t, p.y - ay - vy * t) < 26) return { part: 'body' }; }
    return null;
  }
  // her canvas is faded or shrunk from outside (src/vanish.ts, the cleaning): at once, not with the next picture
  if (opts.direct) new MutationObserver(directStyle).observe(cv, { attributes: true, attributeFilter: ['style'] });
  const MYX = () => MXc + MO.x;
  const api = {
    catalog: { WEAR, PAL, EYES, LOOKS, HAIR },
    start() { if (!running) { running = true; last = performance.now(); due = soonest = 0; plan(); } },
    stop() { running = false; cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0; if (W.char !== 'gpt') for (const f of NEXT.splice(0)) requestAnimationFrame(f); },
    /** calls `f` before the next picture; while she is stopped, when she starts again */
    next(f) { if (!running && W.char !== 'gpt') requestAnimationFrame(f); else NEXT.push(f); },
    /** at most 30 / 45 / 60 pictures a second; fewer by itself while little moves */
    setMost(n) { MOST = cl(+n || 60, 15, 120); wake(); },
    resize,
    /** pointer in window CSS px (may lie outside the window); turns the head towards it */
    lookAt(x, y, active = true, mouse = true) {
      [mx, my] = toward(x, y, 430);
      // active keeps her seated at the desk; mouse = her right hand goes to the mouse
      if (active) { lastAct = T; if (!auto && mouse) lastMouse = T; }
    },
    /** a key was pressed anywhere; ch is a key label such as 'A', ' ', '↵' or null */
    /** a key went down; a real label stays held until keyUp (anything else is a quick tap) */
    // dizzy (even back at her desk): she doesn't react to your keys, clicks or mouse moves until it wears off (user)
    isDizzy: () => DIZ,
    handsOff: () => handsOff(),
    key(ch, cmd = false) {
      if (DIZ) return; const real = ch && keys.some(q => q.c === ch);
      if (ch === '⌘' && !real) return; // (her small boards have no ⌘: nothing else instead)
      if (cmd && ch !== '⌘') { for (let i = BUB.length - 1; i >= 0; i--) if (BUB[i].c === '⌘') BUB.splice(i, 1); JCH = '⌘'; press(real ? ch : null, real ? 0 : .09, '⌘' + (keys.find(q => q.c === ch)?.lb || ch || '')); JCH = null; return; }
      JCH = ch; press(real ? ch : null, real ? 0 : .09); JCH = null; },
    /** ⌘C (and whether anything was copied) / ⌘V */
    copied(ok = true) { if (DIZ) return; lastAct = T; if (ok) { noteCopied(); if (NF.j.length) noBub('⌘C'); } else huh('C'); },
    pasted() { if (DIZ) return; lastAct = T; notePasted(); if (NF.f.length) noBub('⌘V'); },
    /** the other shortcuts: 'cut' (ok = whether anything was), 'undo', 'redo', 'save', 'all' */
    combo(name, ok = true) { if (DIZ) return; lastAct = T; if (name === 'cut' && !ok) huh('X'); else if (noteCombo(name)) for (const b of ['⌘X', '⌘Z', '⌘S', '⌘A']) noBub(b); },
    /** a key typed for the AI: the key under that letter (or any key) is tapped, its bubble shows ch in lilac */
    aiKey(ch) { if (DIZ) return; const c = String(ch || ''); press(c.toUpperCase(), .09, c || '·', true); },
    /** confetti from two party poppers and a few small fireworks over her head (the AI is done) */
    celebrate() { celebrate(); },
    /** a small, faint card in her top-left corner while the AI works: 'run' terminal, 'list' folder, 'page' file; null = gone */
    workCard(kind, title = '', text = '') { CARD.kind = kind || null; CARD.title = String(title); CARD.text = String(text); },
    /** the key came back up */
    keyUp(ch) { if (ch) release(ch); },
    /** a mouse button was clicked: her paw slides onto it and it lights up */
    click(btn = 'left') { if (handsOff() || T < MQUIET) return; if (btn === 'right') MB.r = T; else MB.l = T; lastMouse = lastAct = T; if (W.char === 'gpt') hand[MH].sq = 1; },
    /** returns true when the point (window CSS px) is on a visible pixel */
    hit(x, y) {
      const d = cv.width / vw(), px = new Uint8Array(4);
      const X = Math.round(x * d), Y = Math.round(cv.height - y * d);
      if (X < 0 || Y < 0 || X >= cv.width || Y >= cv.height) return false;
      if (DIRECT) return ALL.g.getImageData(X, cv.height - Y, 1, 1).data[3] > 24;
      gl.readPixels(X, Y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px[3] > 24;
    },
    /** is the point on her head (for petting)? */
    onHead(x, y) { const [X, Y] = toWorld(x, y); return X > 180 && X < 650 && Y > 60 + drop() && Y < 620 + drop(); },
    /** what of her is at this point (canvas CSS px): 'key' (a key of her keyboard, with its label), 'mouse', 'head', 'body' or null — a click does something else on each (user) */
    partAt(x, y) { return partAt(...toWorld(x, y)); },
    /** you clicked a key of her keyboard: she types exactly that one. Gives its label, or null when she can't type now */
    tapAt(x, y) { const p = partAt(...toWorld(x, y)); if (!p || p.part !== 'key' || handsOff() || mode === 'cover') return null; KCLK = T; KOV = true; lastMouse = MB.l = MB.r = -9; press(p.k, .12); return p.key; },
    pat() { GEXT = -9; pet = 1.8; S.bounce.v += 2; S.aho.v += 3; lastAct = T; GHAP = T + 1.4; },
    /** the panel lies dx, dy CSS px from where it opened */
    phoneAt(dx, dy) { PHONE.dx = +dx || 0; PHONE.dy = +dy || 0; },
    /** a thumb taps on the phone she holds */
    phoneTap() { if (phoneOut()) { PHONE.tap = PHONE.hx != null ? PHONE.w : PHONE.tap ^ 1; hand[PHONE.tap].pt = T; } },
    /** your mouse over the big phone, −1…1 each way (null = not over it): her finger is at the same spot of her small phone */
    /** which of HER hands holds the phone while the other works it: 'right' (on the left of the picture) or 'left' */
    phoneHold(side) { PHONE.want = side === 'left' ? 0 : 1; },
    phoneHand(x, y) { PHONE.hx = x == null ? null : cl(+x || 0, -1, 1); PHONE.hy = cl(+y || 0, -1, 1); },
    /** that click was the first half of a double click: no pat after all */
    unpat() { pet = 0; GHAP = -9; GEXT = -9; },
    /** touched on her body: shy — a strong blush, a little start, leaning away from the side you touched (x, canvas CSS px) */
    poke(x) { const s = x == null ? 1 : toWorld(x, 0)[0] < CX ? 1 : -1; S.bounce.v += 1.4; S.aho.v += 2; lastAct = T; pet = 0; GHAP = -9; GEX = 'shy'; GEXT = T + 2; GTL.v += s * .7; GSW.v += s * 110; },
    /** show one of G娘's expressions for a while (null = back to normal) */
    // 'happy' is the whole click reaction (^ ^, paws cheering, hearts), so a finished task looks like a click (user)
    expr(name, ms = name === 'huff' ? 3600 : name === 'hum' ? 6600 : 2600) { if (name === 'hum') { HMU = T; HMN = 0; GHAP = -9; } if (name === 'huff') { HUF = T; HGX = HGY = 0; GHAP = -9; S.aho.v += 3; S.bounce.v += 1.4; } GEX = name; GEXT = name ? T + ms / 1000 : -9; if (name === 'happy') GHAP = T + ms / 1000; },
    // 'shy' has no art patch: her normal eyes with a strong drawn blush (user)
    exprs: () => ['happy', 'shy', 'huff', 'hum', ...GXN],
    /** being dragged: spiral eyes, a wobbly mouth, little stars circling her head (and the caller hides the desk) */
    dizzy(on) { if (on && !DIZ) letGo(); DIZ = !!on; },
    /** lie against a screen edge ('left' | 'right'; null = back upright): the scene turns 90° so her head peeks in from that edge */
    setEdge(side) { EDGE = side === 'left' || side === 'right' ? side : null; if (!EDGE) ELS.t = 0; },
    /** at the edge, your cursor is over her: she leans out a little, as if answering */
    edgeArms(spread) { EAS = spread; },
    edgeLean(on) { ELS.t = on ? 55 : 0; },
    /** where the screen edge should cut the canvas in edge pose, CSS px from the canvas's left */
    /** the outermost point of her figure on that side (wing tip), CSS px from the canvas's left: [where it touches a screen edge, where it is clear of it again] */
    sideX(side) { return (side === 'right' ? [793, 840] : [65, 18]).map(a => ox + a * sc); },
    /** where the screen's edge is now, CSS px from the canvas's left: she clings to it there. Gives how far it is beyond what the picture can take (0 = fine) */
    edgeTo(side, x) { const e = (x - ox) / sc - EDGEX[side], lo = side === 'right' ? -190 : -235, hi = side === 'right' ? 262 : 190; EDT = cl(e, lo, hi); return (e - EDT) * sc; },
    edgeX(side) { return ox + EDGEX[side === 'right' ? 'right' : 'left'] * sc; },
    /** picked up (being dragged): a shy blush and her eyes on you */
    held(on) {
      if (on && !HELD) { letGo(); HT0 = T; SHYU = -9; }
      if (HELD && !on) { const rec = Math.min(3, (T - HT0) * .3); SHYU = T + rec; mouseCalm(T + Math.max(.7, Math.min(1.2, rec))); }
      HELD = !!on;
    },
    /** her head was dragged into the screen's edge ('left' | 'right' | 'top'): hard = very fast: a bump, the ghost leaves her, she comes to (3.1 s);
     *  else a knock, 三角眼 for 1.3 s. False when it can't be now */
    bump(side, hard = true) {
      if (EDGE || koOn() || W.char !== 'gpt') return false;
      letGo(); KO.t = T; KO.s = side; KO.hard = !!hard; S.bounce.v -= 3; S.aho.v += 7; GTL.v += side === 'left' ? 1.5 : side === 'right' ? -1.5 : .5;
      if (GM) { const p = GM.transformPoint(new DOMPoint(side === 'right' ? 400 : side === 'left' ? 130 : 268, side === 'top' ? 60 : 130)); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; GPART.push({ x: p.x, y: p.y, vx: Math.cos(a) * (90 + i % 3 * 40), vy: Math.sin(a) * 90 - 50, t: .2, s: true, k: 1.7 }); } }
      return true;
    },
    /** fainted from a hard one */
    bumped: () => koOn() && KO.hard,
    /** her head with the horns, CSS px in the canvas */
    headBox() { const f = (a, b, c) => b + (c + (a - (c === 415 ? 270 : 640)) * 1.3) * sc; return { l: f(112, ox, 415), r: f(432, ox, 415), t: f(14, oy, 1010), b: f(345, oy, 1010) }; },
    /** you are dragging her window (by any part of her): she leaves your mouse alone until .7 s after you let go */
    dragging(on) { if (on) { if (MQUIET < 1e8) mouseCalm(1e9); } else if (MQUIET > 1e8) mouseCalm(T + .7); },
    /** the window moved by dx CSS px while she is held: her body swings the other way and back (pendulum) */
    swing(dx) { if (HELD) SWG.v += cl(dx * .012, -.9, .9); },
    /** where you grabbed her (canvas CSS px): the swing hangs from there */
    grabAt(x, y) { const [X, Y] = toWorld(x, y); GRAB = [cl(X, 250, 580), cl(Y, 140, 640)]; },
    /** the window moved while you drag her (logical pt); after a pause the follower starts fresh there */
    dragMove(x, y) { if (T - DRG.t > .3) { DRG.px = DRG.tx = x; DRG.py = DRG.ty = y; DRG.vx = DRG.vy = 0; } DRG.tx = x; DRG.ty = y; DRG.t = T; },
    setMode(m) { if (m === 'cover' && mode !== m) letGo(); mode = m; },
    /** a key of a password was pressed (which one is never passed on) */
    coverKey() { PKEY = T; KB = Math.min(.5, KB + .25); },
    getMode: () => mode,
    setPose(p) { pose = p; lastAct = T; },
    getPose: () => pose,
    setAuto(v) { auto = !!v; },
    getWear: () => JSON.parse(JSON.stringify(W)),
    setWear,
    colOf,
    /** freeze a pose for screenshots / thumbnails */
    shot(o = {}) {
      W = readWear(o); desk = o.desk !== false; mode = o.mode || 'idle'; fixed = [o.yaw || 0, o.pitch || 0]; lastMouse = -9;
      for (let i = 0; i < 150; i++) { if (o.type && i >= 143 && i % 4 === 0) press(i === 144 ? 'E' : 'O'); if (o.mouse) lastMouse = T; step(1 / 60); drawArms(1 / 60); tailPh += .022; }
      render(0);
    },
    unfreeze() { fixed = null; },
    /** advance and draw by hand (tests / previews where requestAnimationFrame is paused) */
    tick(dt = 1 / 60) { for (const f of NEXT.splice(0)) f(); step(dt); render(dt); },
    /** how many pictures were drawn so far; 60 = always draw at full pace (tests), 0 = as needed */
    drawn(pace) { if (pace !== undefined) PACE = pace; return DRAWN; },
    /** hold her hands at world points [[lx, ly], [rx, ry]] (either may be null); null = back to normal */
    setHands(h, speed = 10) { HO = h; HS = speed; },
    /** hide the desk and keyboard while she stays seated (e.g. sitting on a statue's rock instead) */
    // the keyboard and mouse slide away / back over 0.3 s (DKV, user)
    setDesk(visible) { NODESK = !visible; },
    /** tap the keys at the right edge with the tail (instead of a paw) */
    setTailTaps(on) { TAILTAPS = !!on; },
    /** the faster you type the happier she gets: on / off; joyTier() = 0 as always, 1 happy, 2 overjoyed */
    setTypingJoy(on) { JOY.on = !!on; },
    joyTier: () => JOY.tier,
    /** who took the last key: 'left' / 'right' paw (of the picture) or 'tail' (for checking) */
    tookBy: () => BY,
    /** keys a second, mood and weariness as she feels them (for checking) */
    joyState: () => [JOY.v, JOY.j, JOY.f],
    /** 0 awake, 1 drowsy (nodding off), 2 asleep */
    sleepy(lv, quick) { if (lv === SLP.lv) return; const was = SLP.lv; SLP.lv = lv; SLP.t = T; if (lv === 1 && quick) SLP.t = T - 3; else if (lv === 1) { GEX = 'stretch'; GEXT = T + 1.9; } else if (GEX === 'stretch') GEXT = -9; if (!lv && was) { S.bounce.v += was > 1 ? 3 : 1.6; S.aho.v += was > 1 ? 5 : 3; blinkAt = T + .12; B2 = true; } },
    sleepyLevel: () => SLP.lv,
    /** the preview: show one level (and for 1 which smile) at once, for ms */
    joyDemo(tier, open, ms) { JOY.demo = { tier, until: T + ms / 1000 }; JOY.open = !!open; },
    joyEyes: () => (JOY.tier > 2 ? (joyShut() ? 'closed' : 'open') : JOY.tier === 1 && JOY.open ? 'open' : JOY.tier ? 'closed' : ''),
    /** where her two hands are right now (world coords), for props held in them */
    handPos: () => hand.map(h => [h.x, h.y]),
    /** the idle pose: 0 both arms short, 1 one short one long, null chosen whenever you start typing or using the mouse */
    idlePose(n) { IDP.fix = n === 0 || n === 1 ? n : null; },
    /** look in a direction: x, y in -1..1 (left/up negative). active keeps her seated; mouse moves her hand to the mouse */
    gaze(x, y, active = true, mouse = false) { mx = cl(x, -1, 1); my = cl(y, -1, 1); if (active) { lastAct = T; if (mouse && !auto) lastMouse = T; } },
    /** where a key sits on her desk keyboard, in canvas CSS px (unknown keys: the keyboard's middle) */
    keyAt(ch) {
      const k = keys.find(q => q.c === ch);
      const x = k ? k.x : KC, y = k ? k.y : 990;
      return [ox + x * sc, oy + y * sc];
    },
    /** desk angle: 0 keyboard straight, 1 angled (right end lower) with her turned toward it, 2 angled the other way; mouse always under her right hand */
    setDeskLayout(i) { const n = Math.max(0, Math.min(2, i | 0)); if (n !== lay) { lay = n; S.bounce.v += .5; lastAct = T; } },
    deskLayout: () => lay,
    /** keyboard model (G娘's desk): 'toy' | '40' | '60' | '65' | '87' | '108' */
    setKeyboard(id) { if (KBM[id] && id !== KBID) swapBoard(() => { const w0 = BX[2] - BX[0]; buildKb(id); KB = .8; if (BX[2] - BX[0] !== w0) resize(); }); },
    /** the world box the canvas shows: wider than BOX while a long keyboard is out (main.ts sizes the window by it) */
    box: () => BX.slice(),
    keyboard: () => KBID,
    setKbFacing(f) { const n = f === 'user' ? 'user' : 'her'; if (n !== KFACE) swapBoard(() => { const w0 = BX[2] - BX[0]; KFACE = n; buildKb(KBID); if (BX[2] - BX[0] !== w0) resize(); }); },
    kbFacing: () => KFACE,
    keyboards: () => Object.keys(KBM).map(id => ({ id, name: KBM[id].n, count: id === 'toy' ? 49 : KBM[id].rows.reduce((a, r) => a + r[1].split(' ').filter(t => t && !(t[0] === '_' && t.length > 1)).length, 0) })),
    /** your real cursor, in canvas CSS px: her desk mouse slides a little the same way */
    aimMouse(x, y) { if (handsOff() || T < MQUIET) return; const t = toward(x, y, 700); const mv = Math.hypot(x - MT[2], y - MT[3]); MACC = Math.max(0, MACC - (T - MAT) * 40) + Math.min(mv, 40); MAT = T; if (T - KCLK < 3) KOV = partAt(...toWorld(x, y))?.part === 'key'; if (!kbClicking() && mv > 1.5 && (T - lastMouse < .9 || T - lastKey > .9 || MACC > 14)) lastMouse = T; /* (a bump while typing isn't using it) */ /* in px: far away the direction hardly changes, and her paw kept leaving the mouse while you still moved yours (user: 鼠标放到最边上的时候) */ MT[0] = t[0]; MT[1] = t[1]; MT[2] = x; MT[3] = y; },
    /** overall look (prototype): line 'ink' | 'thin', post 'none' | 'paint' */
    setLook(o) { Object.assign(LOOK, o); headKey = null; },
    /** a line around her whole silhouette: width in CSS px (0 = none), colour as CSS hex */
    setOutline(w, color = '#3d3560') { OUTL.w = Math.max(0, +w || 0); const h = String(color).replace('#', ''); OUTL.c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).concat(1); },
    /** crown highlight: 'blobs' | 'crescent' | 'shards' | 'plain' (prototype) */
    setCrown(v) { CROWN = v; headKey = null; },
    /** anime cel-shaded hair (prototype switch) */
    setCel(on) { CEL = !!on; headKey = null; },
    /** hair detail: angel ring, clump shading, more strands, cool tips (prototype switch) */
    setHairDetail(on) { HAIR2 = !!on; headKey = null; },
    /** 2.5D light (prototype switch) */
    setShade(on) { SHADE = !!on; headKey = null; },
    /** eyes down on a key of her keyboard (the desk is right in front of her, so the screen-cursor mapping would barely move them) */
    keyGaze(ch) { if (handsOff()) return; const k = keys.find(q => q.c === ch), x = k ? k.x : KC; EYE = [cl((x - 415) / 240, -1, 1), 1]; },
    /** direction (−1…1) from her head to a point in canvas CSS px */
    toward: (x, y) => toward(x, y, 430),
    /** where her desk mouse is, in canvas CSS px */
    mouseAt: () => [ox + MXc * sc, oy + MYc * sc],
    /** move only the eyes toward a point in canvas CSS px (the head keeps its own gaze); null = eyes follow the head again */
    eyesAt(x, y) {
      if (x == null) { EYE = null; return; }
      EYE = toward(x, y, 503);
    },
    /** push springs for a lively pop that settles by itself: yaw, pit, roll, bounce, aho, earL, earR, tail, sway, lift */
    kick(o) { for (const k in o) if (S[k]) S[k].v += o[k]; },
    /** 'quick' | 'slow' (a cat's slow blink) | 'double' */
    /** she ducks by dip and has her paws at hands ([[x, y], [x, y]], world; null = free); null = over. Set every frame */
    haul(o) { HAUL = o || null; },
    /** the help panel is open: she holds a flip phone in both paws in front of her chest; false = folded, put away */
    /** a file is held over her at canvas CSS px (null: it left again); `show`: draw a sheet there (a preview without a real one) */
    offer(x, y, show = false, n = 1) { if (x == null) { OFR = null; return; } const [wx, wy] = toWorld(x, y); if (!OFR) { S.bounce.v += 1; S.aho.v += 3; S.earL.v += 1.2; S.earR.v += 1.2; CAT = null; OFK = .1; } OFR = { x: wx, y: wy, show, n }; lastAct = T; },
    /** it was let go: it drops into her paws; ms until she has it (0: she can't take it just now) */
    take(n = 1) { const o = OFR; OFR = null; if (!o) return 0; CAT = { t: T, x: o.x, y: o.y, n }; if (!offering()) { CAT = null; return 0; } lastAct = T; return CATCH * 1000; },
    /** whatever was played on her ends at once, and nothing of it is left (the 表情 page, before the next one) */
    calm() {
      letGo(); for (const k of keys) { k.up = -9; k.auto = 0; } lastKey = prevKey = -9; KB = BOB = 0; HELD = DIZ = false; SHYU = GEXT = GHAP = OSM = WIP = HVT = MQUIET = -9; pet = 0;
      NF.j.length = NF.f.length = NF.x.length = 0; NF.w = NF.a = null;
      SMA = -9; SMN = SMT.length; BRK = null; OFR = CAT = null; KO.t = -9; KO.gh = 0;
      for (const l of [CAPS, POOF, DROPS, RIP, BUB, PARTY, GPART]) l.length = 0;
      joyReset(); JOY.k = JOY.gh = JOY.ck = JOY.sl = JOY.a = 0;
      Object.assign(PHONE, { pad: false, on: false, up: 0, open: 0, u: 0, free: 0, back: false, hx: null }); hand[0].g = hand[1].g = null;
      if (mode === 'cover') mode = 'idle'; S.cover.x = S.cover.v = 0; energy = 0; lastAct = T;
      if (SLP.lv) { SLP.lv = 0; SLP.t = T; } SLP.bub = 0;
    },
    /** she smashes her keyboard with both paws; ms it takes (0: she can't just now) */
    smash() { if (W.char !== 'gpt' || handsOff() || phoneOut() || !desk || mode === 'cover') return 0; SMA = lastAct = T; SMN = 0; BRK = null; GEXT = GHAP = -9; return SML * 1000; },
    /** 清理截图: she looks down at her keyboard, her tail comes round and slaps the delete key; ms until it hits (0: she can't just now) */
    wipe() { if (W.char !== 'gpt' || handsOff() || phoneOut() || !desk || mode === 'cover') return 0; WIP = T; lastKey = lastAct = T; EYE = [cl((wipeKey().x - 415) / 240, -1, 1), 1]; return (WIPE_AT + .065) * 1000; },
    /** 镜头签: a tablet and a pen instead of the phone; phoneHand moves the pen's tip over its screen */
    pad(on) { if (on) { Object.assign(PHONE, { pad: true, on: true, t: T, up: 0, open: 0, u: 0, free: 0, back: false, hx: null, dx: 0, dy: 0, fx: 0, fy: 0 }); hand[0].g = hand[1].g = null; S.aho.v += 2; S.bounce.v += .8; } else if (PHONE.pad) { PHONE.hx = null; PHONE.on = false; } },
    phone(on) { if (PHONE.pad) { if (!on) return; Object.assign(PHONE, { pad: false, on: false, up: 0, open: 0, u: 0, free: 0, back: false }); hand[0].g = hand[1].g = null; } if (!on) PHONE.hx = null; if (on) { if (!PHONE.on) { PHONE.t = T; PHONE.dx = PHONE.dy = 0; S.aho.v += 2; S.bounce.v += .8; } PHONE.on = true; } else PHONE.on = false; },
    /** show the art's own eyes now (for ms), or go back to the painted moving ones */
    origEyes(on = true, ms = 6000) { GORIG = !!on; GORIGU = T + ms / 1000; },
    blink(kind = 'quick') { blinkAt = T; BD = kind === 'slow' ? .55 : .15; B2 = kind === 'double'; },
    /** an expression on top of the mode (see Face in xiaohei.d.ts); null = back to plain */
    setFace(f) { FX = f; },
    /** world → canvas CSS px: x * sc + ox, y * sc + oy */
    view: () => ({ sc, ox, oy, drop: drop() }),
  };
  // whatever is done to her shows at once
  for (const n of ['key', 'keyUp', 'aiKey', 'celebrate', 'click', 'tapAt', 'pat', 'poke', 'expr', 'dizzy', 'setEdge', 'held', 'bump', 'dragMove', 'dragging', 'setMode', 'coverKey', 'phone', 'pad', 'wipe', 'smash', 'calm', 'copied', 'pasted', 'combo', 'offer', 'take', 'phoneTap', 'phoneAt', 'haul', 'setDesk', 'setKeyboard', 'setKbFacing', 'setOutline', 'sleepy', 'joyDemo', 'kick', 'blink', 'edgeLean', 'edgeTo', 'resize']) {
    const f = api[n];
    if (f) api[n] = (...a) => { const r = f(...a); wake(); return r; };
  }
  return api;
}
