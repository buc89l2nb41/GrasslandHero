// 초원: MapSmith의 풀·꽃 밀도 지도를 따라 아홉 가지 식물을 심습니다.
// 칸(청크)은 카메라가 다가오면 심고 멀어지면 지웁니다. 거리에 따라 포기 수와 잎의 세밀함을 줄입니다.
import * as THREE from 'three';
import { U, COMMON, LITE, forget } from './shared.js';
import { height, pathD, riverD, waterY, openness, mask, edge, fbm, noise, rng, smooth, HOUSES, TAU, sin, cos, sqrt, hypot, abs, max, min, floor, onBridge, onDock, trodden, lerp, clamp, paved, town } from './world.js';

const CELL = 16, FAR = 118, PER_M2 = 24, GRASS_NEAR = LITE ? 0 : 6, GRASS_MID = LITE ? 8 : 18;

// 풀 한 포기: 한 뿌리에서 넓고 뾰족한 잎이 부채처럼 펼쳐집니다. 안쪽 잎은 길고 곧게, 바깥 잎은 짧고 비스듬하게
// aT는 뿌리(0)에서 끝(1), aSide = 너비 방향 x·z, 접혀 올라간 높이, 잎마다 다른 밝기. broad 장은 가운데가 접힌 넓은 잎, thin 장은 가는 잎
const SHAPE = { 4: [[0, 0.26, 0.54, 0.8, 1], [0.46, 0.92, 1, 0.64]], 2: [[0, 0.5, 1], [0.66, 1]] }; // 잎을 나누는 자리와 그곳의 너비: 가운데가 가장 넓은 창끝 모양
function tuft(broad, thin, segs, seed) {
  const [CUTS, WIDTH] = SHAPE[segs] ?? SHAPE[4], R = rng(seed), pos = [], side = [], t = [], idx = [], n = broad + thin;
  for (let b = 0; b < n; b++) {
    const B = b < broad, out = B ? (b + 0.5) / broad : R(), f = b * 2.4 + (R() - 0.5) * 0.7, r = 0.015 + 0.055 * out, x = cos(f) * r, z = sin(f) * r;
    const lean = B ? 0.10 + 0.62 * out + 0.14 * (R() - 0.5) : 0.1 + 0.45 * R(), h = (B ? 1.04 - 0.42 * out : 0.95 - 0.3 * out) * (0.86 + 0.28 * R());
    const w = B ? 0.021 + 0.011 * R() : 0.008 + 0.004 * R(), o = f + Math.PI / 2 + (R() - 0.5) * 0.5, sx = cos(o) * w, sz = sin(o) * w, up = B ? w * 0.5 : 0, tone = 0.84 + 0.32 * R(), base = pos.length / 3, fold = B && segs > 1;
    for (let i = 0; i <= segs; i++) {
      const k = segs === 1 ? i : CUTS[i], q = lean * h * (0.62 * k + 0.38 * k * k), y = h * k * (1 - 0.30 * lean * k), px = x + cos(f) * q, pz = z + sin(f) * q;
      if (i === segs) { pos.push(px, y, pz); side.push(0, 0, 0, tone); t.push(1); continue; }
      const ww = segs === 1 ? 0.9 : WIDTH[i];
      pos.push(px, y, pz); side.push(sx * ww, sz * ww, up * ww, tone); t.push(k);
      if (fold) { pos.push(px, y, pz); side.push(0, 0, 0, tone); t.push(k); }
      pos.push(px, y, pz); side.push(-sx * ww, -sz * ww, up * ww, tone); t.push(k);
    }
    for (let i = 0; i < segs; i++) {
      if (fold) { const q = base + i * 3; if (i === segs - 1) idx.push(q, q + 1, q + 3, q + 1, q + 2, q + 3); else idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3, q + 1, q + 2, q + 4, q + 2, q + 5, q + 4); continue; }
      const q = base + i * 2;
      if (i === segs - 1) idx.push(q, q + 1, q + 2); else idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    }
  }
  return { pos, side, t, idx };
}

