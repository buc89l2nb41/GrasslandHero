// 물가 식물: 떠 있는 연잎과 연꽃, 물속에서 흔들리는 물풀
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, COMMON, SOFT_NORMAL } from './shared.js';
import { rng, TAU, sin, cos, sqrt, hypot, height, waterY, riverUV, edge, onBridge, onDock, fbm, smooth } from './world.js';

const geo = (pos, col, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
// 한쪽이 갈라진 둥근 잎. 가운데는 오목하고 잎맥이 밝습니다
function pad() {
  const pos = [0, 0.002, 0], col = [1.15, 1.1, 0.9], idx = [], N = 20;
  for (let i = 0; i <= N; i++) { const a = 0.16 + i / N * (TAU - 0.32), w = 1 + 0.035 * sin(a * 5); for (const [r, y, c] of [[0.55, 0.006, i % 2 ? 0.95 : 1.1], [1, 0.02 + 0.014 * sin(a * 4), i % 2 ? 0.78 : 0.95]]) { pos.push(cos(a) * r * w, y, sin(a) * r * w); col.push(c, c, c * 0.9); } if (i) { const k = i * 2 + 1; idx.push(0, k, k - 2, k - 2, k, k - 1, k - 1, k, k + 1); } }
  return geo(pos, col, idx);
}
function lotus() {
  const l = []; for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 8; i++) { const a = (i + ring * 0.5) / 8 * TAU, r = [0.42, 0.32, 0.2][ring], y = [0.12, 0.24, 0.32][ring], w = 0.3, c = 0.82 + ring * 0.09; l.push(geo([0, 0.03, 0, cos(a - w) * r * 0.6, y * 0.55, sin(a - w) * r * 0.6, cos(a) * r, y, sin(a) * r, cos(a + w) * r * 0.6, y * 0.55, sin(a + w) * r * 0.6], [0.95, 0.9, 0.7, c, c * 0.9, c * 0.94, c, c * 0.72, c * 0.82, c, c * 0.9, c * 0.94], [0, 2, 1, 0, 3, 2])); }
  return mergeGeometries(l);
}
function weed(seed) {
  const R = rng(seed), l = []; for (let b = 0; b < 9; b++) { const a = R() * TAU, r = 0.22 * sqrt(R()), f = R() * TAU, h = 0.55 + 0.45 * R(), w = 0.018 + 0.016 * R(), pos = [], col = [], idx = []; for (let i = 0; i <= 5; i++) { const t = i / 5, q = 0.28 * t * t * h, ww = w * (1 - t * 0.75) * (1 + 0.35 * sin(i * 2.2)), x = cos(a) * r + cos(f) * q, z = sin(a) * r + sin(f) * q, c = 0.45 + 0.75 * t; for (const s of [-1, 1]) { pos.push(x - sin(f) * ww * s, t * h, z + cos(f) * ww * s); col.push(c, c, c); } if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } } l.push(geo(pos, col, idx)); }
  return mergeGeometries(l);
}
// float 1이면 물결을 따라 떠 있고, 0이면 뿌리는 바닥에 두고 흔들립니다
function material(float) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'waterplant' + float;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = COMMON + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip=instanceMatrix[3].xyz; ${float ? 'transformed.y+=.012*sin(uTime*1.1+ip.x*1.7+position.x*1.5)+.01*sin(uTime*.8+ip.z*2.+position.z*1.8);' : 'float sw=position.y*position.y; transformed.x+=sw*(.16*sin(uTime*.9+ip.x*.8+position.y*2.5)+.1); transformed.z+=sw*.12*sin(uTime*.7+ip.z*.9+position.y*2.);'}`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', float ? 'float faceDirection=1.; vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 nonPerturbedNormal=normal;' : SOFT_NORMAL);
  };
  return m;
}
export function makeWaterPlants() {
  const R = rng(909), pads = [], flowers = [], weeds = [[], []], o = new THREE.Object3D(), c = new THREE.Color(), group = new THREE.Group();
  const put = (l, x, y, z, s, col, tall = s) => { o.position.set(x, y, z); o.rotation.set(0, R() * TAU, 0); o.scale.set(s, tall, s); o.updateMatrix(); l.push([o.matrix.clone(), col]); };
  for (let i = 0; i < 26000; i++) {
    const x = -60 + R() * 256, z = -118 + R() * 168; if (edge(x, z) < 6 || onBridge(x, z, 1.5) || onDock(x, z, 0.3)) continue;
    const wy = waterY(x, z), d = wy - height(x, z); if (d < 0.28 || d > 2.3) continue; const run = riverUV(x, z)[2];
    const by = hypot(x - 108, z + 35) < 16 ? 1 : 0; // 나루터 둘레는 조금 더 우거지게
    if (d > 0.4 && R() < 0.30 * smooth(0.42, 0.6, fbm(x * 0.09 + 5, z * 0.09 + 9, 2)) + by * 0.16) for (let k = 0; k < 2 + R() * 4; k++) { const u = x + (R() - 0.5) * 2, v = z + (R() - 0.5) * 2, e = wy - height(u, v); if (e > 0.3 && !onBridge(u, v, 0.4)) put(weeds[k % 2], u, wy - e - 0.03, v, 0.8 + R() * 0.7, c.setHSL(0.2 + R() * 0.1, 0.5, 0.2 + R() * 0.1).clone(), Math.min(e * 0.92, 0.5 + R() * 1.1)); }
    if (run < 0.5 && d > 0.45 && d < 1.9 && R() < (by ? 0.14 : 0.022)) for (let k = 0, n = 6 + R() * 13, sp = 0.7 + n * 0.09; k < n; k++) {
      const a = R() * TAU, r = sp * sqrt(R()), u = x + cos(a) * r, v = z + sin(a) * r; if (onDock(u, v, 0.35) || (Math.abs(u - 105.4) < 1.1 && Math.abs(v + 36.2) < 2.6) || waterY(u, v) - height(u, v) < 0.2) continue;
      const s = 0.13 + 0.17 * R(), h = R(); if (pads.some(q => hypot(q[0].elements[12] - u, q[0].elements[14] - v) < s * 1.1)) continue; put(pads, u, wy + 0.012 + R() * 0.012, v, s, c.setHSL(h < 0.22 ? 0.11 + R() * 0.04 : 0.2 + R() * 0.07, 0.5, 0.3 + R() * 0.12).clone()); if (R() < 0.09) put(flowers, u + s, wy + 0.02, v, 0.34 + R() * 0.12, c.set(R() < 0.5 ? 0xfff4ee : 0xf6bccb).clone());
    }
  }
  const add = (g, m, l, shadow) => { if (!l.length) return; const q = new THREE.InstancedMesh(g, m, l.length); l.forEach(([mat, col], i) => { q.setMatrixAt(i, mat); q.setColorAt(i, col); }); q.castShadow = shadow; q.receiveShadow = true; group.add(q); };
  const fl = material(1), un = material(0); add(pad(), fl, pads, false); add(lotus(), fl, flowers, true); add(weed(3), un, weeds[0], false); add(weed(11), un, weeds[1], false);
  group.userData = { pads: pads.length, weeds: weeds[0].length + weeds[1].length }; return group;
}
