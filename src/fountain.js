// 분수의 물: 강물과 같은 방식(물 밑 장면의 굴절, 둘레 풍경의 반사, 바닥에 어른거리는 빛 그물)에 떨어지는 물줄기를 더했습니다
import * as THREE from 'three';
import { U, COMMON, HAZE } from './shared.js';
import { DETAIL } from './textures.js';
import { PLAZA, height, TAU, PI, sin, cos } from './world.js';

const X = PLAZA.x, Z = PLAZA.z, Y = height(X, Z), LIP = 1.25, OUT = 0.55, TOP = 2.235;
export const POOL_Y = Y + 0.56;
const FALL = Math.sqrt(2 * (Y + TOP - POOL_Y) / 9.8), LAND = LIP + OUT * FALL; // 물줄기가 떨어지는 데 걸리는 시간과 닿는 곳
export const SPOUTS = Array.from({ length: 4 }, (_, i) => PI / 8 + i * PI / 2);
export const DROPS = SPOUTS.map(a => new THREE.Vector2(X + sin(a) * LAND, Z + cos(a) * LAND));

// 잔잔한 물 두 장: 아래 수조(팔각)와 윗그릇(둥근 판)
function surfaces() {
  const pos = [], bowl = [], idx = [], disc = (r, y, n, b) => { const o = pos.length / 3; pos.push(X, y, Z); bowl.push(b); for (let i = 0; i < n; i++) { const a = i / n * TAU; pos.push(X + sin(a) * r, y, Z + cos(a) * r); bowl.push(b); idx.push(o, o + 1 + i, o + 1 + (i + 1) % n); } };
  disc(2.03 / cos(PI / 8), POOL_Y, 8, 0); disc(0.985, Y + 2.2, 32, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aBowl', new THREE.Float32BufferAttribute(bowl, 1)); g.setIndex(idx); return g;
}
// 물줄기: 홈통을 지나 포물선으로 떨어지며 가늘어지는 물기둥. aT는 떨어지기 시작한 뒤의 시간(초)
function streams() {
  const pos = [], nor = [], aT = [], aA = [], idx = [], N = 26, M = 10;
  SPOUTS.forEach((a, s) => { const o = pos.length / 3, fx = sin(a), fz = cos(a);
    for (let i = 0; i <= N; i++) { const t = -0.4 + i / N * (FALL + 0.4), f = Math.max(0, t), r = LIP + OUT * t, y = Y + TOP - 4.9 * f * f, vy = -9.8 * f, l = Math.hypot(OUT, vy), k = Math.sqrt(OUT / (OUT + 0.55 * f * 9.8)), wide = 0.062 * k + 0.016, thin = 0.022 * k + 0.014;
      for (let j = 0; j <= M; j++) { const q = j / M * TAU, u = cos(q), v = sin(q), nr = -vy / l, ny = OUT / l; // 옆으로 u, 물줄기의 등 쪽으로 v
        pos.push(X + fx * (r + nr * v * thin) + fz * u * wide, y + ny * v * thin, Z + fz * (r + nr * v * thin) - fx * u * wide); nor.push(fx * nr * v + fz * u, ny * v, fz * nr * v - fx * u); aT.push(t); aA.push(j / M + s * 0.37); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const p = o + i * (M + 1) + j, q = p + M + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1)); g.setAttribute('aA', new THREE.Float32BufferAttribute(aA, 1)); g.setIndex(idx); return g;
}

// river: 강물 재질의 유니폼. 물 밑 장면과 거울 그림을 강과 나눠 씁니다
export function makeFountain(river) {
  const group = new THREE.Group(), seen = { value: 0 };
  const still = new THREE.Mesh(surfaces(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...U, mirror: river.mirror, texM: river.texM, under: river.under, underZ: river.underZ, res: river.res, proj: river.proj, seen, src: { value: DROPS } },
    vertexShader: 'attribute float aBowl; uniform mat4 texM; varying float vB; varying vec3 w; varying vec4 m; void main(){ vB=aBowl; w=position; m=texM*vec4(position,1.); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: COMMON + HAZE + DETAIL + /* glsl */`
    uniform sampler2D mirror,under,underZ; uniform float seen; uniform vec2 res; uniform vec4 proj; uniform vec2 src[4]; uniform mat4 projectionMatrix; varying float vB; varying vec3 w; varying vec4 m;
    vec2 rip(vec2 p){ return slope(tx(p,TX_ripple,SZ_ripple)); }
    float lin(vec2 q){ return proj.w/(texture2D(underZ,q).r*2.-1.+proj.z); }
    void main(){
      vec2 p=w.xz,c=p-vec2(${X.toFixed(2)},${Z.toFixed(2)}); vec3 toCam=cameraPosition-w; float dist=length(toCam); vec3 v=toCam/dist;
      vec2 l1=rip(p*1.5+vec2(uTime*.23,uTime*.11)),l2=rip(vec2(p.y,-p.x)*2.6+vec2(uTime*.33,-uTime*.12)); l2=vec2(-l2.y,l2.x); vec2 s=(l1*.5+l2*.4)*.11;
      // 물줄기가 떨어진 자리마다 동그란 물결이 끊임없이 퍼집니다
      float wob=(texture2D(uNoise,p*.55+uTime*.05).r-.5)*3.5,foam=0.;
      if(vB<.5) for(int i=0;i<4;i++){ vec2 d=p-src[i]; float l=length(d); s+=d/max(l,.05)*cos(l*31.-uTime*10.+wob)*.24*exp(-l*2.1)*smoothstep(.02,.14,l); foam+=smoothstep(.27,.03,l+(texture2D(uNoise,d*1.7+vec2(uTime*.35,-uTime*.28)).b-.5)*.42); }
      else { float l=length(c); s+=c/max(l,.05)*cos(l*36.-uTime*7.+wob)*.10*exp(-l*1.4); }
      vec3 n=normalize(vec3(-s.x,1.,-s.y));
      vec2 uv=gl_FragCoord.xy/res; float zw=1./gl_FragCoord.w,z0=lin(uv),th=max(z0-zw,0.);
      vec2 off=(viewMatrix*vec4(s.x,0.,s.y,0.)).xy*vec2(projectionMatrix[0][0],projectionMatrix[1][1])*.5/zw*min(th,1.)*.85; off=clamp(off,-.05,.05);
      float z1=lin(uv+off); if(z1<zw+.01){ off=vec2(0.); z1=z0; }
      vec3 bottom=texture2D(under,uv+off).rgb; float thick=min(max(z1-zw,0.)*dist/zw,1.6),sunny=1.-.34*cloudShade(p);
      // 바닥과 벽에 어른거리는 빛 그물
      vec3 bp=w-v*thick; vec2 cw=bp.xz*.75+bp.y*.3+s*.25; float n1=texture2D(uNoise,cw+vec2(uTime*.05,uTime*.03)).r,n2=texture2D(uNoise,cw*1.13-vec2(uTime*.04,-uTime*.045)+.4).r; bottom*=1.+pow(1.-smoothstep(0.,.085,abs(n1-n2)),2.)*1.2*smoothstep(.04,.25,thick);
      vec3 col=bottom*exp(-thick*vec3(.85,.16,.20)); float cloud=1.-exp(-thick*.30); col=mix(col,srgb(vec3(.14,.58,.54))*sunny,cloud*.75);
      float fres=.02+.98*pow(clamp(1.-max(dot(n,v),0.),0.,1.),5.); vec3 sky=mix(vec3(.46,.72,.86),vec3(.12,.40,.72),clamp(reflect(-v,n).y*1.5,0.,1.));
      vec3 refl=mix(sky,texture2D(mirror,m.xy/m.w-s*vec2(.16,.30)).rgb,seen*(1.-vB)*.9); col=mix(col,haze(refl,dist),min(fres,.72));
      vec2 fine=s*1.4+(rip(p*4.1+vec2(uTime*.31,-uTime*.22))+rip(vec2(-p.y,p.x)*6.3+uTime*.27))*.06*smoothstep(30.,5.,dist);
      float g=clamp(dot(reflect(-v,normalize(vec3(-fine.x,1.,-fine.y))),uSun),0.,1.); col+=vec3(1.,.95,.82)*(pow(g,1400.)*10.+pow(g,60.)*.14)*sunny;
      col=mix(col,vec3(.86,.94,.97)*sunny,clamp(foam,0.,1.)*.72); gl_FragColor=vec4(col,1.);
    }` }));
  const fall = new THREE.Mesh(streams(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...U },
    vertexShader: `attribute float aT,aA; uniform float uTime; varying float vT,vA; varying vec3 vN,w;
    void main(){ vT=aT; vA=aA; vN=normal; float f=max(aT,0.); w=position+normal*f*(.020*sin((aT-uTime)*46.+aA*6.3)+.016*sin((aT-uTime)*83.+aA*14.)); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: COMMON + HAZE + /* glsl */`varying float vT,vA; varying vec3 vN,w;
    void main(){ vec3 v=cameraPosition-w; float dist=length(v); v/=dist; float f=max(vT,0.),t=vT-uTime;
      // 무늬가 물과 같은 빠르기로 떨어집니다
      float a=texture2D(uNoise,vec2(vA*.60,t*.55)).r,b=texture2D(uNoise,vec2(vA*1.7+.3,t*1.6)).b,k=a*.6+b*.4;
      vec3 n=normalize(vN+vec3(a-.5,0.,b-.5)*1.5); float fr=.04+.96*pow(1.-abs(dot(n,v)),3.),sunny=1.-.34*cloudShade(w.xz);
      vec3 col=mix(vec3(.20,.36,.40),mix(vec3(.50,.70,.80),vec3(.80,.90,.96),clamp(n.y*.5+.5,0.,1.)),.30+.70*fr)*sunny; float white=smoothstep(.50,.66,k+f*.22); col=mix(col,vec3(.90,.96,1.)*sunny,white*.65);
      vec3 h=normalize(v+uSun); col+=vec3(1.,.95,.82)*pow(max(dot(n,h),0.),90.)*2.2*sunny;
      float al=(.26+.50*fr+.40*white)*smoothstep(-.02,.16,k-.28*smoothstep(.22,.62,f)+.02)*smoothstep(-.40,-.30,vT); gl_FragColor=vec4(haze(col,dist),clamp(al,0.,.92)); }` }));
  still.renderOrder = 3; fall.renderOrder = 4; still.name = 'fountain'; fall.name = 'fountain-fall'; group.add(still, fall); group.userData.seen = seen; return group;
}
// 물줄기가 닿는 곳의 물방울과 물안개
export function spray(parts) {
  const R = Math.random; for (const d of DROPS) {
    for (let i = 0; i < 3; i++) { const a = R() * TAU, v = 0.25 + R() * 0.55; parts.emit(d.x + sin(a) * 0.05, POOL_Y + 0.02, d.y + cos(a) * 0.05, { kind: 2, col: [0.82, 0.96, 1.05], a: 0.7, size: 0.018 + 0.022 * R() * R(), life: 0.6, vx: sin(a) * v, vz: cos(a) * v, vy: 0.7 + R() * 1.1, g: 9.8, drag: 0.3, wet: POOL_Y }); }
    if (R() < 0.6) parts.emit(d.x + (R() - 0.5) * 0.14, POOL_Y + 0.05, d.y + (R() - 0.5) * 0.14, { kind: 1, col: [0.92, 0.98, 1], a: 0.22, size: 0.16, grow: 1, life: 0.5, vy: 0.35, g: 0.6 });
  }
}