// 꽃과 특별한 풀. 점마다 색 aC를 가집니다: w 0 = 잎(땅 색에 곱함), 1 = 꽃 색에 곱함, 2 = 정해진 색
class Plant {
  constructor(seed) { this.pos = []; this.t = []; this.c = []; this.idx = []; this.R = rng(seed); }
  v(x, y, z, c) { this.pos.push(x, y, z); this.t.push(min(1, y)); this.c.push(...c); return this.t.length - 1; }
  tri(...i) { this.idx.push(...i); return this; }
  stem(x0, y0, z0, x1, y1, z1, w = 0.007, c = [0.9, 1, 0.8, 0]) {
    for (const [a, b] of [[w, 0], [0, w]]) { const p = this.v(x0 - a, y0, z0 - b, c), q = this.v(x0 + a, y0, z0 + b, c), r = this.v(x1 - a * 0.6, y1, z1 - b * 0.6, c), s = this.v(x1 + a * 0.6, y1, z1 + b * 0.6, c); this.tri(p, q, r, q, s, r); }
  }
  leaf(a, y, len, w, rise, droop, c = [1, 1, 1, 0], segs = 3) { // 휘어진 잎
    let p0 = -1, p1 = -1; const dx = cos(a), dz = sin(a);
    for (let i = 0; i <= segs; i++) {
      const k = i / segs, r = len * k, yy = y + rise * k - droop * k * k, ww = w * sin((0.12 + 0.88 * k) * 3.05), s = 0.8 + 0.35 * k;
      const q0 = this.v(dx * r - dz * ww, yy + ww * 0.35, dz * r + dx * ww, [c[0] * s, c[1] * s, c[2] * s, c[3]]), q1 = this.v(dx * r + dz * ww, yy + ww * 0.35, dz * r - dx * ww, [c[0] * s * 0.86, c[1] * s * 0.86, c[2] * s * 0.86, c[3]]);
      if (i) this.tri(p0, p1, q0, p1, q1, q0); p0 = q0; p1 = q1;
    }
  }
  disc(x, y, z, r, up, n, c) { const m = this.v(x, y + up, z, c), l = []; for (let i = 0; i < n; i++) l.push(this.v(x + cos(i / n * TAU) * r, y, z + sin(i / n * TAU) * r, [c[0] * 0.75, c[1] * 0.72, c[2] * 0.6, c[3]])); for (let i = 0; i < n; i++) this.tri(m, l[(i + 1) % n], l[i]); }
}
function daisy() {
  const p = new Plant(3);
  for (const [x, z, h] of [[0, 0, 1], [0.07, 0.05, 0.78], [-0.06, 0.06, 0.66]]) {
    p.stem(0, 0, 0, x, h, z); const N = 11, tx = 0.18;
    for (let i = 0; i < N; i++) { const a = i / N * TAU, w = 0.26, r = 0.046, y = h + 0.03 + cos(a) * r * tx; const q = p.v(x + cos(a) * 0.014, h + 0.03, z + sin(a) * 0.014, [0.82, 0.84, 0.88, 1]), s = p.v(x + cos(a - w) * r, y + 0.012, z + sin(a - w) * r, [1, 1, 1, 1]), u = p.v(x + cos(a + w) * r, y + 0.012, z + sin(a + w) * r, [1, 1, 1, 1]); p.tri(q, u, s); }
    p.disc(x, h + 0.034, z, 0.021, 0.022, 7, [0.98, 0.74, 0.14, 2]);
  }
  for (let i = 0; i < 4; i++) p.leaf(i * 1.7, 0.05, 0.13, 0.016, 0.16, 0.06);
  return p;
}
function poppy() {
  const p = new Plant(5);
  for (const [x, z, h, s] of [[0, 0, 1, 1], [0.08, -0.05, 0.76, 0.8]]) {
    p.stem(0, 0, 0, x, h, z, 0.006);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, w = 0.75, lift = (i % 2) * 0.01, m = p.v(x, h, z, [0.28, 0.12, 0.14, 1]); const q = [-1, -0.4, 0.4, 1].map(k => p.v(x + cos(a + k * w) * 0.050 * s, h + (0.062 + lift + (abs(k) < 0.5 ? 0.02 : 0)) * s, z + sin(a + k * w) * 0.050 * s, [1, 1, 1, 1])); p.tri(m, q[1], q[0], m, q[2], q[1], m, q[3], q[2]); }
    p.disc(x, h + 0.01, z, 0.016 * s, 0.03, 6, [0.16, 0.13, 0.12, 2]);
  }
  for (let i = 0; i < 6; i++) p.leaf(i * 1.1, 0.03 + i * 0.03, 0.17, 0.018, 0.2, 0.1);
  return p;
}
function spike() {
  const p = new Plant(8), R = p.R;
  for (const [x, z, h] of [[0, 0, 1], [0.09, 0.03, 0.8], [-0.05, 0.08, 0.7]]) {
    p.stem(x * 0.4, 0, z * 0.4, x, h, z, 0.007);
    for (let i = 0; i < 26; i++) {
      const k = i / 26, a = i * 2.4, r = lerp(0.036, 0.007, k), y = h * (0.46 + 0.56 * k), s = lerp(0.03, 0.013, k), c = 0.72 + 0.45 * R(), q = [c, c, c * 1.04, 1], d = [c * 0.62, c * 0.58, c * 0.75, 1];
      const cx = x + cos(a) * r, cz = z + sin(a) * r, o = p.v(cx, y, cz, d);
      p.tri(o, p.v(cx + cos(a - 0.9) * s, y + s * 0.6, cz + sin(a - 0.9) * s, q), p.v(cx + cos(a + 0.9) * s, y + s * 0.6, cz + sin(a + 0.9) * s, q));
      p.tri(o, p.v(cx + cos(a + 0.6) * s, y - s * 0.7, cz + sin(a + 0.6) * s, q), p.v(cx + cos(a - 0.6) * s, y - s * 0.7, cz + sin(a - 0.6) * s, q));
    }
  }
  for (let i = 0; i < 7; i++) p.leaf(i * 0.95, 0.06 + i * 0.045, 0.16, 0.02, 0.12, 0.05);
  return p;
}
function butter() {
  const p = new Plant(13), R = p.R;
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + R(), r = 0.05 + 0.1 * R(), h = 0.7 + 0.32 * R(), x = cos(a) * r, z = sin(a) * r; p.stem(x * 0.25, 0.25, z * 0.25, x, h, z, 0.004);
    for (let j = 0; j < 5; j++) { const b = j / 5 * TAU, w = 0.5, m = p.v(x, h, z, [0.82, 0.72, 0.5, 1]); p.tri(m, p.v(x + cos(b + w) * 0.031, h + 0.02, z + sin(b + w) * 0.031, [1, 1, 1, 1]), p.v(x + cos(b - w) * 0.031, h + 0.02, z + sin(b - w) * 0.031, [1, 1, 1, 1])); }
  }
  p.stem(0, 0, 0, 0, 0.28, 0, 0.008); for (let i = 0; i < 6; i++) p.leaf(i * 1.2, 0.08, 0.14, 0.026, 0.14, 0.04);
  return p;
}
function wheat() { // 금빛 이삭: 곧은 줄기 위로 깃털처럼 부푼 이삭
  const p = new Plant(21), R = p.R;
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + R(), r = 0.03 + 0.09 * R(), h = 0.72 + 0.28 * R(), x0 = cos(a) * r * 0.5, z0 = sin(a) * r * 0.5, x = cos(a) * r, z = sin(a) * r, tx = cos(a) * 0.05, tz = sin(a) * 0.05; p.stem(x0, 0, z0, x, h * 0.62, z, 0.004, [1.15, 1.05, 0.7, 0]);
    for (let j = 0; j < 30; j++) { const k = j / 30, e = j * 2.4 + R() * 0.5, y = h * (0.52 + 0.46 * k), ox = x + tx * k * k, oz = z + tz * k * k, l = 0.040 * sin((0.16 + 0.80 * k) * 3.1) + 0.006, s = 0.75 + 0.45 * R(), w = 0.010;
      p.tri(p.v(ox - sin(e) * w, y, oz + cos(e) * w, [0.70 * s, 0.56 * s, 0.37 * s, 2]), p.v(ox + sin(e) * w, y, oz - cos(e) * w, [0.70 * s, 0.56 * s, 0.37 * s, 2]), p.v(ox + cos(e) * l, y + 0.10 * h, oz + sin(e) * l, [0.95 * s, 0.83 * s, 0.60 * s, 2])); }
  }
  for (let i = 0; i < 6; i++) p.leaf(i * 1.05 + R(), 0.02, 0.15, 0.014, 0.62, 0.12, [1, 1.04, 0.8, 0]);
  return p;
}
function star() { // 별꽃: 잎 달린 줄기 끝에 뾰족한 꽃잎 다섯 장
  const p = new Plant(44), R = p.R;
  for (const [x, z, h, s] of [[0.03, 0, 1, 1], [-0.07, 0.05, 0.74, 0.85], [0.04, -0.09, 0.6, 0.75]]) {
    p.stem(x * 0.3, 0, z * 0.3, x, h, z, 0.006); const tilt = 0.5, dir = R() * TAU, yy = (a, r) => h + 0.02 + cos(a - dir) * r * tilt * 2.4;
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.2, l = 0.052 * s, m = 0.026 * s, w = 0.48, P = (b, r, c) => p.v(x + cos(b) * r, yy(b, r) + (r > m ? 0.03 : 0), z + sin(b) * r, c); const o = p.v(x, h + 0.015, z, [0.62, 0.58, 0.75, 1]), q = P(a - w, m, [0.88, 0.88, 0.95, 1]), t = P(a, l, [1, 1, 1, 1]), u = P(a + w, m, [0.8, 0.8, 0.9, 1]); p.tri(o, t, q, o, u, t); }
    p.disc(x, h + 0.035, z, 0.010 * s, 0.02, 5, [0.96, 0.86, 0.45, 2]);
  }
  for (let i = 0; i < 9; i++) p.leaf(i * 2.4, 0.04 + i * 0.055, 0.13 - i * 0.006, 0.024, 0.16, 0.07, [0.72, 0.95, 0.80, 0]);
  return p;
}
function dock() { // 머위처럼 둥글고 큰 잎: 자루 끝에 가운데가 오목한 잎
  const p = new Plant(52), R = p.R;
  for (let i = 0; i < 6; i++) {
    const a = i * 1.25 + R() * 0.5, d = 0.07 + 0.15 * R(), h = 0.5 + 0.5 * R(), r = 0.085 + 0.055 * R(), x = cos(a) * d, z = sin(a) * d, N = 10, c = 0.85 + 0.3 * R(); p.stem(0, 0, 0, x, h, z, 0.006, [0.9, 0.9, 0.6, 0]); const m = p.v(x, h, z, [0.62 * c, 0.80 * c, 0.50 * c, 0]), l = [], e = [];
    for (let j = 0; j < N; j++) { const b = a + PI2 + (j + 0.5) / N * TAU, q = r * (j === 0 || j === N - 1 ? 0.78 : 1), y = -cos(b - a) * q * 1.5; l.push(p.v(x + cos(b) * q * 0.6, h + y * 0.6 + 0.10, z + sin(b) * q * 0.6, [0.84 * c, 1.02 * c, 0.62 * c, 0])); e.push(p.v(x + cos(b) * q, h + y + 0.06 + 0.03 * (j % 2), z + sin(b) * q, [0.98 * c, 1.12 * c, 0.66 * c, 0])); }
    for (let j = 0; j < N - 1; j++) p.tri(m, l[j + 1], l[j], l[j], l[j + 1], e[j], e[j], l[j + 1], e[j + 1]);
  }
  return p;
}
const PI2 = Math.PI;
function broad() {
  const p = new Plant(34), R = p.R;
  for (let i = 0; i < 9; i++) p.leaf(i * 0.72 + R() * 0.4, 0.02, 0.2 + 0.16 * R(), 0.036 + 0.02 * R(), 0.5 + 0.4 * R(), 0.35 + 0.2 * R(), [0.82, 1.02, 0.78, 0], 4);
  return p;
}

