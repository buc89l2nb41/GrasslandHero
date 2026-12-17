// 용사: 관절 몸, 한손검과 방패, 망토(천 계산), 동작. 앞은 +z, 오른손은 -x 입니다.
import * as THREE from 'three';
import { textured } from './shared.js';
import { makeHeroBody } from './herobody.js';
import { rng, sin, cos, abs, max, min, PI, TAU, clamp, lerp, smooth, floorY, hypot } from './world.js';

const T = textured, V2 = (x, y) => new THREE.Vector2(x, y), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, roughness = 0.75, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const lathe = (pts, n = 20) => new THREE.LatheGeometry(pts.map(p => V2(...p)), n);
// 견습 용사의 검: 마을 대장장이가 만든 꾸밈없는 쇠검. 칼끝은 +y
function makeSword(M) {
  const g = new THREE.Group(), sh = new THREE.Shape();
  sh.moveTo(-0.027, 0); sh.lineTo(-0.023, 0.60); sh.lineTo(0, 0.74); sh.lineTo(0.023, 0.60); sh.lineTo(0.027, 0); sh.closePath();
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.0075, bevelSize: 0.011, bevelSegments: 1 }), T(std(0xd5dde6, 0.42, 0.72, { emissive: 0x141c26 }), 'iron', { k: 0.6, tone: 0.6 })); blade.position.set(0, 0.08, -0.001);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.50, 0.020), std(0x8793a1, 0.46, 0.7)); ridge.position.y = 0.34;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.026, 0.034), M.steel); guard.position.y = 0.068;
  const ends = [-1, 1].map(s => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), M.steel); e.position.set(s * 0.10, 0.068, 0); return e; });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0185, 0.15, 10), M.leather); grip.position.y = -0.015;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.027, 12, 10), M.steel); pom.position.y = -0.102;
  g.add(blade, ridge, guard, ...ends, grip, pom); g.traverse(o => { o.castShadow = true; }); return g;
}
// 둥근 나무 방패: 파랗게 칠한 널 다섯 장, 쇠 테와 가운데 혹, 금빛 해. 앞은 +z
function makeShield(M) {
  const g = new THREE.Group(), R0 = 0.265, put = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const bulge = r2 => 0.035 * (1 - r2 / (R0 * R0)), W = R0 * 2 / 5;
  for (let i = 0; i < 5; i++) { // 널 사이는 실제로 조금 벌어져 있습니다
    const x0 = -R0 + i * W + 0.002, x1 = x0 + W - 0.004, s = new THREE.Shape(), n = 8, h = x => Math.sqrt(max(0, R0 * R0 - x * x));
    for (let k = 0; k <= n; k++) { const x = lerp(x0, x1, k / n); k ? s.lineTo(x, h(x)) : s.moveTo(x, h(x)); } for (let k = n; k >= 0; k--) { const x = lerp(x0, x1, k / n); s.lineTo(x, -h(x)); }
    const q = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 1 });
    const front = q; front.translate(0, 0, bulge(((x0 + x1) / 2) ** 2) - 0.012); front.rotateZ(-PI / 2); put(front, M.paint).rotation.z = PI / 2; // 나뭇결이 널을 따라 세로로 흐르게
  }
  put(new THREE.CylinderGeometry(R0 * 0.97, R0 * 0.97, 0.008, 32).rotateX(PI / 2), M.oak, 0, 0, -0.016);
  put(new THREE.TorusGeometry(R0, 0.017, 8, 44), M.steel, 0, 0, 0.002).scale.z = 1.25;
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; put(new THREE.SphereGeometry(0.0075, 8, 6), M.steel, sin(a) * R0, cos(a) * R0, 0.023); }
  // 해: 칠한 널 위에 박은 금빛 햇살
  const rays = new THREE.Shape(); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = i % 2 ? 0.088 : i % 4 ? 0.135 : 0.165; i ? rays.lineTo(sin(a) * r, cos(a) * r) : rays.moveTo(sin(a) * r, cos(a) * r); } rays.closePath();
  put(new THREE.ExtrudeGeometry(rays, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 }), M.trim, 0, 0, 0.041);
  const boss = new THREE.SphereGeometry(0.068, 20, 10, 0, TAU, 0, PI / 2).rotateX(PI / 2); boss.scale(1, 1, 0.72); put(boss, M.steel, 0, 0, 0.042); put(new THREE.TorusGeometry(0.07, 0.008, 6, 26), M.steel, 0, 0, 0.044);
  for (const y of [-0.07, 0.075]) put(new THREE.TorusGeometry(0.058, 0.009, 5, 14, PI).rotateX(-PI / 2).rotateZ(0), M.leather, 0, y, -0.018); // 팔을 끼우는 가죽 끈
  return g;
}

