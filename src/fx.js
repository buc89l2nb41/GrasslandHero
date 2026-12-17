// 이펙트: 알갱이, 검 궤적, 충격파, 꽃가루, 나비와 새, 소리
import * as THREE from 'three';
import { U, HAZE, SOFT, FIRE } from './shared.js';
import { rng, sin, cos, TAU, PI, height, floorY, waterY, pathD, paved, lerp, max } from './world.js';

// 이펙트의 규칙: 스스로 빛나는 매끈한 도형을 쓰지 않습니다. 모양은 붓으로 그은 듯 끝이 가늘고 해지며,
// 먼지와 방울도 세상과 같은 해를 받아 밝은 면과 그늘이 생깁니다. 빛나는 것은 불, 번개, 불똥뿐입니다
export class Particles {
  constructor(scene, n = 1400) {
    this.n = n; this.i = 0; this.list = Array.from({ length: n }, () => ({ life: 0 }));
    const g = new THREE.BufferGeometry(); this.a = {};
    for (const [k, s] of [['position', 3], ['aCol', 4], ['aSize', 3], ['aVel', 4]]) { this.a[k] = new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, this.a[k]); }
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { scale: { value: 600 }, uNoise: U.uNoise, uSun: U.uSun, uFire: U.uFire, uFireCol: U.uFireCol, uUnderZ: U.uUnderZ, uRes: U.uRes, uProj: U.uProj, uSoft: U.uSoft },
      vertexShader: `attribute vec4 aCol,aVel;attribute vec3 aSize;varying vec4 c;varying vec3 L;varying vec4 q;varying vec2 R;varying vec3 F;uniform float scale;uniform vec3 uSun,uFire,uFireCol;void main(){ { float fd=distance(position,uFire); F=uFireCol*.10/(.6+pow(fd,1.7)); float m=max(F.r,max(F.g,F.b)); F=F/(1.+m*.9); F.g+=F.r*.16; }
        c=aCol; float k=aSize.y; vec4 m=modelViewMatrix*vec4(position,1.); vec3 w=(viewMatrix*vec4(aVel.xyz,0.)).xyz; vec2 d=w.xy-m.xy*w.z/min(m.z,-.1); float l=length(d),S=1.,a=aSize.z*6.283;
        if(k>4.5)S=2.4+min(l*.75,6.); else if(k>2.15&&k<2.5)S=1.5+min(l*.45,2.6); else if(k>1.5&&k<2.5)S=1.+min(l*.10,1.1); // 빠를수록 길게
        bool go=(k>4.5||(k>1.5&&k<2.5))&&l>.05; R=go?d/l:vec2(cos(a+(k>3.5&&k<4.5?aVel.w*7.:0.)),sin(a+(k>3.5&&k<4.5?aVel.w*7.:0.)));
        q=vec4(k,S,aSize.z,aVel.w); L=normalize((viewMatrix*vec4(uSun,0.)).xyz); gl_PointSize=aSize.x*S*scale/max(.1,-m.z); gl_Position=projectionMatrix*m; if(aCol.a<=0.)gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec4 c;varying vec3 L;varying vec4 q;varying vec2 R;varying vec3 F;uniform sampler2D uNoise;${SOFT}${FIRE}
        float N(vec2 p){return texture2D(uNoise,p).g;}
        void main(){ vec2 p=gl_PointCoord*2.-1.; p.y=-p.y; float k=q.x,S=q.y,z=q.z,u=q.w,r=length(p),x=dot(p,R),y=dot(p,vec2(-R.y,R.x)),a=0.,add=0.; vec3 o=c.rgb;
          const vec3 LIT=vec3(1.22,1.10,.90),SHD=vec3(.50,.57,.70);
          if(k<.5){ // 작은 불씨: 또렷한 심과 옅은 빛
            float e=r+(N(p*.10+z*7.)-.5)*.5; a=smoothstep(.42,.18,e)+pow(max(0.,1.-r),2.5)*.30; o=mix(o*.8,o*1.15,smoothstep(.4,.05,e)); add=.65;
          }else if(k<1.5){ // 먼지와 연기: 해를 받는 뭉게뭉게한 덩어리. 사라질 때는 옅어지기보다 해집니다
            vec2 g=vec2(x,y)*.105+vec2(z*3.1,z*5.7+u*.02); float n=N(g)*.62+N(g*2.3+.4)*.38, f=1.-r+(n-.5)*1.5, e=mix(.16,.52,u); a=smoothstep(e,e+.30,f)*smoothstep(1.,.82,r);
            vec2 l2=vec2(dot(L.xy,R),dot(L.xy,vec2(-R.y,R.x))); float h=N(g+l2*.030)*.62+N(g*2.3+.4+l2*.06)*.38; float d=.5+.42*(dot(p,L.xy)+sqrt(max(0.,1.-r*r))*L.z*.5)+(n-h)*2.6;
            if(c.r>1.2){ vec2 h1=vec2(x,y)*.125+vec2(z*3.1,z*5.7+u*.05); float m1=N(h1),m2=texture2D(uNoise,h1*1.25+.3).b,wd=.050*(1.25-u),ln=max(web(m1,wd),web(m2,wd)); float ff=(1.-r)*1.15+(m1-.5)*1.7+ln*.55-u*1.25+.02; a=smoothstep(.10,.22,ff)*smoothstep(1.,.86,r); o=fireCol(clamp(ff*1.1+.25-u*.75,0.,1.1)); a*=.92; add=.15; } // 불에서 떨어져 나온 불꽃은 스스로 빛나고 속이 비칩니다
            else o=o*mix(SHD,LIT,clamp(d,0.,1.))+c.rgb*F*(.55+.9*n);
            a*=smoothstep(0.,.32,behind()); // 땅과 몸에 닿는 곳은 스며들듯 옅게
          }else if(k<2.5){ // 방울: 나는 쪽이 둥글고 뒤가 가는 물방울 모양, 해와 하늘이 비칩니다
            float w=sqrt(max(0.,1.-x*x))*mix(.45,1.,smoothstep(-1.,.5,x)),v=y*S/max(w,.01); a=1.-smoothstep(.78,1.,abs(v)); a*=step(abs(x),1.); vec3 n=vec3(R*x+vec2(-R.y,R.x)*v*.8,0.); n.z=sqrt(max(0.,1.-dot(n.xy,n.xy))); float d=dot(n,L)*.5+.5,sp=pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),24.); o=o*mix(SHD,LIT,d)+vec3(.95,.92,.85)*sp*.8+o*pow(1.-n.z,2.)*.35;
            if(k>2.15)a*=clamp(.26+.55*pow(1.-n.z,1.5)+sp,0.,1.); // 물은 속이 비치고 가장자리와 반사만 밝습니다
          }else if(k<3.5){ // 맞는 순간: 붓으로 튀긴 듯 길이가 제각각인 뾰족한 획
            vec2 e=p/max(r,.001); float n=N(e*.145+z*9.)*.6+N(e*.31+z*4.)*.4,t=mix(.10,.70,pow(r,.65))+u*.16; a=smoothstep(t,t+.07,n)*smoothstep(1.,.86,r); a=max(a,smoothstep(.20,.08,r+(N(p*.2+z)-.5)*.2)); o=mix(vec3(1.9,1.72,1.30),o*vec3(.62,.50,.36),smoothstep(.10,.62,r)); add=.25;
          }else if(k<4.5){ // 조각: 풀잎, 나무 부스러기, 흙
            float w=(1.-x*x)*.34*(.8+.4*N(vec2(x*.2+z,z))); a=1.-smoothstep(w-.09,w,abs(y)); float turn=.5+.5*sin(u*16.+z*30.); o=o*mix(SHD,LIT,y>0.?turn:1.-turn*.6)+c.rgb*F;
          }else{ // 불똥: 날아가는 쪽이 굵고 꼬리가 가는 획
            float t=(x+1.)*.5,w=pow(t,1.4)*(1.-smoothstep(.86,1.,x)); a=smoothstep(w,w*.25,abs(y)*S*.9)*smoothstep(.0,.25,t); o=mix(o*vec3(.8,.55,.45),o*1.1,t*t); add=.55;
          }
          a=clamp(a,0.,1.)*c.a; if(a<.004)discard; gl_FragColor=vec4(o*a,a*(1.-add)); }`,
    });
    this.o = new THREE.Points(g, this.mat); this.o.frustumCulled = false; this.o.renderOrder = 6; scene.add(this.o);
  }
  // kind 0 불씨, 1 먼지·연기, 2 방울, 3 맞는 순간의 획, 4 풀잎·흙·나무 조각, 5 불똥
  emit(x, y, z, o) {
    const p = this.list[this.i = (this.i + 1) % this.n]; Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0, g: 0, drag: 1, size: 0.1, grow: 0, kind: 0, a: 1, col: [1, 1, 1], wet: null }, o); p.life = p.max = o.life ?? 0.5; p.seed = Math.random();
    if ((p.kind === 2 && p.col[0] > 1.5) || (p.kind === 0 && p.vx * p.vx + p.vy * p.vy + p.vz * p.vz > 2 && max(...p.col) > 1.5)) { p.kind = 5; p.size *= 0.72; } // 빠르게 나는 밝은 것은 둥근 공이 아니라 불똥으로
  }
  burst(x, y, z, n, o) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, e = Math.random() * 1.3 - 0.25, s = (o.speed ?? 3) * (0.4 + Math.random() * 0.8); this.emit(x, y, z, { ...o, vx: cos(a) * cos(e) * s + (o.dx ?? 0), vy: sin(e) * s + (o.up ?? 0), vz: sin(a) * cos(e) * s + (o.dz ?? 0), size: (o.size ?? 0.1) * (0.6 + Math.random() * 0.8), life: (o.life ?? 0.5) * (0.6 + Math.random() * 0.6) }); } }
  // 땅에서 튀는 것: 길에서는 흙, 풀밭에서는 풀잎과 흙. r 둘레에서 바깥으로
  scatter(x, z, r, n, v = 2) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = r * (0.3 + 0.7 * Math.random()), X = x + sin(a) * q, Z = z + cos(a) * q, f = floorY(X, Z), s = v * (0.5 + Math.random()); if (waterY(X, Z) > f || paved(X, Z) > 0.5) continue;
      const leaf = pathD(X, Z) > 1.6 && Math.random() < 0.72, t = 0.8 + Math.random() * 0.5; this.emit(X, f + 0.08, Z, { kind: 4, size: leaf ? 0.15 + 0.13 * Math.random() : 0.05 + 0.07 * Math.random(), col: (leaf ? [0.23, 0.33, 0.07] : [0.22, 0.145, 0.08]).map(c => c * t), vx: sin(a) * s, vz: cos(a) * s, vy: 1.6 + Math.random() * 1.5 * v, g: leaf ? 6 : 11, drag: leaf ? 2 : 0.8, life: 0.7 + Math.random() * 0.5 }); }
  }
  update(dt) {
    const P = this.a.position.array, C = this.a.aCol.array, S = this.a.aSize.array, W = this.a.aVel.array;
    this.list.forEach((p, i) => {
      if (p.life <= 0) { C[i * 4 + 3] = 0; return; }
      p.life -= dt; const t = max(0, p.life / p.max), k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.wet != null) { if (p.y < p.wet && p.vy < 0) p.life = 0; } // 물방울은 수면에 닿으면 사라집니다
      else if ((p.kind === 2 || p.kind === 4 || p.kind === 5) && p.g) { const f = floorY(p.x, p.z) + 0.03; if (p.y < f) { p.y = f; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; } }
      P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z; C[i * 4] = p.col[0]; C[i * 4 + 1] = p.col[1]; C[i * 4 + 2] = p.col[2]; C[i * 4 + 3] = p.a * (p.kind === 1 ? Math.min(1, t * 1.6) * Math.min(1, (1 - t) * 8) : Math.min(1, t * (p.kind === 3 ? 3 : 2.6)));
      S[i * 3] = p.size * (1 + p.grow * (1 - t)) * (p.kind === 2 || p.kind === 5 ? 0.45 + 0.55 * t : p.kind === 3 ? 0.72 + 0.28 * Math.min(1, (1 - t) * 4) : 1); S[i * 3 + 1] = p.kind + (p.kind === 2 && p.wet != null ? 0.3 : 0); S[i * 3 + 2] = p.seed; W[i * 4] = p.vx; W[i * 4 + 1] = p.vy; W[i * 4 + 2] = p.vz; W[i * 4 + 3] = 1 - t;
    });
    for (const a of Object.values(this.a)) a.needsUpdate = true;
  }
}

