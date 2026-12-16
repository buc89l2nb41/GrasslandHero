// 마법: 파이어볼과 라이트닝볼트. 불덩이·폭발·번개 명중 그림은 FXSmith로 구운 것이고, 번개 줄기는 여기서 그립니다
import * as THREE from 'three';
import { FXPlayer } from './fxsmith-player.js';
import { U, SOFT, FIRE } from './shared.js';
import { floorY, waterY, blocked, sin, cos, abs, min, max, hypot, lerp, angDiff, TAU } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rand = k => (Math.random() - 0.5) * 2 * k;
// time 동작 전체, at 마법이 나가는 때, cool 다시 쓸 때까지, range 겨냥 거리
export const SPELLS = {
  fire: { time: 0.52, at: 0.22, cool: 1.3, range: 18, col: [2.6, 1.0, 0.22], light: 0xff8a3a },
  bolt: { time: 0.64, at: 0.34, cool: 3.2, range: 15, col: [1.0, 1.7, 3.2], light: 0x9cc4ff },
};

// ---------- 번개 줄기 ----------
// 두 점 사이를 잘게 꺾은 선. 큰 꺾임에 작은 꺾임을 겹칩니다
function jag(a, b, n, amp) {
  let p = [a.clone(), b.clone()]; const side = V(), d = V();
  for (let k = amp; p.length < n; k *= 0.52) { const q = [p[0]]; for (let i = 1; i < p.length; i++) { const m = p[i - 1].clone().lerp(p[i], 0.4 + Math.random() * 0.2); d.copy(p[i]).sub(p[i - 1]).normalize(); side.set(rand(1), rand(1), rand(1)).addScaledVector(d, -side.dot(d)).normalize(); q.push(m.addScaledVector(side, k * (0.5 + 0.5 * Math.random())), p[i]); } p = q; }
  return p;
}
// FXSmith로 구운 그림은 덩어리와 밝기로 쓰고, 잔 결과 찢어지는 모양은 여기서 새깁니다. grid.w: 0 불덩이, .5 폭발, 1 번개
const PAINT = `uniform sampler2D map,uNoise;uniform vec4 grid;uniform float frame,opacity,uTime,age,seed;uniform vec3 color;varying vec2 vUv;${SOFT}${FIRE}
float lum(vec2 q){ vec2 cell=vec2(mod(frame,grid.x),floor(frame/grid.x)),uv=clamp(q,grid.z,1.-grid.z); vec4 t=texture2D(map,(cell+uv)/grid.xy); if(t.a<.002)return 0.; t.rgb=pow(t.rgb/t.a,vec3(2.2))*t.a; return max(t.r,max(t.g,t.b))*.45+dot(t.rgb,vec3(.3,.45,.25))*.65; }
void main(){ vec2 q=vec2(vUv.x,1.-vUv.y); float T,a,f; vec3 c;
  if(grid.w>.75){ T=lum(q); a=smoothstep(.56,.84,T)*opacity; if(a<.004)discard; c=mix(vec3(.22,.40,1.25),vec3(.50,.85,1.75),smoothstep(.40,.65,T)); c=mix(c,vec3(2.2,2.2,2.05),smoothstep(.78,.97,T)); gl_FragColor=vec4(c*color*a,a*.94); return; }
  if(grid.w<.25){ // 불덩이: 머리는 꽉 찬 황금빛, 꼬리는 결을 따라 찢깁니다
    vec2 m=vec2(vUv.x-.5,vUv.y)*4.2; float tail=smoothstep(.30,.85,vUv.y),n0=texture2D(uNoise,vec2(m.x*.07+seed,m.y*.06-uTime*.24)).g-.5; q.x+=n0*.20*tail;
    float n1=texture2D(uNoise,vec2(m.x*.21+seed,m.y*.060-uTime*.30)).g-.5,n2=texture2D(uNoise,vec2(m.x*.32-seed,m.y*.105-uTime*.48)).b-.5; T=lum(q); float body=smoothstep(.015,.40,T);
    f=body*1.02+(n1*1.1+n2*.9)*(1.1+2.4*tail)-.16-tail*.10; a=smoothstep(.08,.22,f)*smoothstep(.004,.03,T); T=clamp(f*.95+.05,0.,1.15)-.55*smoothstep(.02,.15,-(n1*.5+n2)); T=max(T,smoothstep(.2,.6,f)*.24);
  }else{ // 폭발: 황금 덩어리로 부풀었다가 가는 그물로 찢어지며 흩어집니다
    vec2 m=(vUv-.5)*4.8; m.y-=age*.45; vec2 wp=vec2(texture2D(uNoise,m*.045+seed).g,texture2D(uNoise,m*.045+seed+.5).g)-.5; m+=wp*1.5; float r=length(m),R=mix(.55,1.85,1.-exp(-age*6.5)),s=smoothstep(.05,.55,age);
    vec2 g=m*.085/(.75+.5*age)+vec2(seed*3.,seed*7.-age*.07); float n1=texture2D(uNoise,g).g,n2=texture2D(uNoise,g*1.5+.4).b,wd=.050*(1.25-age),ln=max(web(n1,wd),web(n2,wd));
    f=(1.-r/R)*mix(1.9,.55,s)+((n1-.5)*1.3+(n2-.5))*mix(1.1,2.2,s)+ln*.50*s+.16-age*.95; a=smoothstep(.10,.22,f)*smoothstep(.5,.44,max(abs(vUv.x-.5),abs(vUv.y-.5))); T=clamp(f*.62+.10-age*.40,0.,.74)+lum(q)*.16*(1.-s)-(.50*smoothstep(.01,.13,.5-n2)+.30*smoothstep(.02,.14,.5-n1))*(1.-s*.6); T=max(T,smoothstep(.2,.7,f)*.20);
  }
  a*=opacity*mix(.66,.97,smoothstep(.05,.5,T))*smoothstep(-.05,.45,behind()+.25*smoothstep(.2,.8,f)); if(a<.004)discard; gl_FragColor=vec4(fireCol(T)*color*a,a*mix(.58,.94,smoothstep(.1,.6,T))); }`;