// ---------- 망토 ----------
const LONG = 0.60; // 망토 길이(m). 허리띠를 살짝 덮습니다
class Cape {
  constructor(scene, chest, arms = []) {
    this.arms = arms.map(j => ({ j, c: V3() }));
    this.W = 9; this.H = 13; this.chest = chest; const n = this.W * this.H;
    this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.acc = 0; this.fresh = true;
    const g = new THREE.PlaneGeometry(1, 1, this.W - 1, this.H - 1); this.g = g;
    const c = document.createElement('canvas'); c.width = 512; c.height = 640; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    // 망토를 칠합니다. 염색하면 같은 그림을 천 색만 바꿔 다시 칠합니다
    const shade = (h, k, w = 0) => { const q = [h >> 16, h >> 8 & 255, h & 255].map(v => Math.round(min(255, v * k + (110 - v * k) * w))); return `rgb(${q})`; }, rgb = (h, k, w) => shade(h, k, w).slice(4, -1);
    this.paint = hex => { if (hex === this.hex) return; this.hex = hex; const R = rng(21); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, 512, 640);
    const gr = x.createLinearGradient(0, 0, 0, 640); gr.addColorStop(0, shade(hex, 1)); gr.addColorStop(0.75, shade(hex, 0.91)); gr.addColorStop(1, shade(hex, 0.98, 0.25)); x.fillStyle = gr; x.fillRect(0, 0, 512, 640);
    for (let i = 0; i < 260; i++) { const y = 640 - R() ** 2.4 * 120; x.fillStyle = `rgba(${R() < 0.5 ? '112,104,92' : rgb(hex, 0.9, 0.5)},${0.05 + R() * 0.12})`; x.beginPath(); x.ellipse(R() * 512, y, 4 + R() * 20, 2 + R() * 7, 0, 0, TAU); x.fill(); } // 밑단의 물 빠짐과 흙
    x.strokeStyle = `rgba(${rgb(hex, 0.42)},.75)`; x.lineWidth = 3; x.setLineDash([13, 8]); x.strokeRect(15, -20, 482, 632); x.setLineDash([]); // 꿰맨 자국
    x.save(); x.translate(256, 290); x.scale(1.3, 1.3); x.fillStyle = x.strokeStyle = '#d2a548'; x.beginPath(); x.arc(0, 0, 44, PI, 0); x.lineTo(44, 14); x.lineTo(-44, 14); x.fill();
    for (let i = 0; i < 9; i++) { x.save(); x.rotate(-PI / 2 + i / 8 * PI); x.beginPath(); x.moveTo(-9, -56); x.lineTo(0, i % 2 ? -84 : -102); x.lineTo(9, -56); x.fill(); x.restore(); }
    x.lineWidth = 9; x.lineCap = 'round'; for (const y of [28, 52, 76]) { x.beginPath(); for (let i = -96; i <= 96; i += 4) x.lineTo(i * (1 - (y - 28) * 0.003), y + sin(i * 0.065) * 8); x.stroke(); } x.restore();
    x.globalCompositeOperation = 'destination-out'; for (let i = 0, a = 0; a < 512; i++) { const w = 5 + R() * 16, h = 3 + R() ** 3 * 34; x.beginPath(); x.moveTo(a, 641); x.lineTo(a + w / 2, 640 - h); x.lineTo(a + w, 641); x.fill(); a += w; } // 올이 풀린 밑단
      x.globalCompositeOperation = 'source-over'; t.needsUpdate = true; this.yokeMat?.color.setHex(hex); }; this.paint(0x27529f);
    this.mesh = new THREE.Mesh(g, T(new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9, alphaTest: 0.5 }), 'cloth', { size: 0.17, k: 0.7, tone: 0.8 })); this.yoke();
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  yoke() { // 어깨를 덮는 덧천: 앞쪽 단추에서 어깨를 넘어 등까지. 펄럭이는 천은 이 밑에서 이어집니다
    const half = (a, b, c, d) => new THREE.CatmullRomCurve3([a, b, c, d, [-c[0], c[1], c[2]], [-b[0], b[1], b[2]], [-a[0], a[1], a[2]]].map(p => V3(...p)));
    const In = half([0.112, 0.112, 0.076], [0.102, 0.152, 0.005], [0.072, 0.158, -0.072], [0, 0.150, -0.112]), Out = half([0.160, 0.088, 0.074], [0.212, 0.118, 0.004], [0.208, 0.066, -0.108], [0, 0.030, -0.160]);
    const N = 40, K = 7, g = new THREE.PlaneGeometry(1, 1, N, K), p = g.attributes.position, a = V3(), b = V3();
    for (let i = 0; i <= N; i++) { In.getPoint(i / N, a); Out.getPoint(i / N, b); for (let j = 0; j <= K; j++) { const t = j / K, w = sin(t * PI), fold = 0.004 * sin(t * 13 + i * 0.16) * w; p.setXYZ(j * (N + 1) + i, lerp(a.x, b.x, t), lerp(a.y, b.y, t) + w * 0.010 + fold, lerp(a.z, b.z, t) - w * 0.006); } }
    g.computeVertexNormals(); const o = new THREE.Mesh(g, this.yokeMat = T(std(0x27529f, 0.9, 0, { side: THREE.DoubleSide }), 'cloth', { size: 0.12, k: 0.7, tone: 0.8 })); o.castShadow = o.receiveShadow = true; this.chest.add(o);
    for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.010, 14).rotateX(PI / 2 - 0.35), T(std(0x8a6f45, 0.45, 0.7), 'iron', { tone: 0.8 })); d.position.set(s * 0.138, 0.104, 0.084); d.castShadow = true; this.chest.add(d); }
  }
  anchor(i, j, out) { // 어깨에서 부채꼴로 퍼지는 기본 모양
    const u = i / (this.W - 1) * 2 - 1, t = j / (this.H - 1);
    return out.set(-u * (0.205 + 0.045 * t), 0.058 + 0.02 * u * u - t * LONG, -0.152 + 0.045 * u * u * (1 - t) - t * 0.05).applyMatrix4(this.chest.matrixWorld);
  }
  step(dt, time, pos, yaw, ground, surf = -99, swim = false) { // surf: 수면 높이. 물에 잠긴 천은 떠오릅니다
    const { W, H, p, q } = this, v = new THREE.Vector3(), h = 1 / 90;
    if (this.fresh || hypot(p[0] - pos.x, p[2] - pos.z) > 4) { this.fresh = false; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { this.anchor(i, j, v); const k = (j * W + i) * 3; p[k] = q[k] = v.x; p[k + 1] = q[k + 1] = v.y; p[k + 2] = q[k + 2] = v.z; } }
    this.acc = min(this.acc + dt, 0.05);
    const top = []; for (let i = 0; i < W; i++) top.push(this.anchor(i, 0, new THREE.Vector3()));
    const m = this.chest.matrixWorld.elements, flat = hypot(m[8], m[10]); // 등 쪽: 몸을 비틀면 같이 돕니다. 엎드리거나 구를 때는 처음 방향
    const bx = !swim && flat > 0.5 && m[5] > 0.3 ? -m[8] / flat : -sin(yaw), bz = !swim && flat > 0.5 && m[5] > 0.3 ? -m[10] / flat : -cos(yaw);
    const home = this.home ??= Array.from({ length: W * H }, () => V3()); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) this.anchor(i, j, home[j * W + i]); for (const a of this.arms) a.c.setFromMatrixPosition(a.j.matrixWorld);
    while (this.acc >= h) {
      this.acc -= h; time += h;
      for (let j = 1; j < H; j++) for (let i = 0; i < W; i++) {
        const k = (j * W + i) * 3, t = j / (H - 1), g = 0.5 + 0.5 * sin(time * 1.9 + i * 0.35 - j * 0.28), f = sin(time * 5.2 + i * 0.9 - j * 0.6);
        const ax = (0.9 * 3.2 * g + bx * 1.2) * t + f * 1.1 * t * bz, az = (0.5 * 3.2 * g + bz * 1.2) * t - f * 1.1 * t * bx, ay = -8.5 + g * 1.6 * t;
        const sunk = surf + 0.04 + 0.025 * sin(time * 2.6 + j * 0.8 + i * 0.5) - p[k + 1], wet = sunk > 0, keep = wet ? 0.93 : 0.972; // 물에 잠긴 천은 떠오르고 느리게 움직입니다
        for (let c = 0; c < 3; c++) { const a = c === 0 ? (wet ? bx * 2.5 * t : ax) : c === 1 ? (wet ? min(16, sunk * 70) : ay) : (wet ? bz * 2.5 * t : az), o = p[k + c]; p[k + c] = o + clamp((o - q[k + c]) * keep, -0.07, 0.07) + a * h * h; q[k + c] = o; }
        if (!wet) { const o = home[j * W + i], s = 0.05 - 0.032 * t; for (let c = 0; c < 3; c++) { const e = (o.getComponent(c) - p[k + c]) * s; p[k + c] += e; q[k + c] += e * 0.6; } } // 두툼한 천이라 제 모양으로 돌아오려 합니다
      }
      const link = (a, b, rest) => { const A = a * 3, B = b * 3, dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5; const e = (l - rest) / l, wa = a < W ? 0 : b < W ? 1 : 0.5, wb = b < W ? 0 : 1 - wa; p[A] += dx * e * wa; p[A + 1] += dy * e * wa; p[A + 2] += dz * e * wa; p[B] -= dx * e * wb; p[B + 1] -= dy * e * wb; p[B + 2] -= dz * e * wb; };
      for (let it = 0; it < 7; it++) {
        for (let i = 0; i < W; i++) { p[i * 3] = top[i].x; p[i * 3 + 1] = top[i].y; p[i * 3 + 2] = top[i].z; }
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, rw = (0.42 + 0.12 * j / (H - 1)) / (W - 1); if (i < W - 1 && j) link(k, k + 1, rw); if (j < H - 1) link(k, k + W, LONG / (H - 1)); if (j < H - 2) link(k, k + 2 * W, LONG / (H - 1) * 1.97); }
        // 몸통과 다리를 뚫지 않게 밀어냅니다.
        for (let k = W * 3; k < p.length; k += 3) {
          const y = p[k + 1] - pos.y, r = y > 1.0 ? 0.165 : 0.195, dx = p[k] - pos.x, dz = p[k + 2] - pos.z, lz = dx * -bx + dz * -bz, lx = dx * -bz + dz * bx;
          if (!swim && y > -0.2 && y < 1.5) { const d = hypot(lx, lz); const back = y > 0.95 ? 0.135 : 0.12; if (lz > -back && d < 0.6) { const e = (lz + back) * 0.7; p[k] += bx * e; p[k + 2] += bz * e; } else if (d < r && d > 1e-4) { const e = (r - d) / d; p[k] += dx * e; p[k + 2] += dz * e; } }
          if (!swim) { // 등: 몸을 숙이거나 젖혀도 천이 등 뒤에 남게 가슴을 기준으로 밀어냅니다
            const ex = p[k] - m[12], ey = p[k + 1] - m[13], ez = p[k + 2] - m[14], ly = ex * m[4] + ey * m[5] + ez * m[6], far = 0.138 - 0.03 * smooth(-0.1, -0.4, ly), e = ex * m[8] + ey * m[9] + ez * m[10] + far;
            if (e > 0 && e < 0.45 && ly > -0.45) { p[k] -= m[8] * e; p[k + 1] -= m[9] * e; p[k + 2] -= m[10] * e; }
          }
          for (const { c } of this.arms) { const ex = p[k] - c.x, ey = p[k + 1] - c.y, ez = p[k + 2] - c.z, d2 = ex * ex + ey * ey + ez * ez; if (d2 < 0.0121) { const e = 0.11 - Math.sqrt(d2); p[k] += bx * e; p[k + 2] += bz * e; q[k] += bx * e; q[k + 2] += bz * e; } } // 팔꿈치와 손이 뒤로 가면 천을 뒤로 밉니다
          if (p[k + 1] < ground + 0.04) p[k + 1] = ground + 0.04;
        }
      }
    }
    this.g.attributes.position.array.set(p); this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals();
  }
}

