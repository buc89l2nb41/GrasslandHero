// 아이콘 굽기: 게임 안의 모형을 게임과 같은 재질과 햇빛으로 찍어 public/icons/*.webp로 만듭니다.
// 쓰는 법: 1) node tools/icons-save.mjs  2) 개발 서버로 게임을 열고 콘솔에서
//   const m = await import('/tools/icons.js'); await m.bake(); await m.save()
// 모형을 옮겨 가며 찍으므로 끝나면 페이지를 새로 엽니다
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { U, SUN, textured } from '../src/shared.js';
import { DYES } from '../src/dye.js';

const { sin, cos, PI, max, min, abs } = Math, TAU = PI * 2, BIG = 1024, OUT = 160, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const std = (color, roughness = 0.7, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
export const made = {};

// ---------- 사진관 ----------
// 해가 왼쪽 위에서 비치도록 카메라 자리를 잡습니다. stage의 +z가 카메라 쪽입니다
function studio(g) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(16, 1, 0.1, 100), stage = new THREE.Group(), r = g.renderer;
  scene.environment = g.scene.environment; scene.environmentIntensity = 0.75;
  const back = new THREE.PointLight(0xbcd4ff, 2.6, 0, 0), sun = new THREE.DirectionalLight(0xffe0b4, 5.0); scene.add(back, sun, sun.target, new THREE.HemisphereLight(0xb2cdf0, 0x9a966c, 1.7), stage);
  // 구름 그늘이 없는 자리를 찾습니다
  const im = U.uNoise.value.image.data, at = (u, v, c) => im[(((Math.floor(v * 256) % 256 + 256) % 256) * 256 + (Math.floor(u * 256) % 256 + 256) % 256) * 4 + c] / 255, t = U.uTime.value;
  let spot = V3(), best = 9; for (let x = 0; x < 600; x += 12) for (let z = 0; z < 600; z += 12) { const n = at(x * 0.0031 + t * 0.0021, z * 0.0031 + t * 0.0012, 0) * 0.72 + at(x * 0.0083 + t * 0.003, z * 0.0083, 1) * 0.28; if (n < best) { best = n; spot.set(x, 500, z); } }
  const az = Math.atan2(SUN.x, SUN.z), dir = a => V3(sin(a) * cos(0.1), sin(0.1), cos(a) * cos(0.1)); let D = dir(az + 0.75); if (SUN.dot(V3(0, 1, 0).cross(D)) > 0) D = dir(az - 0.75);
  stage.position.copy(spot); cam.position.copy(spot).addScaledVector(D, 10); cam.lookAt(spot); cam.updateMatrixWorld(); stage.quaternion.copy(cam.quaternion);
  sun.target.position.copy(spot); sun.position.copy(spot).addScaledVector(SUN, 10); back.position.copy(spot).add(V3(7, 3, -5).applyQuaternion(cam.quaternion));
  const rt = new THREE.WebGLRenderTarget(BIG, BIG, { type: THREE.FloatType }), px = new Float32Array(BIG * BIG * 4);
  return { stage, cam, shot(o, { fx = false, gain = 1, size = 1, pad = 5 } = {}) {
    if (o.parent !== stage) stage.add(o); scene.updateMatrixWorld(true);
    // 크기를 재어 화면에 꽉 차게 잡습니다
    const b = new THREE.Box3(); o.traverse(m => { if (m.isMesh) b.expandByObject(m, true); }); const s = b.getSize(V3()), far = max(s.x, s.y, s.z, 0.01); if (!fx) { const c = b.getCenter(V3()); cam.position.copy(c).addScaledVector(D, far * 5.2); } else cam.position.copy(spot).addScaledVector(D, 18); cam.updateMatrixWorld();
    const old = r.getRenderTarget(), bg = r.getClearColor(new THREE.Color()), ba = r.getClearAlpha(), sh = r.shadowMap.enabled; r.shadowMap.enabled = false; r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, BIG, BIG, px); r.setRenderTarget(old); r.setClearColor(bg, ba); r.shadowMap.enabled = sh; stage.remove(o);
    const c = document.createElement('canvas'); c.width = c.height = BIG; const x = c.getContext('2d'), img = x.createImageData(BIG, BIG), d = img.data; let x0 = BIG, x1 = 0, y0 = BIG, y1 = 0; const col = new Float32Array(BIG), row = new Float32Array(BIG);
    for (let j = 0; j < BIG; j++) for (let i = 0; i < BIG; i++) {
      const k = (j * BIG + i) * 4, q = ((BIG - 1 - j) * BIG + i) * 4; let A = px[k + 3]; const v = [px[k] * gain, px[k + 1] * gain, px[k + 2] * gain]; if (fx) A = max(A, min(1, max(...v))); if (A < 0.004) continue; A = min(1, A);
      const w = tone(v.map(a => a / A * 1.14)); for (let n = 0; n < 3; n++) d[q + n] = 255 * (w[n] <= 0.0031308 ? w[n] * 12.92 : 1.055 * w[n] ** (1 / 2.4) - 0.055); d[q + 3] = A * 255;
      if (fx) { col[i] += A; row[BIG - 1 - j] += A; } if (A > 0.12) { x0 = min(x0, i); x1 = max(x1, i); y0 = min(y0, BIG - 1 - j); y1 = max(y1, BIG - 1 - j); }
    }
    if (fx) { const cut = (l, q) => { const all = l.reduce((a, b) => a + b, 0) * q; let a = 0, i = 0; while ((a += l[i]) < all) i++; return i; }; x0 = cut(col, 0.05); x1 = cut(col, 0.95); y0 = cut(row, 0.02); y1 = cut(row, 0.99); const r = max(x1 - x0, y1 - y0) / 2, a = (x0 + x1) / 2, b = (y0 + y1) / 2; x0 = a - r; x1 = a + r; y0 = b - r; y1 = b + r; } // 흩날리는 조각 때문에 불이 작아지지 않게
    x.putImageData(img, 0, 0); return fit(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, size, pad);
  } };
}
// 게임과 같은 톤 매핑(Neutral)
function tone(c) { const x = min(...c), o = x < 0.08 ? x - 6.25 * x * x : 0.04; c = c.map(v => max(0, v - o)); const p = max(...c); if (p < 0.76) return c; const n = 1 - 0.0576 / (p + 0.24 - 0.76), g = 1 - 1 / (0.15 * (p - n) + 1); return c.map(v => { const w = v * n / p; return w + (n - w) * g; }); }
// 절반씩 줄여 매끈하게 하고, 작은 칸에서도 또렷하게 어두운 테를 얇게 두릅니다
function fit(c, x, y, w, h, size, pad) {
  const room = (OUT - pad * 2) * size, k = room / max(w, h), e = pad / k; x -= e; y -= e; w += e * 2; h += e * 2; let a = document.createElement('canvas'); a.width = w; a.height = h; a.getContext('2d').drawImage(c, -x, -y); let W = w, H = h; while (W * 0.5 > w * k) { const b = document.createElement('canvas'); b.width = W = Math.ceil(W / 2); b.height = H = Math.ceil(H / 2); const g = b.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, W, H); a = b; }
  const o = document.createElement('canvas'); o.width = o.height = OUT; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.shadowColor = 'rgba(8,7,10,.85)'; g.shadowBlur = 4; g.drawImage(a, (OUT - w * k) / 2, (OUT - h * k) / 2, w * k, h * k); g.shadowColor = 'transparent'; g.drawImage(a, (OUT - w * k) / 2, (OUT - h * k) / 2, w * k, h * k); return o;
}

