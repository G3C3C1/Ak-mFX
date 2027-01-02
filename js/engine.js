// Akım FX - WebGL2 çizim motoru.
// Birim sistemi: ekran yüksekliği = 1, genişlik = en/boy oranı, y aşağı doğru.
'use strict';

const Q = { GLOW: 0, SPARK: 1, ORB: 2, SWIRL: 3, RING: 4, SEAL: 5, BOLT: 6, BEAM: 7, FLAME: 8, SHARD: 9, HEART: 10, CAPSULE: 11, HOLE: 12, FLARE: 13 };
const FLOATS = 12, MAX_QUADS = 3000;

const NOISE = `
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*43.7);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.1+7.)*.3+noise(p*4.3+3.)*.15;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}`;

const BG_VS = `#version 300 es
in vec2 a;out vec2 v;void main(){v=a*.5+.5;v.y=1.-v.y;gl_Position=vec4(a,0,1);}`;

// Arka plan: kamera + mercek bükülmesi + büyülerin yüze vuran ışığı
const BG_FS = `#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform sampler2D tex;uniform float hasTex,mirror,aspect,texAspect,dim,flash,frost,time,chroma;
uniform vec2 shake;uniform vec3 flashCol,bgA,bgB;
uniform vec4 wells[4];uniform vec4 lights[6];uniform vec3 lightCol[6];
${NOISE}
vec3 cam(vec2 p){
  vec2 u=vec2(p.x/aspect,p.y)-.5;
  if(texAspect>aspect)u.x*=aspect/texAspect;else u.y*=texAspect/aspect;
  if(mirror>.5)u.x=-u.x;
  return texture(tex,clamp(u+.5,.001,.999)).rgb;}
void main(){
  vec2 p=vec2(v.x*aspect,v.y)+shake;
  for(int i=0;i<4;i++){vec4 w=wells[i];if(w.z<=0.)continue;
    vec2 d=p-w.xy;float r=length(d)/w.z;float k=exp(-r*r*1.6);
    p=w.xy+rot(w.w*k*1.5)*d*(1.+w.w*k);}
  vec3 c;
  if(hasTex>.5){
    vec2 e=(vec2(v.x,v.y)-.5)*chroma;
    c=chroma>.0005?vec3(cam(p+e).r,cam(p).g,cam(p-e).b):cam(p);
  }else{
    float s=length((p-vec2(aspect*.5,.42))*vec2(1.1,1.));
    c=mix(bgA,bgB,smoothstep(.05,.8,s))*(.85+.3*fbm(p*3.));
  }
  vec3 base=c,L=vec3(0);c*=1.-dim*(hasTex>.5?1.15:1.);
  for(int i=0;i<6;i++){vec4 l=lights[i];if(l.w<=0.)continue;
    float d=length(p-l.xy)/l.z;L+=lightCol[i]*l.w/(1.+d*d*(hasTex>.5?9.:5.));}
  // Işığı doyur: aydınlık odada görüntü bembeyaz olmasın
  if(hasTex>.5){L/=1.+max(L.r,max(L.g,L.b))*1.1;c+=base*L*.62+L*.05;}else c+=(base*1.5+.03)*L;
  if(frost>.01){
    vec2 q=abs(v-.5)*2.;float edge=max(q.x,q.y)+length(q)*.25;
    vec2 k=p*rot(.5);float n=fbm(p*7.)*.5;
    for(int i=0;i<3;i++){k=rot(1.0471976)*k;float z=abs(fract(k.x*(7.+float(i)*4.)+noise(k*5.)*1.3)-.5)*2.;n+=pow(z,14.)*.45*noise(k*vec2(30.,9.));}
    n+=.22*hash(floor(p*420.));
    float f=smoothstep(1.55-frost*.75,1.75-frost*.35,edge+n*.55);
    c=mix(c,vec3(.78,.93,1.)*(.55+n*.6),f*.85);}
  float vg=length((v-.5)*vec2(.9,1.));c*=1.-dim*.9*smoothstep(.3,.8,vg);
  c=mix(c,flashCol,clamp(flash,0.,1.));
  o=vec4(c,1);}`;