// ---------- 동작 ----------
const JOINTS = ['spine', 'chest', 'neck', 'armR', 'foreR', 'handR', 'armL', 'foreL', 'shield', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL'];
const GUARD = { spine: [0.05, -0.12, 0], chest: [0, -0.1, 0], armR: [0.35, 0, -0.32], foreR: [-1.0, 0, 0], handR: [0.35, 0, 0], armL: [-0.28, -0.35, 0.22], foreL: [-1.05, 0, 0], shield: [0.95, 0, 0], thighR: [0.18, 0, -0.08], shinR: [0.22, 0, 0], thighL: [-0.26, 0, 0.08], shinL: [0.3, 0, 0], hip: -0.035 };
const RELAX = { spine: [0.02, 0, 0], armR: [0.12, 0, -0.2], foreR: [-0.38, 0, 0], handR: [0.75, 0, 0], armL: [0.02, 0, 0.2], foreL: [-0.45, 0, 0], shield: [0.4, 0, 0], thighR: [0.03, 0, -0.05], shinR: [0.06, 0, 0], thighL: [-0.05, 0, 0.05], shinL: [0.08, 0, 0], hip: -0.008 };
const BLOCK = { spine: [0.16, -0.1, 0], chest: [0.05, -0.15, 0], neck: [-0.15, 0.2, 0], armR: [0.65, 0, -0.5], foreR: [-1.35, 0, 0], handR: [0.5, 0, 0], armL: [-1.05, -1.15, 0.1], foreL: [-1.15, 0, 0], shield: [0.35, 0, 0], thighR: [0.42, 0, -0.14], shinR: [0.5, 0, 0], thighL: [-0.62, 0, 0.1], shinL: [0.72, 0, 0], hip: -0.1 };
const legs = (lead, deep) => ({ thighR: [0.45 * deep, 0, -0.1], shinR: [0.45 * deep, 0, 0], thighL: [-0.75 * deep * lead, 0, 0.08], shinL: [0.75 * deep, 0, 0], hip: -0.12 * deep });
// 공격 열쇠 동작: [시간, 자세]. 슬라임(키 약 0.6m)을 치도록 첫째는 칼끝이 0.4~0.6m까지 내려 베고, 둘째는 허리를 숙여 0.55m쯤으로 옆을 벱니다
export const ATTACKS = [
  { time: 0.46, hit: [0.175, 0.28], arc: 2.5, reach: 2.15, dmg: 1, push: 5, keys: [
    [0, { ...legs(0.6, 0.6), spine: [0.05, -0.55, 0], chest: [0, -0.55, 0], neck: [0, 0.8, 0], armR: [-2.0, 0, -1.35], foreR: [-0.8, 0, 0], handR: [0.5, 0, 0], armL: [-0.5, 0, 0.5], foreL: [-1.1, 0, 0], shield: [0.8, 0, 0] }],
    [0.12, { ...legs(0.6, 0.7), spine: [0.08, -0.62, 0], chest: [0, -0.62, 0], neck: [0, 0.9, 0], armR: [-1.95, 0, -1.5], foreR: [-0.7, 0, 0], handR: [0.6, 0, 0], armL: [-0.5, 0, 0.5], foreL: [-1.1, 0, 0], shield: [0.8, 0, 0] }],
    [0.25, { ...legs(1, 1), spine: [0.5, 0.45, 0], chest: [0.15, 0.5, 0], neck: [0, -0.6, 0], armR: [-0.9, 0, 0.55], foreR: [-0.12, 0, 0], handR: [1.4, 0, 0], armL: [0.45, 0, 0.6], foreL: [-0.9, 0, 0], shield: [0.8, 0, 0] }],
    [0.46, { ...legs(1, 0.8), spine: [0.15, 0.5, 0], chest: [0.05, 0.5, 0], neck: [0, -0.7, 0], armR: [-0.95, 0, 0.8], foreR: [-0.6, 0, 0], handR: [0.9, 0, 0], armL: [0.35, 0, 0.5], foreL: [-0.9, 0, 0], shield: [0.8, 0, 0] }]] },
  { time: 0.44, hit: [0.15, 0.26], arc: 2.5, reach: 2.15, dmg: 1, push: 5, keys: [
    [0, { ...legs(1, 0.8), spine: [0.4, 0.6, 0], chest: [0.05, 0.6, 0], neck: [0, -0.8, 0], armR: [-0.95, 0, 1.0], foreR: [-1.0, 0, 0], handR: [0.8, 0, 0], armL: [0.4, 0, 0.5], foreL: [-0.9, 0, 0], shield: [0.8, 0, 0] }],
    [0.09, { ...legs(1, 0.8), spine: [0.4, 0.65, 0], chest: [0.05, 0.6, 0], neck: [0, -0.8, 0], armR: [-1.0, 0, 1.05], foreR: [-1.0, 0, 0], handR: [0.8, 0, 0], armL: [0.4, 0, 0.5], foreL: [-0.9, 0, 0], shield: [0.8, 0, 0] }],
    [0.23, { ...legs(0.8, 1), spine: [0.45, -0.5, 0], chest: [0.15, -0.55, 0], neck: [0, 0.8, 0], armR: [-1.1, 0, -1.25], foreR: [-0.1, 0, 0], handR: [1.6, 0, 0], armL: [-0.4, 0, 0.8], foreL: [-0.9, 0, 0], shield: [0.8, 0, 0] }],
    [0.44, { ...legs(0.8, 0.8), spine: [0.08, -0.5, 0], chest: [0, -0.5, 0], neck: [0, 0.8, 0], armR: [-1.7, 0, -1.35], foreR: [-0.5, 0, 0], handR: [0.8, 0, 0], armL: [-0.4, 0, 0.6], foreL: [-1.0, 0, 0], shield: [0.8, 0, 0] }]] },
  { time: 0.66, hit: [0.305, 0.40], arc: 1.9, reach: 2.5, dmg: 2, push: 9, hop: 0.42, keys: [
    [0, { ...legs(0.7, 0.8), spine: [-0.1, -0.2, 0], chest: [-0.1, -0.2, 0], armR: [-2.4, 0, -0.3], foreR: [-0.9, 0, 0], handR: [0.4, 0, 0], armL: [-0.7, 0, 0.6], foreL: [-1, 0, 0], shield: [0.8, 0, 0] }],
    [0.2, { thighR: [0.5, 0, -0.1], shinR: [1.1, 0, 0], thighL: [-0.9, 0, 0.1], shinL: [1.2, 0, 0], hip: 0.02, spine: [-0.25, -0.15, 0], chest: [-0.2, -0.15, 0], neck: [0.2, 0.2, 0], armR: [-3.05, 0, -0.15], foreR: [-0.7, 0, 0], handR: [0.2, 0, 0], armL: [-1.2, 0, 0.5], foreL: [-0.9, 0, 0], shield: [0.8, 0, 0] }],
    [0.34, { ...legs(1.2, 1.35), spine: [0.5, 0.08, 0], chest: [0.3, 0.08, 0], neck: [-0.4, 0, 0], armR: [-0.95, 0, 0.1], foreR: [-0.08, 0, 0], handR: [1.1, 0, 0], armL: [0.7, 0, 0.5], foreL: [-0.8, 0, 0], shield: [0.8, 0, 0] }],
    [0.66, { ...legs(1.2, 1.2), spine: [0.42, 0.08, 0], chest: [0.25, 0.08, 0], neck: [-0.3, 0, 0], armR: [-0.8, 0, 0.1], foreR: [-0.3, 0, 0], handR: [0.9, 0, 0], armL: [0.5, 0, 0.5], foreL: [-0.8, 0, 0], shield: [0.8, 0, 0] }]] },
];
// 마법: [시간, 자세]. 파이어볼은 칼을 허리 뒤로 당겼다 찌르고, 번개는 하늘로 치켜들었다 겨눕니다
const DRAW = { ...legs(0.6, 0.8), spine: [0.06, -0.32, 0], chest: [0, -0.34, 0], neck: [0, 0.62, 0], armR: [0.45, 0, -0.35], foreR: [-1.75, 0, 0], handR: [1.25, 0, 0], armL: [-0.95, 0, 0.35], foreL: [-0.7, 0, 0], shield: [0.7, 0, 0] };
const THRUST = { ...legs(1.15, 1.1), spine: [0.24, 0.16, 0], chest: [0.06, 0.16, 0], neck: [-0.18, -0.3, 0], armR: [-1.68, 0, 0.18], foreR: [-0.06, 0, 0], handR: [1.45, 0, 0], armL: [0.5, 0, 0.55], foreL: [-0.8, 0, 0], shield: [0.8, 0, 0] };
const RAISE = { ...legs(0.5, 0.35), spine: [-0.14, -0.08, 0], chest: [-0.12, -0.06, 0], neck: [-0.08, 0.1, 0], armR: [-2.95, 0, -0.12], foreR: [-0.08, 0, 0], handR: [1.45, 0, 0], armL: [0.05, 0, 0.75], foreL: [-0.6, 0, 0], shield: [0.7, 0, 0] };
export const CASTS = { fire: [[0, DRAW], [0.15, DRAW], [0.23, THRUST], [0.40, THRUST], [0.52, GUARD]], bolt: [[0, RAISE], [0.22, RAISE], [0.31, THRUST], [0.50, THRUST], [0.62, GUARD]] };
const ZERO = [0, 0, 0];
function mix(a, b, t) { const o = { hip: lerp(a.hip ?? 0, b.hip ?? 0, t) }; for (const j of JOINTS) { const p = a[j] ?? ZERO, q = b[j] ?? ZERO; o[j] = [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)]; } return o; }
// 걸음: 속도에 맞춰 보폭과 빠르기를 정합니다. 디딘 발이 땅에서 미끄러지지 않도록 '디딘 동안 간 거리 = 보폭'이 되게 합니다
export function gait(sp) { const k = smooth(1.6, 4.4, sp), st = lerp(0.60, 0.25, k), reach = lerp(0.30, 0.67, smooth(0, 2.2, sp)); return { k, st, reach, rate: TAU * sp * st / reach }; }
// 위상 0에 오른발이, PI에 왼발이 땅에 닿습니다
export function runPose(phase, k, armed = true) { // k: 0 걷기, 1 달리기. 다리는 stride()가 맡습니다
  const c = cos(phase - 0.25), a = lerp(0.42, 0.62, k), low = lerp(phase, phase - 0.75, k), R = { arm: lerp(0.04, 0.22, k) + c * a * (armed ? 0.8 : 1), fore: lerp(-0.35, -1.22, k) + c * 0.22 * k };
  return {
    hip: (lerp(-0.030, -0.052, k) - lerp(0.016, 0.046, k) * cos(low * 2)) / 0.9, spine: [lerp(0.04, 0.20, k), -c * lerp(0.05, 0.10, k), 0], chest: [lerp(0.01, 0.07, k), -c * lerp(0.08, 0.20, k), 0], neck: [-0.20 * k, c * 0.2, 0],
    thighR: [-0.25, 0, -0.03], shinR: [0.45, 0, 0], footR: [0, 0, 0], thighL: [-0.25, 0, 0.03], shinL: [0.45, 0, 0], footL: [0, 0, 0],
    armR: [R.arm, 0, lerp(-0.22, -0.30, k)], foreR: [R.fore, 0, 0], handR: armed ? [lerp(0.80, -1.30 - R.arm - R.fore, k), 0, 0] : ZERO, // 달릴 때는 칼끝을 위로 세워 듭니다
    armL: [lerp(0.04, 0.10, k) - c * a * 0.85, 0, armed ? 0.28 : 0.14], foreL: [lerp(-0.45, -1.15, k) - c * 0.25 * k, 0, 0], shield: [0.75, 0, 0],
  };
}
// 한 발이 지나는 길. u: 0 닿음 ~ st 떨어짐 ~ 1 다시 닿음. 돌려주는 값은 발목의 [나아가는 쪽 자리, 처음보다 뜬 높이, 발 기울기(+는 뒤꿈치가 들림)]
function stride(u, g, leg) {
  const { k, st, reach } = g, f = leg.f0, front = lerp(0.11, 0.04, k) + reach / 2, off = lerp(0.62, 0.88, k);
  const down = v => { const toe = front - reach * v, p = v < 0.45 ? -0.16 * (1 - smooth(0, 0.25, v)) : off * smooth(0.42, 1.06, v); return p <= 0 ? [toe - f.z, 0, p] : [toe - (f.y * sin(p) + f.z * cos(p)), leg.T.y - (f.y * cos(p) - f.z * sin(p)) - leg.A.y, p]; };
  if (u <= st) return down(u / st);
  const a = down(0.9), b = down(1), e = down(0), w = 1 - st, mid = (s, z, y, p) => [st + w * s, z, y, p], y = lerp(0.36, 1, k);
  const K = [[st * 0.9, ...a], [st, ...b], mid(0.22, lerp(-0.26, -0.43, k), 0.30 * y, lerp(0.75, 1.40, k)), mid(0.48, lerp(-0.02, -0.12, k), 0.40 * y, lerp(0.40, 0.95, k)), mid(0.70, lerp(0.18, 0.20, k), 0.31 * y, lerp(0.05, 0.30, k)), mid(0.88, lerp(0.30, 0.33, k), 0.12 * y, -0.12), [1, ...e], [1 + st * 0.08, ...down(0.08)]];
  let i = 1; while (i < K.length - 3 && u > K[i + 1][0]) i++;
  const A = K[i - 1], B = K[i], C = K[i + 1], E = K[i + 2], h = C[0] - B[0], t = (u - B[0]) / h, t2 = t * t, t3 = t2 * t;
  return [1, 2, 3].map(c => { const m0 = (C[c] - A[c]) / (C[0] - A[0]) * h, m1 = (E[c] - B[c]) / (E[0] - B[0]) * h; return (2 * t3 - 3 * t2 + 1) * B[c] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * C[c] + (t3 - t2) * m1; });
}