// ---------- 새로 만드는 모형 ----------
// 하트: 볼록한 유리와 금테. 빈 칸은 같은 모양의 어두운 유리
function heart(full) {
  const g = new THREE.Group(), B = t => [16 * sin(t) ** 3 / 16, (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) / 16], N = 96, K = 18, p = [], ix = [];
  for (const s of [1, -1]) { const o = p.length / 3; for (let j = 0; j <= K; j++) for (let i = 0; i <= N; i++) { const [x, y] = B(i / N * TAU), r = sin(j / K * PI / 2); p.push(x * r, -0.08 + (y + 0.08) * r, s * 0.42 * cos(j / K * PI / 2)); if (j && i) { const a = o + (j - 1) * (N + 1) + i - 1, b = a + 1, c = a + N + 1, d = c + 1; s > 0 ? ix.push(a, d, b, a, c, d) : ix.push(a, b, d, a, d, c); } } }
  let q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(ix); q = mergeVertices(q, 1e-4); q.computeVertexNormals(); { const n = q.attributes.normal, P = q.attributes.position; let d = 0; for (let i = 0; i < n.count; i++) d += n.getZ(i) * P.getZ(i); if (d < 0) { q.setIndex([...q.index.array].reverse()); q.computeVertexNormals(); } }
  g.add(new THREE.Mesh(q, std(full ? 0xc4161f : 0x241a20, full ? 0.16 : 0.34, 0, { envMapIntensity: full ? 0.55 : 0.3, ...(full ? { emissive: 0xa80a16, emissiveIntensity: 0.35 } : {}) })));
  const pts = []; for (let i = 0; i < 120; i++) { const [x, y] = B((i + 0.5) / 120 * TAU); pts.push(V3(x * 1.03, (y + 0.08) * 1.03 - 0.08, 0)); } g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 240, 0.085, 10, true), std(full ? 0xe0b45c : 0x8d7c62, 0.32, 0.85))); return g;
}
// 가죽 가방: 불룩한 몸통, 앞으로 덮는 뚜껑, 가운데 끈과 쇠고리
function bag() {
  const g = new THREE.Group(), put = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); g.add(o); return o; }, hide = textured(std(0x84502c, 0.64), 'leather', { k: 1.2, size: 0.5 }), dark = textured(std(0x6a3d22, 0.66), 'leather', { k: 1.2, size: 0.4 }), gold = textured(std(0xe2b252, 0.34, 0.85), 'iron', { tone: 0.5 });
  const puff = (geo, k) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 0.62, y = p.getY(i) / 0.46; p.setXYZ(i, p.getX(i) * (1 + 0.09 * cos((y + 0.5) * 1.4)), p.getY(i), p.getZ(i) * (1 + k * max(0, 1 - x * x) * max(0, 1 - y * y))); } geo.computeVertexNormals(); return geo; };
  put(puff(mergeVertices(new RoundedBoxGeometry(1.24, 0.92, 0.46, 8, 0.15)), 0.55), hide);
  // 뚜껑: 위에서 넘어와 앞을 덮습니다
  const N = 40, M = 26, p = [], uv = [], ix = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, v = j / M, drop = 0.58 + 0.12 * cos(u * PI / 2), L = v * (0.42 + drop), x = u * (0.655 - 0.035 * max(0, v - 0.4)); let y, z; if (L < 0.42) { const a = L / 0.42; y = 0.48 + 0.035 * sin(a * PI * 0.8) - 0.02 * u ** 6; z = -0.22 + a * 0.46; } else { const d = L - 0.42; y = 0.49 - d; z = 0.25 + 0.15 * sin(min(1, d / 0.5) * PI / 2) * (1 - 0.65 * u * u); } p.push(x, y, z); uv.push(u, v); if (i && j) { const a = (j - 1) * (N + 1) + i - 1, c = a + N + 1; ix.push(a, c, a + 1, a + 1, c, c + 1); } }
  const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); f.setIndex(ix); f.computeVertexNormals(); put(f, textured(std(0xb87545, 0.58, 0, { side: THREE.DoubleSide }), 'leather', { k: 1.2, size: 0.5 }));
  const edge = []; for (let i = 0; i <= N; i++) { const k = (M * (N + 1) + i) * 3; edge.push(V3(p[k], p[k + 1], p[k + 2])); } put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge), 60, 0.024, 8), dark);
  const strap = put(new RoundedBoxGeometry(0.20, 0.52, 0.05, 3, 0.02), dark, 0, -0.10, 0.425); strap.rotation.x = 0.02;
  const ring = new THREE.Shape(); ring.moveTo(-0.17, -0.12); ring.lineTo(0.17, -0.12); ring.lineTo(0.17, 0.12); ring.lineTo(-0.17, 0.12); ring.closePath(); const hole = new THREE.Path(); hole.moveTo(-0.095, -0.05); hole.lineTo(-0.095, 0.05); hole.lineTo(0.095, 0.05); hole.lineTo(0.095, -0.05); hole.closePath(); ring.holes.push(hole); put(new THREE.ExtrudeGeometry(ring, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 3 }), gold, 0, -0.15, 0.452); put(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 8), gold, 0, -0.15, 0.50);
  // 어깨끈: 양옆 고리에서 위로
  put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(-0.60, 0.30, -0.02), V3(-0.56, 0.62, -0.04), V3(-0.30, 0.88, -0.06), V3(0, 0.95, -0.06), V3(0.30, 0.88, -0.06), V3(0.56, 0.62, -0.04), V3(0.60, 0.30, -0.02)]), 60, 0.044, 10), dark).scale.z = 0.8; for (const s of [-1, 1]) put(new THREE.TorusGeometry(0.085, 0.026, 8, 20), gold, s * 0.60, 0.36, 0.0);
  return g;
}
// 걸어 둔 망토: 용사가 걸친 것과 같은 그림과 재질로, 어깨에서 주름이 퍼지며 내려옵니다
function cape(hero) {
  const g = new THREE.Group(), q = new THREE.PlaneGeometry(1, 1, 60, 50), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, t = 0.5 - p.getY(i); p.setXYZ(i, u * (0.19 + 0.20 * t ** 0.8) + 0.05 * t * t, 0.06 + 0.02 * u * u - t * 0.60 + 0.018 * t * sin(u * 8 + 0.6), 0.16 - 0.05 * u * u + t * 0.03 + 0.048 * t * cos(u * 8) - 0.03 * u * u * t); } q.computeVertexNormals();
  g.add(new THREE.Mesh(q, hero.cape.mesh.material)); let y = null; hero.J.chest.traverse(o => { if (o.material === hero.cape.yokeMat) y = o; }); const k = new THREE.Mesh(y.geometry, y.material); k.rotation.y = PI; g.add(k); return g;
}
// 옷: 용사의 몸에서 머리, 손, 다리를 빼고 팔을 벌려 편 모습
function tunic(hero, low) {
  const m = hero.model; let mesh; m.traverse(o => { if (o.isSkinnedMesh) mesh = o; }); const G = mesh.geometry, B = mesh.skeleton.bones, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight, own = new Int32Array(SI.count);
  for (let i = 0; i < SI.count; i++) { let b = 0, w = -1; for (let c = 0; c < 4; c++) if (SW.getComponent(i, c) > w) { w = SW.getComponent(i, c); b = SI.getComponent(i, c); } own[i] = b; }
  const g = new THREE.Group(); g.add(m); m.position.set(0, 0, 0); g.updateMatrixWorld(true); const toWorld = mesh.matrixWorld.clone().multiply(mesh.bindMatrix.clone().invert()); mesh.skeleton.pose(); for (const b of B) if (!b.parent?.isBone) { b.matrix.copy(b.parent.matrixWorld).invert().multiply(toWorld).multiply(mesh.skeleton.boneInverses[B.indexOf(b)].clone().invert()); b.matrix.decompose(b.position, b.quaternion, b.scale); } g.updateMatrixWorld(true);
  const ok = B.map(b => { let o = b; while (o) { if (/Neck|Head|Hand|Leg$|Foot|Toe/.test(o.name) && !/UpLeg/.test(o.name)) return false; o = o.parent?.isBone ? o.parent : null; } return true; }), v = V3(), H = new Float32Array(SI.count); for (let i = 0; i < SI.count; i++) { mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); H[i] = v.y; }
  const ix = G.index, keep = []; for (let i = 0; i < ix.count; i += 3) { const t = [0, 1, 2].map(n => ix.getX(i + n)); if (t.every(k => ok[own[k]] && H[k] > low)) keep.push(...t); } G.setIndex(keep); mesh.material.side = THREE.DoubleSide; mesh.material.needsUpdate = true;
  for (const [n, s] of [['RightArm', 1], ['LeftArm', -1]]) { const b = B.find(o => o.name.endsWith(n)), P = b.parent.getWorldQuaternion(new THREE.Quaternion()), R = new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), s * 1.12); b.quaternion.premultiply(P.clone().invert().multiply(R).multiply(P)); }
  return g;
}

