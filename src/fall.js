// 떨어지는 나뭇잎: 가까운 넓은잎나무에서 한 장씩 떨어져 좌우로 흔들리며 내려옵니다.
// 바람이 세게 지나갈 때 더 떨어지고, 땅에서는 잠시 누워 있다 사라지고, 강에서는 물에 떠서 흘러갑니다.
import * as THREE from 'three';
import { CELL } from './leaves.js';
import { U } from './shared.js';
import { TAU, sin, cos, hypot, lerp, smooth, max, min, floor, floorY, waterY, riverUV } from './world.js';

const MAX = 110, NEAR = 30; // 한꺼번에 있을 수 있는 잎 수, 잎을 떨구는 나무까지의 거리(m)
const rnd = (a = 1, b = 0) => b + (a - b) * Math.random();

// 가운데가 접히고 끝이 처진 잎 한 장 (길이 1)
function leafShape() {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  for (let i = 0; i <= 3; i++) for (const s of [-1, 0, 1]) {
    const t = i / 3; pos.push(s * 0.4, Math.abs(s) * 0.12 - 0.22 * t * t, t - 0.5); nor.push(-s * 0.25, 1, 0.3 * t); col.push(1, 1, 1);
    uv.push((CELL.one[0] + 0.5 + s * 0.4) / 2, (CELL.one[1] + lerp(0.02, 0.98, t)) / 2);
  }
  for (let i = 0; i < 3; i++) for (let s = 0; s < 2; s++) { const a = i * 3 + s; idx.push(a, a + 4, a + 1, a, a + 3, a + 4); }
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); return g;
}

// 셰이더의 gustAt과 같은 바람. 풀과 나무가 눕는 때에 잎도 같이 날립니다
function gust(x, z) {
  const { data, width: n } = U.uNoise.value.image, t = U.uTime.value;
  const at = (u, v, c) => data[((floor(v * n) & (n - 1)) * n + (floor(u * n) & (n - 1))) * 4 + c] / 255;
  return smooth(0.3, 0.78, at(x * 0.011 - t * 0.045, z * 0.011 - t * 0.02, 0) * 0.66 + at(x * 0.034 - t * 0.09, z * 0.034 - t * 0.03, 1) * 0.34);
}

// trees: { t 나무, clumps 잎 뭉치, size 잎 길이 } 목록, mats: 종류별 잎 재질
export function makeFalling(group, trees, mats) {
  const shape = leafShape(), o = new THREE.Object3D(), v = new THREE.Vector3(), col = new THREE.Color(), dry = new THREE.Color(0.80, 0.58, 0.20), list = [];
  o.rotation.order = 'YXZ';
  const meshes = mats.map(m => { const q = new THREE.InstancedMesh(shape, m, MAX); q.count = 0; q.receiveShadow = true; q.frustumCulled = false; q.setColorAt(0, col); group.add(q); return q; });
  let near = [], cx = 1e9, cz = 1e9, warm = false;
  const drop = e => {
    const c = e.clumps[floor(rnd(e.clumps.length))], a = rnd(TAU); v.set(c[0] + sin(a) * c[3] * 0.8, c[1] - c[3] * 0.4, c[2] + cos(a) * c[3] * 0.8).applyMatrix4(e.t.mat);
    list.push({ type: e.t.type, x: v.x, y: v.y, z: v.z, size: e.size * rnd(1.7, 1.15), col: e.t.col.clone().lerp(dry, Math.random() < 0.6 ? rnd(0.85, 0.4) : rnd(0.25)), yaw: rnd(TAU), way: rnd(TAU), ph: rnd(TAU), beat: rnd(2.7, 1.7), swing: rnd(1.0, 0.45), sink: rnd(0.85, 0.5), spin: rnd(1) < 0.3 ? rnd(5, 2.5) * (rnd() < 0.5 ? -1 : 1) : rnd(0.8, -0.8), age: 0, rest: 0, stay: rnd(9, 4), px: 0, rz: 0, lay: rnd(0.25, -0.25) });
  };
  const step = dt => {
    for (const e of near) if (list.length < MAX && Math.random() < dt * (0.12 + 0.75 * gust(e.t.x, e.t.z) ** 2) * (hypot(e.t.x - cx, e.t.z - cz) < 18 ? 2 : 1)) drop(e);
    for (let i = list.length - 1; i >= 0; i--) {
      const l = list[i]; l.age += dt;
      if (!l.rest) {
        // 잎이 옆으로 미끄러질 때는 천천히, 방향을 바꿀 때는 빨리 내려옵니다
        l.ph += l.beat * dt; const side = cos(l.ph), g = gust(l.x, l.z), start = min(1, l.age * 1.5), wind = 0.15 + 1.3 * g;
        l.x += (sin(l.way) * side * l.swing + 0.8 * wind) * start * dt; l.z += (cos(l.way) * side * l.swing + 0.45 * wind) * start * dt; l.y -= l.sink * (1.35 - 0.8 * side * side) * start * dt;
        l.yaw += l.spin * dt; l.px = side * 0.75; l.rz = sin(l.ph * 0.7 + 1) * 0.45;
        const fy = floorY(l.x, l.z), wy = waterY(l.x, l.z); l.wet = wy > fy; if (l.y <= max(fy, wy) + 0.025) { l.y = max(fy, wy) + 0.025; l.rest = 1e-6; }
      } else {
        l.rest += dt; const k = 1 - Math.exp(-7 * dt); l.px += (l.lay - l.px) * k; l.rz += (l.lay * 0.6 - l.rz) * k;
        if (l.wet) { // 물 위에서는 물길을 따라
          const a = riverUV(l.x - 0.6, l.z)[0], b = riverUV(l.x + 0.6, l.z)[0], c = riverUV(l.x, l.z - 0.6)[0], d = riverUV(l.x, l.z + 0.6)[0], q = hypot(b - a, d - c), f = riverUV(l.x, l.z)[2] * 0.55;
          if (q > 0.2 && q < 6) { l.x += (b - a) / q * f * dt; l.z += (d - c) / q * f * dt; } l.yaw += 0.25 * l.spin * dt * 0.4;
          const wy = waterY(l.x, l.z); if (floorY(l.x, l.z) < wy) l.y = wy + 0.045 + 0.008 * sin(l.age * 2.3); else l.wet = false;
        }
        if (l.rest > l.stay) list.splice(i, 1);
      }
    }
  };
  return (dt, cam) => {
    if (hypot(cam.x - cx, cam.z - cz) > 4) { cx = cam.x; cz = cam.z; near = trees.filter(e => hypot(e.t.x - cx, e.t.z - cz) < NEAR); }
    if (!warm && near.length) { warm = true; for (let i = 0; i < 240; i++) step(0.05); } // 시작할 때 이미 몇 장은 떠 있게
    step(min(dt, 0.1));
    const n = meshes.map(() => 0);
    for (const l of list) {
      // 멀리서도 한두 점으로 사라지지 않게 거리에 따라 조금 키웁니다
      const s = l.size * lerp(1, 2.3, smooth(5, 26, hypot(l.x - cam.x, l.z - cam.z))) * smooth(0, 0.35, l.age) * smooth(0, 0.8, l.rest ? l.stay - l.rest : 1); o.position.set(l.x, l.y, l.z); o.rotation.set(l.px, l.yaw, l.rz); o.scale.setScalar(max(s, 1e-4)); o.updateMatrix();
      const i = n[l.type]++; meshes[l.type].setMatrixAt(i, o.matrix); meshes[l.type].setColorAt(i, l.col);
    }
    meshes.forEach((m, i) => { m.count = n[i]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
    return list;
  };
}
