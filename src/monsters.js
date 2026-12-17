// 몬스터: 슬라임, 버섯돌이, 왕슬라임
import * as THREE from 'three';
import { floorY, move as step, inVillage, sin, cos, abs, max, min, PI, TAU, hypot, clamp, lerp, smooth, damp, angDiff, heading, riverD, pathD, canStand } from './world.js';

// 몬스터는 마을에 들어오지 못합니다. 어귀에 닿으면 막히거나 옆으로 미끄러지고, 날아가던 몸은 되튕깁니다
function move(p, dx, dz, r, swim, up) {
  const x = p.x, z = p.z; step(p, dx, dz, r, swim, up); if (!inVillage(p.x, p.z, r) || inVillage(x, z, r)) return;
  const nx = p.x, nz = p.z; if (!inVillage(nx, z, r)) p.z = z; else if (!inVillage(x, nz, r)) p.x = x; else { p.x = x; p.z = z; }
}
const std = (color, roughness = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const ball = new THREE.SphereGeometry(1, 24, 18);
const part = (p, g, m, pos, s = [1, 1, 1], r = [0, 0, 0]) => { const o = new THREE.Mesh(g, m); o.position.set(...pos); o.scale.set(...s); o.rotation.set(...r); o.castShadow = true; p.add(o); return o; };
const dark = std(0x20181c, 0.25), white = new THREE.MeshBasicMaterial({ color: 0xffffff });

export const KINDS = {
  slime: { name: '슬라임', hp: 3, r: 0.48, speed: 2.3, sight: 10, dmg: 1, range: 2.3, windup: 0.5, lunge: 0.42, dash: 6.2, color: 0x35c98e },
  berry: { name: '딸기 슬라임', hp: 3, r: 0.48, speed: 2.6, sight: 10, dmg: 1, range: 2.5, windup: 0.45, lunge: 0.42, dash: 6.8, color: 0xf0587e },
  shroom: { name: '버섯돌이', hp: 4, r: 0.45, speed: 2.9, sight: 12, dmg: 1, range: 3.6, windup: 0.65, lunge: 0.6, dash: 8, color: 0xd9502f },
  king: { name: '왕슬라임', hp: 22, r: 1.35, speed: 2.5, sight: 40, dmg: 2, range: 5, windup: 0.8, lunge: 0.75, dash: 6.2, color: 0x5a78ee },
};

function slimeBody(color, king) {
  const g = new THREE.Group(), geo = new THREE.SphereGeometry(1, 36, 26), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { // 아래는 넓적하고 위는 물방울처럼 뾰족한 모양
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const t = (y + 1) / 2;
    const w = lerp(1.12, 0.94, t) * (1 - 0.14 * smooth(0.75, 1, t));
    p.setXYZ(i, x * w, max(0.02, 0.55 + y * 0.6 + (king ? 0 : 0.2 * smooth(0.86, 1, t))), z * w);
  }
  geo.computeVertexNormals();
  const mat = std(color, 0.12, { transparent: true, opacity: 0.86, emissive: color, emissiveIntensity: 0.12 });
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float rim=pow(clamp(1.-abs(dot(normalize(vViewPosition),normal)),0.,1.),2.2); outgoingLight+=diffuseColor.rgb*rim*.9+vec3(.5,.6,.55)*pow(rim,3.)*.5; diffuseColor.a=mix(diffuseColor.a,1.,rim);\n#include <opaque_fragment>`); };
  const body = part(g, geo, mat, [0, 0, 0]); body.renderOrder = 1;
  part(g, ball, std(new THREE.Color(color).multiplyScalar(0.55), 0.5), [0, 0.42, -0.08], [0.5, 0.34, 0.46]);
  const eyes = new THREE.Group(); g.add(eyes);
  for (const s of [-1, 1]) { part(eyes, ball, dark, [s * 0.3, 0.62, 0.86], [0.105, 0.155, 0.07]); part(eyes, ball, white, [s * 0.3 + 0.03, 0.69, 0.925], [0.036, 0.046, 0.02]); part(eyes, ball, std(0xff9aa8, 0.6), [s * 0.5, 0.47, 0.83], [0.09, 0.045, 0.04]); }
  part(eyes, new THREE.TorusGeometry(0.085, 0.022, 6, 14, PI), dark, [0, 0.50, 0.955], [1, 0.8, 1], [0, 0, PI]);
  if (king) {
    const gold = std(0xf0b93c, 0.25, { metalness: 0.9 }), crown = new THREE.Group(); crown.position.set(0, 1.1, 0); crown.rotation.x = 0.06; g.add(crown);
    part(crown, new THREE.CylinderGeometry(0.43, 0.39, 0.17, 24, 1, true), Object.assign(gold, { side: THREE.DoubleSide }), [0, 0.06, 0]);
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; part(crown, new THREE.ConeGeometry(0.11, 0.25, 4), gold, [sin(a) * 0.42, 0.26, cos(a) * 0.42], [1, 1, 0.35], [0, a, 0]); part(crown, ball, std(i % 2 ? 0xe23d50 : 0x39b7e0, 0.15, { emissive: i % 2 ? 0x5a0a14 : 0x0a3c52 }), [sin(a) * 0.435, 0.06, cos(a) * 0.435], [0.045, 0.045, 0.045]); }
    for (const s of [-1, 1]) part(eyes, new THREE.BoxGeometry(0.24, 0.05, 0.05), dark, [s * 0.3, 0.86, 0.83], [1, 1, 1], [0, 0, s * 0.35]);
  }
  return { g, flash: [mat] };
}
function shroomBody() {
  const g = new THREE.Group(), L = (pts, n = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
  const cream = std(0xf1dfbd, 0.8), red = std(0xd4472a, 0.45), spot = std(0xfff2da, 0.7), gill = std(0xd9b98c, 0.9), foot = std(0x8a5a3c, 0.8);
  part(g, L([[0, 0.1], [0.3, 0.1], [0.37, 0.2], [0.36, 0.36], [0.28, 0.56], [0.25, 0.74], [0, 0.74]]), cream, [0, 0, 0]);
  const cap = new THREE.Group(); cap.position.y = 0.66; g.add(cap);
  part(cap, L([[0.22, 0.02], [0.60, -0.02]]), Object.assign(gill, { side: THREE.DoubleSide }), [0, 0, 0]);
  part(cap, L([[0.60, -0.03], [0.655, 0.0], [0.66, 0.07], [0.60, 0.24], [0.45, 0.42], [0.24, 0.53], [0, 0.565]]), red, [0, 0, 0]);
  for (const [a, e, r] of [[0.3, 0.75, 0.12], [1.5, 0.45, 0.095], [2.5, 0.85, 0.11], [3.6, 0.4, 0.12], [4.5, 0.8, 0.1], [5.4, 0.42, 0.11], [0.9, 0.28, 0.07], [-0.35, 0.32, 0.075], [2.0, 1.35, 0.13]]) { const n = [sin(a) * cos(e) * 0.63, sin(e) * 0.54, cos(a) * cos(e) * 0.63]; const o = part(cap, ball, spot, n, [r, r, 0.03]); o.lookAt(n[0] * 3, n[1] * 3.6, n[2] * 3); }
  const eyes = new THREE.Group(); g.add(eyes);
  for (const s of [-1, 1]) { part(eyes, ball, dark, [s * 0.13, 0.44, 0.325], [0.042, 0.068, 0.03]); part(eyes, ball, white, [s * 0.13 + 0.012, 0.47, 0.351], [0.014, 0.018, 0.008]); part(eyes, new THREE.BoxGeometry(0.13, 0.03, 0.03), foot, [s * 0.13, 0.545, 0.325], [1, 1, 1], [0, 0, s * 0.4]); }
  part(eyes, new THREE.TorusGeometry(0.045, 0.012, 5, 10, PI), dark, [0, 0.30, 0.372]);
  const feet = [-1, 1].map(s => part(g, ball, foot, [s * 0.17, 0.08, 0.03], [0.125, 0.09, 0.17])), arms = [-1, 1].map(s => part(g, ball, cream, [s * 0.40, 0.36, 0.05], [0.075, 0.11, 0.075]));
  return { g, flash: [red, cream], cap, feet, arms };
}

let nextId = 1;
export class Monster {
  constructor(scene, kind, x, z) {
    this.kind = kind; this.K = KINDS[kind]; this.id = nextId++; this.hp = this.K.hp; this.maxHp = this.K.hp; this.r = this.K.r;
    const b = kind === 'shroom' ? shroomBody() : slimeBody(this.K.color, kind === 'king'); Object.assign(this, { body: b.g, flash: b.flash, cap: b.cap, feet: b.feet, arms: b.arms });
    this.size = kind === 'king' ? 1.4 : kind === 'shroom' ? 1.05 : 0.47; this.root = new THREE.Group(); this.root.add(this.body); scene.add(this.root);
    this.pos = new THREE.Vector3(x, floorY(x, z), z); this.home = { x, z }; this.kv = { x: 0, z: 0 }; this.yaw = Math.random() * TAU; this.state = 'spawn'; this.t = 0; this.clock = Math.random() * 9; this.y = 0; this.sq = 1; this.sqv = 0; this.hitT = 0; this.cool = 0; this.emis = this.flash.map(m => [m.emissive.clone(), m.emissiveIntensity]);
    this.root.position.copy(this.pos); this.body.scale.setScalar(0.001); // 이야기나 장면 중에 생겨 아직 움직이지 않았을 때도 제자리에 작게 숨어 있습니다(전에는 다리 밑 원점에 보였습니다)
  }
  get alive() { return this.state !== 'fly' && this.state !== 'dying'; }
  set(s) { this.state = s; this.t = 0; }
  // heavy: 세 번째 큰 공격. 살아남으면 떠올랐다 떨어지고, 쓰러지면 포물선으로 날아갑니다
  hurt(dmg, dx, dz, push, heavy = false) {
    const king = this.kind === 'king'; this.hp -= dmg; this.hitT = 0.12; const p = king ? push * 0.18 : push; this.kv.x = dx * p; this.kv.z = dz * p; this.sq = min(this.sq, king ? 0.88 : heavy ? 0.6 : 0.74); this.sqv = king ? -1 : 2;
    if (this.hp <= 0) {
      if (king) { this.set('dying'); return true; }
      const s = heavy ? 9.5 : 7.5; this.fx = dx * s; this.fz = dz * s; this.vy = heavy ? 7.6 : 5.8; this.up = this.pos.y + this.y + 0.05; this.spin = 0; this.bounces = 0; this.knocked = new Set(); this.set('fly'); return true;
    }
    if (!king || (this.state !== 'lunge' && Math.random() < 0.2)) { this.set('hurt'); if (!king) { this.lift = this.y; this.vy = heavy ? 4.6 : 1.7; } }
    return false;
  }
  // 날아가기: 떨어지면 튀고, 막히면 되튕기고, 다른 몬스터와 부딪치면 밀어냅니다. 멈출 때쯤 터집니다
  fly(dt, others, ev) {
    const p = this.pos, x = p.x, z = p.z, wx = this.fx * dt, wz = this.fz * dt, w = hypot(wx, wz); move(p, wx, wz, this.r * 0.7, false, this.y);
    if (w > 1e-4 && hypot(p.x - x, p.z - z) < w * 0.45 && !(this.wall > 0)) { this.fx *= -0.45; this.fz *= -0.45; this.vy = max(this.vy, 2.5); this.wall = 0.2; this.sq = 0.6; ev('bump', this); }
    this.wall = (this.wall ?? 0) - dt; const f = floorY(p.x, p.z); this.vy -= 21 * dt; this.up += this.vy * dt; let sp = hypot(this.fx, this.fz);
    if (this.up <= f) { this.up = f; if (this.vy < -1.5) { this.bounces++; this.hard = -this.vy; this.vy *= -0.42; this.fx *= 0.62; this.fz *= 0.62; this.sq = 0.62; ev('bounce', this); } else { this.vy = 0; const k = Math.exp(-3.5 * dt); this.fx *= k; this.fz *= k; } }
    p.y = f; this.y = this.up - f; sp = hypot(this.fx, this.fz);
    for (const o of others) if (o !== this && o.alive && o.kind !== 'king' && !this.knocked.has(o.id) && sp > 3 && this.y < 1 && hypot(o.pos.x - p.x, o.pos.z - p.z) < this.r + o.r + 0.1) { this.knocked.add(o.id); o.hurt(0, this.fx / sp, this.fz / sp, 5.5); this.fx *= 0.6; this.fz *= 0.6; ev('bump', this); }
    this.puffT = (this.puffT ?? 0) - dt; if (this.puffT <= 0) { this.puffT = 0.035; ev('trail', this); }
    this.sqv += (1 - this.sq) * 190 * dt; this.sqv *= Math.exp(-9 * dt); this.sq = clamp(this.sq + this.sqv * dt, 0.45, 1.4);
    // 몸 가운데를 축으로 날아가는 쪽으로 굴립니다
    if (sp > 0.3) { this.ax ??= new THREE.Vector3(); this.ax.set(this.fz / sp, 0, -this.fx / sp); } this.spin += dt * max(sp * 1.7, 3);
    const S = this.size, s = this.sq, h = this.r * 0.85, q = this.root.quaternion.setFromAxisAngle(this.ax ?? new THREE.Vector3(1, 0, 0), this.spin), c = new THREE.Vector3(0, h, 0).applyQuaternion(q);
    this.root.position.set(p.x - c.x, p.y + this.y + h - c.y, p.z - c.z); this.root.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw)); this.body.scale.set(S / Math.sqrt(s), S * s, S / Math.sqrt(s));
    if (this.t > 1.5 || (this.t > 0.5 && this.bounces > 1 && sp < 2.6)) { this.gone = true; ev('pop', this); }
  }
  // 왕슬라임의 마지막: 번쩍이며 부풀다가 터집니다
  dying(dt, ev) {
    const u = min(1, this.t / 0.85), S = this.size * (1 + 0.28 * u * u), j = 0.03 + 0.09 * u, w = sin(this.clock * 26) * 0.09 * u; this.y = damp(this.y, 0, 12, dt);
    this.root.position.set(this.pos.x + (Math.random() - 0.5) * j, this.pos.y + this.y, this.pos.z + (Math.random() - 0.5) * j); this.body.scale.set(S * (1 + w), S * (1 - w), S * (1 + w)); if (sin(this.t * this.t * 70) > 0.1) this.hitT = 0.02;
    this.puffT = (this.puffT ?? 0) - dt; if (this.puffT <= 0) { this.puffT = 0.09; ev('crack', this); } if (u >= 1) { this.gone = true; ev('pop', this); }
  }
  glow() {
    const f = this.hitT > 0 ? 1 : this.state === 'windup' ? 0.22 + 0.2 * sin(this.t * 30) : 0;
    this.flash.forEach((m, i) => { if (f > 0) { m.emissive.set(this.hitT > 0 ? 0xffdfae : 0xff3a1a); m.emissiveIntensity = f * (this.hitT > 0 ? 0.5 : 0.75); } else { m.emissive.copy(this.emis[i][0]); m.emissiveIntensity = this.emis[i][1]; } });
  }
  update(dt, hero, others, ev) {
    this.t += dt; this.clock += dt; this.cool -= dt; this.hitT -= dt; this.stun = (this.stun ?? 0) - dt; const K = this.K, p = this.pos;
    if (!this.alive) { if (this.state === 'fly') this.fly(dt, others, ev); else this.dying(dt, ev); this.glow(); return; }
    let dx = hero.pos.x - p.x, dz = hero.pos.z - p.z; const d = hypot(dx, dz) || 1, to = Math.atan2(dx, dz); let mx = 0, mz = 0, air = 0; const safe = inVillage(hero.pos.x, hero.pos.z); // 용사가 마을로 돌아가면 쫓기를 그만둡니다
    const hopRate = this.kind === 'king' ? 1.15 : 1.75, beat = (this.clock * hopRate) % 1, slimy = this.kind !== 'shroom';
    const go = (a, s) => { this.yaw += angDiff(this.yaw, a) * min(1, dt * 7); const b = slimy ? (beat < 0.6 ? 1.6 : 0) : 1; mx = sin(this.yaw) * s * b; mz = cos(this.yaw) * s * b; if (slimy) { air = beat < 0.6 ? sin(beat / 0.6 * PI) * (this.kind === 'king' ? 0.5 : 0.34) : 0; if (this.lastBeat < 0.6 && beat >= 0.6) { this.sqv -= 3.2; if (this.kind === 'king') ev('land', this); } } };
    if (this.state === 'spawn') { if (this.t > 0.45) this.set('idle'); }
    else if (this.state === 'idle') {
      if (d < K.sight && hero.hp > 0 && hero.awake && !safe) { this.set('chase'); ev('notice', this); }
      else { if (!(this.turn > 0)) { this.turn = 1.5 + Math.random() * 2.5; const far = hypot(p.x - this.home.x, p.z - this.home.z) > 5; this.dir = far ? Math.atan2(this.home.x - p.x, this.home.z - p.z) : Math.random() * TAU; this.walk = Math.random() < 0.6; } this.turn -= dt; if (this.walk) go(this.dir, K.speed * 0.4); }
    } else if (this.state === 'chase') {
      if (hero.hp <= 0 || safe || d > K.sight * 1.9) this.set('idle');
      else if (d < K.range + (this.kind === 'king' ? 0.6 : 0) && this.cool <= 0 && (!slimy || beat > 0.6)) { this.set('windup'); ev('windup', this); }
      else if (d > K.r + 0.75) go(heading(p.x, p.z, hero.pos.x, hero.pos.z, this.r), K.speed); else this.yaw += angDiff(this.yaw, to) * min(1, dt * 6);
    } else if (this.state === 'windup') {
      this.yaw += angDiff(this.yaw, to) * min(1, dt * 9); this.sq = damp(this.sq, 0.62, 10, dt); this.sqv = 0;
      if (this.t > K.windup) { this.set('lunge'); this.lx = sin(this.yaw); this.lz = cos(this.yaw); this.struck = false; this.sqv = 5; this.go = min(K.dash, (d + 0.4) / K.lunge); ev('lunge', this); }
    } else if (this.state === 'lunge') {
      const u = this.t / K.lunge; mx = this.lx * this.go; mz = this.lz * this.go; air = slimy ? sin(min(1, u) * PI) * (this.kind === 'king' ? 2.3 : 0.6) : 0;
      if (this.kind !== 'king' && !this.struck && d < K.r + 0.62 && abs(hero.pos.y + hero.hop - p.y) < 1.2) { this.struck = true; ev('strike', this); }
      if (u >= 1) { if (this.kind === 'king') { this.sqv -= 8; ev('slam', this); } this.cool = 1.1 + Math.random() * 0.9; this.set('recover'); }
    } else if (this.state === 'recover') { if (this.t > 0.5) this.set('chase'); }
    else if (this.state === 'hurt') {
      if (this.kind !== 'king') { this.vy -= 19 * dt; this.lift = max(0, this.lift + this.vy * dt); air = this.lift; if (air === 0 && this.vy < -2.5) { this.sq = 0.68; ev('land', this); } if (air === 0) this.vy = 0; }
      if (this.t > 0.38 && air === 0 && !(this.stun > 0)) { this.cool = max(this.cool, 0.35); this.set('chase'); } }
    this.lastBeat = beat;
    this.kv.x *= Math.exp(-6 * dt); this.kv.z *= Math.exp(-6 * dt); mx += this.kv.x; mz += this.kv.z;
    for (const o of others) if (o !== this && o.alive) { const ex = p.x - o.pos.x, ez = p.z - o.pos.z, l = hypot(ex, ez), q = (this.r + o.r) * 1.05; if (l < q && l > 0.01) { mx += ex / l * (q - l) * 6; mz += ez / l * (q - l) * 6; } }
    move(p, mx * dt, mz * dt, this.r, false, air); p.y = damp(p.y, floorY(p.x, p.z), 16, dt); this.y = air;
    // 말랑한 스프링
    if (this.state !== 'windup') { this.sqv += (1 - this.sq) * 190 * dt; this.sqv *= Math.exp(-9 * dt); this.sq = clamp(this.sq + this.sqv * dt, 0.4, 1.5); }
    const sy = this.sq * (slimy ? 1 + air * (this.kind === 'king' ? 0.08 : 0.4) : 1); const S = this.size * (this.state === 'spawn' ? smooth(0, 0.45, this.t) * 1.0 + 0.001 : 1), sx = 1 / Math.sqrt(sy), idle = sin(this.clock * 3) * 0.025;
    const shake = this.stun > 0 && this.state === 'hurt' ? sin(this.clock * 90) * 0.028 : this.state === 'windup' ? sin(this.clock * 60) * 0.02 : 0;
    this.root.position.set(p.x + shake, p.y + air, p.z); this.root.rotation.y = this.yaw; this.body.scale.set(S * sx * (1 - idle), S * (sy + idle), S * sx * (1 - idle));
    if (this.cap) {
      const moving = hypot(mx, mz) > 0.5, w = this.clock * (this.state === 'lunge' ? 22 : 11); this.body.rotation.z = moving ? sin(w) * 0.13 : 0; this.body.rotation.x = this.state === 'lunge' ? 0.55 : this.state === 'windup' ? -0.28 : this.state === 'hurt' ? -0.3 : 0;
      this.feet.forEach((f, i) => { f.position.z = 0.03 + (moving ? sin(w + i * PI) * 0.13 : 0); f.position.y = 0.08 + (moving ? max(0, cos(w + i * PI)) * 0.08 : 0); }); this.cap.rotation.z = sin(this.clock * 4) * 0.04; this.arms.forEach((a, i) => { a.position.y = 0.36 + (this.state === 'windup' ? 0.2 : sin(w + i * PI) * 0.03); });
    }
    this.glow();
  }
  dispose(scene) { scene.remove(this.root); this.root.traverse(o => { if (o.isMesh && o.geometry !== ball) o.geometry.dispose(); }); this.flash.forEach(m => m.dispose()); }
}