// ---------- 헤엄 ----------
// 개구리헤엄 한 바퀴: 뻗고 미끄러지기 → 팔로 물 가르기 → 모으기 → 차면서 뻗기
const both = (arm, fore, thigh, shin, foot) => ({ spine: [-0.08, 0, 0], chest: [-0.12, 0, 0], neck: [-0.8, 0, 0], armR: [arm[0], 0, -arm[1]], armL: [arm[0], 0, arm[1]], foreR: [fore, 0, 0], foreL: [fore, 0, 0], shield: ZERO, thighR: [thigh[0], 0, -thigh[1]], thighL: [thigh[0], 0, thigh[1]], shinR: [shin, 0, 0], shinL: [shin, 0, 0], footR: [foot, 0, 0], footL: [foot, 0, 0] });
const STROKE = [[0, both([-2.95, 0.12], -0.08, [0.05, 0.05], 0.1, 0.9)], [0.2, both([-2.95, 0.15], -0.08, [0.05, 0.05], 0.1, 0.9)], [0.45, both([-2.3, 1.35], -0.35, [0, 0.1], 0.35, 0.7)], [0.64, both([-1.7, 0.45], -1.9, [-0.75, 0.55], 1.75, 0.1)], [0.84, both([-2.7, 0.2], -0.6, [-0.15, 0.65], 0.35, 0.2)], [1, both([-2.95, 0.12], -0.08, [0.05, 0.05], 0.1, 0.9)]];
function strokePose(u) { let i = 0; while (i < STROKE.length - 2 && u > STROKE[i + 1][0]) i++; return mix(STROKE[i][1], STROKE[i + 1][1], smooth(STROKE[i][0], STROKE[i + 1][0], u)); }
// 물속에서 팔이 젓는 길 (한쪽 팔, 시간 순서). 손목의 [몸 가운데에서 옆으로, 수면에서 깊이, 어깨에서 앞으로](m)와 손바닥이 보는 쪽 [바깥, 위, 앞]
// 모아 뻗고 미끄러지기 → 손바닥을 바깥으로 돌려 물 가르기 → 팔꿈치를 굽혀 당기기 → 가슴 밑에서 모으기 → 다시 찌르기
const PULL = [[0, 0.085, 0.13, 0.46, 0.1, -1, 0], [0.18, 0.090, 0.14, 0.46, 0.4, -0.9, 0], [0.34, 0.30, 0.16, 0.37, 0.75, -0.4, -0.6], [0.48, 0.44, 0.22, 0.20, 0.3, -0.1, -1], [0.60, 0.33, 0.30, 0.07, -0.5, -0.1, -0.9], [0.70, 0.19, 0.27, 0.14, -0.8, -0.5, -0.3], [0.80, 0.145, 0.19, 0.28, -0.4, -0.9, 0], [0.90, 0.110, 0.145, 0.41, 0, -1, 0]];
function pullAt(u) { // 끊기지 않게 잇는 곡선
  const n = PULL.length, at = i => { const r = ((i % n) + n) % n, k = PULL[r]; return [k[0] + (i - r) / n, k]; }; let i = n - 1; while (i > 0 && u < PULL[i][0]) i--;
  const [ta, a] = at(i - 1), [tb, b] = at(i), [tc, c] = at(i + 1), [td, d] = at(i + 2), h = tc - tb, t = (u - tb) / h, t2 = t * t, t3 = t2 * t;
  return [1, 2, 3, 4, 5, 6].map(q => (2 * t3 - 3 * t2 + 1) * b[q] + (t3 - 2 * t2 + t) * (c[q] - a[q]) / (tc - ta) * h + (3 * t2 - 2 * t3) * c[q] + (t3 - t2) * (d[q] - b[q]) / (td - tb) * h);
}
function treadPose(t) { // 제자리에서 물장구치며 떠 있기
  const a = sin(t * 3.4), b = cos(t * 3.4);
  return { spine: [0.06, a * 0.04, 0], chest: [0, a * 0.05, 0], neck: [-0.06, 0, 0], armR: [-0.55 + b * 0.3, 0, -0.95 - a * 0.16], armL: [-0.55 + b * 0.3, 0, 0.95 + a * 0.16], foreR: [-0.6 + a * 0.2, 0, 0], foreL: [-0.6 + a * 0.2, 0, 0], shield: ZERO, thighR: [-0.5 + a * 0.4, 0, -0.2], thighL: [-0.5 - a * 0.4, 0, 0.2], shinR: [0.85 + b * 0.45, 0, 0], shinL: [0.85 - b * 0.45, 0, 0], footR: [0.5, 0, 0], footL: [0.5, 0, 0] };
}
const JUMP = { spine: [0.18, 0, 0], neck: [-0.1, 0, 0], armR: [-0.7, 0, -1.15], foreR: [-0.55, 0, 0], handR: [0.6, 0, 0], armL: [-0.8, 0, 1.0], foreL: [-0.7, 0, 0], shield: [0.6, 0, 0], thighR: [-0.85, 0, -0.06], shinR: [1.05, 0, 0], thighL: [0.1, 0, 0.06], shinL: [0.6, 0, 0], footR: [0.4, 0, 0], footL: [0.6, 0, 0] };