const MAXV = 2400;
class Bolts {
  constructor(scene) {
    this.l = []; const g = this.g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['aV', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(MAXV * s), s).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(MAXV * 3), 1).setUsage(THREE.DynamicDrawUsage)); g.setDrawRange(0, 0);
    this.o = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec2 aV;varying vec2 v;void main(){v=aV;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      // 하얀 심, 푸른 둘레, 옅은 보랏빛 번짐
      fragmentShader: 'varying vec2 v;void main(){float d=abs(v.x),core=smoothstep(.25,.13,d),edge=smoothstep(.46,.26,d),halo=pow(max(0.,1.-d),3.);vec3 c=mix(vec3(.30,.52,1.55),vec3(2.5,2.45,2.2),core);float a=max(core,edge*.85);gl_FragColor=vec4(c*a*v.y+vec3(.16,.24,.62)*halo*.35*v.y,a*min(v.y,1.)*.9);}' }));
    this.o.frustumCulled = false; this.o.renderOrder = 8; scene.add(this.o);
  }
  // a, b는 벡터를 돌려주는 함수. 줄기가 번쩍일 때마다 새로 꺾입니다
  add(a, b, w = 0.2, life = 0.34, delay = 0) { this.l.push({ a, b, w, life, t: -delay, next: 0, lines: [] }); }
  shape(q) {
    const a = q.a(), b = q.b(), L = a.distanceTo(b); q.lines = [{ p: jag(a, b, L > 4 ? 33 : 17, min(0.95, L * 0.085)), w: q.w }];
    const main = q.lines[0].p, d = b.clone().sub(a).normalize();
    for (let i = 0, n = L > 4 ? 5 : 2; i < n; i++) { const s = main[3 + Math.floor(Math.random() * (main.length - 6))], l = L * (0.10 + 0.16 * Math.random()), e = s.clone().addScaledVector(d, l * 0.8).add(V(rand(l * 0.6), rand(l * 0.6), rand(l * 0.6))); q.lines.push({ p: jag(s, e, 9, l * 0.14), w: q.w * 0.5, tail: true }); }
  }
  update(dt, eye) {
    this.l = this.l.filter(q => { q.t += dt; return q.t < q.life; }); const P = this.g.attributes.position, A = this.g.attributes.aV, I = this.g.index; let n = 0, m = 0; const t = V(), s = V(), c = V();
    for (const q of this.l) {
      if (q.t < 0) continue; if (q.t >= q.next) { q.next = q.t + 0.045 + Math.random() * 0.03; this.shape(q); }
      { const l = q.lines[0].p, o = q.a().clone().sub(l[0]); if (o.lengthSq() > 1e-6) l.forEach((p, i) => p.addScaledVector(o, 1 - i / (l.length - 1))); } // 칼이 움직여도 시작점은 칼끝에
      const u = q.t / q.life, k = (u < 0.22 ? 1.35 : lerp(1, 0, (u - 0.22) / 0.78)) * (0.75 + 0.25 * Math.random());
      for (const { p, w, tail } of q.lines) { if (n + p.length * 2 > MAXV) break;
        for (let i = 0; i < p.length; i++) { t.copy(p[min(i + 1, p.length - 1)]).sub(p[max(i - 1, 0)]); s.crossVectors(t, c.copy(eye).sub(p[i])).normalize(); const e = i / (p.length - 1), r = w * (tail ? 1 - e * 0.85 : 1 - 0.35 * e) * (0.78 + 0.34 * sin(i * 0.55 + q.next * 90)), g = k * (tail ? 0.8 - 0.6 * e : 1); for (const f of [-1, 1]) { P.setXYZ(n, p[i].x + s.x * r * f, p[i].y + s.y * r * f, p[i].z + s.z * r * f); A.setXY(n++, f, g); } if (i) { const o = n - 4; for (const j of [0, 1, 2, 1, 3, 2]) I.array[m++] = o + j; } }
      }
    }
    this.g.setDrawRange(0, m); if (m) P.needsUpdate = A.needsUpdate = I.needsUpdate = true;
  }
}