// ---------- 마법 ----------
function zap(g, stage) { // 게임의 번개 줄기와 같은 재질. 꺾이는 자리만 정해 둡니다
  const M = g.magic.bolts.o.material, o = new THREE.Group(), line = (pts, w, tail, power = 1.2) => { const p = [], a = [], ix = []; let q = pts.map(v => V3(...v)); for (let k = 0, s = 7; k < 2; k++) { const n = [q[0]]; for (let i = 1; i < q.length; i++) { const d = q[i].clone().sub(q[i - 1]), l = d.length(); s = (s * 16807) % 2147483647; n.push(q[i - 1].clone().lerp(q[i], 0.5).add(V3(-d.y, d.x, 0).normalize().multiplyScalar((s / 2147483647 - 0.5) * l * 0.07)), q[i]); } q = n; }
    q.forEach((v, i) => { const A = q[max(0, i - 1)], C = q[min(q.length - 1, i + 1)], n = V3(A.y - C.y, C.x - A.x, 0).normalize(), e = i / (q.length - 1), r = w * (tail ? 1 - 0.85 * e : 1 - 0.8 * e ** 2); for (const f of [-1, 1]) { p.push(v.x + n.x * r * f, v.y + n.y * r * f, 0); a.push(f, power * (tail ? 0.95 - 0.4 * e : 1)); } if (i) { const b = i * 2 - 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } });
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('aV', new THREE.Float32BufferAttribute(a, 2)); G.setIndex(ix); stage.updateWorldMatrix(true, false); G.applyMatrix4(stage.matrixWorld); const m = new THREE.Mesh(G, M); m.renderOrder = tail ? 0 : 1; m.frustumCulled = false; o.add(m); };
  line([[0.56, 1.5, 0], [-0.40, 0.22, 0], [0.40, 0.22, 0], [-0.52, -1.5, 0]], 0.66); line([[0.16, 0.95, 0], [0.50, 0.78, 0], [0.80, 0.86, 0]], 0.15, true); line([[0.04, -0.46, 0], [0.42, -0.66, 0], [0.56, -1.06, 0]], 0.17, true); return o;
}

