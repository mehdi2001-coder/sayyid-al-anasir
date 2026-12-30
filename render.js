// WebGL2 renderer. World units: y up, 0..1 = bottom..top of the screen; x is 0..aspect.
// Particles are splatted into a water field and a heat field, then composited over the video.
function makeRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const FMT = half ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];

  const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.1+7.)*.3+noise(p*4.3+3.)*.15;}
`;
  const QUAD = `#version 300 es
out vec2 uv;void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0,1);}`;

  const SPLAT_V = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec3 b; uniform float asp; out vec2 q; out float w; out float kind;
void main(){ q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;
 float s=length(b.xy); vec2 d=s>1e-4?b.xy/s:vec2(1,0); vec2 n=vec2(-d.y,d.x);
 vec2 p=a.xy+d*q.x*(a.z+s)+n*q.y*a.z; w=a.w; kind=b.z;
 gl_Position=vec4(p.x/asp*2.-1.,p.y*2.-1.,0,1);}`;
  const SPLAT_F = `#version 300 es
precision highp float; in vec2 q; in float w; in float kind; out vec4 o;
void main(){float d=max(0.,1.-dot(q,q)); d*=d*w; o=kind<.5?vec4(d,0,0,0):kind<1.5?vec4(0,d,0,0):kind<2.5?vec4(0,0,d,0):vec4(0,0,0,d);}`;

  // Heat advection: rises, swirls around the hands, cools down.
  const STEP_F = HEAD + `in vec2 uv; out vec4 o; uniform sampler2D prev; uniform float dt,t,asp; uniform vec4 balls[4]; uniform sampler2D wind;
vec2 blow(vec2 p){vec2 g=p*28.+vec2(1.5);ivec2 i=clamp(ivec2(floor(g)),ivec2(0),ivec2(98,32));vec2 f=clamp(g-vec2(i),0.,1.);
 return mix(mix(texelFetch(wind,i,0).rg,texelFetch(wind,i+ivec2(1,0),0).rg,f.x),mix(texelFetch(wind,i+ivec2(0,1),0).rg,texelFetch(wind,i+ivec2(1,1),0).rg,f.x),f.y);}
void main(){ vec2 p=vec2(uv.x*asp,uv.y); float e=.08;
 vec2 np=p*5.+vec2(0,-t*1.3);
 vec2 curl=vec2(fbm(np+vec2(0,e))-fbm(np-vec2(0,e)),-(fbm(np+vec2(e,0))-fbm(np-vec2(e,0))))/(2.*e);
 vec2 bl=blow(p); vec2 v=vec2(0,.34)+curl*.42+bl*.55;
 for(int i=0;i<4;i++){vec2 d=p-balls[i].xy;float R=max(balls[i].z,.001),g=exp(-dot(d,d)/(R*R))*balls[i].w; v=mix(v,vec2(-d.y,d.x)*7.+vec2(0,.12),g*.8);}
 vec2 s=(p-v*dt)/vec2(asp,1.); vec4 c=texture(prev,s);
 vec2 s2=(p-(vec2(0,.16)+curl*.3+bl*.5)*dt)/vec2(asp,1.); vec2 s3=(p-(vec2(0,-.05)+curl*.25+bl*.5)*dt)/vec2(asp,1.); float ai=texture(prev,s).b, du=texture(prev,s3).a; float st=texture(prev,s2).g;
 float h=c.r*exp(-dt*4.6)-dt*.10;
 o=vec4(clamp(h,0.,2.5),clamp(st*exp(-dt*1.5)-dt*.02,0.,1.5),clamp(ai*exp(-dt*5.5)-dt*.03,0.,1.5),clamp(du*exp(-dt*1.4)-dt*.02,0.,1.2));}`;

  const COMP_F = HEAD + `in vec2 uv; out vec4 o;
uniform sampler2D vid,water,heat,pool,fig; uniform float figOn; uniform vec4 cover; uniform vec2 px; uniform float t,asp,level,mirror,dim;
float surf(float x){float i=clamp(x,0.,1.)*255.; int a=int(i); return level+mix(texelFetch(pool,ivec2(a,0),0).r,texelFetch(pool,ivec2(min(a+1,255),0),0).r,fract(i));}
uniform sampler2D heatB,maskT; uniform float layers,lifeN; uniform vec4 life[2]; uniform vec3 lifeC[2];
float field(vec2 u,bool back){vec2 w=texture(water,u).rg;return back?w.g:w.r+smoothstep(.022,-.022,u.y-surf(u.x))*1.05*step(.001,level);}
float maskRaw(vec2 u){u=clamp(u,0.,1.);float g=figOn>.5?texture(fig,vec2(u.x,1.-u.y)).a:0.;if(mirror>.5)u.x=1.-u.x;u=(u-.5)*cover.xy+.5;return max(g,layers>1.5?texture(maskT,vec2(u.x,1.-u.y)).r:0.);}
vec3 cam(vec2 u){u=clamp(u,0.,1.);vec4 g=figOn>.5?texture(fig,vec2(u.x,1.-u.y)):vec4(0);if(mirror>.5)u.x=1.-u.x;u=(u-.5)*cover.xy+.5;return texture(vid,vec2(u.x,1.-u.y)).rgb*(1.-g.a)+g.rgb;}
vec3 waterOn(vec3 col,vec2 p,bool back,vec3 lamp){
 float f=field(uv,back); if(f<=.18) return col;
 vec2 e=px*2.; float fx=field(uv+vec2(e.x,0),back)-field(uv-vec2(e.x,0),back), fy=field(uv+vec2(0,e.y),back)-field(uv-vec2(0,e.y),back);
 vec2 g=vec2(fx/(2.*e.x*asp),fy/(2.*e.y))/max(f,.25);
 vec2 rp=p*17.; float k=.35;
 vec2 rip=vec2(noise(rp+vec2(t*1.4+k,t))-noise(rp+vec2(t*1.4-k,t)),noise(rp+vec2(t*1.4,t+k))-noise(rp+vec2(t*1.4,t-k)));
 vec2 nx=-g*.034+rip*.30; float l=length(nx); nx*=min(1.,.96/max(l,1e-4)); float nz=sqrt(1.-dot(nx,nx));
 vec3 n=vec3(nx,nz);
 float mask=smoothstep(.42,.52,f), rim=pow(1.-nz,2.2);
 vec2 off=-nx*(.030+.055*min(f,1.6));
 vec3 r=vec3(cam(uv+off*1.06).r,cam(uv+off).g,cam(uv+off*.94).b);
 float depth=back?.25:clamp((surf(uv.x)-uv.y)*5.,0.,1.);
 r=r*mix(vec3(.60,.93,1.02),vec3(.22,.62,.70),depth)*1.08+vec3(.01,.07,.10);
 float ca=pow(1.-abs(noise(p*13.+vec2(t*.6,-t*.4))-noise(p*13.+vec2(-t*.5,t*.5)+4.)),9.);
 r+=vec3(.35,.60,.62)*ca*.22;
 vec3 sky=mix(vec3(.05,.22,.26),vec3(.86,.97,1.),smoothstep(-.5,.9,n.y));
 r=mix(r,sky,rim*.62);
 vec3 L=normalize(vec3(-.45,.75,.55)); float sp=pow(max(dot(reflect(-L,n),vec3(0,0,1)),0.),48.);
 vec3 L2=normalize(vec3(.6,.3,.6)); float s2=pow(max(dot(reflect(-L2,n),vec3(0,0,1)),0.),20.);
 r+=vec3(1.)*sp*1.15+vec3(.6,.9,1.)*s2*.20; r+=lamp*(.35+rim*1.6);
 if(!back){ float sy=surf(uv.x); r+=smoothstep(.022,.0,abs(uv.y-sy))*step(.001,level)*.22*vec3(.7,.95,1.);
  float crest=smoothstep(.10,.30,sy-level)*smoothstep(.16,.0,sy-uv.y)*smoothstep(-.02,.0,sy-uv.y); r=mix(r,vec3(.93,.99,1.),crest*smoothstep(.35,.7,fbm(p*15.+vec2(t*1.5,-t*2.)))); } // foam on a big wave
 col*=1.-.30*smoothstep(.18,.42,f); return mix(col,r,mask);
}
vec3 heatOn(vec3 col,sampler2D H,vec2 p,vec3 lamp){
 float a0=textureLod(H,uv,1.).b; vec2 e1=px*3.; vec2 ag=vec2(textureLod(H,uv+vec2(e1.x,0),1.).b-textureLod(H,uv-vec2(e1.x,0),1.).b,textureLod(H,uv+vec2(0,e1.y),1.).b-textureLod(H,uv-vec2(0,e1.y),1.).b);
 vec4 hs=texture(H,uv);
 float tong=fbm(vec2(p.x*13.,p.y*8.-t*3.1)); float h=hs.r*(.38+1.25*tong), a=smoothstep(.13,.50,h);
 vec3 fc=mix(vec3(.72,.07,.0),vec3(1.,.36,.03),smoothstep(.18,.52,h)); fc=mix(fc,vec3(1.,.76,.22),smoothstep(.48,1.,h)); fc=mix(fc,vec3(1.,.97,.80),smoothstep(.95,1.7,h));
 col=mix(col,fc*1.08,a*.94); col+=vec3(1.,.33,.06)*smoothstep(.0,.6,hs.r)*.20;
 // wind: bright streaks with a soft shaded side so they read on light and dark rooms
 col*=1.-.22*smoothstep(.0,.35,textureLod(H,uv,3.).b); col=mix(col,vec3(.90,.98,.96),smoothstep(.04,.75,a0)*.62); col+=vec3(.8,1.,.96)*clamp(dot(ag,vec2(.5,-.8)),-.25,.5)*.6;
 // dust, then steam
 col=mix(col,vec3(.62,.49,.34)*(.75+lamp*2.),clamp(hs.a*(.4+1.1*fbm(p*9.+vec2(t*.3,0)))*1.1,0.,.8));
 return mix(col,vec3(.90,.95,.96),clamp(hs.g*(.45+fbm(p*7.+vec2(0,-t*.6))),0.,.78));
}
void main(){
 vec2 p=vec2(uv.x*asp,uv.y); float vg=1.-.42*dot(uv-.5,uv-.5)*2.; bool lay=layers>.5;
 float glow=0.,glB=0.; for(int i=0;i<16;i++){float a=float(i)*2.39996,q=sqrt((float(i)+.5)/16.)*.24,k=1.-q*2.6; vec2 u=uv+vec2(cos(a)/asp,sin(a))*q; glow+=textureLod(heat,u,4.5).r*k; if(lay) glB+=textureLod(heatB,u,3.5).r*k;} glow*=.16; glB*=.16;
 vec2 haze=(vec2(noise(p*22.+vec2(0,-t*3.)),noise(p*22.+vec2(9,-t*3.)))-.5)*.012*min(textureLod(heat,uv-vec2(0,.05),3.).r,1.);
 vec2 e1=px*3.; haze-=clamp(vec2(textureLod(heat,uv+vec2(e1.x,0),1.).b-textureLod(heat,uv-vec2(e1.x,0),1.).b,textureLod(heat,uv+vec2(0,e1.y),1.).b-textureLod(heat,uv-vec2(0,e1.y),1.).b),-1.,1.)*.045;
 vec3 lamp=vec3(1.,.42,.13)*glow, lampB=vec3(1.,.42,.13)*(glow+glB);
 vec3 src=cam(uv+haze)*dim*vg, col=src*(1.+lamp*2.4)+lamp*.10;
 if(lay){
  float raw=maskRaw(uv+haze), m=smoothstep(.35,.68,raw);
  vec3 back=src*(1.+lampB*2.4)+lampB*.10; back=waterOn(back,p,true,lampB); back=heatOn(back,heatB,p,lampB);
  vec2 o=vec2(.007/asp,.007); float lo=min(min(maskRaw(uv+vec2(o.x,0)),maskRaw(uv-vec2(o.x,0))),min(maskRaw(uv+vec2(0,o.y)),maskRaw(uv-vec2(0,o.y)))), rim=m*(1.-smoothstep(.25,.75,lo));
  vec3 who=col+rim*vec3(1.,.42,.13)*glB*1.6; // lit from behind
  if(lifeN>.5){ // the player's own body is the life bar: element colour drains from head to feet
   int k=lifeN>1.5&&abs(p.x-life[1].x)<abs(p.x-life[0].x)?1:0; vec4 L=life[k]; vec3 C=lifeC[k];
   float h=mix(L.y,L.z,L.w)+.006*sin(p.x*60.+t*5.), ab=smoothstep(h-.006,h+.006,p.y), near=smoothstep(.6,.4,abs(p.x-L.x)), g=dot(who,vec3(.3,.55,.15));
   who=mix(who,vec3(g)*vec3(.52,.50,.56),ab*.72*near);
   float beat=L.w<.3?.65+.35*sin(t*9.):1.; who+=C*near*((1.-ab)*(rim*1.0+.10)*beat+exp(-abs(p.y-h)*90.)*.75)*(1.-.4*g); }
  col=mix(back,who,m);
 }
 col=waterOn(col,p,false,lamp); col=heatOn(col,heat,p,lamp);
 col=col/(1.+max(max(col.r,max(col.g,col.b))-1.,0.)*.6);
 o=vec4(col+(hash(uv*917.+t)-.5)/255.,1);}`;

  // Stones: each quad ray-casts a small seeded convex solid, so facets, edges and tumbling are real 3D.
  const ROCK_V = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec3 b; uniform float asp; out vec2 q; out vec2 wp; flat out vec4 k;