const Q_VS = `#version 300 es
in vec2 a;in vec4 i0,i1,i2;uniform float aspect;uniform vec2 shake;
out vec2 v;flat out float type,seed,prm;out vec4 col;
void main(){
  v=a;type=i1.y;seed=i1.w;prm=i1.z;col=i2;
  vec2 q=a*i0.zw;float c=cos(i1.x),s=sin(i1.x);
  vec2 p=i0.xy-shake+vec2(q.x*c-q.y*s,q.x*s+q.y*c);
  gl_Position=vec4(p.x/aspect*2.-1.,1.-p.y*2.,0,1);}`;

// Çıkış önceden çarpılmış alfa: alfa=0 ise tamamen ışık ekler, alfa=1 ise arkayı örter.
const Q_FS = `#version 300 es
precision highp float;in vec2 v;flat in float type,seed,prm;in vec4 col;out vec4 o;uniform float time;
${NOISE}
float line(float d,float w){return exp(-d*d/(w*w));}
float tri(vec2 p,float r){const float k=1.7320508;p.x=abs(p.x)-r;p.y=p.y+r/k;
  if(p.x+k*p.y>0.)p=vec2(p.x-k*p.y,-k*p.x-p.y)/2.;p.x-=clamp(p.x,-2.*r,0.);return -length(p)*sign(p.y);}
void main(){
  int t=int(type+.5);float d=length(v),T=time+seed*17.;vec3 c=col.rgb;float A=col.a;vec3 rgb=vec3(0);float al=0.;
  float cut=1.-smoothstep(.8,1.,d);
  if(t==0){float g=max(0.,1.-d);rgb=c*g*g*g*1.4+vec3(1)*pow(g,9.)*prm;}
  else if(t==1){float g=exp(-v.y*v.y*9.)*max(0.,1.-abs(v.x));g*=g;rgb=mix(c,vec3(1),g*.7)*g*1.8;}
  else if(t==2){
    float r=d/.45,b=1.-smoothstep(.86,1.,r);
    vec2 q=rot(T*2.2+1.6/(r+.35))*v*6.;float n=fbm(q+T*.8);float n2=fbm(rot(-T*1.4)*v*11.-T);
    float core=exp(-r*r*(15.-prm*4.)),rim=smoothstep(.5,.97,r)*b;
    float glow=exp(-max(r-.95,0.)*3.4)*cut*(.75+.35*n2);
    rgb=c*(b*(.45+2.2*n*n)+rim*1.1+glow*.75)+mix(c,vec3(1),.8)*(core*1.3+b*pow(n2,5.)*2.2);
    al=b*.8;}
  else if(t==3){
    float r=d/.5,b=1.-smoothstep(.9,1.,r),an=atan(v.y,v.x),l=log(r+.12);
    float s1=pow(.5+.5*sin(an*3.+l*7.-T*16.),7.),s2=pow(.5+.5*sin(-an*4.+l*5.-T*11.),10.);
    float hoops=0.;for(int i=0;i<4;i++){float f=float(i);vec2 q=rot(T*(2.4+f*.9)+f*1.3)*v/.5;
      hoops+=line(length(vec2(q.x,q.y/(.22+.16*f)))-.88,.05)*(.5+.5*sin(atan(q.y,q.x)*2.+T*18.));}
    float core=exp(-r*r*9.);float rim=line(r-.93,.07);
    float glow=exp(-max(r-.95,0.)*3.6)*cut;
    rgb=c*(b*(.35+s1*1.3)+glow*.7+rim)+vec3(.85,.96,1.)*(b*(s2*.7+s1*s2)+core*1.7+hoops*.55*b+rim*.5);
    al=b*.5;}
  else if(t==4){
    float an=atan(v.y,v.x),w=mix(.015,.11,prm);float n=.65+.5*sin(an*5.+seed*9.)*sin(an*3.-seed*4.);
    float g=line(d-.84,w);rgb=c*g*n*1.5+vec3(1)*line(d-.84,w*.35)*n+c*smoothstep(.2,.84,d)*step(d,.84)*.18;}
  else if(t==5){
    float an=atan(v.y,v.x);float k=0.;
    k+=line(d-.95,.009)+line(d-.86,.006)+line(d-.64,.008)+line(d-.3,.008);
    float a1=an+T*.35;k+=step(.86,d)*step(d,.95)*pow(abs(cos(a1*24.)),30.)*.9;
    float a2=(an-T*.22)/6.2831853+.5;float ci=floor(a2*26.);vec2 cell=vec2(fract(a2*26.)*4.,(d-.68)/.14*5.);
    if(cell.y>0.&&cell.y<5.&&cell.x<3.)k+=step(.48,hash(floor(cell)+vec2(ci*7.,ci*3.)))*.75;
    vec2 q=rot(T*.5)*v;k+=line(tri(q,.545),.008)+line(tri(vec2(q.x,-q.y),.545),.008);
    for(int i=0;i<6;i++){float f=float(i)*1.0471976+T*.5;vec2 pc=vec2(cos(f+.5236),sin(f+.5236))*.64;
      float e=length(v-pc);k+=line(e-.07,.007)+exp(-e*e*900.);}
    float sweep=smoothstep(0.,.12,prm*1.15-fract((an+1.5707963)/6.2831853));
    float halo=exp(-abs(d-.9)*9.)*.28+exp(-d*d*14.)*.35;
    rgb=(c*k*1.5+vec3(1.,.95,.8)*k*k*.45)*sweep+c*halo*prm*cut;}
  else if(t==6){
    float e=smoothstep(1.,.9,abs(v.x));float y=v.y;
    rgb=c*(exp(-abs(y)*6.)*.9)*smoothstep(1.,.6,abs(y))*e+vec3(1)*exp(-y*y*170.)*1.4*e;}
  else if(t==7){
    float x=v.x*prm,n=fbm(vec2(x*2.5-T*11.,v.y*2.+seed*9.)),w=.42+.2*n;float st=smoothstep(-1.,-.97,v.x);
    float y=abs(v.y);float core=1.-smoothstep(w*.45,w*.75,y);float body=1.-smoothstep(w*.8,w*1.5,y);
    rgb=(c*(body*(.7+n)+exp(-y*4.)*.6*smoothstep(1.,.7,y))+vec3(1)*core*1.1)*st;al=core*.5*st;}
  else if(t==8){
    float n=fbm(v*2.6+vec2(seed*40.,T*1.8));float f=max(0.,1.-d*(1.05+n*.75));f=pow(f,1.3);
    float h=f*(1.35-prm);vec3 ramp=mix(c*vec3(.9,.35,.25),c,smoothstep(.05,.35,h));ramp=mix(ramp,vec3(1.,.97,.85),smoothstep(.45,1.,h));
    rgb=ramp*f*1.5;al=f*.2;}
  else if(t==9){
    float s=abs(v.x)/(.42*(1.-max(0.,-v.y)*.35))+abs(v.y);float m=1.-smoothstep(.93,1.,s);
    float f=v.x>0.?.5:1.;f*=v.y>.2-.5*abs(v.x)?.75:1.1;float e=line(s-.93,.05)+line(v.x,.035)*.6;
    rgb=(c*f*.75+vec3(1)*e*.7)*m;al=m*.6;}
  else if(t==10){
    vec2 p=vec2(abs(v.x),-v.y+.42)*1.02;float e;
    if(p.y+p.x>1.)e=length(p-vec2(.25,.75))-.3535534;
    else e=sqrt(min(dot(p-vec2(0,1),p-vec2(0,1)),dot(p-.5*max(p.x+p.y,0.),p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y);
    float m=1.-smoothstep(-.02,.01,e);float gl=exp(-length((v-vec2(-.25,-.3))*vec2(1.,1.5))*5.);
    rgb=c*m*(.75+.5*smoothstep(0.,-.35,e))+vec3(1)*gl*m*.8+c*exp(-max(e,0.)*7.)*(1.-m)*.45*cut;al=m*.92;}
  else if(t==11){
    vec2 q=vec2(v.x*prm,v.y);float e=length(vec2(max(abs(q.x)-(prm-1.),0.),q.y));
    al=1.-smoothstep(.9,1.,e);rgb=c*al;}
  else if(t==12){
    float r=d/.36;float hole=1.-smoothstep(.93,1.,r);
    vec2 q=rot(.35)*v;float e=length(vec2(q.x,q.y*3.2));float n=fbm(vec2(e*9.-T*.6,atan(q.y*3.2,q.x)*1.5+T*3.));
    float disk=smoothstep(.36,.46,e)*(1.-smoothstep(.55,.98,e))*(.4+1.4*n);
    float front=q.y>0.?1.:(1.-hole);
    float ph=line(r-1.07,.07);float glow=exp(-max(r-1.,0.)*2.6)*cut*(1.-hole);
    rgb=(c*disk*1.5+vec3(1.,.9,.75)*disk*disk*.8)*front+(c*.9+vec3(.6))*ph+c*glow*.45;
    al=max(hole,glow*.55);}
  else{
    float g=exp(-abs(v.x)*3.5)*exp(-v.y*v.y*900.)+exp(-abs(v.y)*5.)*exp(-v.x*v.x*900.)*.7;
    rgb=c*(g*1.2+exp(-d*7.))*cut+vec3(1)*g*g*cut;}
  o=vec4(rgb*A,al*A);}`;

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 yok');
    this.bg = this.program(BG_VS, BG_FS);
    this.qp = this.program(Q_VS, Q_FS);
    const corner = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corner);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.vaoBg = gl.createVertexArray(); gl.bindVertexArray(this.vaoBg);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.vaoQ = gl.createVertexArray(); gl.bindVertexArray(this.vaoQ);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.inst = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferData(gl.ARRAY_BUFFER, MAX_QUADS * FLOATS * 4, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(i + 1, 1);
    }
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    ['a', 'i0', 'i1', 'i2'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  resize(w, h) { if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } }
  // source: {el, w, h, mirror} ya da null (kamerasız)
  draw(scene, source) {
    const gl = this.gl, { width: W, height: H } = this.canvas, aspect = W / H;
    gl.viewport(0, 0, W, H);
    gl.useProgram(this.bg.p); gl.bindVertexArray(this.vaoBg); gl.disable(gl.BLEND);
    const u = this.bg.u;
    if (source) {
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source.el); } catch { /* kare henüz hazır değil */ }
    }
    const sh = scene.shakeVec();
    gl.uniform1f(u.hasTex, source ? 1 : 0); gl.uniform1f(u.mirror, source && source.mirror ? 1 : 0);
    gl.uniform1f(u.aspect, aspect); gl.uniform1f(u.texAspect, source ? source.w / source.h : 1);
    gl.uniform1f(u.dim, Math.min(.72, scene.dim)); gl.uniform1f(u.flash, scene.flash); gl.uniform3fv(u.flashCol, scene.flashCol);
    gl.uniform1f(u.frost, scene.frost); gl.uniform1f(u.chroma, scene.shake * .9); gl.uniform1f(u.time, scene.time % 1000);
    gl.uniform2fv(u.shake, sh); gl.uniform3fv(u.bgA, scene.bgA); gl.uniform3fv(u.bgB, scene.bgB);
    const wells = new Float32Array(16); scene.wells.slice(0, 4).forEach((w, i) => wells.set(w, i * 4)); gl.uniform4fv(u.wells, wells);
    const lp = new Float32Array(24), lc = new Float32Array(18);
    scene.lights.slice(0, 6).forEach((l, i) => { lp.set([l.x, l.y, l.r, l.a], i * 4); lc.set(l.c, i * 3); });
    gl.uniform4fv(u.lights, lp); gl.uniform3fv(u.lightCol, lc);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    if (scene.n) {
      gl.useProgram(this.qp.p); gl.bindVertexArray(this.vaoQ);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(this.qp.u.aspect, aspect); gl.uniform1f(this.qp.u.time, scene.time % 1000); gl.uniform2fv(this.qp.u.shake, sh);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, scene.buf.subarray(0, scene.n * FLOATS));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, scene.n);
    }
  }
}