// 급히 멈출 때: 앞발을 뻗어 버티고 몸은 뒤로, 팔은 벌려 균형을 잡습니다 (오른발이 앞)
const BRAKE = { hip: -0.09, spine: [-0.02, 0.10, 0], chest: [0.04, 0.08, 0], neck: [0, 0, 0], thighR: [-0.66, 0, -0.07], shinR: [0.30, 0, 0], footR: [0.1, 0, 0], thighL: [0.30, 0, 0.10], shinL: [0.72, 0, 0], footL: [0.2, 0, 0], armR: [0.30, 0, -0.62], foreR: [-0.75, 0, 0], handR: [0.6, 0, 0], armL: [-0.35, 0, 0.62], foreL: [-0.8, 0, 0], shield: [0.7, 0, 0] };
// 통나무에 앉기: 팔뚝을 허벅지에 얹고 쉬다가, 이따금 두 손을 불 쪽으로 내밀어 쬡니다
const VAULT = { ...JUMP, spine: [0.34, 0, 0], thighR: [-1.45, 0, -0.10], shinR: [1.55, 0, 0], thighL: [-1.05, 0, 0.10], shinL: [1.50, 0, 0] }; // 통나무를 넘을 때: 두 무릎을 접어 올립니다
const SIT = { spine: [0.20, 0, 0], chest: [0.12, 0, 0], neck: [-0.16, 0, 0], armR: [-0.42, 0, -0.16], foreR: [-0.95, 0, 0], handR: ZERO, armL: [-0.36, 0, 0.18], foreL: [-1.02, 0, 0], shield: ZERO, thighR: [-1.52, 0, -0.16], shinR: [1.22, 0, 0], thighL: [-1.50, 0, 0.20], shinL: [1.34, 0, 0] };
const WARM = { ...SIT, spine: [0.27, 0, 0], armR: [-0.92, 0, -0.04], foreR: [-0.62, 0, 0], armL: [-0.90, 0, 0.04], foreL: [-0.66, 0, 0] };
const flipLegs = P => ({ ...P, thighR: [P.thighL[0], 0, -P.thighL[2]], thighL: [P.thighR[0], 0, -P.thighR[2]], shinR: P.shinL, shinL: P.shinR, footR: P.footL, footL: P.footR, spine: [P.spine[0], -P.spine[1], 0], chest: [P.chest[0], -P.chest[1], 0] });
const BRAKE2 = flipLegs(BRAKE), wrap = a => Math.atan2(sin(a), cos(a));
const spring = (o, to, k, c, dt) => { for (let n = Math.ceil(dt / 0.012), h = dt / n, i = 0; i < n; i++) { o.v += ((to - o.x) * k - o.v * c) * h; o.x += o.v * h; } return o.x; };