// 가까운 잎은 접힌 면마다 실제 기울기로 빛을 받고, 멀어지면 위쪽 빛으로 부드럽게 바뀝니다
const BLADE_NORMAL = `float faceDirection=1.; vec3 normal=normalize(vNormal); { vec3 fn=cross(dFdx(vViewPosition),dFdy(vViewPosition)); float fl=dot(fn,fn); if(fl>1e-16){ fn/=sqrt(fl); fn*=dot(fn,normal)<0.?-1.:1.; normal=normalize(mix(normal,fn,.46*(1.-smoothstep(9.,30.,length(vViewPosition))))); } } vec3 nonPerturbedNormal=normal;`;
// merged: 한 칸의 꽃 여덟 종류를 한 번에 그리는 재질. 바탕에는 모든 종류의 모양이 이어 붙어 있고(aSp 종류 번호),
// 포기마다 자기 종류(aKind)가 아닌 꼭짓점은 화면 밖으로 보내 바로 버립니다. uPlantFar는 설정의 '풀' 보이는 거리 비율
const plantFar = { value: 1 };
function material(isPlant, merged = false) {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  // 풀과 꽃의 셰이더가 섞이지 않게
  mat.customProgramCacheKey = () => 'meadow2' + isPlant + merged;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.uniforms.uPlantFar = plantFar;
    s.vertexShader = COMMON + /* glsl */`
      attribute vec4 aPos; attribute vec4 aRnd; attribute float aT;
      ${isPlant ? 'attribute vec4 aC; attribute vec3 aCol;' : 'attribute vec4 aSide;'}
      ${merged ? 'attribute float aSp; attribute float aKind; uniform float uPlantFar;' : ''}
      varying vec3 vTint; varying float vGlow;
    ` + s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);')
      .replace('#include <begin_vertex>', /* glsl */`
      ${merged ? 'if(abs(aSp-aKind)>.5){ gl_Position=vec4(0.,0.,2.,1.); return; }' : ''}
      vec3 root=aPos.xyz; vec3 eye=cameraPosition-root; float d=length(eye);
      float keep=${isPlant ? 'mix(1.1,.4,smoothstep(30.,92.,d))' : 'mix(1.1,.09,smoothstep(9.,66.,d))'};
      float show=(1.-smoothstep(keep-.1,keep,aRnd.y))*(1.-smoothstep(${isPlant ? '76.,94.' : '94.,116.'},d))*smoothstep(.5,2.6,d);
      ${merged ? '// 따로 그릴 때 칸째로 숨기던 거리: 이삭풀·넓은잎·별꽃·둥근 잎은 62m, 나머지는 94m(보이는 거리 비율을 곱함)\n      show*=step(d,(aKind>3.5?62.:94.)*uPlantFar);' : ''}
      float H=aPos.w*show, c=cos(aRnd.x), n=sin(aRnd.x);
      mat2 rot=mat2(c,n,-n,c);
      float wide=1.+smoothstep(10.,88.,d)*${isPlant ? '1.7' : '1.9'};
      ${isPlant ? 'vec3 q=position; q.xz=rot*(q.xz*wide*min(1.,show*3.));' : 'vec3 q=position; q.xz=rot*(q.xz+aSide.xy*wide);'}
      float gust=gustAt(root.xz);
      float flut=sin(uTime*(2.6+aRnd.z*1.6)+root.x*1.7+root.z*1.3+aRnd.x)*.06;
      float bend=(gust*.40+.03+flut*.8)*aT*aT${isPlant ? '*.75' : ''};
      vec3 P=root+vec3(q.x*${isPlant ? '1.,0.,q.z' : 'min(1.25,H*2.2),0.,q.z*min(1.25,H*2.2)'});
      P.y+=q.y*H*(1.-bend*.28)${isPlant ? '' : '+aSide.z*wide*min(1.25,H*2.2)'};
      P.xz+=vec2(.86,.5)*bend*H;
      // 용사가 지나가는 자리는 풀이 옆으로 눕습니다.
      vec2 away=root.xz-uHero.xz; float hd=length(away);
      float push=(1.-smoothstep(.15,.95,hd))*(1.-smoothstep(.3,1.1,uHero.y-root.y))*aT;
      P.xz+=away/max(hd,.05)*push*.34; P.y-=push*H*.5;
      vec3 transformed=P;
      vec3 ground=meadow(root.xz);
      float shade=aRnd.w;
      float near=1.-smoothstep(12.,88.,d);
      float ramp=mix(.94,mix(.19,1.30,smoothstep(-.05,1.,aT)),.3+.7*near);
      vTint=ground*ramp*(.80+.42*aRnd.z);
      vTint*=mix(vec3(1.),mix(vec3(.66,.92,1.02),vec3(1.19,1.09,.80),smoothstep(.05,.95,aT)),.35+.65*near); // 뿌리는 짙고 서늘하게, 끝은 밝은 연두
      vTint*=1.+gust*aT*.36;
      ${isPlant ? `
      if(aC.w<.5)vTint*=aC.rgb; else vTint=aC.w<1.5?srgb(aCol*aC.rgb):srgb(aC.rgb);
      ` : `
      vTint*=mix(1.,aSide.w,near);
      // 몇 포기는 마른 빛, 몇 포기는 짙은 빛
      vTint*=mix(vec3(1.),aRnd.z>.5?vec3(1.12,1.04,.78):vec3(.80,.95,.92),smoothstep(.36,.5,abs(aRnd.z-.5)));
      `}
      vTint*=mix(vec3(.52,.60,.66),vec3(1.),shade);
      vGlow=aT*aT*(.10+pow(clamp(dot(-eye/d,uSun),0.,1.),3.));`);
    s.fragmentShader = 'varying vec3 vTint; varying float vGlow;\n' + s.fragmentShader
      .replace('#include <normal_fragment_begin>', BLADE_NORMAL)
      .replace('#include <color_fragment>', 'vec3 tint=clamp(vTint,0.,2.); diffuseColor.rgb=tint;')
      .replace('#include <opaque_fragment>', 'outgoingLight+=tint*vec3(1.25,1.15,.50)*clamp(vGlow,0.,1.2)*sunDirect*.34;\n#if NUM_POINT_LIGHTS > 0\nfor(int i=0;i<NUM_POINT_LIGHTS;i++){ float fd=length(pointLights[i].position+vViewPosition); outgoingLight+=tint*vec3(1.1,1.2,.8)*pointLights[i].color*getDistanceAttenuation(max(fd,.6),pointLights[i].distance,pointLights[i].decay)*.16; }\n#endif\n#include <opaque_fragment>');
  };
  return mat;
}