export async function bake(opt = {}) {
  const g = window.__game; g.game.pause = true; U.uTime.value = 0.2519; const S = studio(g), H = g.hero, turn = (o, x, y, z) => { const p = new THREE.Group(); o.position.set(0, 0, 0); o.rotation.set(x, y, z); p.add(o); return p; }; const out = (n, o, k) => { made[n] = S.shot(o, k); };
  g.hero.sword.removeFromParent(); g.hero.shieldMesh.removeFromParent();
  { const w = new THREE.Group(), s = H.sword; s.position.set(0, 0, 0); s.rotation.set(0, 0.5, 0); s.scale.set(1.75, 0.92, 1.75); w.add(s); w.rotation.z = -PI / 4; const p = new THREE.Group(); p.add(w); out('sword', p); }
  H.shieldMesh.scale.setScalar(1); out('shield', turn(H.shieldMesh, 0.10, 0.30, 0));
  for (const k of ['slime', 'berry', 'shroom', 'king']) { g.loot.drop(k, H.pos); const d = g.loot.list.pop(), o = d.g.children[0]; o.geometry = new THREE.LatheGeometry(new THREE.SplineCurve(o.geometry.parameters.points).getPoints(70), 80); d.g.scale.setScalar(1); out(k, turn(d.g, k === 'shroom' ? 0.42 : 0.12, 0.25, k === 'shroom' ? -0.16 : 0.10), { size: k === 'king' ? 1 : k === 'shroom' ? 0.94 : 0.84 }); }
  { const m = new g.Monster(g.scene, 'slime', 0, 0); m.body.scale.setScalar(1); m.body.children[2].position.z = 0.14; m.body.children[2].scale.set(1.12, 1.12, 1); m.body.children[2].position.y = -0.07; out('foe', turn(m.body, 0.16, -0.22, 0)); }
  out('bag', turn(bag(), 0.20, -0.30, 0)); out('heart', heart(true), { pad: 8 }); out('heart0', heart(false), { pad: 8 });
  for (const [id, d] of Object.entries(DYES)) { g.shop.wear('cape', d); out('cape-' + id, turn(cape(H), 0.06, 0.10, 0)); }
  { const T = tunic(H, opt.low ?? 0.72); for (const [id, d] of Object.entries(DYES)) { g.shop.wear('tunic', d); out('tunic-' + id, turn(T, 0.06, 0.25, 0), { gain: id === 'blue' ? 1.7 : 1.15 }); } }
  for (const [n, seed, time, angle] of opt.fires ?? [['fire', 0.4, 0.41, 0.1]]) { const rnd = Math.random; Math.random = () => seed; const s = g.magic.show('ball', { size: 2.6, anchor: [0.5, 0.5], angle }); Math.random = rnd; s.time = time; out(n, s, { fx: true, gain: 0.82, pad: 10 }); s.stop(); } // 불길의 모양은 씨앗과 시각으로 정해집니다
  out('bolt', zap(g, S.stage), { fx: true, pad: 12 }); return sheet();
}
// 게임에서 쓰는 크기로 늘어놓고 봅니다
export function sheet() {
  document.getElementById('icon-sheet')?.remove(); const b = document.createElement('div'); b.id = 'icon-sheet'; b.style.cssText = 'position:fixed;inset:0;z-index:99;background:#262930;overflow:auto;padding:8px;touch-action:auto'; document.body.append(b);
  for (const [w, pick] of [[OUT, 1], [56, 0], [36, 0], [24, 0]]) { const r = document.createElement('div'); r.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px'; b.append(r); for (const [n, c] of Object.entries(made)) { const i = new Image(); i.src = c.toDataURL(); i.width = pick ? 130 : w; i.title = n; r.append(i); } }
  return Object.keys(made).length;
}
export async function save() { let all = 0; for (const [n, c] of Object.entries(made)) { const b = await new Promise(r => c.toBlob(r, 'image/webp', 0.9)); all += b.size; await fetch('http://localhost:5199/' + n, { method: 'POST', body: new Blob([b], { type: 'text/plain' }), mode: 'no-cors' }); } return all; }