void main(){ q=(vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.)*1.25; wp=a.xy+q*a.z; k=vec4(a.w,b.x,abs(b.y),b.y<0.?-b.z:b.z); gl_Position=vec4(wp.x/asp*2.-1.,wp.y*2.-1.,0,1);}`;
  const ROCK_F = HEAD + `in vec2 q; in vec2 wp; flat in vec4 k; out vec4 o; uniform sampler2D heat,fig,maskT; uniform vec4 cover; uniform float asp,level,layers,mirror,figOn;
float maskAt(vec2 u){float g=figOn>.5?texture(fig,vec2(u.x,1.-u.y)).a:0.;if(mirror>.5)u.x=1.-u.x;u=(u-.5)*cover.xy+.5;return smoothstep(.35,.68,max(g,layers>1.5?texture(maskT,vec2(u.x,1.-u.y)).r:0.));}
void main(){ float ca=cos(k.x),sa=sin(k.x),cb=cos(k.x*.37+k.z),sb=sin(k.x*.37+k.z);
 mat3 M=mat3(ca,sa,0,-sa,ca,0,0,0,1)*mat3(cb,0,-sb,0,1,0,sb,0,cb);
 float tn=-9.,tf=9.,t2=-9.; vec3 n=vec3(0,0,1);
 for(int i=0;i<16;i++){ float f=float(i)+.5,z=1.-f/8.,s=sqrt(1.-z*z),h=f*2.39996; vec3 d=vec3(cos(h)*s,sin(h)*s,z);
  d=normalize(d+.55*(vec3(hash(vec2(f,k.z)),hash(vec2(k.z,f+3.)),hash(vec2(f+7.,k.z+1.)))-.5)); d=M*d; float c=.78+.24*hash(vec2(f*1.7,k.z+5.));
  float w=c-dot(d.xy,q); if(d.z>0.){float zz=w/d.z; if(zz<tf){t2=tf;tf=zz;n=d;}else t2=min(t2<-8.?9.:t2,zz);} else if(d.z<0.) tn=max(tn,w/d.z); else if(w<0.) discard; }
 float cov=smoothstep(0.,.06,tf-tn); if(cov<=0.) discard;
 vec3 p=transpose(M)*vec3(q,tf); float g=fbm(p.xy*4.+p.z*3.+k.z), g2=noise(p.yz*11.+k.z);
 vec3 base=mix(vec3(.33,.26,.20),vec3(.66,.55,.42),g)*(.82+.3*g2);
 float li=max(dot(n,normalize(vec3(-.45,.75,.55))),0.), edge=1.-smoothstep(.0,.07,t2-tf);
 vec3 c=base*(.28+li*1.05)+edge*.10*li;
 float gl=textureLod(heat,vec2(wp.x/asp,wp.y),5.).r; c+=base*vec3(1.,.42,.13)*gl*1.6;
 float cr=pow(1.-abs(noise(p.xy*3.2+k.z)-noise(p.yz*3.2-k.z)),7.);
 c=mix(c,mix(vec3(1.,.20,.02),vec3(1.,.78,.25),clamp(cr*k.y*1.3,0.,1.)),clamp(k.y*(.25+cr*1.1+edge*.4),0.,1.));
 float dp=clamp((level-wp.y)*14.,0.,1.); c=mix(c,c*vec3(.35,.75,.85)+vec3(0.,.06,.09),dp);
 float al=cov*mod(abs(k.w)+1e-4,2.); if(abs(k.w)>=2.) al*=layers>.5?1.-maskAt(vec2(wp.x/asp,wp.y)):1.;
 if(k.w<0.){ // ice
  float fr=pow(1.-max(n.z,0.),2.),sp=pow(max(dot(reflect(-normalize(vec3(-.45,.75,.55)),n),vec3(0,0,1)),0.),30.),vein=pow(1.-abs(noise(p.xy*2.6+k.z)-noise(p.yz*2.6-k.z)),10.);
  c=mix(vec3(.30,.62,.74),vec3(.72,.92,.98),li*.8+fr*.4)+vein*.28+sp*.9+edge*.22+vec3(1.,.42,.13)*gl*.5; al*=.62+.3*fr+.25*vein+.2*edge; al=min(al,.96); }
 o=vec4(c*al,al);}`;

  function prog(v, f) {
    const p = gl.createProgram();
    for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    }
    gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a); }
    return { p, u };
  }
  const splat = prog(SPLAT_V, SPLAT_F), step = prog(QUAD, STEP_F), comp = prog(QUAD, COMP_F), rockP = prog(ROCK_V, ROCK_F);

  const MAX = 6000, S = 7, data = new Float32Array(MAX * S);
  const vao = gl.createVertexArray(), empty = gl.createVertexArray(), buf = gl.createBuffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, S * 4, 0); gl.vertexAttribDivisor(0, 1);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, S * 4, 16); gl.vertexAttribDivisor(1, 1);

  function tex(filter) {
    const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    return x;
  }
  const vid = tex(gl.LINEAR), figT = tex(gl.LINEAR), maskX = tex(gl.LINEAR), pool = tex(gl.NEAREST), wind = tex(gl.NEAREST);
  const rt = () => ({ t: tex(gl.LINEAR), f: gl.createFramebuffer() });
  const W = rt(); let H = rt(), H2 = rt(), B = rt(), B2 = rt(), bw, bh, maskOn = false, backIdle = 99, fw, fh, asp = 1;

  function resize() {
    gl.activeTexture(gl.TEXTURE0);
    const r = canvas.clientWidth / Math.max(1, canvas.clientHeight), dpr = Math.min(devicePixelRatio || 1, 2);
    const k = Math.min(dpr, Math.sqrt(1.1e6 / (canvas.clientWidth * canvas.clientHeight || 1)));
    canvas.width = Math.max(2, Math.round(canvas.clientWidth * k)); canvas.height = Math.max(2, Math.round(canvas.clientHeight * k));
    asp = r; fw = canvas.width >> 1; fh = canvas.height >> 1; bw = Math.max(1, fw >> 1); bh = Math.max(1, fh >> 1);
    for (const o of [W, H, H2, B, B2]) { const small = o === B || o === B2;
      gl.bindTexture(gl.TEXTURE_2D, o.t); gl.texImage2D(gl.TEXTURE_2D, 0, FMT[0], small ? bw : fw, small ? bh : fh, 0, FMT[1], FMT[2], null);
      if (o !== W) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }
  const bind = (unit, x, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(loc, unit); };
  // Uniforms that place the people: camera fit, cut-out mask, drawn figures.
  function shared(u, f) {
    const va = f.sw / f.sh; gl.uniform4f(u.cover, va > asp ? asp / va : 1, va > asp ? 1 : va / asp, 0, 0); gl.uniform1f(u.mirror, f.mirror ? 1 : 0);
    gl.uniform1f(u.figOn, f.fig ? 1 : 0); gl.uniform1f(u.layers, f.layers && maskOn ? 2 : f.layers && f.fig ? 1 : 0); bind(4, figT, u.fig); bind(5, maskX, u.maskT);
  }
  function stepHeat(cur, next, list, w, h, f, balls) {
    gl.viewport(0, 0, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, next.f); gl.useProgram(step.p); gl.bindVertexArray(empty);
    bind(0, cur.t, step.u.prev); gl.uniform1f(step.u.dt, f.dt); gl.uniform1f(step.u.t, f.t); gl.uniform1f(step.u.asp, asp); gl.uniform4fv(step.u.balls, balls);
    bind(1, wind, step.u.wind); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 100, 34, 0, gl.RGBA, gl.FLOAT, f.wind);
    gl.drawArrays(gl.TRIANGLES, 0, 3); drawSplats(list); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, next.t); gl.generateMipmap(gl.TEXTURE_2D);
  }
  const none = new Float32Array(16), lifeA = new Float32Array(8), lifeB = new Float32Array(6);
  function drawSplats(list, rocks) {
    const n = Math.min(list.length / S, MAX); if (!n) return; const pr = rocks ? rockP : splat;
    for (let i = 0; i < n * S; i++) data[i] = list[i];
    gl.useProgram(pr.p); gl.uniform1f(pr.u.asp, asp); if (rocks) { bind(0, H.t, pr.u.heat); gl.uniform1f(pr.u.level, rocks.level); shared(pr.u, rocks); } gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, n * S));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, rocks ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND);
  }

  // f: {src, sw, sh, fresh, mirror, dim, water[], heat[], balls Float32Array(8), pool Float32Array(256), level, dt, t}
  function draw(f) {
    gl.viewport(0, 0, fw, fh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, W.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); drawSplats(f.water);
    stepHeat(H, H2, f.heat, fw, fh, f, f.balls); [H, H2] = [H2, H];
    backIdle = f.heatB.length ? 0 : backIdle + 1; if (backIdle < 90) { stepHeat(B, B2, f.heatB, bw, bh, f, none); [B, B2] = [B2, B]; } // the layer behind people, at lower resolution
    if (f.mask) { maskOn = true; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, maskX); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, f.mask.w, f.mask.h, 0, gl.RED, gl.UNSIGNED_BYTE, f.mask.data); } else if (f.mask === false) maskOn = false;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(comp.p); gl.bindVertexArray(empty); const u = comp.u;
    bind(0, vid, u.vid); if (f.fresh) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, f.src);
    bind(1, W.t, u.water); bind(2, H.t, u.heat); bind(3, pool, u.pool);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 256, 1, 0, gl.RED, gl.FLOAT, f.pool);
    shared(u, f); bind(6, B.t, u.heatB); gl.uniform1f(u.lifeN, f.life.length); f.life.forEach((l, i) => { lifeA.set(l.slice(0, 4), i * 4); lifeB.set(l.slice(4), i * 3); }); gl.uniform4fv(u.life, lifeA); gl.uniform3fv(u.lifeC, lifeB);
    gl.activeTexture(gl.TEXTURE4); if (f.fig) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, f.fig); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); }
    gl.uniform2f(u.px, 1 / fw, 1 / fh); gl.uniform1f(u.t, f.t % 1000); gl.uniform1f(u.asp, asp);
    gl.uniform1f(u.level, f.level); gl.uniform1f(u.dim, f.dim);
    gl.drawArrays(gl.TRIANGLES, 0, 3); drawSplats(f.stone, f);
  }
  resize(); new ResizeObserver(resize).observe(canvas);
  return { draw, aspect: () => asp };
}