// ---------- 마법 ----------
// api: { parts, rings, flare, strike(m, 피해, nx, nz, 미는 힘, 크게), shake(...), play(소리), monsters }
// 폭발 불의 크기. 불덩이에서 터져 나온 만큼으로 보이게 불, 조각, 연기, 잔불이 모두 이 값을 따릅니다 (맞는 범위는 따로)
const BOOM = 0.68;
export class Magic {
  constructor(scene, camera, api) { this.scene = scene; this.camera = camera; this.api = api; this.fx = new FXPlayer(scene); this.bolts = new Bolts(scene); this.balls = []; this.later = []; this.glows = []; this.cool = { fire: 0, bolt: 0 }; }
  async load(renderer) {
    const base = import.meta.env.BASE_URL; await Promise.all([['ball', 'fireball_loop'], ['blast', 'fire_blast'], ['zap', 'bolt_hit']].map(([k, f]) => this.fx.load(k, `${base}fx/${f}_flipbook.json`)));
    for (const [k, e] of this.fx.effects) { e.material.fragmentShader = PAINT; for (const k of ['uNoise', 'uUnderZ', 'uRes', 'uProj', 'uSoft', 'uTime']) e.material.uniforms[k] = U[k]; e.material.uniforms.age = { value: 0 }; e.material.uniforms.seed = { value: 0 }; e.material.uniforms.grid.value.w = k === 'zap' ? 1 : k === 'blast' ? 0.5 : 0; renderer.initTexture(e.material.uniforms.map.value); }
    this.warm = [...this.fx.effects.keys()].map(k => this.fx.play(k, { position: V(0, -60, 0), loop: true }));
  }
  // FXSmith 재생기로 띄우되, 그릴 때마다 나이(0~1)와 씨앗을 함께 넘깁니다
  show(k, o, life = 1) { const s = this.fx.play(k, o), draw = s.onBeforeRender, seed = Math.random(); s.onBeforeRender = function () { draw.call(this); const u = this.material.uniforms; u.age.value = min(1, this.time / life); u.seed.value = seed; }; return s; }
  ready() { for (const s of this.warm) s.stop(); } // 셰이더를 미리 준비시키려고 잠깐 놓아둔 것을 치웁니다
  clear(a, b) { const n = Math.ceil(a.distanceTo(b) / 0.4); for (let i = 1; i < n; i++) { const t = i / n, x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t), z = lerp(a.z, b.z, t); if (blocked(x, y, z)) return false; } return true; }
  mid = m => V(m.pos.x, m.pos.y + m.y + m.r * (m.kind === 'king' ? 0.75 : 1), m.pos.z);
  // 보는 쪽에서 가장 알맞은 적. 가깝고 화면 가운데일수록 먼저, 벽과 나무 뒤는 빼고
  aim(hero, yaw, range, any = false) {
    const from = V(hero.pos.x, hero.pos.y + 1.3, hero.pos.z); let best = null, q = 1e9;
    for (const m of this.api.monsters) { if (!m.alive || m.state === 'spawn') continue; const d = hypot(m.pos.x - from.x, m.pos.z - from.z) - m.r, a = abs(angDiff(yaw, Math.atan2(m.pos.x - from.x, m.pos.z - from.z))); if (d > range || (!any && a > 0.75 && d > 4)) continue; const s = d + (any ? 0 : a * 9); if (s < q && this.clear(from, this.mid(m))) { q = s; best = m; } }
    return best;
  }
  // 칼끝에 기운이 모이는 동안
  charge(k, tip, u, dt) {
    const { parts, flare } = this.api, c = SPELLS[k].col; flare(tip.x, tip.y, tip.z, 4 + 12 * u, SPELLS[k].light);
    for (let n = dt * 90; n > 0; n--) if (Math.random() < n) { const d = V(rand(1), rand(1), rand(1)).normalize(), r = 0.35 + 0.25 * Math.random(); parts.emit(tip.x + d.x * r, tip.y + d.y * r, tip.z + d.z * r, { kind: 5, size: 0.04 + 0.03 * Math.random(), col: c, life: 0.16, vx: -d.x * r * 6, vy: -d.y * r * 6, vz: -d.z * r * 6, drag: 0 }); }
    if (Math.random() < dt * 34) parts.emit(tip.x, tip.y, tip.z, { kind: 3, size: 0.22 + 0.42 * u, col: c, life: 0.07 });
  }
  cast(k, tip, hero, target, yaw) { this.cool[k] = SPELLS[k].cool; (k === 'fire' ? this.fire : this.bolt).call(this, tip.clone(), hero, target, yaw); }
  fire(p, hero, target, yaw) {
    const to = target ? this.mid(target) : V(p.x + sin(yaw) * 12, floorY(p.x + sin(yaw) * 12, p.z + cos(yaw) * 12) + 0.6, p.z + cos(yaw) * 12), v = to.sub(p).normalize().multiplyScalar(15);
    const s = this.show('ball', { position: p, size: 4.2, anchor: [0.5, 0.32], color: 0xffffff }); s.renderOrder = 7; this.balls.push({ p, v, s, t: 0, target }); this.api.play('fire');
    this.api.parts.burst(p.x, p.y, p.z, 10, { size: 0.09, col: [2.8, 1.1, 0.25], speed: 2.2, life: 0.3, dx: v.x * 0.15, dz: v.z * 0.15, drag: 3 });
  }
  bolt(p, hero, target, yaw) {
    const { parts, rings, flare, strike, shake, play, monsters } = this.api; play('zap'); let end = target && this.mid(target);
    if (!end) { const step = V(sin(yaw), -0.07, cos(yaw)).multiplyScalar(0.4); end = p.clone(); for (let i = 0; i < 30 && !blocked(end.x, end.y, end.z); i++) end.add(step); }
    const from = () => hero.tip.clone(), hit = (m, a, dmg, big) => { const c = this.mid(m), dx = c.x - a.x, dz = c.z - a.z, d = hypot(dx, dz) || 1; this.spark(c, big ? 2.8 : 2.1); m.stun = m.kind === 'king' ? 0 : 1.1; m.shock = 1.1; strike(m, dmg, dx / d, dz / d, 2.2, false); };
    this.bolts.add(from, target ? () => this.mid(target) : () => end, 0.24, 0.36); flare(lerp(p.x, end.x, 0.8), end.y + 0.8, lerp(p.z, end.z, 0.8), 32, 0xa8ccff);
    shake(sin(yaw), cos(yaw), { stop: target ? 0.09 : 0, shake: 0.34, kick: -2.5, punch: target ? 0.5 : 0.2, buzz: 30 });
    if (!target) { this.spark(end, 2.2); rings.add(end.x, floorY(end.x, end.z), end.z, 1.5, [0.5, 0.9, 2], 0.3); return; }
    hit(target, p, 2, true); rings.add(target.pos.x, target.pos.y, target.pos.z, 1.7, [0.5, 0.9, 2], 0.32);
    // 가까이 있는 적에게 두 번까지 옮겨 튑니다
    const done = new Set([target.id]); let prev = target;
    for (let i = 0; i < 2; i++) { const a = prev, c = this.mid(a), next = monsters.filter(m => m.alive && m.state !== 'spawn' && !done.has(m.id) && this.mid(m).distanceTo(c) < 5.5 && this.clear(c, this.mid(m))).sort((x, y) => this.mid(x).distanceTo(c) - this.mid(y).distanceTo(c))[0]; if (!next) break; done.add(next.id); prev = next; const wait = 0.07 * (i + 1); this.bolts.add(() => this.mid(a), () => this.mid(next), 0.17, 0.3, wait); this.later.push({ t: wait, f: () => { if (next.alive) hit(next, c, 1, false); } }); }
  }
  spark(p, size) { const s = this.fx.play('zap', { position: p, size, angle: Math.random() * TAU }); s.renderOrder = 8; this.api.parts.burst(p.x, p.y, p.z, 16, { size: 0.08, col: [1.2, 2, 3.4], speed: 5.5, g: 7, drag: 2.5, life: 0.4 }); }
  boom(p, direct) {
    const { parts, rings, flare, strike, shake, play, monsters } = this.api, f = floorY(p.x, p.z), y = max(p.y, f + 0.45);
    const s = this.show('blast', { position: V(p.x, y + 0.25, p.z), size: 4.9 * BOOM }, 0.62); s.renderOrder = 8; const q = V().copy(this.camera.position).sub(s.position).normalize(), r = V(q.z, 0, -q.x).normalize(); s.position.addScaledVector(q, 0.45 * BOOM);
    // 판 한 장으로 보이지 않게, 앞뒤로 떨어진 작은 불길 둘을 겹칩니다
    for (const [side, back, up, size, angle, speed] of [[0.34, -0.7, 0.18, 4.1, 0.5, 0.86], [-0.30, 0.8, 0.0, 3.6, -0.6, 1.12]]) { const e = this.show('blast', { position: V(p.x, y + 0.25 + up * BOOM, p.z).addScaledVector(r, side * BOOM).addScaledVector(q, back * BOOM), size: size * BOOM, angle: angle * 0.5, speed, opacity: 0.8 }, 0.62); e.renderOrder = back < 0 ? 7 : 9; }
    this.glows.push({ p: V(p.x, y + 0.7, p.z), t: 0, life: 1.0 });
    // 그물처럼 찢긴 불 조각이 사방으로 튀고, 땅에는 낮은 잔불이 잠깐 남습니다
    for (let i = 0; i < 24; i++) { const a = Math.random() * TAU, v = (2.2 + Math.random() * 4.2) * BOOM, up = Math.random(); parts.emit(p.x + sin(a) * 0.4, y + 0.2 + up * 0.5, p.z + cos(a) * 0.4, { kind: 1, col: [1.75, 0.6, 0.05], a: 1, size: (0.34 + 0.5 * Math.random()) * BOOM, grow: 0.5, life: 0.32 + 0.42 * Math.random(), vx: sin(a) * v, vz: cos(a) * v, vy: (0.6 + up * 3.2) * BOOM, g: 2.5 * BOOM, drag: 3.4 }); }
    if (waterY(p.x, p.z) < f) for (let i = 0; i < 7; i++) { const a = i * 2.4 + Math.random(), d = (0.35 + 1.35 * Math.sqrt(i / 7)) * BOOM, x = p.x + sin(a) * d, z = p.z + cos(a) * d, g = floorY(x, z); if (abs(g - f) < 0.5) this.api.flames.burn(x, g - 0.03, z, 0.25 + 0.28 * Math.random() * (1.4 - d * 0.5), 0.9 + 1.1 * Math.random()); } // 불이 꺼질 때까지 둘레를 물들이는 빛
    play('boom'); rings.add(p.x, f, p.z, 2.1, [1.7, 0.75, 0.2], 0.36);
    for (let i = 0; i < 12; i++) this.later.push({ t: 0.05 + 0.028 * i, f: () => { const a = Math.random() * TAU, v = (0.5 + Math.random() * 1.6) * BOOM, c = 0.22 + Math.random() * 0.14; parts.emit(p.x + sin(a) * 0.3, y + Math.random() * 0.4, p.z + cos(a) * 0.3, { kind: 1, col: [c * 1.1, c, c * 0.92], a: 0.5, size: (0.6 + Math.random() * 0.5) * BOOM, grow: 1.5, life: 0.9 + Math.random() * 0.8, vx: sin(a) * v, vz: cos(a) * v, vy: 0.9 + Math.random() * 1.1, drag: 1.6 }); } });
    parts.burst(p.x, y, p.z, 22, { kind: 2, size: 0.055, col: [3.4, 1.2, 0.2], speed: 5, up: 3, g: 10, life: 1.1 }); parts.burst(p.x, f + 0.1, p.z, 10, { kind: 4, size: 0.12, col: [0.20, 0.14, 0.08], speed: 3.5, up: 3, g: 11, life: 0.9 });
    let any = false; for (const m of [...monsters]) { if (!m.alive || m.state === 'spawn') continue; const c = this.mid(m), dx = c.x - p.x, dz = c.z - p.z, d = hypot(dx, dz) || 0.01; if (m !== direct && (d - m.r > 2.0 || abs(c.y - y) > 2)) continue; any = true; const v = m === direct && d < m.r + 0.5 ? this.last : null, n = v ? hypot(v.x, v.z) || 1 : d; strike(m, m === direct ? 2 : 1, (v ? v.x : dx) / n, (v ? v.z : dz) / n, 7, true); }
    shake(0, 0, { stop: any ? 0.1 : 0, shake: 0.42, punch: any ? 0.7 : 0.3, buzz: 35 });
  }
  // 후처리에 넘길 불의 자리: 공기를 밝히고 뒤 풍경을 일렁이게 합니다
  heat() { return [...this.balls.map(b => ({ x: b.p.x, y: b.p.y, z: b.p.z, r: 1.1, k: 1.1 })), ...this.glows.map(g => ({ x: g.p.x, y: g.p.y + g.t, z: g.p.z, r: 2.3 * BOOM, k: 2.2 * (g.k ?? 1) }))]; }
  update(dt, real) {
    for (const k in this.cool) this.cool[k] = max(0, this.cool[k] - dt); const { parts, flare, monsters } = this.api, e = this.camera.matrixWorldInverse.elements;
    this.later = this.later.filter(q => { q.t -= dt; if (q.t > 0) return true; q.f(); return false; });
    this.balls = this.balls.filter(b => {
      b.t += dt; if (b.target?.alive) { const sp = b.v.length(); b.v.normalize().lerp(this.mid(b.target).sub(b.p).normalize(), min(1, dt * 5)).normalize().multiplyScalar(sp); }
      let end = b.t > 1.7, direct = null; const n = Math.ceil(b.v.length() * dt / 0.15); for (let i = 0; i < n && !end; i++) { b.p.addScaledVector(b.v, dt / n); if (blocked(b.p.x, b.p.y - 0.12, b.p.z)) end = true; for (const m of monsters) if (m.alive && m.state !== 'spawn' && this.mid(m).distanceTo(b.p) < m.r + 0.28) { end = true; direct = m; break; } }
      if (end) { b.s.stop(); this.last = b.v; this.boom(b.p, direct); return false; }
      // 불꼬리가 화면에서 날아온 쪽을 향하게 돌리고, 멀어지는 쪽으로 날면 짧게 보입니다
      const x = e[0] * b.v.x + e[4] * b.v.y + e[8] * b.v.z, y = e[1] * b.v.x + e[5] * b.v.y + e[9] * b.v.z, side = hypot(x, y) / b.v.length(); b.s.position.copy(b.p); b.s.angle = Math.atan2(x, -y); const g = min(1, 0.45 + b.t * 5); b.s.scale.set(4.2 * g, 4.2 * g * lerp(0.75, 1.35, side), 1);
      flare(b.p.x, b.p.y + 0.3, b.p.z, 26 + 5 * sin(b.t * 47) * sin(b.t * 31), 0xff8a3a);
      for (let i = dt * 230; i > 0; i--) if (Math.random() < i) { const k = Math.random(), big = Math.random() < 0.72; parts.emit(b.p.x - b.v.x * dt * k + rand(0.1), b.p.y - b.v.y * dt * k + rand(0.1), b.p.z - b.v.z * dt * k + rand(0.1), big ? { kind: 1, size: 0.34 + 0.2 * Math.random(), grow: -0.5, col: [1.75, 0.42, 0.03], a: 0.8, life: 0.14 + 0.16 * Math.random(), vy: 0.6 } : { kind: 2, size: 0.04, col: [3.2, 1.2, 0.2], life: 0.5, vx: b.v.x * 0.15 + rand(0.8), vy: rand(0.8), vz: b.v.z * 0.15 + rand(0.8), g: 2.5 }); }
      if (Math.random() < dt * 26) parts.emit(b.p.x, b.p.y, b.p.z, { kind: 1, col: [0.25, 0.22, 0.2], a: 0.22, size: 0.3, grow: 1.6, life: 0.7, vy: 0.4 }); return true;
    });
    this.glows = this.glows.filter(g => { g.t += dt; const u = g.t / g.life; if (u >= 1) return false; g.k = (1 - u) ** 1.5 * (0.88 + 0.12 * sin(g.t * 60) * sin(g.t * 37)); flare(g.p.x, g.p.y + u * 0.5, g.p.z, 42 * g.k, u < 0.12 ? 0xffa860 : 0xff7a2c); return true; });
    // 감전된 적은 몸에서 잔 번개가 튑니다
    for (const m of monsters) if (m.shock > 0) { m.shock -= dt; if (m.alive && Math.random() < dt * 11) { const c = this.mid(m), a = Math.random() * TAU, b = a + 1 + Math.random() * 1.5, r = m.r * 1.05, at = w => V(c.x + sin(w) * r, c.y + rand(r * 0.6), c.z + cos(w) * r), p = at(a), q = at(b); this.bolts.add(() => p, () => q, 0.07, 0.09); } }
    this.api.flames.tick(dt); this.fx.update(dt); this.bolts.update(real, this.camera.position);
  }
}
