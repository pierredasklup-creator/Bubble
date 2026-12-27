/** The sea and the bubbles, drawn on the graphics card. */
export interface Orb { x: number; y: number; rx: number; ry: number; hue: number; alpha: number; fill: number; seed: number; glow: number }
const QUAD = `#version 300 es
in vec2 q; out vec2 v; void main(){ v=q; gl_Position=vec4(q,0.,1.); }`
const SEA = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform vec2 res; uniform float t, drift, heat, head;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
void main(){
  vec2 uv=v*.5+.5; float asp=res.x/res.y; vec2 p=vec2(uv.x*asp,uv.y);
  vec3 c=mix(vec3(.030,.012,.085),vec3(.085,.030,.21),smoothstep(-.1,1.1,uv.y));
  // big slow clouds of colour
  float a=fbm(p*1.3+vec2(t*.018,-t*.012)+drift*.05), b=fbm(p*1.7-vec2(t*.022,t*.01)+4.+drift*.08);
  c+=vec3(.36,.10,.78)*pow(smoothstep(.38,.86,a),1.5)*.60;
  c+=vec3(.03,.46,.38)*pow(smoothstep(.46,.9,b),1.5)*(.55-uv.y*.35);
  c+=vec3(.62,.10,.42)*pow(smoothstep(.5,.92,fbm(p*1.1+9.-t*.014)),2.)*.35*uv.x;
  // light falling in from above
  float ang=(uv.x-.62)*asp/(1.55-uv.y); float ray=n(vec2(ang*7.+t*.05,t*.07))*n(vec2(ang*15.-t*.04,3.));
  c+=vec3(.55,.42,1.)*ray*pow(uv.y,1.6)*.42;
  // ripples of light, kept soft
  vec2 w=p*3.2+drift*.2; w+=.55*vec2(sin(w.y*1.7+t*.32),cos(w.x*1.5-t*.27)); float k=1.-abs(2.*n(w)-1.); k*=1.-abs(2.*n(w*1.7+vec2(t*.08,3.))-1.);
  c+=vec3(.40,.28,.95)*pow(k,3.)*.16*(.35+uv.y);
  // plankton
  for(int i=0;i<3;i++){ float z=float(i)+1.; vec2 g=p*(9.+z*6.)+vec2(t*(.25+.12*z),-t*.10+drift*z*.4); vec2 id=floor(g); vec2 f=fract(g)-.5; float r=h(id+z*17.);
    float d=length(f-(vec2(h(id+3.),h(id+5.))-.5)*.7); c+=mix(vec3(.6,.5,1.),vec3(.3,1.,.75),step(.72,r))*smoothstep(.06,.0,d)*step(.80,r)*(.35+.35*sin(t*1.4+r*40.))*.8; }
  c+=vec3(.10,.9,.55)*heat*.07*smoothstep(.9,.0,length(vec2((uv.x-head)*asp,uv.y-.5)));
  c*=1.-.42*pow(length((uv-.5)*vec2(1.05,1.15)),2.2);
  c+=(h(gl_FragCoord.xy+t)-.5)*.012; o=vec4(c,1.); }`
const ORBV = `#version 300 es
in vec2 q; in vec4 a; in vec4 b; in float g; uniform vec2 res; out vec2 v; out vec4 k; out float gl; out float px;
void main(){ v=q*1.45; k=b; gl=g; px=a.z; vec2 p=a.xy+v*a.zw; gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,0.,1.); }`
const ORBF = `#version 300 es
precision highp float; in vec2 v; in vec4 k; in float gl; in float px; out vec4 o; uniform float t;
vec3 hsv(float h,float s,float b){ vec3 p=abs(fract(h+vec3(0.,2./3.,1./3.))*6.-3.); return b*mix(vec3(1.),clamp(p-1.,0.,1.),s); }
void main(){
  float sd=k.w*40.; vec2 u=v; float an=atan(u.y,u.x);
  float wob=1.+.012*sin(an*3.+t*2.+sd)+.010*sin(an*2.-t*1.5+sd*2.); float r=length(u)/wob; float aa=1.6/px;
  vec3 tint=hsv(k.x,.62,1.), col=vec3(0.); float al=0.;
  // glow outside
  float out_=max(r-1.,0.); float halo=exp(-out_*8.)*(gl*.75)*smoothstep(.45,.2,out_); col+=tint*halo*step(1.-aa,r); al+=halo*.25*step(1.-aa,r);
  float in_=smoothstep(1.+aa,1.-aa,r);
  if(in_>0.){
    float z=sqrt(max(0.,1.-r*r)); vec3 n=vec3(u.x,-u.y,z); float fr=pow(1.-z,2.4);
    // soap film: colour shifts with angle and swirls slowly
    float film=n.y*.55+n.x*.25+z*1.1+.18*sin(u.x*4.+t*.7+sd)+.14*sin(u.y*5.-t*.6+sd);
    vec3 ir=.55+.45*cos(6.283*(film*vec3(1.,1.08,1.2)+vec3(.0,.33,.62)+k.x));
    vec3 body=tint*(.055+.09*(1.-z))+ir*fr*.62+tint*fr*.65;
    float ba=.13+fr*.62;
    // liquid inside: your bet
    if(k.z>.001){ float lvl=1.05-2.1*k.z+.07*sin(u.x*4.5+t*3.2+sd)+.035*sin(u.x*9.-t*4.1);
      float f=smoothstep(-.03,.03,u.y-lvl); vec3 lq=mix(vec3(.10,.93,.60),vec3(.32,.16,.98),smoothstep(-.75,.95,u.y+.12*sin(u.x*3.+t)));
      lq=lq*(.62+.55*z)+vec3(.5,1.,.8)*smoothstep(.10,.0,abs(u.y-lvl))*.55; body=mix(body,lq+ir*fr*.4,f*.93); ba=mix(ba,.96,f); }
    // rim
    float rim=smoothstep(.80,.985,r)*smoothstep(1.02,.97,r); body+=(ir*.55+tint*.55)*rim*.85; ba+=rim*.45;
    // window light, its reflection and a spark
    vec2 s=u-vec2(-.36,-.47); s=mat2(.80,-.6,.6,.80)*s; float sp=smoothstep(.30,.06,length(s*vec2(1.,2.1))); body+=sp*.95; ba+=sp*.8;
    float s2=smoothstep(.085,.02,length(u-vec2(-.60,-.13))); body+=s2*.8; ba+=s2*.7;
    float arc=smoothstep(.10,.0,abs(r-.83))*smoothstep(.35,1.,dot(normalize(u),normalize(vec2(.55,.8)))); body+=mix(tint,vec3(1.),.45)*arc*.50; ba+=arc*.35;
    col=mix(col,body,in_); al=mix(al,clamp(ba,0.,1.),in_);
  }
  o=vec4(col*k.y,al*k.y*.92); }`
export class Sea {
  gl: WebGL2RenderingContext; private sea; private orb; private va: WebGLVertexArrayObject; private vb: WebGLVertexArrayObject; private buf: WebGLBuffer; private data = new Float32Array(9 * 512)
  lost = false
  cv: HTMLCanvasElement
  constructor(cv: HTMLCanvasElement) {
    this.cv = cv
    const g = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!g) throw new Error('no webgl2')
    this.gl = g; this.sea = prog(g, QUAD, SEA); this.orb = prog(g, ORBV, ORBF)
    const quad = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, quad); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW)
    this.buf = g.createBuffer()!
    const mk = (p: WebGLProgram) => { const v = g.createVertexArray()!; g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, quad); const l = g.getAttribLocation(p, 'q'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0); return v }
    this.va = mk(this.sea); this.vb = mk(this.orb)
    g.bindBuffer(g.ARRAY_BUFFER, this.buf); g.bufferData(g.ARRAY_BUFFER, this.data.byteLength, g.DYNAMIC_DRAW)
    let off = 0; for (const [n, s] of [['a', 4], ['b', 4], ['g', 1]] as const) { const l = g.getAttribLocation(this.orb, n); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, s, g.FLOAT, false, 36, off); g.vertexAttribDivisor(l, 1); off += s * 4 }
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true })
  }
  draw(w: number, h: number, dpr: number, t: number, drift: number, heat: number, head: number, orbs: Orb[]) {
    const g = this.gl, W = Math.round(w * dpr), H = Math.round(h * dpr); if (this.lost) return
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H }
    g.viewport(0, 0, W, H); g.disable(g.BLEND); g.useProgram(this.sea); g.bindVertexArray(this.va)
    const u = (p: WebGLProgram, n: string) => g.getUniformLocation(p, n)
    g.uniform2f(u(this.sea, 'res'), W, H); g.uniform1f(u(this.sea, 't'), t % 3600); g.uniform1f(u(this.sea, 'drift'), drift); g.uniform1f(u(this.sea, 'heat'), heat); g.uniform1f(u(this.sea, 'head'), head)
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4)
    const n = Math.min(512, orbs.length); for (let i = 0; i < n; i++) { const o = orbs[i]; this.data.set([o.x, o.y, o.rx, o.ry, o.hue, o.alpha, o.fill, o.seed, o.glow], i * 9) }
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.useProgram(this.orb); g.bindVertexArray(this.vb); g.bindBuffer(g.ARRAY_BUFFER, this.buf); g.bufferSubData(g.ARRAY_BUFFER, 0, this.data, 0, n * 9)
    g.uniform2f(u(this.orb, 'res'), w, h); g.uniform1f(u(this.orb, 't'), t % 3600); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n)
  }
}
function prog(g: WebGL2RenderingContext, v: string, f: string) {
  const p = g.createProgram()!
  for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]] as const) { const x = g.createShader(t)!; g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x) || 'shader'); g.attachShader(p, x) }
  g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) || 'link'); return p
}