const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// Bir efektin yaşadığı sahne: parçacıklar, fırlatılan büyüler, ışıklar, sarsıntı
class Scene {
  constructor(effect, { sound = null, maxParticles = 700 } = {}) {
    this.sound = sound; this.maxP = maxParticles;
    this.buf = new Float32Array(MAX_QUADS * FLOATS);
    this.time = rnd(50); this.aspect = .56; this.n = 0;
    this.parts = []; this.shots = []; this.fading = [];
    this.wells = []; this.lights = []; this.dim = 0; this.wantDim = 0;
    this.flash = 0; this.flashCol = [1, 1, 1]; this.shake = 0; this.frost = 0; this.hum = null;
    this.bgA = [.2, .18, .2]; this.bgB = [.04, .035, .045];
    this.fx = effect.create();
  }
  q(type, x, y, w, h, rot, col, a = 1, p = 0, seed = 0) {
    if (this.n >= MAX_QUADS || a <= .003) return;
    this.buf.set([x, y, w, h, rot, type, p, seed, col[0], col[1], col[2], a], this.n++ * FLOATS);
  }
  light(x, y, r, c, a) { this.lights.push({ x, y, r, c, a }); }
  well(x, y, r, k) { this.wells.push([x, y, r, k]); }
  play(name, v) { if (this.sound) this.sound.play(name, v); }
  spawn(o) {
    if (this.parts.length >= this.maxP) this.parts.shift();
    this.parts.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 1, size: .01, type: Q.SPARK, col: [1, 1, 1], drag: 1, grav: 0, a: 1, grow: 0, rot: 0, spin: 0, stretch: .05, seed: rnd() }, o));
  }
  line(a, b, w, col, alpha = 1, type = Q.BOLT, p = 0) {
    const L = dist(a, b) / 2;
    this.q(type, (a.x + b.x) / 2, (a.y + b.y) / 2, type === Q.BOLT ? L * 1.12 : L, w, Math.atan2(b.y - a.y, b.x - a.x), col, alpha, p, .3);
  }
  bolt(a, b, w, col, alpha = 1, jag = .18, depth = 4) {
    let pts = [a, b];
    for (let i = 0; i < depth; i++) {
      const out = [pts[0]];
      for (let j = 1; j < pts.length; j++) {
        const p = pts[j - 1], q = pts[j], L = dist(p, q), k = rnd(-jag, jag);
        out.push({ x: (p.x + q.x) / 2 - (q.y - p.y) * k, y: (p.y + q.y) / 2 + (q.x - p.x) * k }, q);
        if (L < .012) break;
      }
      if (out[out.length - 1] !== b) out.push(b);
      pts = out;
    }
    for (let j = 1; j < pts.length; j++) this.line(pts[j - 1], pts[j], w, col, alpha);
    return pts;
  }
  // Merkeze doğru emilen ışık tanecikleri
  absorb(x, y, r, col, rate, dt) {
    for (let k = rate * dt + rnd(); k >= 1; k--) {
      const an = rnd(Math.PI * 2), d = r * rnd(.8, 1.6), sp = d * 2.4;
      this.spawn({ x: x + Math.cos(an) * d, y: y + Math.sin(an) * d, vx: -Math.cos(an) * sp - Math.sin(an) * sp * .7, vy: -Math.sin(an) * sp + Math.cos(an) * sp * .7, life: .38, size: r * .035, col, stretch: .06 });
    }
  }
  burst(x, y, n, speed, col, o = {}) {
    for (let i = 0; i < n; i++) {
      const an = rnd(Math.PI * 2), v = speed * (.15 + rnd() ** 1.6);
      this.spawn({ x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, life: rnd(.35, 1.1), size: rnd(.002, .006), col: rnd() < .3 ? [1, 1, 1] : col, drag: 2.4, grav: .35, ...(typeof o === 'function' ? o(an, v) : o) });
    }
  }
  explode(x, y, col, power = 1, kind = 'boom') {
    x = clamp(x, .02, this.aspect - .02); y = clamp(y, .04, .96);
    this.flash = Math.max(this.flash, .55 * Math.min(1, power)); this.flashCol = col.map(c => .55 + c * .45);
    this.shake = Math.max(this.shake, .028 * power);
    for (let i = 0; i < 3; i++) this.fading.push({ type: Q.RING, x, y, t: -i * .07, life: .6 + i * .12, from: .02, to: (.42 + i * .16) * power, col, p: .9 - i * .3, rot: rnd(6) });
    this.fading.push({ type: Q.GLOW, x, y, t: 0, life: .55, from: .3 * power, to: .55 * power, col, p: 1.5, rot: 0, light: 1 });
    this.fading.push({ type: Q.FLARE, x, y, t: 0, life: .4, from: .25 * power, to: .7 * power, col, p: 0, rot: 0 });
    this.fading.push({ well: -.55, x, y, t: 0, life: .45, from: .08, to: .5 * power });
    this.burst(x, y, 90 * power | 0, 1.5 * power, col);
    for (let i = 0; i < 22 * power; i++) {
      const an = rnd(6.28), v = rnd(.1, .6) * power;
      this.spawn({ type: Q.FLAME, x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, life: rnd(.4, .9), size: rnd(.03, .085) * power, col, drag: 3, grow: 1.2, a: .6 });
    }
    this.play(kind, power);
  }
  launch(o) { this.shots.push(Object.assign({ t: 0, life: .75, size: .07, type: Q.ORB, col: [1, 1, 1], power: 1, kind: 'boom', vx: 0, vy: 0, z: 0 }, o)); this.play('whoosh', o.power || 1); }
  shakeVec() { return [Math.sin(this.time * 71) * this.shake, Math.cos(this.time * 83) * this.shake]; }

  step(hands, dt, aspect) {
    this.time += dt; this.aspect = aspect; this.n = 0; this.wells.length = this.lights.length = 0; this.wantDim = 0; this.hum = null;
    this.fx.update(this, hands, dt);
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.size *= 1 + s.z * dt;
      const sp = Math.hypot(s.vx, s.vy), out = s.x < .03 || s.x > aspect - .03 || s.y < .05 || s.y > .95;
      for (let k = 0; k < 3; k++) this.spawn({ type: s.trail || Q.GLOW, x: s.x + rnd(-.3, .3) * s.size, y: s.y + rnd(-.3, .3) * s.size, vx: rnd(-.05, .05), vy: rnd(-.05, .05), life: rnd(.2, .45), size: s.size * rnd(.3, .7), col: s.col, a: .45 });
      this.q(Q.GLOW, s.x, s.y, s.size * 4, s.size * 4, 0, s.col, .6, .3);
      if (sp > .1) this.q(Q.SPARK, s.x - s.vx / sp * s.size * 1.6, s.y - s.vy / sp * s.size * 1.6, s.size * 3.4, s.size * .9, Math.atan2(s.vy, s.vx), s.col, .8);
      this.q(s.type, s.x, s.y, s.size * 2.2, s.size * 2.2, 0, s.col, 1, 1, .5);
      this.light(s.x, s.y, .5, s.col, 1.2); this.well(s.x, s.y, s.size * 2, .35); this.wantDim = Math.max(this.wantDim, .45);
      if (s.t > s.life || out) { this.shots.splice(i, 1); this.explode(s.x, s.y, s.col, s.power, s.kind); if (s.onEnd) s.onEnd(this, s); }
    }
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const f = this.fading[i]; f.t += dt; if (f.t < 0) continue;
      const k = f.t / f.life; if (k >= 1) { this.fading.splice(i, 1); continue; }
      const r = lerp(f.from, f.to, 1 - (1 - k) ** 3), a = (1 - k) ** 1.5;
      if (f.well) { this.well(f.x, f.y, r, f.well * a); continue; }
      this.q(f.type, f.x, f.y, r, r, f.rot, f.col, a * (f.a || 1), f.p, f.rot);
      if (f.light) this.light(f.x, f.y, .9, f.col, a * 2.4);
    }
    const P = this.parts; let w = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.t += dt; if (p.t >= p.life) continue;
      const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy = p.vy * dr + p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
      const k = p.t / p.life, a = p.a * (1 - k) * Math.min(1, k * 12 + .2), sz = p.size * (1 + p.grow * k);
      if (p.type === Q.SPARK) this.q(Q.SPARK, p.x, p.y, sz + Math.hypot(p.vx, p.vy) * p.stretch, sz * .8, Math.atan2(p.vy, p.vx), p.col, a * 1.3);
      else this.q(p.type, p.x, p.y, sz, sz * (p.ratio || 1), p.rot, p.col, a, p.type === Q.FLAME ? k : (p.p || 0), p.seed);
      P[w++] = p;
    }
    P.length = w;
    this.dim = lerp(this.dim, this.wantDim, 1 - Math.exp(-dt * 6));
    this.flash *= Math.exp(-dt * 9); this.shake *= Math.exp(-dt * 5); this.frost = Math.max(0, this.frost - dt * .1);
    if (this.sound) this.sound.hum(this.hum);
  }
}