// 초원 사냥터 안의 빈 자리
export function spawnSpot(hero, others) {
  const home = inVillage(hero.x, hero.z, 0); // 마을 안에서는 다리 건너 초원에 생깁니다
  for (let i = 0; i < 120; i++) {
    const a = Math.random() * TAU, r = 12 + Math.random() * 18, x = home ? (Math.random() - 0.5) * 46 : hero.x + sin(a) * r, z = home ? 8 + Math.random() * 34 : hero.z + cos(a) * r;
    if (inVillage(x, z, 2) || !canStand(x, z) || riverD(x, z) < 10 || hypot(x - hero.x, z - hero.z) < 11 || pathD(x, z) < 1 || others.some(o => hypot(o.pos.x - x, o.pos.z - z) < 3)) continue;
    return [x, z];
  }
  return [-10, 18];
}
// 왕슬라임이 나타날 자리: 용사가 보는 쪽 초원에서, 큰 몸 둘레가 모두 트인 곳. 없으면 null
export function kingSpot(hero, yaw) {
  const open = (x, z) => !inVillage(x, z, 3) && riverD(x, z) > 13 && canStand(x, z) && [0, 1, 2, 3, 4, 5, 6, 7].every(i => canStand(x + sin(i * PI / 4) * 2.4, z + cos(i * PI / 4) * 2.4));
  for (const r of [10, 8, 12, 14, 17]) for (let i = 0; i < 16; i++) { const a = yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * PI / 8, x = hero.x + sin(a) * r, z = hero.z + cos(a) * r; if (open(x, z)) { const p = { x: hero.x, z: hero.z }; for (let k = 0; k < r * 5; k++) step(p, sin(a) * 0.2, cos(a) * 0.2, 1.2); if (hypot(p.x - x, p.z - z) < 1.5) return [x, z]; } }
  return null;
}