// 식물 종류: 키(최소·폭), 색
const SPECIES = [
  { make: daisy, h: [0.34, 0.22], cols: [[0.98, 0.97, 0.95], [0.96, 0.66, 0.80]] },
  { make: poppy, h: [0.42, 0.26], cols: [[0.93, 0.25, 0.17], [0.96, 0.42, 0.22], [0.95, 0.55, 0.62]] },
  { make: spike, h: [0.5, 0.36], cols: [[0.52, 0.42, 0.88], [0.40, 0.52, 0.93], [0.86, 0.48, 0.78]] },
  { make: butter, h: [0.36, 0.2], cols: [[0.99, 0.85, 0.20], [0.99, 0.74, 0.18]] },
  { make: wheat, h: [0.5, 0.36], cols: [[1, 1, 1]] },
  { make: broad, h: [0.2, 0.2], cols: [[1, 1, 1]] },
  { make: star, h: [0.30, 0.16], cols: [[0.40, 0.52, 0.96], [0.56, 0.50, 0.95], [0.95, 0.62, 0.80]] },
  { make: dock, h: [0.18, 0.14], cols: [[1, 1, 1]] },
];

export function makeMeadow() {
  const group = new THREE.Group(); group.name = 'meadow';
  // 잎 마디 수: 가까이(칸에서 가장 가까운 풀이 NEAR m 안) 4마디, MID m까지 2마디, 그 밖은 1마디. 휴대폰은 가까이도 2마디
  const geos = [tuft(10, 3, LITE ? 2 : 4, 5), tuft(10, 3, 2, 5), tuft(10, 3, 1, 5)], plants = SPECIES.map(s => s.make());
  const share = src => {
    const o = { position: new THREE.Float32BufferAttribute(src.pos, 3), aT: new THREE.Float32BufferAttribute(src.t, 1) };
    if (src.side) o.aSide = new THREE.Float32BufferAttribute(src.side, 4); else o.aC = new THREE.Float32BufferAttribute(src.c, 4);
    const i = new THREE.BufferGeometry(); i.setIndex(src.idx); return { o, i: i.index };
  };
  const gs = geos.map(share), ps = plants.map(share), mat = material(false), pmat = material(true), chunks = new Map(), stat = { total: 0, flowers: 0 };
  // 꽃 여덟 종류의 모양을 하나로 이은 바탕(설정의 '꽃 묶어 그리기')
  const allP = (() => {
    const pos = [], t = [], c = [], sp = [], idx = []; let base = 0;
    plants.forEach((p, k) => { const n = p.pos.length / 3; pos.push(...p.pos); t.push(...p.t); c.push(...p.c); for (let i = 0; i < n; i++) sp.push(k); for (const i of p.idx) idx.push(i + base); base += n; });
    const s = share({ pos, t, c, idx }); s.o.aSp = new THREE.Float32BufferAttribute(sp, 1); return s;
  })(), mmat = material(true, true);
  const build = (s, a, b, n, sphere, col) => {
    const g = new THREE.InstancedBufferGeometry(); for (const k in s.o) g.setAttribute(k, s.o[k]);
    if (col) g.setAttribute('aCol', col); g.setIndex(s.i); g.setAttribute('aPos', a); g.setAttribute('aRnd', b); g.instanceCount = n; g.boundingSphere = sphere; return g;
  };
  const inst = (l, n) => new THREE.InstancedBufferAttribute(new Float32Array(l), n).onUpload(forget); // 칸마다 따로 만드는 배열이라 올린 뒤 버립니다 (바탕 잎 모양은 칸끼리 나눠 쓰므로 남깁니다)
  function* plantChunk(i, j) {
    const cx = i * CELL, cz = j * CELL, mx = cx + CELL / 2, mz = cz + CELL / 2, c = { x: mx, z: mz, y: 0, n: 0, mesh: null, pl: [] };
    if (edge(mx, mz) < -2) return c;
    const R = rng(((i + 500) * 7919 + (j + 500) * 104729) | 0), P = [], Q = [], S = SPECIES.map(() => ({ p: [], q: [], c: [] }));
    let t0 = performance.now(); const late = () => performance.now() - t0 > 1.2; // 64포기마다 쉬면 한 번에 15~25ms가 걸리기도 해서, 개수가 아니라 걸린 시간(1.2ms)으로 쉽니다
    // 칸 안의 경사를 성긴 격자로 미리 재 둡니다.
    const L = 9, st = CELL / (L - 1), hs = []; for (let b = 0; b < L; b++) for (let a = 0; a < L; a++) hs.push(height(cx + a * st, cz + b * st));
    const steep = (x, z) => { const a = min(L - 2, floor((x - cx) / st)), b = min(L - 2, floor((z - cz) / st)), k = b * L + a; return hypot(hs[k + 1] - hs[k], hs[k + L] - hs[k]) / st; };
    const lo = min(...hs), hi = max(...hs), dry = lo > waterY(mx, mz) + 2 && riverD(mx, mz) > 28;
    const spot = (x, z) => {
      const pd = pathD(x, z); if (pd < 1.2 + 0.8 * R() || onBridge(x, z, 0.4) || onDock(x, z, 0.2) || trodden(x, z) || paved(x, z) > 0.3 + 0.35 * R()) return null;
      const sl = steep(x, z); if (sl > 0.62 + 0.4 * R() || mask(x, z, 2) * sl > 0.45 * R() + 0.12) return null;
      const y = height(x, z);
      if (!dry) { if (y < waterY(x, z) + 0.3 + R() * 0.3 || (mask(x, z, 3) > 0.35 + R() * 0.5 && y < waterY(x, z) + 2)) return null; }
      for (const h of HOUSES) {
        const dx = x - h.x, dz = z - h.z; if (abs(dx) > h.r + 1 || abs(dz) > h.r + 1) continue;
        if (abs(dx * h.c - dz * h.s) < h.w / 2 + 0.2 && abs(dx * h.s + dz * h.c) < h.d / 2 + 0.2) return null;
      }
      return { y, pd };
    };
    const n = floor(CELL * CELL * PER_M2);
    for (let k = 0; k < n; k++) {
      if ((k & 7) === 7 && late()) { yield; t0 = performance.now(); } const x = cx + R() * CELL, z = cz + R() * CELL, lump = noise(x * 1.55 + 40, z * 1.55 + 9) * 0.7 + noise(x * 0.45, z * 0.45 + 70) * 0.3; if (R() > 0.16 + smooth(0.31, 0.55, lump)) continue; const s = spot(x, z); if (!s) continue; // 포기로 뭉치고 사이는 흙이 보입니다
      const open = openness(x, z); if (R() > 0.22 + 0.78 * smooth(0.5, 0.82, open)) continue; // 나무 밑은 성기게
      const tall = fbm(x * 0.05 + 31, z * 0.05 + 7, 2), g = mask(x, z, 0);
      let h = lerp(0.27, 0.44, smooth(0.4, 0.75, tall)) * lerp(0.62, 1.30, smooth(0.3, 0.75, lump)) * (0.75 + 0.45 * R()) * lerp(0.85, 1.05, smooth(0.2, 0.75, g)); // 짧고 고른 풀밭
      h *= lerp(0.6, 1, smooth(1.3, 3.6, s.pd)) * lerp(1, 0.75, town(x, z));
      P.push(x, s.y - 0.02, z, h); Q.push(R() * TAU, R(), R(), open);
    }
    const m = floor(CELL * CELL * 4.2);
    for (let k = 0; k < m; k++) {
      if ((k & 7) === 7 && late()) { yield; t0 = performance.now(); } const x = cx + R() * CELL, z = cz + R() * CELL, f = mask(x, z, 1), patch = fbm(x * 0.07 + 70, z * 0.07 + 15, 3) + 0.17 * smooth(7, 2.5, pathD(x, z)) * smooth(0, 8, z) * smooth(60, 40, hypot(x, z - 20));
      // 꽃밭은 밀도 지도와 무늬가 겹치는 곳에 모이고, 이삭풀과 넓은잎은 그 사이를 채웁니다.
      let kind = -1; const bank = dry ? 0 : smooth(20, 14.5, riverD(x, z)) * smooth(0.42, 0.58, noise(x * 0.5 + 11, z * 0.5 + 4)); // 물가에는 이삭, 별꽃, 들꽃, 둥근 잎이 모입니다
      if (R() < bank * 0.5) kind = [4, 4, 4, 6, 6, 0, 7][floor(R() * 7)];
      else if (R() < smooth(0.40, 0.62, patch + (f - 0.3) * 0.35) * 0.2) { const pick = fbm(x * 0.032 + 9, z * 0.032 + 50, 2) * 2.1 - 0.55; kind = R() < 0.74 ? floor(clamp(pick, 0, 0.999) * 4) : floor(R() * 4); }
      else if (R() < smooth(0.62, 0.74, fbm(x * 0.06 + 140, z * 0.06 + 3, 2)) * 0.3) kind = 4;
      else if (R() < 0.06) kind = [5, 5, 6, 7][floor(R() * 4)];
      if (kind < 0 || (town(x, z) > 0.5 && R() < 0.55)) continue;
      const s = spot(x, z); if (!s) continue; const K = SPECIES[kind], T = S[kind], col = K.cols[R() < 0.7 ? 0 : floor(R() * K.cols.length)];
      T.p.push(x, s.y - 0.02, z, (K.h[0] + K.h[1] * R()) * 0.78 * lerp(0.62, 1, smooth(1.3, 3.4, s.pd))); T.q.push(R() * TAU, R(), R(), openness(x, z)); T.c.push(...col);
    }
    if (!P.length) return c; yield; t0 = performance.now();
    const sphere = new THREE.Sphere(new THREE.Vector3(mx, (lo + hi) / 2, mz), hypot(CELL * 0.72, (hi - lo) / 2 + 1) + 0.6), a = inst(P, 4), b = inst(Q, 4);
    sortByRank(a.array, b.array); // 멀면 앞부분만 그려도 되게 남는 순위로 정렬
    yield;
    c.n = P.length / 4; c.g = gs.map(q => build(q, a, b, c.n, sphere)); c.mesh = new THREE.Mesh(c.g[0], mat); c.mesh.receiveShadow = true; group.add(c.mesh);
    if (group.merge) {
      // 꽃 묶어 그리기: 종류별 포기를 이어 붙이고 포기마다 종류 번호를 답니다. 칸의 꽃을 한 번에 그립니다
      const p = [], q = [], col = [], kind = []; S.forEach((T, k) => { for (let i = 0; i < T.p.length; i++) p.push(T.p[i]); for (let i = 0; i < T.q.length; i++) q.push(T.q[i]); for (let i = 0; i < T.c.length; i++) col.push(T.c[i]); for (let i = 0; i < T.p.length / 4; i++) kind.push(k); });
      if (kind.length) { const g = build(allP, inst(p, 4), inst(q, 4), kind.length, sphere, inst(col, 3)); g.setAttribute('aKind', inst(kind, 1)); const m = new THREE.Mesh(g, mmat); m.receiveShadow = true; m.userData.far = 94; group.add(m); c.pl.push(m); c.f = kind.length; }
    } else S.forEach((T, k) => { if (!T.p.length) return; const q = new THREE.Mesh(build(ps[k], inst(T.p, 4), inst(T.q, 4), T.p.length / 4, sphere, inst(T.c, 3)), pmat); q.receiveShadow = true; q.userData.far = k > 3 ? 62 : 94; group.add(q); c.pl.push(q); c.f = (c.f ?? 0) + T.p.length / 4; });
    stat.total += c.n; stat.flowers += c.f ?? 0;
    return c;
  }
  const drop = c => { for (const g of c.g ?? []) g.dispose(); if (c.mesh) group.remove(c.mesh); for (const q of c.pl) { q.geometry.dispose(); group.remove(q); } stat.total -= c.n; stat.flowers -= c.f ?? 0; };
  const want = []; let ox = 1e9, oz = 1e9, job = null;
  // budget: 이번에 심을 수 있는 칸 수. 시작할 때는 전부, 노는 동안은 한 프레임에 2.5ms씩만 이어서 심습니다. 한 번에 한 칸을 다 심으면 걸을 때 화면이 멈칫합니다
  group.lod = (cam, budget = 1) => {
    if (hypot(cam.x - ox, cam.z - oz) > 5) {
      ox = cam.x; oz = cam.z; want.length = 0; const r = Math.ceil(FAR / CELL) + 1, ci = floor(cam.x / CELL), cj = floor(cam.z / CELL);
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) { const d = hypot((i + 0.5) * CELL - cam.x, (j + 0.5) * CELL - cam.z) - CELL * 0.71; if (d < FAR && !chunks.has(i + ',' + j) && job?.key !== i + ',' + j) want.push([d, i, j]); }
      want.sort((a, b) => b[0] - a[0]);
      for (const [k, c] of chunks) if (hypot(c.x - cam.x, c.z - cam.z) > FAR + 45) { drop(c); chunks.delete(k); }
    }
    const end = budget > 1 ? Infinity : performance.now() + 2.5;
    for (let k = 0; k < budget && (job || want.length);) {
      if (!job) { const [, i, j] = want.pop(); job = { key: i + ',' + j, run: plantChunk(i, j) }; }
      const r = job.run.next(); if (r.done) { chunks.set(job.key, r.value); job = null; k++; } else if (performance.now() > end) break;
    }
    const A = group.amount, far = FAR * A.far; plantFar.value = A.far;
    for (const c of chunks.values()) {
      if (!c.mesh) continue; const d = max(0, hypot(c.x - cam.x, c.z - cam.z) - CELL * 0.71);
      c.mesh.visible = d < far; for (const q of c.pl) q.visible = d < q.userData.far * A.far; if (!c.mesh.visible) continue;
      // d는 칸에서 가장 가까운 풀까지 거리의 아래 한계라, d가 NEAR 이상이면 그 칸의 모든 풀이 NEAR m 밖에 있습니다
      const g = c.g[d < (group.midFull ? GRASS_MID : GRASS_NEAR) ? 0 : d < GRASS_MID ? 1 : 2];
      g.instanceCount = Math.ceil(c.n * A.n * min(1, lerp(1.1, 0.09, smooth(9, 66 * A.far, d)) + 0.02));
      if (c.mesh.geometry !== g) c.mesh.geometry = g;
    }
    return want.length + (job ? 1 : 0);
  };
  group.userData = stat;
  // 설정의 '풀': n 포기 수 비율, far 보이는 거리 비율
  group.amount = { n: 1, far: 1 };
  // 설정의 '중간 거리 풀' 자세히: 2마디 단계를 쓰지 않고 MID m까지 가까운 모양으로 그립니다
  group.midFull = false;
  // 설정의 '꽃 묶어 그리기'. 바꾸면 심어 둔 칸을 모두 지우고 cam 둘레를 바로 다시 심습니다(만드는 방식이 달라서)
  group.merge = false;
  group.setMerge = (on, cam) => {
    if (group.merge === on) return; group.merge = on; if (!chunks.size && !job) return;
    for (const c of chunks.values()) drop(c); chunks.clear(); job = null; ox = oz = 1e9;
    const t0 = performance.now(); while (group.lod(cam, 12) > 0 && performance.now() - t0 < 400);
  };
  return group;
}
// 포기는 칸 안 아무 자리에서나 차례로 뽑혀 이미 뒤섞인 순서입니다. 정렬하지 않고 순번만 매깁니다(휴대폰에서 정렬이 한 프레임에 19ms 걸렸습니다)
function sortByRank(a, b) {
  const n = b.length / 4; for (let i = 0; i < n; i++) b[i * 4 + 1] = i / n;
}