export class Hero {
  constructor(scene) {
    const b = makeHeroBody();
    Object.assign(this, b); this.cur = mix(RELAX, RELAX, 0); scene.add(this.root);
    this.sword = makeSword(this.M); this.sword.rotation.x = PI / 2; this.sword.position.set(0, 0, 0.015); this.J.handR.add(this.sword);
    const s = new THREE.Group(); s.position.set(0.085, -0.12, 0); this.J.foreL.add(s); this.J.shield = s;
    const shield = makeShield(this.M); shield.rotation.y = PI / 2; shield.scale.setScalar(0.98); s.add(shield); this.shieldMesh = shield; this.swim = this.air = this.stowed = false; this.prone = 0; this.swimT = 0; this.surf = -99;
    this.cape = new Cape(scene, this.J.chest, [this.J.foreR, this.J.handR, this.J.foreL, this.J.handL]);
    this.pos = V3(0.6, 0, 17); this.pos.y = floorY(0.6, 17); this.yaw = PI; this.vel = V3(0, 0, 0); this.phase = 0; this.state = 'idle'; this.t = 0; this.combo = 0; this.hp = 10; this.maxHp = 10;
    // 살아 있는 느낌: 시선(gaze는 바라볼 자리), 속도가 바뀔 때의 기울기, 급정거
    this.flow = this.go = 0; this.dir = { x: 0, z: 1 }; this.gaze = null; this.push = this.turn = this.wasPush = this.brake = this.gazeW = this.torso = this.planted = this.weight = 0; this.old = V3(); this.acc = { f: 0, s: 0 }; this.gy = { x: 0, v: 0 }; this.gp = { x: 0, v: 0 }; this.tf = { x: 0, v: 0 }; this.ts = { x: 0, v: 0 };
    this.land = (x, z) => { const s = sin(this.yaw), c = cos(this.yaw); return floorY(this.pos.x + x * c + z * s, this.pos.z - x * s + z * c) - this.pos.y; };
    this.hop = 0; this.roll = 0; this.combat = 0; this.tip = V3(); this.hilt = V3(); this.lean = 0;
  }
  stow(on) { // 헤엄칠 때는 검과 방패를 등에 멥니다
    if (on === this.stowed) return; this.stowed = on; const a = this.sword, b = this.shieldMesh;
    if (on) { this.J.chest.add(a, b); a.position.set(-0.15, 0.22, -0.20); a.rotation.set(0, 0, PI + 0.42); b.position.set(0, -0.08, -0.235); b.rotation.set(0, PI, 0); }
    else { this.J.handR.add(a); this.J.shield.add(b); a.position.set(0, 0, 0.015); a.rotation.set(PI / 2, 0, 0); b.position.set(0, 0, 0); b.rotation.set(0, PI / 2, 0); }
  }
  // 앉을 때 검과 방패를 통나무에 기대어 두고, 일어날 때 다시 듭니다. 손이 닿은 순간에 손과 자리 사이를 짧게 잇습니다
  lay(s) {
    if (!!s === !!this.laid) return; this.laid = s; const J = this.J, g = this.gear = [], aim = (o, parent, P, Q) => { parent.attach(o); g.push({ o, p: o.position.clone(), q: o.quaternion.clone(), P, Q }); }; this.gearT = 0;
    if (!s) { aim(this.sword, J.handR, V3(0, 0, 0.015), new THREE.Quaternion().setFromEuler(new THREE.Euler(PI / 2, 0, 0))); aim(this.shieldMesh, J.shield, V3(0, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, PI / 2, 0))); return; }
    const S = this.spots(s); aim(this.sword, this.root, S.sword.P, S.sword.Q); aim(this.shieldMesh, this.root, S.shield.P, S.shield.Q);
  }
  // 통나무에 기대 둘 자리 (용사 기준). hold는 손으로 잡는 곳: 검은 손잡이, 방패는 위쪽 테두리
  spots(s) {
    if (this.spotOf?.s === s) return this.spotOf;
    // 땅에 닿는 점 z에서 통나무(축 높이 h, 굵기 r)에 기대는 기울기
    const h = s.y - floorY(s.x, s.z), lean = (z, r) => Math.acos(clamp(r / hypot(z, h))) - Math.atan2(h, z), low = (x, z) => { const c = cos(s.yaw), n = sin(s.yaw); return floorY(s.x + x * c + z * n, s.z - x * n + z * c) - floorY(s.x, s.z); };
    const a = lean(0.35, s.r + 0.02), b = lean(0.37, s.r + 0.045), q = 0.275, Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
    const sw = V3(-0.43, low(-0.43, 0.35) + 0.79 * cos(a), 0.35 - 0.79 * sin(a)), sh = V3(0.50, low(0.5, 0.37) + q * cos(b), 0.37 - q * sin(b));
    return this.spotOf = { s, sword: { P: sw, Q: Q(PI - a, 0.25, 0), hold: sw.clone().add(V3(0, 0.07, 0)) }, shield: { P: sh, Q: Q(-b, 0, 0.2), hold: sh.clone().add(V3(-0.02, 0.24 * cos(b), -0.24 * sin(b))) } };
  }
  // 앉은 채로 손목을 용사 기준 자리 at으로 뻗습니다 (w: 얼마나 뻗을지)
  grasp(S, at, w) {
    const J = this.J, T = this.tmp ??= { C: new THREE.Quaternion(), q: new THREE.Quaternion(), A: new THREE.Quaternion(), F: new THREE.Quaternion(), m: new THREE.Matrix4(), v: Array.from({ length: 9 }, () => V3()) }, [to, up, fo, pole, x, y, z, n, sh] = T.v, e = S === 'R' ? -1 : 1;
    T.C.copy(J.spine.quaternion).multiply(J.chest.quaternion).invert();
    const arm = J['arm' + S], fore = J['fore' + S], L1 = fore.position.length(), L2 = this.reach[S]; arm.getWorldPosition(sh); this.root.worldToLocal(sh);
    to.copy(at).sub(sh); const d = clamp(to.length(), 0.12, (L1 + L2) * 0.985); to.normalize();
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(max(0, L1 * L1 - a * a)); pole.set(e * 0.8, 0.1, -0.6); pole.addScaledVector(to, -pole.dot(to)).normalize(); // 팔꿈치는 바깥 뒤쪽으로
    up.copy(to).multiplyScalar(a).addScaledVector(pole, h); fo.copy(to).multiplyScalar(d).sub(up).normalize(); up.normalize();
    y.copy(up).negate(); z.copy(pole).negate(); z.addScaledVector(y, -z.dot(y)).normalize(); x.crossVectors(y, z); T.A.setFromRotationMatrix(T.m.makeBasis(x, y, z)).multiply(this.straight['arm' + S]);
    y.copy(fo).negate(); z.crossVectors(x, y).normalize(); T.F.setFromRotationMatrix(T.m.makeBasis(x, y, z));
    n.set(-e, 0, 0.3); const t = clamp(Math.atan2(n.dot(z) * e, -n.dot(x) * e), -1.25, 1.25); T.F.multiply(T.q.setFromAxisAngle(sh.set(0, 1, 0), t)).multiply(this.straight['fore' + S]); // 손바닥이 잡을 것을 보게
    T.q.copy(T.A).invert().multiply(T.F); fore.quaternion.slerp(T.q, w); T.q.copy(T.C).multiply(T.A); arm.quaternion.slerp(T.q, w);
  }
  carry(dt) { if (!this.gear) return; this.gearT = min(1, this.gearT + dt / 0.24); const e = smooth(0, 1, this.gearT); for (const g of this.gear) { g.o.position.lerpVectors(g.p, g.P, e); g.o.quaternion.slerpQuaternions(g.q, g.Q, e); } if (this.gearT >= 1) this.gear = null; }
  // 헤엄치는 팔: 손목이 물속의 정해진 길을 지나게 어깨와 팔꿈치를 맞춥니다. tilt: 몸이 엎드린 기울기, roll: 옆으로 기운 정도
  paddle(w, tilt, roll) {
    const J = this.J, T = this.tmp ??= { C: new THREE.Quaternion(), q: new THREE.Quaternion(), A: new THREE.Quaternion(), F: new THREE.Quaternion(), m: new THREE.Matrix4(), v: Array.from({ length: 9 }, () => V3()) }, [to, up, fo, pole, x, y, z, n, sh] = T.v, k = pullAt(this.swimT % 1);
    T.C.setFromAxisAngle(z.set(0, 0, 1), roll).multiply(T.q.setFromAxisAngle(x.set(1, 0, 0), tilt)).multiply(J.spine.quaternion).multiply(J.chest.quaternion).invert(); // 몸 기준(앞 +z) → 가슴 기준
    for (const [S, e] of [['R', -1], ['L', 1]]) {
      const arm = J['arm' + S], fore = J['fore' + S], L1 = fore.position.length(), L2 = this.reach[S]; arm.getWorldPosition(sh); const c = cos(this.yaw), s = sin(this.yaw), side = (sh.x - this.root.position.x) * c - (sh.z - this.root.position.z) * s;
      to.set(e * k[0] - side, min(0.05, this.surf - k[1] - sh.y), k[2]); const d = clamp(to.length(), 0.12, (L1 + L2) * 0.985); to.normalize();
      const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(max(0, L1 * L1 - a * a)); pole.set(e, 0.30, -0.25); pole.addScaledVector(to, -pole.dot(to)).normalize(); // 팔꿈치는 바깥으로 벌어집니다
      up.copy(to).multiplyScalar(a).addScaledVector(pole, h); fo.copy(to).multiplyScalar(d).sub(up).normalize(); up.normalize();
      y.copy(up).negate(); z.copy(pole).negate(); z.addScaledVector(y, -z.dot(y)).normalize(); x.crossVectors(y, z); T.A.setFromRotationMatrix(T.m.makeBasis(x, y, z)).multiply(this.straight['arm' + S]);
      y.copy(fo).negate(); z.crossVectors(x, y).normalize(); T.F.setFromRotationMatrix(T.m.makeBasis(x, y, z));
      n.set(e * k[3], k[4], k[5]); const t = clamp(Math.atan2(n.dot(z) * e, -n.dot(x) * e), -1.25, 1.25); T.F.multiply(T.q.setFromAxisAngle(sh.set(0, 1, 0), t)).multiply(this.straight['fore' + S]); // 손바닥이 물을 미는 쪽을 보게 팔뚝을 돌립니다
      T.q.copy(T.A).invert().multiply(T.F); fore.quaternion.slerp(T.q, w); T.q.copy(T.C).multiply(T.A); arm.quaternion.slerp(T.q, w);
    }
  }
  pose(dt, time) {
    // 앉아서 검과 방패를 내려놓고(put), 일어나기 전에 집어 듭니다(grabT). 둘 다 손을 뻗어 닿는 순간(0.36초)에 옮겨 쥡니다
    if (this.state !== 'sit') this.grabT = null; else if (this.grabT != null) this.grabT += dt;
    const seated = this.state === 'sit' && this.t > 0.22, put = this.grabT == null ? this.t - 0.22 : 9, reachU = this.grabT ?? (put >= 0 && put < 0.75 ? put : null), keep = this.grabT == null ? put >= 0.36 : this.grabT < 0.36;
    const reachW = seated && reachU != null ? smooth(0, 0.32, reachU) * (1 - smooth(0.42, 0.75, reachU)) : 0;
    if (this.state === 'sit' ? seated : this.laid && !(this.state === 'rise' && this.t < 0.12)) this.lay(seated && keep ? this.sit : null); this.carry(dt); this.sitK = (this.sitK ?? 0) + ((seated ? 1 : 0) - (this.sitK ?? 0)) * (1 - Math.exp(-9 * dt));
    this.stow(this.swim);
    const sp = hypot(this.vel.x, this.vel.z); const vault = this.state === 'rise' && this.over && this.t < 0.34; let P, rate = 14; this.hop = 0; this.roll = 0;
    const breathe = sin(time * 1.9) * 0.018;
    if (this.swim && this.state !== 'down') { P = mix(treadPose(time), strokePose(this.swimT % 1), this.prone); rate = 16; }
    else if (this.air && this.state === 'idle') { P = mix(JUMP, JUMP, 0); rate = 16; }
    else if (this.state === 'attack') {
      const A = ATTACKS[this.combo], K = A.keys; let i = 0; while (i < K.length - 2 && this.t > K[i + 1][0]) i++;
      const u = clamp((this.t - K[i][0]) / (K[i + 1][0] - K[i][0])), e = i === 1 ? 1 - (1 - u) ** 2.2 : u * u * (3 - 2 * u);
      P = mix(K[i][1], K[i + 1][1], e); rate = 38; if (A.hop) this.hop = A.hop * sin(clamp(this.t / 0.33) * PI);
    } else if (this.state === 'cast') {
      const K = CASTS[this.spell]; let i = 0; while (i < K.length - 2 && this.t > K[i + 1][0]) i++; P = mix(K[i][1], K[i + 1][1], smooth(K[i][0], K[i + 1][0], this.t)); rate = i ? 34 : 20;
    } else if (this.state === 'roll') {
      const u = clamp(this.t / 0.5); this.roll = smooth(0, 1, u) * TAU; this.hop = sin(u * PI) * 0.1; const c = sin(min(1, u * 1.15) * PI);
      P = mix(runPose(0.6, 0.7), { hip: -0.32, spine: [1.0, 0, 0], chest: [0.6, 0, 0], neck: [0.6, 0, 0], armR: [-1.0, 0, -0.2], foreR: [-1.6, 0, 0], handR: [0.9, 0, 0], armL: [-1.0, 0, 0.2], foreL: [-1.6, 0, 0], shield: [0.8, 0, 0], thighR: [-1.9, 0, -0.1], shinR: [2.1, 0, 0], thighL: [-1.9, 0, 0.1], shinL: [2.1, 0, 0] }, c); rate = 26;
    } else if (this.state === 'hurt') { P = mix(GUARD, { ...GUARD, spine: [-0.35, 0.2, 0], chest: [-0.2, 0.2, 0], neck: [0.3, 0, 0], armR: [0.3, 0, -0.9], armL: [0.2, 0, 0.9] }, 1 - clamp(this.t / 0.35)); rate = 24; }
    else if (this.state === 'down') { P = { hip: -0.45, spine: [0.5, 0, 0], chest: [0.35, 0, 0], neck: [0.5, 0, 0], armR: [-0.3, 0, -0.2], foreR: [-0.4, 0, 0], handR: [0.4, 0, 0], armL: [-0.5, 0, 0.2], foreL: [-0.7, 0, 0], shield: [0.6, 0, 0], thighR: [0.1, 0, -0.08], shinR: [1.65, 0, 0], thighL: [-1.45, 0, 0.08], shinL: [1.5, 0, 0] }; rate = 7; }
    else if (seated) {
      const s = this.sit, warm = smooth(0.1, 0.75, sin(time * 0.42 + 0.6)), down = sin(clamp((this.t - 0.22) / 0.6) * PI); P = mix(SIT, WARM, warm); P.spine[0] += down * 0.35 + reachW * 0.25; P.chest[0] += breathe * 1.3; P.hip = (s.y + s.r + 0.095 - this.pos.y - this.legs.R.H.y) / 0.9; rate = 8;
      if (warm > 0.5) { const rub = sin(time * 7) * 0.05 * smooth(0.5, 1, warm); P.foreR[0] += rub; P.foreL[0] -= rub; }
    }
    else if (vault) { P = mix(VAULT, VAULT, 0); rate = 22; }
    else if (this.state === 'sit' || this.state === 'rise') { P = mix(RELAX, RELAX, 0); if (this.state === 'rise') P.spine[0] += 0.30 * sin(clamp(this.t / 0.4) * PI); rate = this.state === 'rise' && this.over ? 18 : 10; }
    else if (this.state === 'win') { P = mix(RELAX, { hip: 0, spine: [-0.08, 0, 0], chest: [-0.08, 0.1, 0], neck: [-0.12, 0, 0], armR: [-2.95, 0, -0.12], foreR: [-0.1, 0, 0], handR: [1.45, 0, 0], armL: [0.1, 0, 0.3], foreL: [-0.6, 0, 0], shield: [0.5, 0, 0] }, 1); rate = 8; }
    else {
      const base = mix(RELAX, GUARD, smooth(0, 0.6, this.combat)); base.chest[0] += breathe; base.armR[2] -= breathe; base.armL[2] += breathe; base.hip += breathe * 0.25;
      const run = runPose(this.phase, gait(sp).k); P = mix(base, run, smooth(0.1, 1.5, sp));
      if (this.block) { const g = mix(BLOCK, BLOCK, 0); const m = smooth(0.1, 1.2, sp); for (const j of ['thighR', 'thighL', 'shinR', 'shinL']) g[j] = g[j].map((v, i) => lerp(v, run[j][i] * 0.8, m)); P = g; rate = 20; }
    }
    const free = this.state === 'idle' && !this.swim && !this.air, sees = free || this.state === 'sit', live = dt > 0;
    // 급정거: 달리다 손을 떼면 앞발로 버팁니다
    if (free && !this.block && this.push < 0.05 && this.wasPush >= 0.05 && sp > 3) { this.brake = 1; this.lead = cos(this.phase) > 0; this.skid = true; } this.wasPush = this.push;
    if (!free || this.push > 0.05) this.brake = max(0, this.brake - dt * 9); else this.brake = max(0, this.brake - dt * 2.3); const hold = free ? smooth(0, 0.55, this.brake) : 0;
    if (hold > 0) { P = mix(P, this.lead ? BRAKE : BRAKE2, hold); rate = 19; }
    // 달리는 중에는 자세를 무디게 만들지 않습니다 (막 시작했을 때만 부드럽게 잇습니다)
    this.flow = free && sp > 0.8 && !hold ? min(1, this.flow + dt * 4.5) : max(0, this.flow - dt * 9); rate = lerp(rate, 90, this.flow ** 2);
    const k = 1 - Math.exp(-rate * dt); this.cur = mix(this.cur, P, k);
    for (const j of JOINTS) this.J[j].rotation.set(...this.cur[j]);
    // 무게감: 출발하면 앞으로, 멈추면 뒤로 쏠렸다가 돌아오고, 방향을 틀면 안쪽으로 기웁니다
    if (live) { const s = sin(this.yaw), c = cos(this.yaw), ax = (this.vel.x - this.old.x) / dt, az = (this.vel.z - this.old.z) / dt, e = 1 - Math.exp(-14 * dt); this.old.copy(this.vel); this.acc.f += (clamp(ax * s + az * c, -60, 60) - this.acc.f) * e; this.acc.s += (clamp(ax * c - az * s, -60, 60) - this.acc.s) * e; }
    const lf = spring(this.tf, free ? clamp(this.acc.f * 0.011, -0.19, 0.23) : 0, 130, 13, dt), ls = spring(this.ts, free ? clamp(-this.acc.s * 0.007, -0.15, 0.15) : 0, 110, 14, dt), J = this.J;
    J.spine.rotation.x += lf * 0.55; J.spine.rotation.z += ls * 0.4;
    // 시선: 고개가 먼저 돌고 몸통이 늦게 따라갑니다. 볼 것이 없으면 이따금 두리번거립니다
    const still = 1 - smooth(0.3, 1.5, sp); let gy = 0, gp = 0;
    if (this.gaze) { const dx = this.gaze.x - this.pos.x, dz = this.gaze.z - this.pos.z, a = wrap(Math.atan2(dx, dz) - this.yaw); if (abs(a) < 2.2) { gy = clamp(a, -1.25, 1.25); gp = clamp(-Math.atan2(this.gaze.y - this.pos.y - 1.48, max(0.8, hypot(dx, dz))), -0.35, 0.42); } }
    else if (still > 0.5) { const n = sin(time * 0.53) + sin(time * 0.31 + 2); gy = 0.62 * (smooth(0.85, 1.15, n) - smooth(-0.85, -1.15, n)); gp = -0.07 * smooth(0.85, 1.15, n); }
    if (!this.gaze || sp > 3) gy = lerp(gy, clamp(this.turn, -0.9, 0.9) * 0.75, smooth(0.8, 3, sp) * (this.gaze ? 0.5 : 1)); // 달릴 때는 갈 쪽을 먼저 봅니다
    this.gazeW += ((sees ? 1 : 0) - this.gazeW) * (1 - Math.exp(-(sees ? 7 : 16) * dt)); const g = spring(this.gy, gy, 95, 16, dt), gx = spring(this.gp, gp, 80, 16, dt), w = this.gazeW; this.torso += (g * lerp(0.16, 0.42, still) - this.torso) * (1 - Math.exp(-3.4 * dt));
    J.spine.rotation.y += this.torso * 0.4 * w; J.chest.rotation.y += this.torso * 0.6 * w; J.neck.rotation.y = lerp(J.neck.rotation.y, clamp(g - J.spine.rotation.y - J.chest.rotation.y, -1.0, 1.0), w); J.neck.rotation.x += (gx - lf * 0.8) * w; J.neck.rotation.z += (-g * 0.07 - ls * 0.6) * w;
    const A = this.state === 'attack' && ATTACKS[this.combo].hop && this.t < 0.34, loose = this.swim || this.state === 'roll', moving = smooth(0.25, 1.6, sp) * (1 - hold), kneel = this.state === 'down';
    // 디딘 정도와 짝다리: 가만히 있으면 몸무게를 천천히 이쪽저쪽으로 옮깁니다 (발은 그대로)
    const plant = loose || this.air || vault || A || kneel ? 0 : this.state === 'attack' ? 0.85 : free ? 1 - moving : 1; this.planted += (plant - this.planted) * (1 - Math.exp(-(plant ? 13 : 30) * dt));
    // 걸음: 두 발의 길과 골반의 비틀림
    this.go += ((free ? smooth(0.15, 1.1, sp) * (1 - hold) : 0) - this.go) * (1 - Math.exp(-(free ? 14 : 24) * dt)); let step = null;
    if (this.go > 0.003 && !loose) { const gt = gait(max(0.4, sp)), s = sin(this.yaw), c = cos(this.yaw), e = 1 - Math.exp(-12 * dt); if (sp > 0.3) { this.dir.x += ((this.vel.x * c - this.vel.z * s) / sp - this.dir.x) * e; this.dir.z += ((this.vel.x * s + this.vel.z * c) / sp - this.dir.z) * e; }
      const at = o => stride((((this.phase + o) / TAU) % 1 + 1) % 1, gt, this.legs.R); step = { w: this.go, dir: this.dir, k: gt.k, R: at(0), L: at(PI), yaw: cos(this.phase - 0.15) * lerp(0.10, 0.20, gt.k), roll: cos(this.phase - 0.8) * lerp(0.035, 0.06, gt.k) }; }
    const lean = free && !this.block ? still * (1 - hold) * (0.024 - 0.012 * smooth(0, 1, this.combat)) * clamp(sin(time * 0.47) * 2.2, -1, 1) : 0; this.weight += (lean - this.weight) * (1 - Math.exp(-3 * dt)); J.spine.rotation.z += this.weight * 1.6;
    const tilt = this.prone * (1.24 + 0.09 * sin(this.swimT * TAU)); if (this.swim && this.state !== 'down' && this.prone > 0.02) this.paddle(smooth(0.05, 0.75, this.prone), tilt, this.lean + ls * 0.6);
    if (reachW > 0.001) { const S = this.spots(this.sit); this.grasp('R', S.sword.hold, reachW); this.grasp('L', S.shield.hold, reachW); }
    // 칼질 중과 끝난 뒤 잠깐은 발을 땅에 붙여 두고 한 발씩 내딛습니다(몸만 미끄러져 나가지 않게). 걷기 시작하면 놓습니다
    const swing = this.state === 'attack' && !(ATTACKS[this.combo].hop && this.t < 0.42); if (swing) this.settle = 0.55; else if (free && !this.air) this.settle = max(0, (this.settle ?? 0) - dt); else this.settle = 0;
    const pinOn = (swing || (this.settle > 0 && this.go < 0.15)) && !loose && !this.air; if (loose || this.air) this.pinW = 0; if (swing) this.pinW = 1; this.pinW = (this.pinW ?? 0) + ((pinOn ? 1 : 0) - (this.pinW ?? 0)) * (1 - Math.exp(-(pinOn ? 40 : this.state === 'attack' ? 30 : 8) * dt));
    const ahead = swing ? clamp(ATTACKS[this.combo].hit[1] - this.t, 0, 0.2) : 0; // 칼질에서 몸이 앞으로 미끄러지는 남은 시간
    const lock = this.pinW > 0.01 ? { w: this.pinW, x: this.pos.x, z: this.pos.z, yaw: this.yaw, dur: swing ? 0.15 : 0.17, ax: this.vel.x * ahead, az: this.vel.z * ahead } : null;
    this.grip = lerp(this.grip ?? 1, this.swim ? 0.18 : seated ? 0.3 : 1, 1 - Math.exp(-10 * dt)); this.follow(this.cur.hip * 0.9, this.grip, loose ? null : { plant: this.planted, step, sit: seated, land: this.air || vault || kneel ? null : this.land, kneel, sway: this.weight - (step ? step.w * 0.018 * cos(this.phase - 0.8) : 0), lock }, dt);
    const r = this.root; r.position.copy(this.pos); r.position.y += this.hop; r.rotation.set(0, this.yaw, 0); r.rotateZ(this.lean + ls * 0.6); r.rotateX(lf * 0.45);
    if (this.roll) { r.translateY(0.55); r.rotateX(this.roll); r.translateY(-0.55); }
    if (this.prone > 0.01) { r.translateY(0.95); r.rotateX(tilt); r.translateY(-0.95); }
    r.updateMatrixWorld(true); this.dangle(dt, this.swim, time, this.go * gait(sp).k, this.phase);
    this.tip.set(0, 0.81, 0).applyMatrix4(this.sword.matrixWorld); this.hilt.set(0, 0.16, 0).applyMatrix4(this.sword.matrixWorld);
    this.cape.step(dt, time, r.position, this.yaw, this.swim ? -99 : this.pos.y + (seated ? (this.sit.y + this.sit.r - 0.03 - this.pos.y) * this.sitK : 0), this.surf, this.swim);
  }
}
