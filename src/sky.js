// 하늘: 시작할 때 구름을 한 번 입체로 계산해 그림으로 굽고, 그 그림을 천천히 흘립니다.
import * as THREE from 'three';
import { U, SUN } from './shared.js';
import { fbm, TAU, sin, cos, abs, smooth, clamp } from './world.js';

export function bakeClouds(renderer) {
  const W = 2048, H = 640, TILES = 16;
  const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, type: THREE.HalfFloatType });
  rt.texture.wrapS = THREE.RepeatWrapping;
  const mat = new THREE.ShaderMaterial({
    uniforms: { sun: { value: SUN } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: /* glsl */`
    varying vec2 vUv; uniform vec3 sun;
    float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
    float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
      return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
    const float LO=650.,HI=2150.;
    float dens(vec3 p,int oct){
      float h=(p.y-LO)/(HI-LO); if(h<0.||h>1.)return 0.;
      vec3 q=p*.00082+vec3(11.3,0.,4.7);
      float cover=n3(vec3(q.x*.52,2.,q.z*.52))*.65+n3(vec3(q.x*1.2,7.,q.z*1.2))*.35;
      float a=.5,s=0.; vec3 r=q*2.1;
      for(int i=0;i<oct;i++){s+=a*(1.-abs(n3(r)*2.-1.)*.55-.2);r=r*2.17+3.1;a*=.5;}
      float top=mix(.25,1.,smoothstep(.42,.72,cover));
      float shape=smoothstep(0.,.07,h)*(1.-smoothstep(top*.35,top,h));
      return clamp((s*.95+cover*.95-1.02)*shape*2.6-(1.-shape)*.28,0.,1.);
    }
    void main(){
      float az=vUv.x*6.2831853,el=vUv.y*1.35+.012;
      vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));
      float t0=LO/d.y,t1=min(HI/d.y,t0+5200.);
      vec4 o=vec4(0.);
      const int N=64; float dt=(t1-t0)/float(N);
      float t=t0+dt*h3(vec3(gl_FragCoord.xy,3.));
      float mu=dot(d,sun),phase=.75+.9*pow(max(mu,0.),6.)+1.6*pow(max(mu,0.),40.);
      for(int i=0;i<N;i++){
        if(o.a>.985)break;
        vec3 p=d*t; float k=dens(p,5);
        if(k>.004){
          float L=0.; for(int j=1;j<=5;j++)L+=dens(p+sun*float(j)*float(j)*26.,3)*float(j);
          float lit=exp(-L*.85)*.82+exp(-L*.2)*.18;
          float h=(p.y-LO)/(HI-LO);
          vec3 c=mix(vec3(.36,.45,.62),vec3(.60,.70,.86),smoothstep(0.,.6,h))*.82+vec3(1.12,1.,.83)*lit*phase*.88;
          float a=1.-exp(-k*dt*.011);
          c=mix(c,vec3(.64,.79,.89),1.-exp(-t*.000085));
          o.rgb+=c*a*(1.-o.a); o.a+=a*(1.-o.a);
        }
        t+=dt;
      }
      o*=1.-smoothstep(1.05,1.33,el);
      o*=smoothstep(0.,.05,el);
      gl_FragColor=o;
    }`,
  });
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
  const auto = renderer.autoClear; renderer.autoClear = false;
  rt.scissorTest = true;
  for (let i = 0; i < TILES; i++) {
    rt.scissor.set(i * W / TILES, 0, W / TILES, H);
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.getContext().flush();
  }
  renderer.setRenderTarget(null); renderer.autoClear = auto;
  mat.dispose();
  return rt.texture;
}

export function makeSky(clouds) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: U.uTime, sun: { value: SUN }, clouds: { value: clouds } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: /* glsl */`
    varying vec3 d; uniform float uTime; uniform vec3 sun; uniform sampler2D clouds;
    void main(){
      vec3 r=normalize(d); float el=asin(clamp(r.y,-1.,1.)),mu=max(dot(r,sun),0.);
      vec3 c=mix(vec3(.62,.79,.88),vec3(.17,.47,.83),smoothstep(-.02,.42,el));
      c=mix(c,vec3(.055,.22,.62),smoothstep(.3,1.3,el));
      c+=vec3(.5,.33,.14)*pow(mu,7.)*.5+vec3(1.,.8,.5)*pow(mu,90.)*.6;
      c+=vec3(9.,7.6,5.)*smoothstep(.99935,.99975,mu);
      float az=atan(r.x,-r.z)/6.2831853+uTime*.00022;
      vec4 k=texture2D(clouds,vec2(az,clamp((el-.012)/1.35,0.,1.)));
      k*=step(0.,el);
      c=c*(1.-k.a)+k.rgb*1.03;
      gl_FragColor=vec4(c,1.);
    }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10;
  return sky;
}

// 멀리 둘러선 산줄기 두 겹
export function makeMountains() {
  const g = new THREE.Group();
  const layers = [
    { r: 640, h: 118, seed: 3, low: 0x7fa3b5, hi: 0x6f8fa6, lit: 0xc4c7bd, snow: 0.62 },
    { r: 500, h: 50, seed: 21, low: 0x7da596, hi: 0x55806f, lit: 0xa5b583, snow: 2 },
  ];
  for (const L of layers) {
    const N = 900, M = 16, pos = [], col = [], idx = [], P = [];
    for (let i = 0; i <= N; i++) {
      const a = i / N * TAU, x = cos(a), z = sin(a);
      const crest = 0.28 + 0.95 * (1 - abs(fbm(x * 3.1 + L.seed, z * 3.1 + L.seed, 5) * 2 - 1)) * fbm(x * 1.3 + L.seed * 2, z * 1.3, 2) * 1.35;
      for (let j = 0; j <= M; j++) {
        const t = j / M, rough = fbm(x * 22 + L.seed, z * 22 + t * 5, 4) - 0.5;
        const y = L.h * (crest * Math.pow(t, 1.25) + rough * 0.34 * sin(t * 3.14) + (t > 0.9 ? rough * 0.06 : 0));
        const r = L.r * (1 - (1 - t) * 0.3 + rough * 0.1 * (1 - t * 0.5));
        P.push(new THREE.Vector3(x * r, y - 8, z * r));
      }
    }
    const at = (i, j) => P[((i + N) % N) * (M + 1) + clamp(j, 0, M)];
    const c = new THREE.Color(), lit = new THREE.Color(L.lit), hi = new THREE.Color(L.hi), low = new THREE.Color(L.low), snow = new THREE.Color(0xf6f4ee), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
      const p = at(i, j); pos.push(p.x, p.y, p.z);
      a.copy(at(i + 1, j)).sub(at(i - 1, j)); b.copy(at(i, j + 1)).sub(at(i, j - 1));
      const n = b.cross(a).normalize(); if (n.y < 0) n.negate();
      const s = smooth(-0.15, 0.85, n.dot(SUN));
      c.copy(hi).lerp(lit, s);
      c.lerp(snow, smooth(L.snow, L.snow + 0.14, p.y / L.h + (n.y - 0.6) * 0.3) * (0.45 + 0.55 * s));
      c.lerp(low, 1 - smooth(0, 0.6, p.y / L.h) * 0.86);
      col.push(c.r, c.g, c.b);
      if (i < N && j < M) { const k = i * (M + 1) + j; idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = -9; g.add(m);
  }
  return g;
}