// 불꽃: 작은 불길 여럿이 장작 사이에서 잇달아 태어나 솟고, 가늘어지며 저마다 다른 높이에서 꺼집니다.
// 정해진 윤곽이 없어서 위가 막히지 않습니다. aAt: 자리와 씨앗, aWh: 불자리 반지름과 불 높이
export function makeFlames(scene, lamps, parts) {
  const at = [], size = [], R = rng(91), camps = lamps.filter(l => l.fire >= 1), put = (x, y, z, r, h, n) => { for (let i = 0; i < n; i++) { at.push(x, y, z, R() * 50); size.push(r, h); } };
  for (const l of lamps) if (l.fire) l.fire >= 1 ? put(l.x, l.base ?? l.y - 0.45, l.z, 0.36, 1.12, 34) : put(l.x, l.y - 0.45 * l.fire, l.z, 0.15, 0.5, 12);
  const still = size.length / 2, SPARE = 14, EACH = 4; for (let i = 0; i < SPARE; i++) put(0, -99, 0, 0, 0, EACH); // 폭발 뒤 땅에 잠깐 남는 잔불 자리
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('aWh', new THREE.InstancedBufferAttribute(new Float32Array(size), 2)); g.instanceCount = size.length / 2;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uNoise: U.uNoise, uTime: U.uTime, uUnderZ: U.uUnderZ, uRes: U.uRes, uProj: U.uProj, uSoft: U.uSoft },
    vertexShader: `attribute vec4 aAt;attribute vec2 aWh;varying vec4 v;varying vec3 wh;varying float fade;uniform float uTime;float h1(float n){return fract(sin(n*12.9898)*43758.5453);}void main(){
      vec3 to=cameraPosition-aAt.xyz; fade=1.-smoothstep(45.,60.,length(to)); float H=aWh.y,s=aAt.w; if(H<.01||fade<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
      float L=(.40+.38*sqrt(H))*(.8+.4*h1(s)),c=uTime/L+h1(s+1.7)*9.,k=mod(floor(c),89.),u=fract(c); // u: 태어나서 꺼질 때까지 0~1
      float a=h1(s+k*1.31)*6.283,q=sqrt(h1(s*1.7+k*2.17)),b=h1(s*2.3+k*3.71),gust=.95+.20*sin(uTime*2.3+aAt.x)*sin(uTime*1.37+aAt.z)+.10*sin(uTime*5.9+a);
      float top=H*gust*(1.-.45*q)*(.62+.70*b*b),hh=top*mix(.42,.74,smoothstep(0.,.45,u)),lift=top*.62*pow(u,1.25),half_=(.045+.15*H)*(.75+.55*h1(s*3.1+k))*(1.-.30*u);
      vec3 r=normalize(vec3(to.z,0.,-to.x)),up=normalize(mix(vec3(0.,1.,0.),normalize(cross(to,r)),.35)); float y=lift+position.y*hh,f=y/H;
      vec3 p=aAt.xyz+vec3(sin(a),0.,cos(a))*q*aWh.x*(1.-.55*u)+r*position.x*half_+vec3(0.,lift,0.)+up*position.y*hh+vec3(.8,0.,.45)*.13*f*f*H;
      v=vec4(position.xy,s+k*.618,u); wh=vec3(half_,hh,f+.34*q*q); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    // body는 판 가장자리에서 반드시 0이 되고 잡음은 거기에 곱해지므로, 불길이 판에 잘리지 않습니다
    fragmentShader: `varying vec4 v;varying vec3 wh;varying float fade;uniform sampler2D uNoise;uniform float uTime;${SOFT}${FIRE}void main(){
      float y=v.y,u=v.w,s=v.z*.37,t=uTime; vec2 q=vec2(v.x*wh.x,y*wh.y);
      float sway=(texture2D(uNoise,vec2(s,q.y*.16-t*.16)).g-.5)*1.9+(texture2D(uNoise,vec2(q.x*.22+s,q.y*.34-t*.30)).g-.5)*1.1; float x=v.x+sway*(.25+y);
      float w=.80*pow(clamp(y*3.2,0.,1.),.5)*pow(max(1.-y,0.),.75)+.001,body=clamp(1.-abs(x)/w,0.,1.)*smoothstep(0.,.16,y)*smoothstep(1.,.55,y)*smoothstep(1.,.80,abs(v.x)); if(body<.01)discard;
      float n1=texture2D(uNoise,vec2(q.x*.42+s,q.y*.15-t*.13)).g-.5,n2=texture2D(uNoise,vec2(q.x*.60-s*2.,q.y*.22-t*.22)).b-.5,n=n1*1.2+n2*.9;
      float f=pow(body,.65)*(1.+n*(2.2+2.2*u))-mix(.16,.62,u*u),a=smoothstep(0.,mix(.16,.34,u),f)*smoothstep(0.,.14,u)*smoothstep(1.,.72,u); if(a<.004)discard;
      float fine=texture2D(uNoise,vec2(q.x*.95+s,q.y*.20-t*.26)).b-.5; float T=clamp(.50-.44*smoothstep(.05,1.0,wh.z)-.20*u+f*.46,0.,.95)-.42*smoothstep(.0,.16,-(n1*.4+n2*.7+fine*.6))+.16*smoothstep(.03,.15,fine); T=max(T,.07);
      a*=fade*mix(.52,.86,smoothstep(.06,.55,T))*smoothstep(0.,.10,behind()); gl_FragColor=vec4(fireCol(T)*a,a*mix(.50,.92,smoothstep(.1,.6,T))); }` }));
  m.frustumCulled = false; m.renderOrder = 5; scene.add(m);
  // 잔불: burn으로 붙이고 tick으로 사그라뜨립니다
  const left = Array.from({ length: SPARE }, () => null), P = g.attributes.aAt, S = g.attributes.aWh; let next = 0;
  const each = (i, f) => { for (let j = 0; j < EACH; j++) f(still + i * EACH + j); };
  m.burn = (x, y, z, h, life) => { const i = next++ % SPARE; left[i] = { h, life, t: 0 }; each(i, j => P.setXYZ(j, x, y, z)); P.needsUpdate = true; };
  m.tick = dt => {
    // 모닥불의 불티: 열기를 타고 흔들리며 오르다 꺼집니다
    for (const l of camps) if (l.d < 30 && Math.random() < dt * 7) { const a = Math.random() * TAU, r = 0.22 * Math.random(); parts.emit(l.x + sin(a) * r, (l.base ?? l.y) + 0.45 + 0.5 * Math.random(), l.z + cos(a) * r, { kind: 0, col: [1.9, 0.72, 0.12], size: 0.022 + 0.022 * Math.random(), life: 0.8 + 1.3 * Math.random(), vx: 0.18 + (Math.random() - 0.5) * 0.7, vz: 0.1 + (Math.random() - 0.5) * 0.7, vy: 0.9 + Math.random(), g: -0.25, drag: 0.7 }); }
    if (!left.some(Boolean)) return; left.forEach((l, i) => { if (!l) return; l.t += dt; const u = l.t / l.life, h = u < 1 ? l.h * 1.6 * Math.min(1, l.t * 9) * (1 - u) ** 0.6 : 0; each(i, j => S.setXY(j, h * 0.28, h)); if (u >= 1) left[i] = null; }); S.needsUpdate = true; };
  return m;
}

export class Trail {
  constructor(scene, N = 72) {
    this.N = N; this.h = []; const g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.p = new THREE.BufferAttribute(new Float32Array(N * 6), 3); this.u = new THREE.BufferAttribute(new Float32Array(N * 4), 2); g.setAttribute('position', this.p); g.setAttribute('uv', this.u); g.setIndex(idx);
    this.o = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { hot: { value: 0 }, seed: { value: 0 }, uNoise: U.uNoise }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      // 마른 붓으로 그은 획: 칼끝 쪽이 진하고, 결을 따라 갈라지며, 지나간 자리부터 해져 사라집니다
      fragmentShader: `varying vec2 v;uniform float hot,seed;uniform sampler2D uNoise;void main(){ float t=clamp(v.x,0.,1.),y=clamp(v.y,0.,1.);
        float n=smoothstep(.34,.66,texture2D(uNoise,vec2(y*.30+seed,t*.030+seed*3.)).g*.62+texture2D(uNoise,vec2(y*.34+seed*2.,t*.045)).b*.38); // 칼이 지나간 쪽으로 긴 결
        float w=smoothstep(mix(.97,.42,pow(t,.6)),1.,y), f=w*(.30+.62*t)+(n-.5)*1.05+.11-(1.-t)*.32, a=smoothstep(.20,.36,f)*smoothstep(0.,.10,w)*smoothstep(0.,.10,t), edge=smoothstep(mix(.985,.93,t),mix(1.,.975,t),y)*smoothstep(.05,.6,t);
        vec3 c=mix(mix(vec3(.50,.66,.80),vec3(.95,1.02,1.02),w*t),mix(vec3(.92,.58,.22),vec3(1.45,1.22,.80),w*t),hot); c=mix(c,mix(vec3(1.25),vec3(1.8,1.5,.95),hot),edge*.7); a=max(a*(.30+.36*t),edge*.80*smoothstep(.25,.55,n+t*.35)); gl_FragColor=vec4(c*a,a*.82); }` }));
    this.o.frustumCulled = false; this.o.renderOrder = 5; scene.add(this.o); this.lastTip = new THREE.Vector3(); this.lastHilt = new THREE.Vector3();
  }
  update(dt, hilt, tip, on, hot, center) {
    for (const q of this.h) q.t -= dt / 0.17; this.h = this.h.filter(q => q.t > 0);
    // 어깨를 중심으로 둥글게 이어서 궤적이 각지지 않게 합니다.
    const arc = (a, b, k) => { const p = a.clone().lerp(b, k), l = lerp(a.distanceTo(center), b.distanceTo(center), k); return p.sub(center).setLength(l).add(center); };
    if (on && !this.on) this.o.material.uniforms.seed.value = Math.random(); this.on = on;
    if (on) { const n = 6; for (let i = 1; i <= n; i++) this.h.push({ a: arc(this.lastHilt, hilt, i / n), b: arc(this.lastTip, tip, i / n), t: 1 - (1 - i / n) * dt / 0.17 }); this.o.material.uniforms.hot.value = hot ? 1 : 0; }
    this.lastTip.copy(tip); this.lastHilt.copy(hilt); while (this.h.length > this.N) this.h.shift();
    this.o.visible = this.h.length > 1; const L = this.h.length; if (!L) return;
    for (let i = 0; i < this.N; i++) { const q = this.h[Math.min(i, L - 1)]; this.p.setXYZ(i * 2, q.a.x, q.a.y, q.a.z); this.p.setXYZ(i * 2 + 1, q.b.x, q.b.y, q.b.z); this.u.setXY(i * 2, q.t, 0); this.u.setXY(i * 2 + 1, q.t, 1); }
    this.p.needsUpdate = this.u.needsUpdate = true;
  }
}

// 땅을 치는 힘: 빛나는 고리 대신 흙먼지가 밀려나고 풀잎이 튑니다. 힘이 지나가는 자리는 해진 붓자국으로 한 번 스칩니다
export class Rings {
  constructor(scene, parts) { this.l = []; this.scene = scene; this.parts = parts; this.g = new THREE.PlaneGeometry(2, 2, 14, 14).rotateX(-PI / 2); this.warm = this.make([1, 1, 1]); this.warm.position.y = -60; scene.add(this.warm); }
  make(col) { return new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: { value: 0 }, seed: { value: Math.random() }, c: { value: new THREE.Vector3(...col) }, uNoise: U.uNoise }, vertexShader: 'attribute float aY;varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,position.y+aY,position.z,1.);}',
    fragmentShader: `varying vec2 v;uniform float t,seed;uniform vec3 c;uniform sampler2D uNoise;void main(){ float r=length(v),e=(1.-pow(1.-t,2.6))*.94; vec2 d=v/max(r,.001); float n=texture2D(uNoise,d*.17+seed).g*.55+texture2D(uNoise,d*.40+vec2(r*.10)+seed*2.).g*.45; e*=.90+.20*(n-.5)*2.;
      float w=mix(.20,.05,t),b=smoothstep(e-w,e-w*.25,r)*(1.-smoothstep(e-.015,e+.012,r)),a=b*smoothstep(.36+t*.34,.50+t*.34,n+.10)*(1.-t)*.55; vec3 o=mix(vec3(.50,.40,.27),min(c,vec3(1.2)),.22*(1.-t)); gl_FragColor=vec4(o*a,a*.85); }` })); }
  add(x, y, z, r, col, life = 0.5) {
    if (waterY(x, z) > floorY(x, z)) return; // 물 위에서는 흙먼지가 일지 않습니다
    const m = this.make(col), P = this.g.attributes.position, h = new Float32Array(P.count); for (let i = 0; i < P.count; i++) h[i] = (floorY(x + P.getX(i) * r, z + P.getZ(i) * r) - y) / r; // 땅의 높낮이를 따라 눕습니다
    const g = new THREE.BufferGeometry(); g.index = this.g.index; g.setAttribute('position', P); g.setAttribute('uv', this.g.attributes.uv); g.setAttribute('aY', new THREE.BufferAttribute(h, 1)); m.geometry = g; m.frustumCulled = false; m.position.set(x, y + 0.14, z); m.scale.setScalar(r); m.renderOrder = 5; this.scene.add(m); this.l.push({ m, t: 0, life });
    const n = Math.round(5 + r * 5.5), tint = max(...col) > 0 ? col.map(c => c / max(...col)) : [1, 1, 1], stone = paved(x, z) > 0.5, green = !stone && pathD(x, z) > 1.6;
    for (let i = 0; i < n; i++) { const a = (i + Math.random()) / n * TAU, q = r * (0.16 + 0.16 * Math.random()), v = r / life * (0.75 + 0.5 * Math.random()), X = x + sin(a) * q, Z = z + cos(a) * q, b = (green ? [0.50, 0.47, 0.32] : stone ? [0.62, 0.60, 0.55] : [0.66, 0.52, 0.36]); this.parts.emit(X, floorY(X, Z) + 0.12, Z, { kind: 1, col: b.map((c, j) => c * (0.88 + 0.12 * tint[j])), a: green ? 0.34 : 0.5, size: (0.26 + 0.2 * Math.random()) * Math.sqrt(0.5 + r * 0.3), grow: 1.3, life: life * 1.4 + 0.25 * Math.random(), vx: sin(a) * v, vz: cos(a) * v, vy: 0.35 + 0.4 * Math.random(), drag: 2.6 / life * 0.55 }); }
    this.parts.scatter(x, z, r * 0.45, Math.round(4 + r * 5), 1 + r * 0.35);
  }
  update(dt) { this.l = this.l.filter(q => { q.t += dt / q.life; q.m.material.uniforms.t.value = Math.min(1, q.t); if (q.t < 1) return true; this.scene.remove(q.m); q.m.material.dispose(); q.m.geometry.dispose(); return false; }); }
}

export function makePollen(scene) {
  const n = 420, R = rng(6), p = []; for (let i = 0; i < n; i++) p.push(R() * 40, R() * 9, R() * 40);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, scale: { value: 600 } },
    vertexShader: 'uniform float uTime,scale;varying float a;void main(){vec3 p=position;p+=vec3(uTime*.7+sin(uTime*.6+p.z)*.8,sin(uTime*.5+p.x*2.)*.5,uTime*.4);vec3 c=cameraPosition-vec3(20.,3.5,20.);p=mod(p-c,vec3(40.,9.,40.))+c;vec4 v=modelViewMatrix*vec4(p,1.);float d=-v.z;a=smoothstep(1.,4.,d)*(1.-smoothstep(12.,20.,d))*(.5+.5*sin(uTime*2.+position.x*9.));gl_PointSize=.045*scale/max(d,.1);gl_Position=projectionMatrix*v;}',
    fragmentShader: 'varying float a;void main(){float r=length(gl_PointCoord*2.-1.);gl_FragColor=vec4(vec3(1.5,1.35,.8)*pow(max(0.,1.-r),2.)*a*.8,1.);}' }));
  m.frustumCulled = false; m.renderOrder = 4; scene.add(m); return m;
}

export function makeFlyers(scene) { // 나비와 새: 날개 두 장
  const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.35, 0, 0, -0.35, 1, 0, 0.55, 0, 0, -0.1, 0.85, 0, -0.6, 1, 0, 0.55], 3)); wing.computeVertexNormals();
  const mk = (n, mat) => { const m = new THREE.InstancedMesh(wing, mat, n * 2); m.frustumCulled = false; scene.add(m); return m; }, N = 16, B = 14, R = rng(12);
  const fly = mk(N, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), bird = mk(B, new THREE.MeshBasicMaterial({ color: 0x39434f, side: THREE.DoubleSide }));
  const cols = [0xfff4d0, 0xffc54a, 0x8fc4ff, 0xffffff], c = new THREE.Color(), o = new THREE.Object3D(), w = new THREE.Object3D(); o.add(w); o.rotation.order = 'YXZ';
  const f = Array.from({ length: N }, (_, i) => { for (const k of [0, 1]) fly.setColorAt(i * 2 + k, c.set(cols[i % 4])); return { x: (R() - 0.5) * 34, z: 6 + R() * 28, p: R() * 99 }; }), b = Array.from({ length: B }, (_, i) => ({ r: 26 + R() * 30, p: i * 0.16 + (i > 7 ? 2.6 : 0), h: 24 + R() * 10 }));
  const put = (m, i, x, y, z, yaw, flap, s) => { o.position.set(x, y, z); o.rotation.y = yaw; for (const k of [0, 1]) { w.rotation.z = k ? PI - flap : flap; w.scale.set(s, s, s * (k ? 1 : 1)); o.updateMatrixWorld(true); m.setMatrixAt(i * 2 + k, w.matrixWorld); } };
  return t => {
    f.forEach((q, i) => { const a = t * 0.5 + q.p, x = q.x + sin(a) * 3 + sin(a * 2.7) * 0.8, z = q.z + cos(a * 0.83) * 3; put(fly, i, x, max(0, height(x, z)) + 0.8 + sin(a * 3.1) * 0.35, z, a + PI / 2, sin(t * 17 + q.p) * 1.1, 0.085); });
    b.forEach((q, i) => { const a = t * 0.11 + q.p; put(bird, i, sin(a) * q.r, q.h + sin(a * 3) * 2, -50 + cos(a) * q.r, a + PI / 2, 0.15 + sin(t * 6 + i) * 0.45, 0.62); });
    fly.instanceMatrix.needsUpdate = bird.instanceMatrix.needsUpdate = true;
  };
}

// ---------- 소리 ----------
// 효과음과 음악은 TuneSmith로 만든 파일(public/audio, tools/audio-copy.mjs)을 씁니다. 파일을 받기 전이나 못 받으면 예전처럼 즉석에서 합성합니다
// 버스: 합성음(synth), 효과음 파일(fx), 음악(music), 강물·물레방아·분수·모닥불 같은 이어지는 소리(amb). 모두 master를 거쳐 M 키로 함께 끕니다
let ac, noiseBuf, master, synth, fxBus, musicBus, ambBus;
const FILES = ['swing', 'heavy', 'hit', 'smash', 'block', 'hurt', 'roll', 'step', 'splash', 'wade', 'stroke', 'bounce', 'pop', 'slam', 'fire', 'boom', 'zap', 'anvil', 'hmm_man', 'hmm_woman', 'hmm_elder', 'talk', 'heal', 'ui_move', 'ui_ok', 'ui_open', 'ui_close', 'accept', 'notice', 'step_stone', 'step_wood', 'step_grass', 'saw', 'chisel', 'sweep', 'hoe', 'stir', 'river', 'mill', 'fountain', 'fire_soft', 'village', 'field', 'boss', 'quest', 'item', 'victory'];
// 소리마다 크기와 음높이 흔들림(센트). 발소리처럼 자주 나는 소리는 더 흔들어 같은 소리로 들리지 않게 합니다
const FX = { swing: [0.9, 80], heavy: [0.95, 60], hit: [0.9, 70], smash: [1, 50], block: [0.85, 60], hurt: [0.9, 50], roll: [0.8, 80], step: [0.55, 150], splash: [0.8, 60], wade: [0.55, 150], stroke: [0.75, 90], bounce: [0.45, 200], pop: [0.8, 60], slam: [1, 30], fire: [0.85, 50], boom: [1, 40], zap: [0.95, 40], heal: [0.8, 30], notice: [0.85, 120], step_stone: [0.6, 150], step_wood: [0.6, 150], step_grass: [2.4, 150] };
// 앞에 빈 곳이 길고 꼬리가 긴 소리: 앞을 건너뛰고 이 길이(초)만 내고 끝을 줄여 끊습니다. 풀 발소리는 원본이 작아 위에서 크게 키웁니다
const TRIM = { step_grass: 0.26 };
const JINGLE = { item: 0.8, quest: 0.85, victory: 0.9 };
const MP3_ONLY = new Set(['hit', 'smash', 'anvil', 'hmm_man', 'hmm_woman', 'hmm_elder', 'talk', 'heal', 'ui_move', 'ui_ok', 'ui_open', 'ui_close', 'accept', 'notice', 'step_stone', 'step_wood', 'step_grass', 'saw', 'chisel', 'sweep', 'hoe', 'stir', 'mill', 'fountain', 'fire_soft']); // ogg로 바꿔 두지 않은 소리
// 마을 사람이 일하는 소리: [크기, 끊는 길이(초, 없으면 끝까지)]. 톱질은 한 번 밀고 당기는 사이에 끊습니다
const WORK = { anvil: [0.9], saw: [0.8, 0.55], chisel: [0.9], sweep: [0.6], hoe: [1.1], stir: [4] };
// 메뉴 소리: [파일, 빠르기, 크기, 파일이 없을 때의 합성음 [시작 Hz, 끝 Hz, 길이, 크기]]
const UI = { move: ['ui_move', 1, 0.45, [520, 500, 0.05, 0.05]], next: ['ui_ok', 1, 0.4, [392, 494, 0.09, 0.06]], choose: ['ui_ok', 1.12, 0.45, [440, 660, 0.12, 0.08]], open: ['ui_open', 1, 5, [392, 587, 0.1, 0.07]], close: ['ui_close', 1, 3.5, [494, 370, 0.09, 0.06]] }; // 가방 여닫는 소리는 작게 녹음되어 키웁니다
const AMB = { fountain: 6 }; // 파일이 작게 녹음된 이어지는 소리는 크기를 키웁니다
// 소리가 처음 커지는 자리(초): 앞의 빈 곳을 건너뛰고 틀 때 씁니다
const onset = b => { const d = b.getChannelData(0); let p = 0; for (const x of d) p = max(p, Math.abs(x)); for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > p * 0.08) return max(0, i / b.sampleRate - 0.005); return 0; };
// 말을 걸면 먼저 내는 짧은 목소리: [크기, 바탕 목소리 높이(Hz), 소리가 나는 길이(초)]. 크기는 세 파일의 소리 크기를 맞춘 값입니다
const VOICE = { man: [0.6, 125, 0.45], woman: [0.85, 237, 0.45], elder: [2.2, 132, 0.66] };
const buf = {}, amb = {}, url = k => import.meta.env.BASE_URL + 'audio/' + k + '.' + (!MP3_ONLY.has(k) && new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3');
let song = null, duck = 1;
const MUSIC = 0.42 * 0.8; // 배경음 크기: 처음 정한 0.42의 80%
export const sound = {
  on: true, want: null,
  get playing() { return song?.k ?? null; }, get loaded() { return Object.keys(buf).length; }, // 확인용
  wake() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new AudioContext(); master = ac.createGain(); master.gain.value = 0.7; master.connect(ac.destination);
      const bus = v => { const g = ac.createGain(); g.gain.value = v; g.connect(master); return g; }; synth = bus(0.5); fxBus = bus(0.85); musicBus = bus(MUSIC); ambBus = bus(0.7);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.wind(); this.load();
    } catch { ac = null; }
  },
  // 효과음을 먼저, 음악은 그다음에 받습니다. 받는 대로 쓸 수 있습니다
  async load() { for (const k of FILES) { try { const r = await fetch(url(k)); buf[k] = await ac.decodeAudioData(await r.arrayBuffer()); if (k === this.want) this.music(k); } catch { } } },
  wind() { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.5; const g = ac.createGain(); g.gain.value = 0.05; const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 0.13; lg.gain.value = 0.03; l.connect(lg).connect(g.gain); l.start(); s.connect(f).connect(g).connect(synth); s.start(); },
  hiss(f0, f1, t, v, q = 1) { if (!ac || !this.on) return; const n = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, n); f.frequency.exponentialRampToValueAtTime(f1, n + t); g.gain.setValueAtTime(0.001, n); g.gain.linearRampToValueAtTime(v, n + t * 0.25); g.gain.exponentialRampToValueAtTime(0.001, n + t); s.connect(f).connect(g).connect(synth); s.start(n, Math.random() * 0.5, t + 0.02); },
  tone(f0, f1, t, v, type = 'sine', at = 0) { if (!ac || !this.on) return; const n = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(max(20, f1), n + t); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(0.001, n + t); o.connect(g).connect(synth); o.start(n); o.stop(n + t); },
  file(k) { const [v, cents] = FX[k], s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[k]; s.detune.value = (Math.random() * 2 - 1) * cents; g.gain.value = v * (1 - Math.random() * 0.15); s.connect(g).connect(fxBus);
    const t = TRIM[k]; if (!t) return s.start(); const n = ac.currentTime; buf[k].lead ??= onset(buf[k]); s.start(n, buf[k].lead); g.gain.setValueAtTime(g.gain.value, n + t - 0.08); g.gain.linearRampToValueAtTime(0, n + t); s.stop(n + t + 0.02); },
  // 배경음 바꾸기: 앞 곡은 1.6초에 걸쳐 줄이고 새 곡은 처음부터 키웁니다. null이면 음악을 멈춥니다
  music(k) {
    this.want = k; if (!ac || (song && song.k === k) || (k && !buf[k])) return; const n = ac.currentTime;
    if (song) { const o = song; o.g.gain.cancelScheduledValues(n); o.g.gain.setValueAtTime(o.g.gain.value, n); o.g.gain.linearRampToValueAtTime(0, n + 1.6); o.s.stop(n + 1.7); song = null; }
    if (!k) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[k]; s.loop = true; g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(1, n + (k === 'boss' ? 0.4 : 2)); s.connect(g).connect(musicBus); s.start(n + 0.05); song = { k, s, g };
  },
  // 짧은 축하 가락: 그동안 배경음을 낮춥니다
  jingle(k) { if (!ac || !this.on || !buf[k]) return false; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[k]; g.gain.value = JINGLE[k]; s.connect(g).connect(musicBus); s.start(); duck = buf[k].duration; return true; },
  // 이어지는 소리의 크기(0~1): 강물, 모닥불. 매 프레임 불러 부드럽게 따라갑니다
  ambient(k, v) { if (!ac || !buf[k]) return; v *= AMB[k] ?? 1; let a = amb[k]; if (!a) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[k]; s.loop = true; g.gain.value = 0; s.connect(g).connect(ambBus); s.start(); a = amb[k] = g; } a.gain.setTargetAtTime(v, ac.currentTime, 0.4); },
  update(dt) { if (!ac) return; duck = max(0, duck - dt); const n = ac.currentTime; master.gain.setTargetAtTime(this.on ? 0.7 : 0, n, 0.05); musicBus.gain.setTargetAtTime(duck > 0 ? 0.1 : MUSIC, n, duck > 0 ? 0.08 : 0.6); },
  // 마을 사람이 일하는 소리(모루, 톱, 정, 비, 호미, 젓기). v: 거리에 따른 크기 0~1. 할 때마다 높이를 조금 바꿉니다
  work(k, v) {
    const w = WORK[k]; if (!ac || !this.on || !w || v < 0.01 || !buf[k]) return; const n = ac.currentTime, s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[k]; s.detune.value = (Math.random() * 2 - 1) * 70; g.gain.value = w[0] * v;
    buf[k].lead ??= onset(buf[k]); s.connect(g).connect(fxBus); s.start(n, buf[k].lead); // 망치가 닿는 순간에 소리가 나도록 앞의 빈 곳을 건너뜁니다
    if (w[1]) { g.gain.setValueAtTime(w[0] * v, n + w[1] - 0.08); g.gain.linearRampToValueAtTime(0, n + w[1]); s.stop(n + w[1] + 0.02); }
  },
  // 대화 글자 소리: 짧은 목소리 조각을 그 사람 목소리 높이(f)로 앞머리만 잘라 냅니다. 파일이 없으면 합성음
  blip(f) {
    if (!ac || !this.on) return; const b = buf.talk; if (!b) return this.tone(f, f * 0.9, 0.065, 0.045, 'triangle');
    b.lead ??= onset(b); const n = ac.currentTime, s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = f / 170; g.gain.setValueAtTime(0.32, n); g.gain.setValueAtTime(0.32, n + 0.06); g.gain.linearRampToValueAtTime(0, n + 0.1); s.connect(g).connect(fxBus); s.start(n, b.lead); s.stop(n + 0.11);
  },
  // 퀘스트 받기: 정하기 소리와 같은 결이지만 두 번, 두 번째는 4도 높게 울려 "딩-동"으로 구분되게 합니다
  accept() {
    if (!ac || !this.on) return; const b = buf.accept; if (!b) { this.tone(440, 440, 0.15, 0.07, 'triangle'); this.tone(587, 587, 0.3, 0.07, 'triangle', 0.13); return; }
    const n = ac.currentTime; for (const [at, rate, v] of [[0, 1, 0.5], [0.13, 1.335, 0.55]]) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = v; s.connect(g).connect(fxBus); s.start(n + at); }
  },
  ui(k) { const [f, rate, v, t] = UI[k]; if (!ac || !this.on) return; if (!buf[f]) return this.tone(t[0], t[1], t[2], t[3], 'triangle'); const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[f]; s.playbackRate.value = rate; g.gain.value = v; buf[f].lead ??= onset(buf[f]); s.connect(g).connect(fxBus); s.start(0, buf[f].lead); }, // 누르는 순간 바로 나도록 앞의 빈 곳을 건너뜁니다
  // 대화를 시작할 때 "으흠": 사람 종류(man, woman, elder)의 목소리를 그 사람 목소리 높이(pitch)에 맞춰 조금 올리거나 내립니다. 나는 길이(초)를 돌려줍니다
  voice(kind, pitch) {
    const [v, base, len] = VOICE[kind] ?? VOICE.elder, b = buf['hmm_' + (VOICE[kind] ? kind : 'elder')]; if (!ac || !this.on || !b) return 0;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.detune.value = (pitch ? 600 * Math.log2(pitch / base) : 0) + (Math.random() * 2 - 1) * 25; g.gain.value = v; s.connect(g).connect(fxBus); s.start(); return len / Math.pow(2, s.detune.value / 1200);
  },
  play(k) {
    if (!ac || !this.on) return; if (buf[k] && FX[k]) { this.file(k); return; } if (JINGLE[k] && this.jingle(k)) return;
    if (k === 'swing') this.hiss(900, 3200, 0.16, 0.5); else if (k === 'heavy') { this.hiss(500, 2600, 0.26, 0.6); } else if (k === 'hit') { this.hiss(2400, 500, 0.1, 0.9); this.tone(230, 70, 0.14, 0.55, 'triangle'); this.tone(120, 45, 0.12, 0.5); }
    else if (k === 'smash') { this.hiss(4200, 600, 0.07, 1.1, 0.7); this.hiss(1300, 180, 0.22, 0.9); this.tone(170, 38, 0.3, 1.0); this.tone(340, 80, 0.1, 0.5, 'square'); }
    else if (k === 'bounce') { this.tone(150, 60, 0.11, 0.45); this.hiss(700, 250, 0.08, 0.3); } else if (k === 'pop') { this.tone(300, 900, 0.12, 0.35); this.hiss(700, 2200, 0.22, 0.4); }
    else if (k === 'block') { this.tone(1250, 1150, 0.35, 0.2, 'triangle'); this.tone(1870, 1800, 0.25, 0.12, 'square'); this.hiss(3500, 1500, 0.08, 0.6); } else if (k === 'hurt') { this.tone(190, 80, 0.22, 0.5, 'sawtooth'); } else if (k === 'slam') { this.tone(95, 32, 0.5, 1, 'sine'); this.hiss(500, 90, 0.4, 0.9); }
    else if (k === 'splash') { this.hiss(1800, 420, 0.5, 0.8, 0.6); this.tone(170, 60, 0.18, 0.35); } else if (k === 'wade') this.hiss(1300, 600, 0.16, 0.2, 0.8); else if (k === 'stroke') this.hiss(700, 1500, 0.34, 0.2, 0.7);
    else if (k === 'fire') { this.hiss(300, 1900, 0.34, 0.75, 0.6); this.tone(130, 60, 0.3, 0.4); } else if (k === 'boom') { this.hiss(1600, 90, 0.75, 1.3, 0.5); this.tone(110, 26, 0.65, 1.1); this.hiss(4800, 900, 0.09, 0.8, 0.7); }
    else if (k === 'zap') { for (let i = 0; i < 5; i++) setTimeout(() => this.hiss(7000 - i * 700, 2200, 0.05, 0.8, 0.8), i * 38 + Math.random() * 20); this.tone(1900, 120, 0.16, 0.3, 'sawtooth'); this.tone(90, 34, 0.45, 0.8); this.hiss(900, 120, 0.6, 0.6, 0.5); }
    else if (k === 'step') this.hiss(650, 380, 0.07, 0.11, 0.7); else if (k === 'heal') { this.tone(392, 440, 0.5, 0.09); this.tone(587, 659, 0.6, 0.07, 'sine', 0.09); } else if (k === 'roll') this.hiss(350, 900, 0.3, 0.3); else if (k === 'win' || JINGLE[k]) [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.5, 0.28, 'triangle', i * 0.13));
  },
};
