// 장면을 모으고, 조작·전투·카메라를 돌립니다.
import * as THREE from 'three';
import { U, SUN, LITE, shedTextures, texLimit, CULL } from './shared.js';
import { Options, loadOptions, TEX, texName, houseName, markRun, clearRun, lastCrash, lowerFor } from './options.js';
import { gpuInfo, gpuHelp, gpuTitleNote } from './gpu.js';
import { bakeTextures } from './textures.js';
import { bakeClouds, makeSky, makeMountains } from './sky.js';
import { makeGround, makeRocks, makePebbles, makeWater } from './terrain.js';
import { makeWaterPlants } from './waterplants.js';
import { makeMeadow } from './grass.js';
import { makeTrees } from './trees.js';
import { makeVillage } from './village.js';
import { SEATS } from './camp.js';
import { Hero, ATTACKS, gait } from './hero.js';
import { loadFolk, makeFolk, turnOf } from './folk.js';
import { buildUI, updateMap, updateGoal, showGot, updateGot, Dialog, saySoft, updateSoft, showHearts } from './ui.js';
import { Loot, DyeShop, ITEMS } from './dye.js';
import { Bag } from './bag.js';
import { findRoute } from './route.js';
import { Quests } from './quests.js';
import { dyeTunic } from './herobody.js';
import { Escort, POST, END } from './escort.js';
import { linesFor, PITCH, standSpot, frameShot, gatherWalls } from './talk.js';
import { loadHeroBody } from './herobody.js';
import { Monster, spawnSpot, kingSpot } from './monsters.js';
import { Particles, Trail, Rings, makePollen, makeFlyers, makeFlames, sound } from './fx.js';
import { Magic, SPELLS } from './magic.js';
import { makePost } from './post.js';
import { floorY, height, move, damp, angDiff, clamp, lerp, smooth, hypot, sin, cos, abs, min, max, PI, HOUSES, waterY, canStand, onDock, heading, inVillage, riverD, paved, onBridge, pathD, trodden, mask } from './world.js';
import { addRing, updateRings, setWake } from './water.js';
import { spray } from './fountain.js';
import { makeVats } from './dyevat.js';

const focus = { x: 0, y: 0, z: 0 }; // 그림자·등불·물방울을 챙길 자리. 보통은 용사, 마을을 훑어볼 때는 카메라 앞
const $ = id => document.getElementById(id), wait = () => new Promise(r => { if (document.hidden) { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); } else setTimeout(r, 20); }); // 창이 가려지면 브라우저가 타이머를 늦추므로 다른 길로 기다립니다
const say = async t => { $('load-text').textContent = t; window.__stage?.(t.replace(/ \d+%$/, '')); markRun('load', t.replace(/ \d+%$/, '')); await wait(); }; // 단계를 적어 두면 도중에 페이지가 꺼져도 다음에 열 때 어디서 꺼졌는지 압니다
const GOAL = 10;

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.14;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(52, 1, 0.1, 1600);
scene.fog = new THREE.Fog(0xffffff, 1, 2); // 실제 안개 식은 shared.js의 haze

// 따뜻한 해와 푸른 하늘빛, 땅에서 되비치는 올리브빛. 해와 하늘빛의 차이가 입체감을 만듭니다
const sun = new THREE.DirectionalLight(0xffe0b4, 5.4), hemi = new THREE.HemisphereLight(0xb2cdf0, 0x9a966c, 1.5);
// 가까운 등불·모닥불 세 개와, 칼이 맞을 때 번쩍이는 빛 하나 (수가 변하지 않아야 셰이더를 다시 만들지 않습니다)
const lamps = [0, 1, 2].map(() => new THREE.PointLight(0xffac5c, 0, 11, 1.25)), flash = new THREE.PointLight(0xffd9a0, 0, 13, 1.6); scene.add(...lamps, flash);
function updateLamps(real) {
  const L = village.userData.lamps; for (const l of L) l.d = hypot(l.x - focus.x, l.z - focus.z); L.sort((a, b) => a.d - b.d); const rim = L[3]?.d ?? 99; // 네 번째보다 가까운 만큼 밝혀서 바뀔 때 튀지 않습니다
  lamps.forEach((p, i) => { const l = L[i]; p.position.set(l.x, l.y, l.z); const f = l.fire ? 0.84 + 0.09 * sin(game.time * 11 + l.x) * sin(game.time * 7.3) + 0.07 * sin(game.time * 4.1 + l.z) * sin(game.time * 17) : 0.95 + 0.05 * sin(game.time * 6 + l.x); p.intensity = l.power * f * smooth(0, 3, rim - l.d) * smooth(34, 24, l.d); });
  for (const l of L) if (l.fire && l.d < 30 && Math.random() < real * 7 * l.fire) parts.emit(l.x + (Math.random() - 0.5) * 0.35 * l.fire, l.y - 0.2 * l.fire, l.z + (Math.random() - 0.5) * 0.35 * l.fire, { kind: 0, size: 0.035 + Math.random() * 0.03, col: [3.0, 1.0, 0.2], life: 0.7 + Math.random() * 1.1, vx: 0.25 + (Math.random() - 0.5) * 0.9, vz: 0.15 + (Math.random() - 0.5) * 0.9, vy: 1.1 + Math.random() * 1.2, drag: 0.5 }); // 튀어 오르는 불티
  const f = flash.intensity > lamps[0].intensity ? flash : lamps[0]; U.uFire.value.copy(f.position); U.uFireCol.value.set(f.color.r, f.color.g, f.color.b).multiplyScalar(f.intensity);
  post.fires([...magic.heat(), ...L.filter(l => l.fire && l.d < 40).slice(0, 2).map(l => ({ x: l.x, y: l.y - 0.2 * l.fire, z: l.z, r: 0.95 * l.fire, k: 0.75 * l.fire }))]);
  flash.intensity *= Math.exp(-real * 15);
}
function flare(x, y, z, power, color = 0xffd9a0) { if (power < flash.intensity * 0.8) return; flash.position.set(x, y, z); flash.color.set(color); flash.intensity = power; }
sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 190 });
const SM = LITE ? 1536 : 3072; sun.shadow.mapSize.set(SM, SM); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.5;
scene.add(sun, sun.target, hemi);

let old, chief, dyer, loot, shop, quests, escort, magic, hero, meadow, water, village, folk, parts, trail, rings, flyers, post, pollen, sky, mountains, trees, pebbles, paving, vats, rocks;
const stirAt = new THREE.Vector3(), stirDir = new THREE.Vector3();
const monsters = [], input = { x: 0, z: 0, block: false }, keys = new Set();
const cam = { yaw: PI + 0.10, pitch: 0.2, dist: 5.6, shake: 0, idle: 9, at: new THREE.Vector3(), fov: 52, punch: 0, t: 0, k: new THREE.Vector3(), kv: new THREE.Vector3() };
// 화질 설정: 그리는 해상도의 배율. 자동은 휴대폰 0.85, PC 1에서 시작해 버거우면 낮춥니다
const opt = loadOptions(), QUAL = { high: 1, mid: 0.8, low: 0.6 }, AUTO_Q = LITE ? 0.85 : 1;
const game = { title: true, loading: false, kills: 0, king: null, done: false, stop: 0, hurt: 0, demo: false, time: 0, buffer: 0, quality: QUAL[opt.q] ?? AUTO_Q, spawnT: 0, started: false, freeze: false };

async function build() {
  const body = loadHeroBody(renderer).then(() => loadFolk(renderer)); body.catch(() => {}); // 다른 준비를 하는 동안 같이 받습니다
  await say('나무와 돌의 결을 새기는 중'); U.uTex.value = bakeTextures(renderer, SM > 2000 ? 1024 : 512);
  await say('하늘에 구름을 띄우는 중'); sky = makeSky(bakeClouds(renderer)); mountains = makeMountains(); scene.add(sky, mountains);
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(new THREE.Mesh(sky.geometry, sky.material), new THREE.Mesh(new THREE.CircleGeometry(800, 24).rotateX(-PI / 2).translate(0, -8, 0), new THREE.MeshBasicMaterial({ color: 0x6f8a45 })));
  scene.environment = pm.fromScene(es, 0.02, 0.1, 1000).texture; scene.environmentIntensity = 0.5;
  await say('땅과 강을 빚는 중'); pebbles = makePebbles(); const ground = makeGround(); paving = ground.userData.paving; rocks = makeRocks(); scene.add(ground, paving, rocks, pebbles);
  await say('나무를 심는 중'); trees = makeTrees(); scene.add(trees);
  await say('마을을 짓는 중'); village = makeVillage(houseName(opt)); vats = makeVats(village.userData.vats); scene.add(village, vats);
  meadow = makeMeadow(); scene.add(meadow); await body; hero = new Hero(scene); if (!new URLSearchParams(location.search).has('compare')) wakeAt(campNear(0, -37)); // 다리 건너 초원의 야영지에서 시작합니다. 뒤로 마을 쪽 길과 탑이 보입니다
  for (let left = 1, all = 0; left > 0;) { left = meadow.lod(hero.pos, 12); all = max(all, left); await say(`초원에 풀을 심는 중 ${Math.round((1 - left / (all || 1)) * 100)}%`); }
  await say('용사를 깨우는 중'); folk = makeFolk(scene); shedTextures(scene, renderer); old = folk.looks.find(o => o.roam); { const at = p => ({ x: p.x, y: floorY(p.x, p.z), z: p.z }), stops = [at(END), at(POST)]; gatherWalls(village, [...folk.looks, ...stops]); old.stops = [{ ...at(old), walls: old.walls }, ...stops]; } escort = new Escort(old, { say: saySoft, auto: f => startTalk(f) });
  chief = folk.looks.find(o => o.name === '촌장'); dyer = folk.looks.find(o => o.job === 'stir');
  parts = new Particles(scene); loot = new Loot(scene, { parts, pick: (k, d) => { sound.play(k === 'king' ? 'item' : 'heal'); const I = ITEMS[k], c = new THREE.Color(I.color); showGot(I.name, k, k === 'king' ? 0 : loot.n[k]); parts.burst(d.x, d.y, d.z, 10, { size: 0.05, col: [c.r * 2, c.g * 2, c.b * 2], speed: 2, up: 1, life: 0.5, drag: 2 }); if (k === 'king') banner('왕방울을 얻었습니다', '염색집 주인에게 가져다주세요'); } });
  shop = new DyeShop(loot, { wear: (p, d) => (p === 'cape' ? hero.cape.paint(d.cape) : dyeTunic(d.tunic)), frame: dyeShot, done: (p, d) => { const c = new THREE.Color(d.cape); sound.play('wade'); sound.play('item'); parts.burst(hero.pos.x, hero.pos.y + 1.1, hero.pos.z, 34, { kind: 2, size: 0.06, col: [c.r * 1.5, c.g * 1.5, c.b * 1.5], speed: 2.6, up: 1.6, g: 8, life: 0.8 }); } });
  dyer.script = c => shop.script(c.done && !c.king); quests = new Quests({ looks: folk.looks, old, chief, dyer, escort, loot, shop, game, reward, start: () => { hud(); banner(`몬스터 ${GOAL}마리 잡기`, '다리 건너 초원으로 나가세요'); } }); folk.on = workFx; trail = new Trail(scene); rings = new Rings(scene, parts); pollen = makePollen(scene); flyers = makeFlyers(scene); const flames = makeFlames(scene, village.userData.lamps, parts); magic = new Magic(scene, camera, { parts, rings, flare, monsters, flames, strike: strikeMagic, shake: impact, play: k => sound.play(k) }); await magic.load(renderer);
  const lilies = makeWaterPlants(); scene.add(lilies);
  water = makeWater(renderer, scene, [meadow, pollen, parts.o, lilies, pebbles, paving]); scene.add(water);
  for (const k of ['slime', 'berry', 'slime', 'shroom', 'berry', 'shroom', 'slime']) { let p; for (let i = 0; i < 20; i++) { p = spawnSpot(hero.pos, monsters); if (hypot(p[0] - hero.pos.x, p[1] - hero.pos.z) > 17) break; } monsters.push(new Monster(scene, k, ...p)); }
  post = makePost(renderer, scene, camera, sun, water); applyOptions(); addEventListener('resize', resize);
  await say('지도를 그리는 중'); buildUI(); cam.at.copy(hero.pos); hud(); if (new URLSearchParams(location.search).has('demo')) setDemo(true);
  if (new URLSearchParams(location.search).has('compare')) compareMode();
  await say('마지막 손질 중'); if (hero.sit && !game.demo) startIntro(); updateSun(); await Promise.race([post.ready(), new Promise(r => setTimeout(r, 15000))]); warmShadows(); magic.ready(); frame(0.016); await wait();
  options.autoLook(tuned ? lookWords() : '처음 장면에서 재는 중');
  shots = SHOTS.map(s => s.who ? folkShot(s.who, s.d) : s); near.tris = []; // 마을 첫 장면의 카메라 자리를 미리 골라 둡니다 (일하는 자리에 서 있는 사람들)
  game.ready = true; window.__ready?.(); markRun('play'); begin();
}
// 시작 화면은 바로 띄우고, 게임 시작을 누르면 그때 고른 설정(사람 텍스처 등)으로 불러옵니다
function start() {
  if (!game.title || game.loading) return; game.loading = true; sound.wake(); options.close();
  texLimit.max = TEX[texName(opt)]; options.texNow = texName(opt); options.houseNow = houseName(opt); $('load').classList.replace('ready', 'busy'); window.__stage?.('불러오기 시작');
  build().catch(e => { console.error(e); $('load-text').textContent = '장면을 만들지 못했습니다: ' + e.message; window.__report?.('장면을 만들지 못했습니다: ' + e.message, e.stack); });
}
// 시작 메뉴에서 게임 시작을 누르면 그때부터 장면이 움직입니다 (마을 사람이 부르는 첫 장면도 이때 시작)
function begin() { if (!game.title) return; game.title = false; $('load').classList.add('gone'); sound.wake(); last = due = performance.now(); requestAnimationFrame(loop); startProbe(); }
// 그림자용 셰이더는 물체가 그림자 범위에 처음 들어올 때 만들어져 마을 입구에서 화면이 멈췄습니다. 준비 화면에서 그림자를 드리우는 물체를 화면 밖 것까지 한 번 그려 미리 만들어 둡니다(숨은 물체까지 켜면 그래픽 메모리가 넘쳐 오히려 끊깁니다)
function warmShadows() {
  // 숨겨 둔 것(먼 마을 사람·풀·판석)과 화면 밖의 것도 불러오는 동안 한 번 그려 둡니다.
  // 휴대폰은 처음 그리는 순간에 도형을 올리고 그리는 방식을 준비하느라 1~2초 멈추기 때문입니다 (마을 첫 장면 직전)
  const plain = THREE.Object3D.prototype.onBeforeRender, back = [], hid = [];
  scene.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } if ((o.isMesh || o.isPoints) && o.frustumCulled && o.onBeforeRender === plain) { back.push(o); o.frustumCulled = false; } });
  const S = renderer.shadowMap, auto = S.autoUpdate; S.autoUpdate = S.needsUpdate = true; post.render(0, 0); S.autoUpdate = auto;
  for (const o of back) o.frustumCulled = true; for (const o of hid) o.visible = false;
}
function resize() { const w = innerWidth, h = innerHeight; camera.aspect = w / h; const r = min(devicePixelRatio || 1, 1.5) * game.quality; renderer.setPixelRatio(r); renderer.setSize(w, h, false); post.size(w, h, r); parts.mat.uniforms.scale.value = pollen.material.uniforms.scale.value = h * r / 2 / Math.tan(camera.fov * PI / 360); if (game.ready && !game.title) post.render(game.hurt, cam.punch); } // 크기를 바꾸면 그림판이 지워지므로 바로 한 장 그립니다 (안 그리면 뒤의 하늘색 바탕이 비칩니다)

// ---------- 비교 화면 (?compare=1): 땅과 풀이 어긋나면 어떻게 보이는지 ----------
function compareMode() {
  for (const m of monsters) m.dispose(scene); monsters.length = 0;
  hero.pose(0.016, 0); game.freeze = true; cam.yaw = PI * 0.62; cam.pitch = 0.2; cam.dist = 5.2; document.body.classList.add('compare');
  const modes = [['정상', 0, 0, '땅과 풀이 같은 높이, 같은 색을 씁니다'], ['높이가 어긋남', 0.75, 0, '땅이 낮은 곳은 풀이 공중에 뜨고, 높은 곳은 풀이 땅속에 묻힙니다'], ['색이 어긋남', 0, 1, '풀은 초록인데 땅은 다른 색이라 풀 사이와 먼 곳에 땅이 드러납니다']];
  const box = document.createElement('div'), note = document.createElement('p'); box.id = 'compare'; box.append(note);
  const pick = i => { U.uOff.value = modes[i][1]; U.uFlat.value = modes[i][2]; note.textContent = modes[i][3]; box.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', k === i)); };
  modes.forEach((m, i) => { const b = document.createElement('button'); b.textContent = m[0]; b.addEventListener('click', () => pick(i)); box.append(b); });
  document.body.append(box); pick(0);
}

// ---------- 전투 ----------
function press(k) {
  sound.wake(); game.started = true;
  if (k === 'attack') game.buffer = 0.28;
  if (SPELLS[k]) { if (magic.cool[k] > 0.3) return; game.want = { k, t: 0.35 }; }
  if (hero.state === 'sit' && k === 'roll') game.rise = true;
  if (k === 'roll' && ['idle', 'attack', 'cast'].includes(hero.state) && !hero.swim && !hero.air && !(hero.rollCool > 0)) {
    const d = wish(); if (d.l > 0.1) hero.yaw = d.a; hero.state = 'roll'; hero.t = 0; hero.rollCool = 0.62; sound.play('roll'); puff(hero.pos, 6);
  }
}
// 물보라: 왕관처럼 튀는 물방울과 퍼지는 고리. s는 세기. 뽀얀 물안개는 연기처럼 보여 쓰지 않습니다
function splash(x, z, s) {
  const y = waterY(x, z), n = Math.round(10 + 34 * s);
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = 0.25 * (0.4 + s), v = (0.7 + Math.random() * 1.5) * (0.5 + s), e = Math.random(); parts.emit(x + sin(a) * q, y + 0.03, z + cos(a) * q, { kind: 2, col: [0.82, 0.96, 1.05], a: 0.8, size: (0.022 + 0.04 * e * e) * (0.7 + s * 0.6), life: 0.9, vx: sin(a) * v, vz: cos(a) * v, vy: (1.2 + Math.random() * 2.6) * (0.45 + s * 0.75), g: 9.8, drag: 0.4, wet: y }); }
  // 왕관: 굵은 물줄기가 한 바퀴 둘러 솟습니다. 높이는 제각각
  for (let i = 0, k = Math.round(8 + 14 * s); i < k; i++) { const a = (i + Math.random() * 0.7) / k * 6.283, v = (0.9 + 0.5 * Math.random()) * (0.5 + s), up = (1.5 + 1.9 * Math.random()) * (0.5 + 0.7 * s); for (let j = 0; j < 3; j++) parts.emit(x + sin(a) * 0.22, y + 0.02, z + cos(a) * 0.22, { kind: 2, col: [0.62, 0.84, 0.92], a: 0.6, size: (0.075 - 0.018 * j) * (0.6 + 0.6 * s), life: 0.8, vx: sin(a) * v * (1 - j * 0.12), vz: cos(a) * v * (1 - j * 0.12), vy: up * (1 - j * 0.2), g: 9.8, drag: 0.3, wet: y }); }
  addRing(x, z, 0.14 + 0.26 * s);
}
const puff = (p, n, s = 1) => { if (p.y < waterY(p.x, p.z) - 0.05) return; for (let i = 0; i < n; i++) parts.emit(p.x + (Math.random() - 0.5) * 0.4 * s, p.y + 0.08, p.z + (Math.random() - 0.5) * 0.4 * s, { kind: 1, col: [0.64, 0.54, 0.39], a: 0.42, size: 0.36 * s, grow: 1.4, life: 0.5, vx: (Math.random() - 0.5) * 1.6 * s, vz: (Math.random() - 0.5) * 1.6 * s, vy: 0.5 }); };
function nearest(r) { let b = null, q = r; for (const m of monsters) if (m.alive && m.state !== 'spawn') { const d = hypot(m.pos.x - hero.pos.x, m.pos.z - hero.pos.z) - m.r; if (d < q) { q = d; b = m; } } return b; }
function startAttack() {
  const chain = hero.state === 'attack' || hero.comboT > 0; hero.combo = chain ? (hero.combo + 1) % 3 : 0; hero.state = 'attack'; hero.t = 0; hero.hits = new Set(); hero.combat = 4; game.buffer = 0;
  const w = wish(), n = nearest(3.4); if (n) hero.yaw = Math.atan2(n.pos.x - hero.pos.x, n.pos.z - hero.pos.z); else if (w.l > 0.1) hero.yaw = w.a;
  hero.step = n ? clamp(hypot(n.pos.x - hero.pos.x, n.pos.z - hero.pos.z) - n.r - 0.85, 0, 1.6) : 0.7; sound.play(hero.combo === 2 ? 'heavy' : 'swing');
}
// 타격감 한 묶음. stop 멈추는 초, shake 흔들림, kick 카메라가 밀리는 세기, punch 확 당겨지는 세기, slow 느린 동작 초
const calm = 1.5; // 화면 흔들림 세기 (1 보통, 1.5 세게). '세게'로 고정합니다
function impact(dx, dz, { stop = 0, shake = 0, kick = 0, punch = 0, slow = 0, buzz = 0 }) {
  game.stop = max(game.stop, stop); game.slow = max(game.slow ?? 0, slow); cam.shake = min(0.8, max(cam.shake, shake * calm)); cam.punch = max(cam.punch ?? 0, punch * calm);
  if (kick) { cam.kv.x += dx * kick * calm; cam.kv.z += dz * kick * calm; cam.kv.y -= kick * 0.3 * calm; }
  if (buzz && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(buzz);
}
const HITS = [ // 세 번 이어지는 공격마다 점점 세게
  { stop: 0.055, shake: 0.2, kick: 2.6, buzz: 12 },
  { stop: 0.07, shake: 0.25, kick: 3.4, buzz: 16 },
  { stop: 0.13, shake: 0.42, kick: 6.5, punch: 0.75, buzz: 32 },
];
const colorOf = m => { const c = new THREE.Color(m.K.color); return [c.r * 1.2, c.g * 1.2, c.b * 1.2]; };
function strikeMonsters() {
  const A = ATTACKS[hero.combo]; if (hero.t < A.hit[0] || hero.t > A.hit[1]) return;
  if (hero.combo === 2 && !hero.slammed && hero.t > 0.32) { hero.slammed = true; const x = hero.pos.x + sin(hero.yaw) * 1.4, z = hero.pos.z + cos(hero.yaw) * 1.4; rings.add(x, floorY(x, z), z, 2.3, [1.1, 0.85, 0.4], 0.4); puff({ x, y: floorY(x, z), z }, 9, 1.6); cam.shake = max(cam.shake, 0.22 * calm); }
  for (const m of monsters) {
    if (!m.alive || hero.hits.has(m.id)) continue; const dx = m.pos.x - hero.pos.x, dz = m.pos.z - hero.pos.z, d = hypot(dx, dz);
    if (d - m.r > A.reach || abs(angDiff(hero.yaw, Math.atan2(dx, dz))) > A.arc / 2 + m.r / max(d, 0.3) * 0.5) continue;
    const nx = dx / (d || 1), nz = dz / (d || 1), heavy = hero.combo === 2, y = m.pos.y + m.y + m.r * 0.9, hx = m.pos.x - nx * m.r * 0.8, hz = m.pos.z - nz * m.r * 0.8;
    hero.hits.add(m.id); const dead = m.hurt(A.dmg + (quests.sword ? 1 : 0), nx, nz, A.push, heavy), big = heavy || dead;
    flare(hx - nx * 0.3, y + 0.5, hz - nz * 0.3, big ? 15 : 7); sound.play(big ? 'smash' : 'hit'); impact(nx, nz, HITS[hero.combo]); if (dead) impact(nx, nz, { stop: 0.15, shake: 0.46, kick: heavy ? 0 : 3, punch: 0.9, slow: 0.22, buzz: 40 });
    parts.emit(hx, y, hz, { kind: 3, size: big ? 2.5 : 1.6, life: big ? 0.17 : 0.13, col: [2.2, 1.8, 1.1] }); parts.burst(hx, y, hz, big ? 20 : 10, { size: big ? 0.11 : 0.09, col: [2.6, 1.8, 0.7], speed: big ? 8 : 5.5, life: 0.4, g: 6, drag: 3, dx: nx * 3.5, dz: nz * 3.5 });
    parts.burst(hx, y, hz, big ? 16 : 9, { kind: 2, size: 0.13, col: colorOf(m), speed: big ? 4.5 : 3.2, up: 1.8, g: 11, life: 0.7, dx: nx * 2, dz: nz * 2 }); if (big) rings.add(m.pos.x, m.pos.y, m.pos.z, 1.9, [1.4, 1.1, 0.55], 0.28);
    if (dead) kill(m);
  }
}
// 마을 사람이 일할 때 나는 소리와 튀는 것: 모루의 불똥, 돌가루, 빗자루 먼지. 톱, 호미, 젓기는 소리만
const WORK_SND = { spark: 'anvil', chip: 'chisel', dust: 'sweep' };
function workFx(k, x, y, z) {
  sound.work(WORK_SND[k] ?? k, (1 - smooth(2, 22, Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z))) * (game.title ? 0 : 1)); // 가까울수록 크게, 22m 밖에서는 들리지 않습니다
  if (k === 'spark') for (let i = 0; i < 7; i++) parts.emit(x, y, z, { kind: 0, size: 0.018 + Math.random() * 0.018, col: [3.0, 1.2, 0.3], life: 0.25 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 2.6, vz: (Math.random() - 0.5) * 2.6, vy: 0.8 + Math.random() * 1.6, g: 8, drag: 1 });
  else if (k === 'chip') for (let i = 0; i < 4; i++) parts.emit(x, y, z, { kind: 2, size: 0.012 + Math.random() * 0.012, col: [0.62, 0.58, 0.50], life: 0.5, vx: (Math.random() - 0.5) * 1.4, vz: (Math.random() - 0.5) * 1.4, vy: 0.4 + Math.random() * 0.9, g: 8 });
  else if (k === 'dust') parts.emit(x, y, z, { kind: 1, col: [0.62, 0.55, 0.43], a: 0.16, size: 0.22, grow: 1.3, life: 0.8, vy: 0.22, vx: (Math.random() - 0.5) * 0.5, vz: (Math.random() - 0.5) * 0.5 });
}
// ---------- 마법 ----------
function startCast() {
  const k = game.want.k, yaw = game.demo ? hero.yaw : cam.yaw; game.want = null; hero.mark = magic.aim(hero, yaw, SPELLS[k].range, game.demo); hero.aimYaw = yaw;
  hero.state = 'cast'; hero.t = 0; hero.spell = k; hero.thrown = false; hero.slammed = false; hero.combat = 4; hero.block = false; sound.play('swing');
}
function strikeMagic(m, dmg, nx, nz, push, heavy) {
  const y = m.pos.y + m.y + m.r, dead = m.hurt(dmg, nx, nz, push, heavy); if (m !== game.king) sound.play('hit');
  parts.burst(m.pos.x, y, m.pos.z, 10, { kind: 2, size: 0.12, col: colorOf(m), speed: 3.4, up: 1.8, g: 11, life: 0.7, dx: nx * 2, dz: nz * 2 }); if (dead) { impact(nx, nz, { stop: 0.13, shake: 0.44, punch: 0.8, slow: 0.2, buzz: 40 }); kill(m); }
}
// 쓰러뜨린 순간: 수를 세고, 몸은 날아갑니다. 터지는 것은 pop에서
function kill(m) {
  if (m === game.king) { game.done = true; game.king = null; game.stop = 0.34; game.slow = 1.1; cam.shake = 0.6 * calm; cam.punch = 1.3 * calm; hero.hp = hero.maxHp; }
  else if (!m.minion && !game.done && game.metChief) { game.kills++; if (game.kills === GOAL) game.kingDue = true; } // 촌장의 부탁을 받은 뒤부터 셉니다. 왕은 바래다주는 중이나 마을, 강가에서는 나타나지 않고 기다립니다
  hud();
}
function pop(m) {
  if (!m.minion) loot.drop(m.kind, m.pos); // 염료 재료를 떨어뜨립니다
  const { x, y, z } = m.pos, s = m.kind === 'king' ? 3 : 1, c = colorOf(m); sound.play('pop');
  parts.burst(x, y + 0.45 * s, z, 22 * s, { kind: 2, size: 0.15 * s, col: c, speed: 4 * Math.sqrt(s), up: 2.2, g: 11, life: 0.9 }); parts.burst(x, y + 0.4 * s, z, 8 * s, { kind: 1, size: 0.6 * s, grow: 0.9, col: c.map(v => v * 0.35 + 0.42), a: 0.62, speed: 1.4 * s, life: 0.6 });
  parts.burst(x, y + 0.5, z, 10 * s, { size: 0.07, col: [1.9, 1.45, 0.6], speed: 0.9, up: 0.5, life: 1.1, drag: 2 }); rings.add(x, y, z, 1.5 * s, c, 0.45);
  if (m.kind === 'king') { impact(0, 0, { stop: 0.08, shake: 0.65, punch: 1.2, buzz: 120 }); rings.add(x, y, z, 8, [1.6, 1.4, 0.8], 0.8); sound.play('slam'); game.winT = 4.5; banner('마을에 평화가 돌아왔습니다', '왕슬라임을 물리쳤습니다'); sound.play('victory'); }
}
function callKing() {
  const at = kingSpot(hero.pos, hero.yaw); if (!at) return; const [x, z] = at, k = new Monster(scene, 'king', x, z); k.cool = 1.6; game.kingDue = false;
  monsters.push(k); game.king = k; hud(); banner('왕슬라임이 나타났습니다', '붉게 떨면 곧 뛰어오릅니다. 구르거나 방패로 막으세요'); rings.add(x, k.pos.y, z, 6, [0.4, 0.6, 1.6], 0.9); cam.shake = 0.5 * calm; sound.play('slam'); puff(k.pos, 22, 4);
}
function hitHero(m, dmg, heavy) {
  if (game.talk || game.scene || hero.hp <= 0 || hero.inv > 0 || hero.state === 'roll' || hero.state === 'win') return;
  const dx = hero.pos.x - m.pos.x, dz = hero.pos.z - m.pos.z, d = hypot(dx, dz) || 1, facing = abs(angDiff(hero.yaw, Math.atan2(-dx, -dz))) < 1.25; hero.combat = 4;
  if (hero.block && facing) {
    const x = hero.pos.x - dx / d * 0.5, z = hero.pos.z - dz / d * 0.5, y = hero.pos.y + 1.0; parts.burst(x, y, z, 14, { size: 0.08, col: [2.4, 2, 1.1], speed: 5, g: 8, life: 0.35 });
    flare(x, y + 0.2, z, 8, 0xffe0b0); sound.play('block'); m.kv.x = -dx / d * (heavy ? 1.5 : 7); m.kv.z = -dz / d * (heavy ? 1.5 : 7); if (!heavy) { m.set('hurt'); m.lift = m.y; m.vy = 2.2; } hero.kv.x = dx / d * (heavy ? 6 : 3); hero.kv.z = dz / d * (heavy ? 6 : 3); parts.emit(x, y, z, { kind: 3, size: heavy ? 2.6 : 1.6, life: 0.14, col: [2.0, 1.8, 1.35] }); impact(dx / d, dz / d, heavy ? { stop: 0.12, shake: 0.45, kick: 5, punch: 0.6, buzz: 40 } : { stop: 0.075, shake: 0.24, kick: 3, buzz: 18 }); return;
  }
  if (hero.sit) { hero.pos.x = hero.sit.fx; hero.pos.z = hero.sit.fz; hero.sit = null; } // 앉아 있다 맞으면 벌떡 일어납니다
  hero.hp = max(0, hero.hp - dmg); hero.inv = 0.9; game.hurt = 0.55; impact(dx / d, dz / d, { stop: heavy ? 0.14 : 0.1, shake: heavy ? 0.55 : 0.4, kick: heavy ? 7 : 5, punch: heavy ? 0.8 : 0, buzz: 60 }); parts.burst(hero.pos.x, hero.pos.y + 1, hero.pos.z, 12, { size: 0.09, col: [2.3, 0.75, 0.4], speed: 4.5, g: 6, drag: 3, life: 0.35 }); sound.play('hurt'); hero.kv.x = dx / d * 6; hero.kv.z = dz / d * 6; hero.state = hero.hp > 0 ? 'hurt' : 'down'; hero.t = 0; hud();
  if (hero.hp <= 0) banner('쓰러졌습니다', '잠시 뒤 모닥불 앞에서 눈을 뜹니다');
}
function event(k, m) {
  if (k === 'strike') hitHero(m, m.K.dmg); if (k === 'land') puff(m.pos, 5, m.kind === 'king' ? 2 : 1);
  if (k === 'pop') pop(m);
  if (k === 'bounce') { const s = min(1, m.hard / 8); sound.play('bounce'); puff(m.pos, 6, 1 + s); cam.shake = max(cam.shake, 0.15 * s * calm); parts.scatter(m.pos.x, m.pos.z, 0.4, 12, 1.6); } // 튀는 풀잎
  if (k === 'bump') { sound.play('hit'); const y = m.pos.y + m.y + 0.4; parts.emit(m.pos.x, y, m.pos.z, { kind: 3, size: 1.4, life: 0.13, col: [2.1, 1.75, 1.1] }); cam.shake = max(cam.shake, 0.2 * calm); }
  if (k === 'trail') parts.emit(m.pos.x, m.pos.y + m.y + m.r * 0.8, m.pos.z, { kind: 1, col: [0.95, 0.95, 0.88], a: 0.38, size: 0.45, grow: 0.9, life: 0.35 });
  if (k === 'crack') { parts.burst(m.pos.x, m.pos.y + 1.2, m.pos.z, 8, { size: 0.2, col: [2.0, 1.8, 1.5], speed: 6, life: 0.4, drag: 2 }); sound.play('bounce'); cam.shake = max(cam.shake, 0.22 * calm); }
  if (k === 'notice') sound.play('notice');
  if (k === 'notice') for (let i = -1; i < 2; i++) parts.emit(m.pos.x + cos(cam.yaw) * i * -0.13, m.pos.y + m.r * 2.5, m.pos.z + sin(cam.yaw) * i * 0.13, { kind: 5, size: 0.10, life: 0.32, col: [1.9, 1.2, 0.4], vx: cos(cam.yaw) * i * -1.5, vz: sin(cam.yaw) * i * 1.5, vy: 2.6, drag: 5 }); // 알아챈 순간: 머리 위로 짧은 획 셋
  if (k === 'slam') { rings.add(m.pos.x, m.pos.y, m.pos.z, 4.4, [0.7, 0.9, 2], 0.55); puff(m.pos, 24, 4); sound.play('slam'); impact(0, 0, { shake: 0.55 * smooth(22, 5, hypot(hero.pos.x - m.pos.x, hero.pos.z - m.pos.z)), punch: 0.35 }); if (hypot(hero.pos.x - m.pos.x, hero.pos.z - m.pos.z) < 3.4) hitHero(m, m.K.dmg, true); if (monsters.filter(q => q.minion && q.alive).length < 3 && Math.random() < 0.5) { const a = Math.random() * 6.28, x = m.pos.x + sin(a) * 2.4, z = m.pos.z + cos(a) * 2.4, ok = canStand(x, z) && !inVillage(x, z, 1), q = new Monster(scene, 'slime', ok ? x : m.pos.x, ok ? z : m.pos.z); q.minion = true; q.hp = 1; q.size *= 0.75; monsters.push(q); } }
}

// ---------- 모닥불에 앉기 ----------
// 통나무 가까이에서만 묻습니다. 쫓아오는 몬스터가 있으면 앉을 수 없습니다
function seatNear() {
  const h = hero; if (game.demo || game.freeze || h.state !== 'idle' || h.swim || h.air || h.goal) return null; let best = null, q = 1.15;
  for (const s of SEATS) { const dx = h.pos.x - s.cx, dz = h.pos.z - s.cz, d = hypot(max(0, abs(dx * s.c + dz * s.s) - s.len / 2), dx * sin(s.a) + dz * cos(s.a)); if (d < q) { q = d; best = s; } }
  return best && !monsters.some(m => m.alive && m.state !== 'idle' && m.state !== 'spawn' && hypot(m.pos.x - h.pos.x, m.pos.z - h.pos.z) < 9) ? best : null;
}
function interact() {
  sound.wake(); game.started = true; if (hero.state === 'sit') { game.rise = true; return; } const s = seatNear(); if (!s) { const f = talkNear(); if (f) startTalk(f); return; }
  // 불 쪽에 있으면 곧장, 통나무 뒤에 있으면 트인 끝으로 돌아서 갑니다
  const out = (hero.pos.x - s.cx) * sin(s.a) + (hero.pos.z - s.cz) * cos(s.a), e = s.end * (s.len * 0.36 + s.r + 0.55), at = o => [s.cx + s.c * e + sin(s.a) * o, s.cz + s.s * e + cos(s.a) * o];
  hero.goal = { s, t: 0, path: out < -0.2 ? [[s.fx, s.fz]] : [at(0.3), at(-0.5), [s.fx, s.fz]] };
}
function follow(dt, w) { // 앉을 자리로 걸어갑니다. 직접 움직이면 그만둡니다
  const h = hero, g = h.goal; g.t += dt; if (w.l > 0.1 || input.block || h.state !== 'idle' || game.buffer > 0 || game.want || g.t > 5) { h.goal = null; return w; }
  const [x, z] = g.path[0], d = hypot(x - h.pos.x, z - h.pos.z), end = g.path.length === 1; if (d < (end ? 0.07 : 0.22)) { g.path.shift(); if (end) { h.goal = null; h.sit = g.s; h.state = 'sit'; h.t = 0; h.from = [h.pos.x, h.pos.z]; h.healT = 1.5; game.rise = false; } return { l: 0, a: h.yaw }; }
  return { l: end ? clamp(d * 1.3, 0.1, 0.5) : 0.5, a: Math.atan2(x - h.pos.x, z - h.pos.z) };
}
// 야영지마다 첫 번째 통나무가 앉는 자리입니다
function campNear(x, z) { let b = null, q = 1e9; for (const s of SEATS) { const d = hypot(s.fire.x - x, s.fire.z - z); if (d < q - 0.01) { q = d; b = s; } } return b; }
// 통나무에 앉은 채로 깨어납니다. off: 카메라가 보는 쪽 (용사가 보는 쪽에서 돌린 각도)
function wakeAt(s, off = 3.5) {
  const h = hero; Object.assign(h, { goal: null, sit: s, state: 'sit', t: 1, grabT: null, from: [s.x, s.z], healT: 1.5, air: false, swim: false, block: false, vy: 0, dip: 0, prone: 0, wet: 0, wetH: 0, depth: 0, surf: -99, lean: 0, combat: 0, yaw: s.yaw, sitK: 1 });
  h.pos.set(s.x, floorY(s.x, s.z), s.z); h.vel.set(0, 0, 0); h.kv = { x: 0, z: 0 }; game.rise = false; game.buffer = 0; game.want = null; setWake(s.x, s.z, 0, 1, 0, 9); for (let i = 0; i < 24; i++) h.pose(0.04, game.time); // 앉은 자세와 기대 놓은 검, 망토가 자리 잡게
  cam.yaw = s.yaw + off; cam.pitch = 0.14; cam.at.copy(h.pos); cam.zoom = cam.dist; cam.shake = cam.punch = 0; cam.k.set(0, 0, 0); cam.kv.set(0, 0, 0);
}
// 쓰러진 뒤: 화면이 어두워진 사이에 가까운 모닥불로 옮깁니다
function revive() {
  const h = hero, s = campNear(h.pos.x, h.pos.z); h.hp = h.maxHp; h.inv = 2.5; game.hurt = 0; wakeAt(s); hud();
  for (let i = monsters.length - 1; i >= 0; i--) { const m = monsters[i]; if (m !== game.king && (m.minion || hypot(m.pos.x - s.x, m.pos.z - s.z) < 17)) { m.dispose(scene); monsters.splice(i, 1); } } // 깨어난 자리는 안전하게 비웁니다
  const k = game.king; if (k) { for (let i = 0, far = 0; i < 60; i++) { const [x, z] = spawnSpot(h.pos, []), d = hypot(x - h.pos.x, z - h.pos.z); if (d > far) { far = d; k.pos.set(x, floorY(x, z), z); k.home = { x, z }; } if (far > 25) break; } k.y = 0; k.kv.x = k.kv.z = 0; k.set('idle'); k.cool = 1.6; } // 왕슬라임은 야영지 언저리까지 따라와 있습니다
  updateCamera(0.001); const t0 = performance.now(); while (meadow.lod(camera.position, 12) > 0 && performance.now() - t0 < 250); game.dark = 0.35;
}
// 통나무와 불 사이에서 통나무 쪽으로 가려 하면, 걸려 서지 않고 트인 끝으로 돌아 나갑니다
function around(w) {
  if (w.l < 0.1) return w; const h = hero;
  for (const s of SEATS) {
    const dx = h.pos.x - s.cx, dz = h.pos.z - s.cz, out = dx * sin(s.a) + dz * cos(s.a), along = (dx * s.c + dz * s.s) * s.end, e = s.len * 0.36 + s.r + 0.55; if (out < -1.3 || out > 0.15 || along > e - 0.08 || along < -e || cos(w.a - s.a) < 0.3) continue;
    const X = s.cx + s.c * e * s.end - sin(s.a) * 0.6, Z = s.cz + s.s * e * s.end - cos(s.a) * 0.6, d = hypot(X - h.pos.x, Z - h.pos.z); return { l: w.l, a: d > 0.15 ? Math.atan2(X - h.pos.x, Z - h.pos.z) : Math.atan2(s.c * s.end, s.s * s.end) };
  }
  return w;
}
// 통나무 뒤쪽으로 가려 하면 앞으로 일어나 돌아가지 않고 통나무를 넘어 일어섭니다
function behind(s, w) {
  if (w.l < 0.3 || cos(w.a - s.a) < 0.25) return null; const a = (s.x - s.cx) * s.c + (s.z - s.cz) * s.s, r = s.r + 0.62, x = s.cx + s.c * a + sin(s.a) * r, z = s.cz + s.s * a + cos(s.a) * r; return canStand(x, z) && !(escort.mode !== 'home' && hypot(old.x - x, old.z - z) < 0.6) ? [x, z] : null;
}
function updateSit(dt, w) {
  const h = hero, s = h.sit, down = h.state === 'sit', over = !down && h.over, e = down ? smooth(0.25, 0.75, h.t) : 1 - smooth(0.05, 0.45, h.t), [fx, fz] = down ? h.from : over || [s.fx, s.fz];
  h.pos.x = lerp(fx, s.x, e); h.pos.z = lerp(fz, s.z, e); h.pos.y = over ? lerp(floorY(fx, fz), floorY(s.x, s.z), e) + 0.5 * sin(PI * e) : damp(h.pos.y, floorY(h.pos.x, h.pos.z), 20, dt); h.yaw += angDiff(h.yaw, over ? s.yaw + PI : s.yaw) * (1 - Math.exp(-12 * dt)); h.vel.set(0, 0, 0); h.kv.x = h.kv.z = 0; h.lean = damp(h.lean, 0, 8, dt); h.block = false; h.push = h.turn = 0; h.prone = 0; h.depth = 0; h.surf = -99; h.awake = false;
  seen.set(s.fire.x, s.fire.y + 1.0, s.fire.z); const m = nearest(7); if (m) seen.set(m.pos.x, m.pos.y + m.r + 0.3, m.pos.z); h.gaze = seen;
  h.wet = max(0, (h.wet ?? 0) - dt / 3); if (!h.wet) h.wetH = 0; U.uWet.value.set(h.pos.y + (h.wetH ?? 0), smooth(0, 0.5, h.wet)); updateRings(dt); // 불 옆이라 젖은 옷도 빨리 마릅니다
  if (!down) { if (h.t > 0.5) { h.state = 'idle'; h.sit = null; } return; }
  if (h.hp < h.maxHp && (h.healT -= dt) <= 0) { h.healT = 0.8; h.hp = min(h.maxHp, h.hp + 1); sound.play('heal'); hud(); $('hp').animate?.([{ transform: 'scale(1.12)' }, { transform: 'none' }], 320); }
  // 일어나려 하면 먼저 통나무에 기대 둔 검과 방패를 손으로 집어 들고(0.75초), 그다음에 일어섭니다
  if (h.grabT == null && h.t > 0.97 && (game.rise || w.l > 0.3 || input.block || game.buffer > 0 || game.want)) { h.grabT = h.laid ? 0 : 0.75; h.over = behind(s, w); game.rise = false; game.buffer = 0; game.want = null; }
  if (h.grabT >= 0.75) { h.state = 'rise'; h.t = 0; h.grabT = null; }
}

// ---------- 마을 사람과 이야기하기 ----------
const dialog = new Dialog(sound), bag = new Bag(sound, () => ({ n: loot.n, now: shop.now, open: shop.open, sword: quests.sword }));
// 보답 받기
function reward(k, from) {
  const h = hero; sound.play('quest'); parts.burst(h.pos.x, h.pos.y + 1.2, h.pos.z, 26, { size: 0.07, col: [2.2, 1.6, 0.6], speed: 2.4, up: 1.6, life: 0.9, drag: 2 });
  if (k === 'heart') { h.maxHp += 2; h.hp = h.maxHp; hud(); banner('하트가 한 칸 늘었습니다', from); $('hp').animate?.([{ transform: 'scale(1.18)' }, { transform: 'none' }], 600); }
  else if (k === 'sword') banner('검이 더 강해졌습니다', from);
  else { loot.n[k] += 2; showGot(ITEMS[k].name, k, loot.n[k]); banner(`${ITEMS[k].name} 2개를 받았습니다`, from); }
}
function openBag() { if (!game.ready || game.demo || game.freeze || game.talk || game.scene || hero.state === 'down') return; keys.clear(); pad = null; nub.style.transform = ''; game.buffer = 0; game.want = null; bag.open(); }
function talkNear() {
  const h = hero; if (game.demo || game.freeze || game.talk || game.scene || game.talkCool > 0 || h.state !== 'idle' || h.swim || h.air || h.goal || h.block) return null; let best = null, q = 2.5;
  for (const f of folk.looks) { const dx = f.x - h.pos.x, dz = f.z - h.pos.z, d = hypot(dx, dz), k = d + abs(angDiff(h.yaw, Math.atan2(dx, dz))) * 0.25; if (d < 2.5 && k < q + 0.4 && abs(f.y - h.pos.y) < 1.2) { q = k; best = f; } }
  return best && !monsters.some(m => m.alive && m.state !== 'idle' && m.state !== 'spawn' && hypot(m.pos.x - h.pos.x, m.pos.z - h.pos.z) < 9) ? best : null;
}
function startTalk(f) {
  if (f.stops) f.walls = f.stops.find(p => hypot(p.x - f.x, p.z - f.z) < 2)?.walls ?? new Float32Array(0);
  const spot = standSpot(f, hero.pos, turnOf(f)); game.talk = { f, spot, t: 0 }; cam.shot = frameShot(f, spot, camera.aspect); f.talk = true; f.nodT = 9; hero.goal = null; keys.clear(); game.buffer = 0; game.want = null; document.body.classList.add('talk');
  cam.tour = false; dialog.open(f.name, linesFor(f, { left: max(0, GOAL - game.kills), king: !!game.king, done: game.done }), { pitch: PITCH[f.name], wait: sound.voice(f.kind, PITCH[f.name]), page: () => { f.nodT = 0; }, chose: k => { if (k === 'escort') { escort.accept(); sound.accept(); banner('길 잃은 노인', '지도의 붉은 점선을 따라 마을까지 바래다주세요'); return true; } }, done: () => { f.talk = f.speak = false; game.talk = null; game.talkCool = 0.5; quests.finish(f); if (f === old) escort.talked(); if (f === dyer) shop.restore(); document.body.classList.remove('talk'); } });
}
// 색을 고를 때: 망토는 뒷모습, 옷은 앞모습. 고르는 칸이 오른쪽에 있으니 용사를 왼쪽에 둡니다. 둘레를 돌려 보며 가리는 것이 없는 자리를 씁니다
const ray = new THREE.Raycaster();
function dyeShot(part) {
  const T = game.talk; if (!T) return; const plain = T.shot ??= cam.shot; if (!part) { cam.shot = plain; return; }
  const [x, z] = T.spot, y = hero.pos.y, yaw = Math.atan2(T.f.x - x, T.f.z - z), tall = camera.aspect < 0.8, far = tall ? 3.9 : 2.7, at = new THREE.Vector3(x, y + 1.05, z); let best = null, q = 1e9;
  for (const o of part === 'cape' ? [0.45, -0.45, 0, 0.8, -0.8] : [0.75, -0.75, 1.05, -1.05, 0.5, -0.5]) {
    const A = yaw + (part === 'cape' ? PI : 0) + o, eye = new THREE.Vector3(x + sin(A) * far, y + 1.5, z + cos(A) * far); eye.y = max(eye.y, floorY(eye.x, eye.z) + 0.6); const d = eye.clone().sub(at), l = d.length(); ray.set(at, d.normalize()); ray.near = 0.4; ray.far = l + 0.3;
    let c = abs(o) * 0.5; for (const f of folk.looks) { const k = (f.x - x) * sin(A) + (f.z - z) * cos(A); if (k > 0 && k < far + 0.4 && abs((f.x - x) * cos(A) - (f.z - z) * sin(A)) < 0.55) c += 4; } const hit = ray.intersectObject(village, true)[0]; if (hit) c += 6 - hit.distance; if (c < q) { q = c; best = { eye, A }; }
  }
  const side = tall ? 0.3 : 0.62; cam.shot = { eye: best.eye, look: new THREE.Vector3(x + cos(best.A) * side, y + (tall ? 0.22 : 0.88), z - sin(best.A) * side), fov: 46 };
}
// 지금 할 일과 목적지. 지도에 선과 동그라미로 그립니다
let prey = null;
function goalNow() {
  if (game.demo) return null; if (escort.active) return { text: '노인을 마을까지', x: END.x, z: END.z }; if (game.king) return { text: '왕슬라임 물리치기', x: game.king.pos.x, z: game.king.pos.z };
  if (game.done) { const k = loot.crown; return k ? { text: '왕방울 줍기', x: k.x, z: k.z } : loot.n.king && !shop.open ? { text: '염색집에 가져가기', x: dyer.x, z: dyer.z } : quests.paid ? null : { text: '촌장에게 알리기', x: chief.x, z: chief.z }; }
  if (escort.mode === 'lost') return null; if (!game.metChief) return { text: '촌장 만나기', x: chief.x, z: chief.z }; if (game.kingDue) return { text: '초원으로 나가기', x: 2, z: 22 };
  if (!prey?.alive || prey.gone || !monsters.includes(prey) || hypot(prey.pos.x - hero.pos.x, prey.pos.z - hero.pos.z) > 70) { let q = 1e9; prey = null; for (const m of monsters) if (m.alive) { const d = hypot(m.pos.x - hero.pos.x, m.pos.z - hero.pos.z); if (d < q) { q = d; prey = m; } } }
  return prey ? { text: '몬스터 잡기', x: prey.pos.x, z: prey.pos.z } : null;
}
// ---------- 마을이 처음 보이는 순간 ----------
// 강가에 이르면 짧은 장면 여럿으로 끊어 강, 다리, 마을 사람들, 마을 전경을 보여 줍니다
// 한 장면 안에서는 카메라가 아주 조금만 밀리고, 장면 사이는 끊어서 바꿉니다. 3초가 지나면 '넘어가기'가 나오고, 끝나거나 넘기면 어두워진 사이에 용사에게 돌아옵니다
// d: 길이(초), e: 카메라 처음·끝 자리, l: 보는 곳 처음·끝, fov: 화각
const SHOTS = [
  { d: 3.6, e: [[20, 2.0, 5], [17, 1.9, 3.2]], l: [[-4, 1.0, -7], [-5, 1.2, -8]], fov: 44 }, // 강: 물가 낮은 자리에서 물줄기와 다리
  { d: 3.0, e: [[0.3, 3.7, 3.5], [0.3, 3.8, -2]], l: [[0, 3.4, -36], [0, 3.5, -38]], fov: 44 }, // 다리 위에서 마을 입구로
  { d: 2.8, who: '어부' }, // 그물 깁는 어부
  { d: 2.8, who: '염색집 주인' },
  { d: 2.8, who: '대장장이' },
  { d: 3.8, e: [[10, 9, 14], [9, 11, 12]], l: [[0, 3, -30], [0, 3, -32]], fov: 46 }, // 강 건너에서 본 마을 전경
], SHOTS_END = SHOTS.reduce((s, c) => s + c.d, 0);
// 마을 사람 장면: 그 사람 앞쪽 둘레에서 집이나 다른 사람에 가리지 않는 자리를 골라, 옆으로 조금 돌며 다가갑니다
function folkShot(name, d) {
  const f = folk.looks.find(o => o.name === name), at = new THREE.Vector3(f.x, f.y + 1.3, f.z), pt = (a, k) => new THREE.Vector3(f.x + sin(a) * k, 0, f.z + cos(a) * k); let best = null, q = 1e9;
  for (const o of [0.35, -0.35, 0.7, -0.7, 0, 1.05, -1.05]) for (const r of [4.3, 3.5]) {
    const A = f.yaw + o, ends = [pt(A, r), pt(A + 0.14 * (o < 0 ? -1 : 1), r - 0.35)]; let c = abs(o) * 0.8 + (4.3 - r);
    for (const p of ends) { p.y = max(f.y + 1.75, floorY(p.x, p.z) + 1.2); if (seeBlocked(at, p)) c += 10; for (const g of folk.looks) if (g !== f && hypot(g.x - p.x, g.z - p.z) < 1.2) c += 10; }
    if (c < q) { q = c; best = { d, e: ends.map(p => p.toArray()), l: [[f.x, f.y + 1.2, f.z], [f.x, f.y + 1.25, f.z]], fov: 38 }; }
  }
  return best;
}
// 사람 머리에서 카메라까지 마을 도형에 막히는지 봅니다. 마을 전체에 광선을 쏘면 삼각형이 많아 몇 초 멈추므로,
// 그 사람 둘레 R 안의 삼각형만 한 번 모아 두고 그것들하고만 맞춰 봅니다 (결과는 광선과 같습니다)
const near = { at: null, tris: [] }, seg = new THREE.Ray(), hitP = new THREE.Vector3();
function gatherTris(c, R) {
  near.at = c.clone(); near.tris = []; const inv = new THREE.Matrix4(), lc = new THREE.Vector3(), s = new THREE.Sphere(), v = [0, 1, 2].map(() => new THREE.Vector3()); village.updateMatrixWorld();
  village.traverse(o => {
    const g = o.geometry; if (!o.isMesh || o.userData.twin || !g?.attributes.position?.array.length) return; g.boundingSphere ?? g.computeBoundingSphere(); s.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (s.center.distanceTo(c) > s.radius + R) return;
    inv.copy(o.matrixWorld).invert(); lc.copy(c).applyMatrix4(inv); const P = g.attributes.position.array, I = g.index?.array, n = I ? I.length : P.length / 3, cull = o.material.side === THREE.FrontSide;
    for (let i = 0; i < n; i += 3) {
      const a = (I ? I[i] : i) * 3, b = (I ? I[i + 1] : i + 1) * 3, d = (I ? I[i + 2] : i + 2) * 3;
      if (Math.min(P[a], P[b], P[d]) > lc.x + R || Math.max(P[a], P[b], P[d]) < lc.x - R || Math.min(P[a + 2], P[b + 2], P[d + 2]) > lc.z + R || Math.max(P[a + 2], P[b + 2], P[d + 2]) < lc.z - R || Math.min(P[a + 1], P[b + 1], P[d + 1]) > lc.y + R || Math.max(P[a + 1], P[b + 1], P[d + 1]) < lc.y - R) continue;
      v[0].fromArray(P, a); v[1].fromArray(P, b); v[2].fromArray(P, d); near.tris.push(...v.map(q => q.clone().applyMatrix4(o.matrixWorld)), cull);
    }
  });
}
function seeBlocked(a, b) {
  if (!near.at || near.at.distanceTo(a) > 0.01) gatherTris(a, 6); const l = a.distanceTo(b); seg.set(a, b.clone().sub(a).normalize()); const T = near.tris;
  for (let i = 0; i < T.length; i += 4) if (seg.intersectTriangle(T[i], T[i + 1], T[i + 2], T[i + 3], hitP)) { const d = hitP.distanceTo(a); if (d > 0.3 && d < l + 0.6) return true; }
  return false;
}
let shots = null;
function shotAt(t) {
  shots ??= SHOTS.map(s => s.who ? folkShot(s.who, s.d) : s);
  let i = 0; while (i < shots.length - 1 && t >= shots[i].d) t -= shots[i++].d; const s = shots[i], u = clamp(t / s.d);
  cam.shot.eye.set(...s.e[0]).lerp(new THREE.Vector3(...s.e[1]), u); cam.shot.look.set(...s.l[0]).lerp(new THREE.Vector3(...s.l[1]), u); cam.shot.fov = camera.aspect < 0.8 ? s.fov + 18 : s.fov; return i;
}
// ---------- 첫 장면 ----------
// 모닥불 앞에서 졸던 용사를 노인이 부르고, 일어나면 장면이 바뀌어 노인과 마주 선 채 이야기가 시작됩니다
function startIntro() { const s = hero.sit; game.scene = { t: 0, intro: s }; cam.shot = { eye: new THREE.Vector3(), look: new THREE.Vector3(), fov: camera.aspect < 0.8 ? 58 : 42 }; cam.tk = 1; document.body.classList.add('scene'); introShot(game.scene); }
function introShot(S) {
  const s = S.intro, u = smooth(0, 5.6, S.t), a = s.yaw + lerp(0.24, 0.42, u), d = lerp(5.4, 4.2, u), y = floorY(s.x, s.z); cam.shot.eye.set(s.x + sin(a) * d, y + lerp(2.0, 1.45, u), s.z + cos(a) * d); cam.shot.eye.y = max(cam.shot.eye.y, floorY(cam.shot.eye.x, cam.shot.eye.z) + 0.6);
  cam.shot.look.set(lerp(s.x, old.x, 0.35), y + lerp(0.75, 1.15, u), lerp(s.z, old.z, 0.35));
}
function stepIntro(S, dt) {
  const was = S.t, at = t => was < t && S.t + dt >= t; if (at(2.0)) { saySoft(old, '여보시오, 젊은 용사!', 2.8); } if (at(2.7)) game.started = true; if (at(3.9)) game.rise = true; S.t += dt; introShot(S);
  const ready = S.t > 0.8; if (S.ready !== ready) { S.ready = ready; $('pass').classList.toggle('on', ready); } if (S.t > 5.2) cutToTalk();
}
function cutToTalk() {
  const h = hero, s = game.scene.intro; endScene(); saySoft(old, '', 0); game.started = true; game.rise = false;
  // 통나무에서 떨어지고, 마을 길을 볼 때 노인이 앞을 가리지 않는 옆자리에 섭니다
  const road = findRoute(old, END), to = road.find(p => hypot(p[0] - old.x, p[1] - old.z) > 9) ?? road.at(-1), ahead = Math.atan2(to[0] - old.x, to[1] - old.z); let spot = [s.fx, s.fz], q = -1e9; for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2, x = old.x + sin(a) * 1.6, z = old.z + cos(a) * 1.6, k = hypot(x - s.cx, z - s.cz) * 0.5 - abs(cos(a - ahead)) * 1.4 - abs(angDiff(old.yaw, a)) * 0.5 - abs(floorY(x, z) - old.y) * 4; if (k > q && canStand(x, z)) { q = k; spot = [x, z]; } }
  Object.assign(h, { state: 'idle', sit: null, goal: null, t: 0, sitK: 0, yaw: Math.atan2(old.x - spot[0], old.z - spot[1]) }); h.pos.set(spot[0], floorY(...spot), spot[1]); h.vel.set(0, 0, 0); for (let i = 0; i < 30; i++) h.pose(0.04, game.time);
  const way = findRoute(h.pos, END), p = way.find(p => hypot(p[0] - h.pos.x, p[1] - h.pos.z) > 9) ?? way.at(-1); cam.yaw = Math.atan2(p[0] - h.pos.x, p[1] - h.pos.z); cam.pitch = 0.2; cam.at.copy(h.pos); cam.zoom = cam.dist; // 이야기가 끝나면 마을로 가는 길이 보입니다
  startTalk(old); cam.tk = 1;
}
function updateScene(dt) {
  if (game.scene?.intro) { stepIntro(game.scene, dt); return; }
  if (!game.seenTown && !game.scene && !game.demo && !game.talk && hero.state === 'idle' && !hero.swim && !hero.air && hero.pos.z < 23 && hero.pos.z > 4 && abs(hero.pos.x) < 13 && !monsters.some(m => m.alive && m.state !== 'idle' && m.state !== 'spawn' && hypot(m.pos.x - hero.pos.x, m.pos.z - hero.pos.z) < 9)) {
    game.seenTown = true; game.scene = { t: 0 }; cam.tour = true; cam.shot = { eye: new THREE.Vector3(), look: new THREE.Vector3(), fov: 46 }; cam.tk = 1; hero.goal = null; keys.clear(); document.body.classList.add('scene'); banner('강가 마을', '다리를 건너면 마을입니다', 3.4); sound.play('heal');
  }
  const S = game.scene; if (!S) return; S.t += dt; shotAt(min(S.t, SHOTS_END)); cam.tk = 1;
  if (S.t > SHOTS_END - 0.75 && !S.out) leaveScene(); // 마지막 장면이 끝나 갈 때 어두워지기 시작합니다
  const ready = S.t > 3 && !S.out; if (S.ready !== ready) { S.ready = ready; $('pass').classList.toggle('on', ready); }
  if (S.out > 0 && (S.out -= dt) <= 0) { cam.tk = 0; cam.tour = false; document.body.classList.remove('dark'); endScene(); } // 어두워진 사이에 용사에게 돌아옵니다
}
function leaveScene() { game.scene.out = 0.75; document.body.classList.add('dark'); }
function endScene() { game.scene = null; bannerT = min(bannerT, 0.4); $('pass').classList.remove('on'); document.body.classList.remove('scene'); }
// 훑어보는 동안의 키와 클릭은 흘려보내고, '넘어가기'가 나온 다음에만 받습니다. Esc는 언제든 그만둡니다
function skipScene(code) {
  const S = game.scene; if (!S) return false; if (S.intro) { if (code === 'Escape' || (S.ready && (!code || ['KeyE', 'Space', 'Enter', 'NumpadEnter'].includes(code)))) cutToTalk(); } else if (!S.out && (code === 'Escape' || (S.ready && (!code || ['KeyE', 'Space', 'Enter', 'NumpadEnter'].includes(code))))) leaveScene(); return true;
}
// 마주 설 자리로 걸어간 다음 그 사람을 봅니다
function stepTalk(dt) {
  const h = hero, T = game.talk, [x, z] = T.spot, d = hypot(x - h.pos.x, z - h.pos.z); T.t += dt; T.f.speak = dialog.typing && !(dialog.wait > 0); input.block = false; game.buffer = 0; game.want = null;
  if (d > 0.07 && T.t < 2.2 && !T.there) return { l: clamp(d * 1.3, 0.1, 0.42), a: Math.atan2(x - h.pos.x, z - h.pos.z) }; T.there = true; h.yaw += angDiff(h.yaw, Math.atan2(T.f.x - h.pos.x, T.f.z - h.pos.z)) * (1 - Math.exp(-7 * dt)); return { l: 0, a: h.yaw };
}

// ---------- 조작 ----------
function wish() { const l = min(1, hypot(input.x, input.z)); return { l, a: cam.yaw + Math.atan2(-input.x, input.z) }; }
const KEY = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyQ: 'cl', KeyE: 'cr', KeyK: 'block', ShiftLeft: 'block' };
const typed = e => { if (game.demo && !['KeyV', 'KeyM'].includes(e.code)) setDemo(false); };
addEventListener('keydown', e => {
  if (options.on) { if (e.code === 'Escape') options.close(); return; }
  if (game.title) { if (!e.repeat && ['Enter', 'Space', 'KeyE'].includes(e.code) && document.activeElement?.id !== 'setup') { e.preventDefault(); start(); } return; } // 시작 메뉴에서는 게임 조작을 받지 않습니다
  if (e.code === 'KeyO' && !e.repeat && !bag.on && !dialog.on) { openOptions(); return; }
  if (bag.on) { bag.key(e); return; } if (e.code === 'KeyI' && !e.repeat) { openBag(); return; } if (dialog.on) { if (!e.repeat) dialog.key(e); return; } if (e.repeat || !game.ready) return; if (skipScene(e.code)) { e.preventDefault(); return; } typed(e); if (e.code === 'KeyH') { game.tips = game.tips > 0 ? 0 : 999; return; } if (e.code === 'KeyE' && (hero.state === 'sit' || seatNear() || talkNear())) { interact(); return; } if (KEY[e.code]) { keys.add(KEY[e.code]); game.started = true; } if (e.code === 'KeyJ') press('attack'); if (e.code === 'Digit1' || e.code === 'KeyF') press('fire'); if (e.code === 'Digit2' || e.code === 'KeyR') press('bolt'); if (e.code === 'Space') { press('roll'); e.preventDefault(); } if (e.code === 'KeyV') setDemo(!game.demo); if (e.code === 'KeyM') { sound.on = !sound.on; } });
addEventListener('keyup', e => keys.delete(KEY[e.code])); addEventListener('blur', () => keys.clear());
const view = $('view'); let drag = null;
view.addEventListener('contextmenu', e => e.preventDefault());
view.addEventListener('pointerdown', e => { sound.wake(); if (skipScene()) return; view.setPointerCapture(e.pointerId); if (e.button === 2) { keys.add('block'); return; } drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, touch: e.pointerType === 'touch' }; });
view.addEventListener('pointermove', e => { if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.far += abs(dx) + abs(dy); cam.yaw -= dx * 0.005; cam.pitch = clamp(cam.pitch + dy * 0.004, -0.12, 1.1); cam.idle = 0; });
view.addEventListener('pointerup', e => { if (e.button === 2) { keys.delete('block'); return; } if (drag && drag.far < 6 && !drag.touch) { if (game.demo) setDemo(false); else press('attack'); } drag = null; });
view.addEventListener('pointercancel', () => { drag = null; });
view.addEventListener('wheel', e => { cam.dist = clamp(cam.dist * (1 + e.deltaY * 0.001), 2.6, 12); e.preventDefault(); }, { passive: false });
const stick = $('stick'), nub = $('nub'); let pad = null;
const padMove = e => { const r = stick.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 44, y = (e.clientY - r.top - r.height / 2) / 44; const l = hypot(x, y); if (l > 1) { x /= l; y /= l; } pad = { x, y }; game.started = true; nub.style.transform = `translate(${x * 36}px,${y * 36}px)`; };
stick.addEventListener('pointerdown', e => { sound.wake(); if (game.demo) setDemo(false); stick.setPointerCapture(e.pointerId); padMove(e); }); stick.addEventListener('pointermove', e => { if (pad) padMove(e); });
for (const t of ['pointerup', 'pointercancel']) stick.addEventListener(t, () => { pad = null; nub.style.transform = ''; });
for (const b of document.querySelectorAll('[data-act]')) { b.addEventListener('pointerdown', e => { e.preventDefault(); sound.wake(); if (game.demo) setDemo(false); if (b.dataset.act === 'block') keys.add('block'); else press(b.dataset.act); }); for (const t of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(t, () => { if (b.dataset.act === 'block') keys.delete('block'); }); }
$('ask').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); interact(); });
$('bagbtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); sound.wake(); openBag(); });
$('pass').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); skipScene(); });
$('optbtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); sound.wake(); openOptions(); });
$('go').addEventListener('click', start); $('setup').addEventListener('click', () => { sound.wake(); options.open(() => $('setup').focus()); });

// ---------- 설정 ----------
const options = new Options(opt, applyOptions, sound); $('fps').classList.toggle('on', !!opt.show || opt.fps === 'free');
// 브라우저가 내장 그래픽이나 CPU로 그리고 있으면 시작 화면과 설정 창에서 바꾸는 법을 안내합니다
const gpu = gpuInfo(renderer, LITE); gpuTitleNote(gpu, $('gnote')); options.gpu(gpu, () => gpuHelp(gpu));
// 게임 중에 열면 세상을 멈춥니다
function openOptions() { if (options.on || game.title || !game.ready) return; const was = game.pause; game.pause = true; keys.clear(); options.open(() => { game.pause = was; last = due = performance.now(); }); }
function applyOptions() {
  probe = null; // 재는 도중에 설정을 바꾸면 그만 잽니다(다음에 불러올 때 다시 잽니다)
  game.quality = roof = QUAL[opt.q] ?? tuned?.q ?? AUTO_Q; cap = opt.fps === 'auto' ? (tuned?.cap ?? (LITE ? 60 : 0)) : +opt.fps || 0; fps = cap || 60; good = bad = 0; gaps.length = 0; game.cap = cap; lookLv = tuned?.level ?? 0;
  $('fps').classList.toggle('on', !!opt.show || opt.fps === 'free'); applyLook(); if (post) resize(); options.autoLook(lookWords());
}
// 항목별로 낮추기: 강물 반사, 그림자, 풀, 먼 나무, 화면 효과.
// 자동인 항목은 단계(lookLv)를 따릅니다. 0이 모두 켬이고, 효과가 큰 순서(강물 반사 → 그림자 → 풀·화면 효과 → 먼 나무)로 줄입니다. 직접 고른 항목은 그대로 둡니다
const AUTO_SH = LITE ? 'mid' : 'high', LOOKS = [{}, { refl: 'half' }, { refl: 'off' }, { refl: 'off', shadow: 'down' }, { refl: 'off', shadow: 'down', grass: 'mid', fx: 'mid' }, { refl: 'off', shadow: 'low', grass: 'few', fx: 'low', trees: 'simple' }];
const FULL = { refl: 'on', grass: 'many', trees: 'detail', fx: 'high' };
let shadowEvery = LITE ? 2 : 1, lookLv = 0;
function lookOf(k, lv = lookLv) { if (opt[k] !== 'auto') return opt[k]; const v = LOOKS[lv][k]; if (k === 'shadow') return v === 'down' ? (AUTO_SH === 'high' ? 'mid' : 'low') : v ?? AUTO_SH; return v ?? FULL[k]; }
function applyLook() {
  const sh = lookOf('shadow'), size = { high: 3072, mid: 1536, low: 1024, baked: LITE ? 2048 : 4096 }[sh], was = bakedOn;
  shadowEvery = { high: 1, mid: 2, low: 3 }[sh] ?? 1; sun.castShadow = sh !== 'off'; bakedOn = sh === 'baked'; if (was && !bakedOn) unbake();
  const resized = size && sun.shadow.mapSize.x !== size; if (resized) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  // 구움으로 바뀌었거나 그림자 지도를 새로 만들었을 때만 다시 굽습니다(처음 장면에서 다른 항목을 잴 때마다 굽지 않게)
  if (bakedOn && (!was || resized)) bakeWant = true;
  if (water) { water.off = lookOf('refl') === 'off'; water.half = lookOf('refl') === 'half'; }
  if (CULL.on !== (opt.cull !== 'off')) { CULL.on = opt.cull !== 'off'; trees?.relod(); rocks?.relod(camera.position); }
  if (meadow) Object.assign(meadow.amount, { many: { n: 1, far: 1 }, mid: { n: 0.65, far: 0.8 }, few: { n: 0.4, far: 0.6 } }[lookOf('grass')]);
  if (meadow) { meadow.midFull = opt.grassMid === 'full'; meadow.setMerge(opt.flowerMerge !== 'off', camera.position); }
  if (rocks) rocks.setFull(opt.rock === 'full', camera.position);
  if (trees) { trees.near = lookOf('trees') === 'simple' ? 2 : 1; trees.relod(); }
  if (post) post.look(lookOf('fx'));
}
// ---------- 구운 그림자 (설정의 그림자 '구움') ----------
// 마을과 둘레 들판(가로세로 340m)의 그림자를 해 쪽에서 한 번만 그려 두고, 그 뒤로는 다시 그리지 않습니다. 해가 움직이지 않으므로 어긋나지 않습니다.
// 그림자를 드리우는 것은 집·나무·바위·자갈·염색 통뿐입니다. 사람·몬스터와 움직이는 물레방아·깃발은 빼서 멈춘 그림자가 남지 않게 합니다.
// 굽는 동안에는 먼 나무와 먼 집도 가까운 모양으로 바꿔 그리고, 끝나면 되돌립니다. 범위 밖은 그림자가 없습니다(실시간 그림자도 용사 둘레 68m만 그립니다)
const BAKE = { x0: -90, x1: 250, z0: -210, z1: 130, y0: -25, y1: 65 };
let bakedOn = false, bakeWant = false;
const feetPick = [];
// 구운 그림자일 때: 카메라에서 45m 안의 가까운 몬스터와 마을 사람 8명까지 발밑 그늘을 땅에 그립니다
function feetShade() {
  const F = U.uFeet.value, cx = camera.position.x, cz = camera.position.z; feetPick.length = 0;
  if (bakedOn && opt.feet !== 'off') {
    for (const m of monsters) { if (m.gone) continue; const d = hypot(m.pos.x - cx, m.pos.z - cz); if (d < 45) feetPick.push([d, m.pos.x, m.pos.z, m.r * 0.95, 0.38 * (1 - smooth(0.2, 1.4, m.y)) * (m.state === 'spawn' ? min(1, m.t / 0.45) : 1)]); }
    for (const o of folk.looks) { if (!o.root.visible) continue; const d = hypot(o.x - cx, o.z - cz); if (d < 45) feetPick.push([d, o.x, o.z, 0.42 * o.s, 0.34]); }
    feetPick.sort((a, b) => a[0] - b[0]);
  }
  const n = min(F.length, feetPick.length); for (let i = 0; i < n; i++) { const p = feetPick[i]; F[i].set(p[1], p[2], p[3], p[4]); } U.uFeetN.value = n;
}
function bakeShadows() {
  bakeWant = false; const B = BAKE, c = sun.shadow.camera, mid = new THREE.Vector3((B.x0 + B.x1) / 2, 0, (B.z0 + B.z1) / 2);
  sun.target.position.copy(mid); sun.position.copy(mid).addScaledVector(SUN, 400); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  // 범위 상자의 꼭짓점 8개를 해에서 본 자리로 옮겨, 꼭 맞는 그림자 상자를 정합니다
  c.position.copy(sun.position); c.lookAt(mid); c.updateMatrixWorld();
  const inv = c.matrixWorld.clone().invert(), p = new THREE.Vector3(), lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = new THREE.Vector3(-1e9, -1e9, -1e9);
  for (const x of [B.x0, B.x1]) for (const y of [B.y0, B.y1]) for (const z of [B.z0, B.z1]) { p.set(x, y, z).applyMatrix4(inv); lo.min(p); hi.max(p); }
  Object.assign(c, { left: lo.x, right: hi.x, bottom: lo.y, top: hi.y, near: max(0.5, -hi.z - 5), far: -lo.z + 5 }); c.updateProjectionMatrix();
  // 그림자 상자가 커진 만큼 번짐과 여유를 미터 기준으로 같게 맞춥니다(shared.js의 uShK)
  const W = (hi.x - lo.x + hi.y - lo.y) / 2, R = c.far - c.near; U.uShK.value.set(68 / W, (R / 180) * (68 / W), 180 / R, (W / 68) * (180 / R)); sun.shadow.bias = -0.0012 * 180 / R; sun.shadow.normalBias = 0.12;
  const keepNear = trees.near; trees.near = 1e-6; trees.relod(); trees.lod(mid); rocks.lod(mid, 0); village.userData.lod(mid, 1e9);
  for (const m of pebbles.children) { m.visible = true; m.castShadow = true; }
  const keep = new Set([trees, village, vats, pebbles, rocks]), moving = new Set([village.userData.wheel, village.userData.flagMesh]), off = [];
  const still = o => { for (let q = o; q; q = q.parent) { if (moving.has(q)) return false; if (keep.has(q)) return true; } return false; };
  // 물체만 끕니다(해도 castShadow를 갖고 있어 같이 끄면 그림자를 아예 그리지 않습니다)
  scene.traverse(o => { if (o.isMesh && o.castShadow && !still(o)) { off.push(o); o.castShadow = false; } });
  // 그림자 지도만 필요하므로 화면은 1×1 크기로 한 번 그립니다
  const S = renderer.shadowMap, rt = bakeShadows.rt ??= new THREE.WebGLRenderTarget(1, 1); S.needsUpdate = true; renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); S.needsUpdate = false;
  for (const o of off) o.castShadow = true; trees.near = keepNear; trees.relod();
}
// 실시간 그림자로 돌아갈 때: 용사 둘레 68m 상자와 원래 여유값
function unbake() { bakeWant = false; Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 190 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.05; U.uShK.value.set(1, 1, 1, 1); }
// 고른 자동 값을 사람이 읽는 말로 (설정 창에 보여 줍니다)
function lookWords() {
  const W = { refl: ['강물 반사', { on: '켬', half: '2장에 한 번', off: '끔' }], shadow: ['그림자', { high: '높음', mid: '보통', low: '낮음', baked: '구움', off: '끔' }], grass: ['풀', { many: '많이', mid: '보통', few: '적게' }], trees: ['먼 나무', { detail: '자세히', simple: '단순하게' }], fx: ['화면 효과', { high: '모두', mid: '햇살 줄기 끔', low: '최소' }] };
  const parts = Object.keys(W).filter(k => opt[k] === 'auto').map(k => `${W[k][0]} ${W[k][1][lookOf(k)]}`);
  if (opt.q === 'auto') parts.push(`화질 ${Math.round(game.quality * 100)}%`); if (opt.fps === 'auto' && cap) parts.push(`1초에 ${cap}장`); return parts.join(', ');
}

// ---------- 처음 장면(촌장과의 대화)을 보여 주는 동안 이 기기에 맞는 자동 값을 고릅니다 ----------
// 실제로 그리는 장마다, 명령을 내기 시작해 그래픽 카드가 다 그릴 때까지의 시간을 잽니다. 화면 주사나 저전력 모드의 30장 제한과 상관없이 실제 부담만 잽니다.
// CPU와 그래픽 카드가 겹쳐 일하는 몫을 빼지 않은 값이라 실제보다 짧게 나오지 않습니다(그래픽 카드가 느린 PC에서 '괜찮다'고 잘못 고르지 않게).
// 모두 켬에서 시작해 1초에 60장이 될 때까지 한 단계씩 줄이고(대화 중에 화면이 조금씩 바뀝니다), 가장 낮은 단계로도 안 되면 30장이 되는 가장 높은 단계, 그래도 안 되면 해상도를 낮춥니다.
// 결과는 기기에 기억해 두고 다음부터는 재지 않습니다(화면 크기·건물 설정이 바뀌거나 TUNE_V를 올리면 다시 잽니다). 게임 중 자동 조절은 그 뒤에도 남아 휴대폰이 뜨거워지면 더 낮춥니다
// 기억할 때는 모니터 크기가 아니라 실제로 그리는 창 크기(가로 160, 세로 90 단위로 반올림)를 씁니다. 작은 창에서 잰 값을 전체 화면에서 그대로 쓰지 않게 합니다
const TUNE_KEY = 'gh-tune', TUNE_V = 5, MS60 = 16.5, MS30 = 33, PROBE_N = 30;
const tuneId = () => `${TUNE_V}|${Math.round(innerWidth / 160)}x${Math.round(innerHeight / 90)}@${devicePixelRatio}|${LITE ? 1 : 0}|${houseName(opt)}`;
let tuned = (() => { try { const t = JSON.parse(localStorage.getItem(TUNE_KEY) || 'null'); return t && t.id === tuneId() ? t : null; } catch { return null; } })();
let probe = null; // 재는 중: { lv 단계, qi 해상도 순번, wait 남은 건너뛸 시간, s 잰 값들, log }
const lookAutoAny = () => ['refl', 'shadow', 'grass', 'trees', 'fx'].some(k => opt[k] === 'auto');
function startProbe() {
  // 불러온 뒤 창 크기를 바꿨으면 기억해 둔 값은 다른 크기에서 잰 것이므로 다시 잽니다
  if (tuned && tuned.id !== tuneId()) { tuned = null; applyOptions(); }
  if (tuned || (!lookAutoAny() && opt.q !== 'auto' && opt.fps !== 'auto')) return;
  probe = { lv: 0, qi: 0, wait: 1.5, s: [], log: [], stage: 'look', qs: opt.q === 'auto' ? [AUTO_Q, 0.7, QUAL.low] : [game.quality], last: lookAutoAny() ? LOOKS.length - 1 : 0 }; probeSet(); // 처음 1.5초는 셰이더·그림자 지도를 만드느라 느리므로 빼고 잽니다
}
function probeSet() { const P = probe; lookLv = P.lv; applyLook(); const q = P.qs[P.qi]; if (game.quality !== q) { game.quality = q; resize(); } P.s.length = 0; P.wait = max(P.wait, 0.4); }
function probeStep(a, raw) {
  const P = probe; if ((P.wait -= raw) > 0) return;
  const gl = renderer.getContext(), px = probeStep.px ??= new Uint8Array(4), b = performance.now(); renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); P.s.push(performance.now() - a);
  if (P.s.length < PROBE_N) return;
  const ms = P.s.sort((x, y) => x - y)[Math.floor(PROBE_N * 0.75)]; P.log.push([P.lv, P.qs[P.qi], +ms.toFixed(1)]); // 느린 쪽(상위 4분의 1)을 기준으로 봅니다
  if (P.stage === 'look') {
    if (ms <= MS60) return probeEnd(LITE ? 60 : 0);
    if (P.lv < P.last) { P.lv++; return probeSet(); }
    const ok = P.log.find(([, , m]) => m <= MS30); if (ok) { P.lv = ok[0]; return probeEnd(30); }
    P.stage = 'res';
  } else if (ms <= MS30) return probeEnd(30);
  if (P.qi < P.qs.length - 1) { P.qi++; return probeSet(); }
  probeEnd(24);
}
function probeEnd(fpsCap) {
  const P = probe; probe = null; tuned = { level: P.lv, q: P.qs[P.qi], id: tuneId(), log: P.log }; if (opt.fps === 'auto') tuned.cap = fpsCap;
  try { localStorage.setItem(TUNE_KEY, JSON.stringify(tuned)); } catch { } applyOptions();
  // 시작 화면 안내를 넘겼더라도, 내장 그래픽이라 낮춰야 했으면 한 번 더 짧게 알립니다
  if (gpu.warn && !gpu.hidden && (tuned.level > 0 || tuned.cap || tuned.q < AUTO_Q)) note(gpu.soft ? '그래픽 가속이 꺼져 있어 화질을 낮췄습니다. 설정 창에서 켜는 법을 볼 수 있습니다' : '내장 그래픽이라 화질을 낮췄습니다. 설정 창에서 그래픽카드 바꾸는 법을 볼 수 있습니다', 7000);
}
let noteT = 0;
function note(t, ms = 2800) { const n = $('note'); n.textContent = t; n.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => n.classList.remove('on'), ms); }
$('demo').addEventListener('click', () => { sound.wake(); setDemo(!game.demo); });
function setDemo(v) { game.demo = v; document.body.classList.toggle('cinema', v); $('demo').textContent = v ? '직접 하기' : '영화처럼'; input.x = input.z = 0; input.block = false; game.cutT = 0; cam.idle = v ? 9 : 0; }
function autopilot(dt) {
  input.x = input.z = 0; input.block = false; let t = nearest(60); const threat = monsters.find(m => m.alive && (m.state === 'windup' || m.state === 'lunge') && hypot(m.pos.x - hero.pos.x, m.pos.z - hero.pos.z) < m.K.range + 1.2);
  if (!t) return; const dx = t.pos.x - hero.pos.x, dz = t.pos.z - hero.pos.z, d = hypot(dx, dz) - t.r;
  if (threat && hero.state === 'idle' && !hero.swim) { hero.yaw += angDiff(hero.yaw, Math.atan2(threat.pos.x - hero.pos.x, threat.pos.z - hero.pos.z)) * min(1, dt * 12); if (threat.kind === 'king' && threat.state === 'lunge' && threat.t > 0.4 && !(hero.rollCool > 0)) { const a = Math.atan2(dx, dz) - cam.yaw + 1.8; input.x = -sin(a); input.z = cos(a); press('roll'); } else input.block = true; return; }
  if (hero.state === 'idle' && !hero.swim && !hero.air && d > 3.2 && d < 13 && t.state !== 'spawn') { const k = !magic.cool.bolt && d < 10 && Math.random() < 0.6 ? 'bolt' : !magic.cool.fire ? 'fire' : null; if (k && (game.spellT = (game.spellT ?? 0) - dt) < 0 && magic.aim(hero, 0, d + 0.5, true)) { game.spellT = 0.8; press(k); } }
  if (d < 1.5 && !hero.swim) { if (hero.state !== 'attack' || hero.t > ATTACKS[hero.combo].time * 0.6) game.buffer = 0.1; return; }
  const a = heading(hero.pos.x, hero.pos.z, t.pos.x, t.pos.z) - cam.yaw; input.x = -sin(a); input.z = cos(a);
}

// ---------- 한 프레임 ----------
const seen = new THREE.Vector3(), hand = new THREE.Vector3();
function updateHero(dt) {
  if (game.dark > 0 && (game.dark -= dt) <= 0) document.body.classList.remove('dark');
  const h = hero; h.t += dt; h.awake = game.demo || game.started; h.inv = max(0, (h.inv ?? 0) - dt); h.combat = max(0, h.combat - dt); h.rollCool = max(0, (h.rollCool ?? 0) - dt); h.comboT = max(0, (h.comboT ?? 0) - dt); h.kv ??= { x: 0, z: 0 }; game.buffer -= dt; if (game.want && (game.want.t -= dt) < 0) game.want = null;
  if (game.demo) autopilot(dt); else { input.x = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0) + (pad?.x ?? 0); input.z = (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0) - (pad?.y ?? 0); input.block = keys.has('block'); }
  let w = wish(), vx = 0, vz = 0; game.talkCool = max(0, (game.talkCool ?? 0) - dt); if (game.talk) w = stepTalk(dt); else if (game.scene) { w = { l: 0, a: h.yaw }; input.block = false; game.buffer = 0; game.want = null; } if (h.goal) w = follow(dt, w); if (h.state === 'sit' || h.state === 'rise') return updateSit(dt, w); if (h.state === 'idle' && !h.goal && !game.talk && !game.scene) w = around(w); h.push = w.l; h.turn = w.l > 0.05 ? angDiff(h.yaw, w.a) : 0; if (h.skid) { h.skid = false; puff(h.pos, 4, 0.7); sound.play(stepSnd(h.pos)); } h.block = false; if (h.swim && ['attack', 'roll', 'win', 'cast'].includes(h.state)) { h.state = 'idle'; h.slammed = false; }
  const wade = 1 - 0.5 * smooth(0.15, 1.1, h.depth ?? 0), kickK = h.swimT % 1; // 물이 깊을수록 걸음이 느려집니다
  if (h.state === 'attack') {
    const A = ATTACKS[h.combo]; strikeMonsters(); if (h.t < A.hit[1]) { const s = h.step / A.hit[1]; vx = sin(h.yaw) * s; vz = cos(h.yaw) * s; }
    if (game.want && h.t > A.hit[1] && !magic.cool[game.want.k]) startCast(); else if (game.buffer > 0 && h.t > A.time * 0.62) { h.slammed = false; startAttack(); } else if (h.t > A.time) { h.state = 'idle'; h.comboT = 0.3; h.slammed = false; if (h.combo === 2) h.comboT = 0; }
  } else if (h.state === 'roll') { const s = 7.2 * (1 - h.t * 0.9) * wade; vx = sin(h.yaw) * s; vz = cos(h.yaw) * s; if (h.t > 0.5) h.state = 'idle'; }
  else if (h.state === 'cast') {
    const S = SPELLS[h.spell], m = h.mark?.alive ? h.mark : null, a = m ? Math.atan2(m.pos.x - h.pos.x, m.pos.z - h.pos.z) : h.aimYaw; h.yaw += angDiff(h.yaw, a) * (1 - Math.exp(-18 * dt));
    if (!h.thrown) { if (h.t < S.at) magic.charge(h.spell, h.tip, h.t / S.at, dt); else { h.thrown = true; magic.cast(h.spell, h.tip, h, m, h.aimYaw); const b = h.spell === 'fire' ? 2.4 : 1.6; h.kv.x -= sin(h.yaw) * b; h.kv.z -= cos(h.yaw) * b; } }
    if (h.t > S.time || (h.thrown && h.t > S.at + 0.16 && (w.l > 0.3 || game.buffer > 0))) h.state = 'idle';
  }
  else if (h.state === 'hurt') { if (h.t > 0.35) h.state = 'idle'; }
  else if (h.state === 'down') { document.body.classList.toggle('dark', h.t > 2.3); if (h.t > 3.1) { revive(); return; } }
  else {
    if (game.want && !h.swim && !h.air && !magic.cool[game.want.k]) startCast();
    else if (game.buffer > 0 && !input.block && !h.swim && !h.air) startAttack();
    else { h.block = input.block && !h.swim && !h.air; const s = w.l * (h.swim ? 2.5 + 1.3 * smooth(0.64, 0.86, kickK) + 1.3 * smooth(0.4, 0.0, kickK) : (h.block ? 1.7 : 5.6) * wade); if (w.l > 0.05) { const turn = angDiff(h.yaw, w.a); if (!h.block || !nearest(5)) h.yaw += turn * (1 - Math.exp(-11 * dt)); h.lean = damp(h.lean, -clamp(turn, -1, 1) * 0.13 * w.l, 6, dt); vx = sin(w.a) * s; vz = cos(w.a) * s; } if (h.block) { const n = nearest(5); if (n) h.yaw += angDiff(h.yaw, Math.atan2(n.pos.x - h.pos.x, n.pos.z - h.pos.z)) * min(1, dt * 10); } }
    if (game.winT > 0) { game.winT -= dt; if (w.l < 0.1 && h.state === 'idle' && !game.talk) { h.state = 'win'; h.t = 0; } }
  }
  if (h.state === 'win') { if (w.l > 0.1 || h.t > 3.5 || game.buffer > 0) h.state = 'idle'; }
  if (w.l < 0.05 || h.state !== 'idle') h.lean = damp(h.lean, 0, 8, dt);
  const k = h.swim ? 3.5 : h.air ? 3 : h.state === 'idle' ? 10 : 22, ox = h.pos.x, oz = h.pos.z; h.vel.x = damp(h.vel.x, vx, k, dt); h.vel.z = damp(h.vel.z, vz, k, dt);
  h.kv.x *= Math.exp(-7 * dt); h.kv.z *= Math.exp(-7 * dt); move(h.pos, (h.vel.x + h.kv.x) * dt, (h.vel.z + h.kv.z) * dt, 0.32 + (h.swim ? 0.4 * h.prone : 0), true); // 엎드려 헤엄칠 때는 몸이 길어서 더 일찍 막습니다
  // 물에서 나루터로: 옆에 붙어 솟구쳐 오른 다음 널판에 올라섭니다
  if (onDock(h.pos.x, h.pos.z) && !onDock(ox, oz) && floorY(h.pos.x, h.pos.z) - h.pos.y > 0.5) { const top = floorY(h.pos.x, h.pos.z); h.pos.x = ox; h.pos.z = oz; if (!h.air && w.l > 0.3 && h.state === 'idle') { h.air = true; h.vy = Math.sqrt(30 * (top - h.pos.y + 0.25)); splash(ox, oz, 0.6); sound.play('splash'); h.swim = false; } }
  for (const m of monsters) if (m.alive && m.y < 0.8) { const dx = h.pos.x - m.pos.x, dz = h.pos.z - m.pos.z, d = hypot(dx, dz), q = m.r + 0.28; if (d < q && d > 0.01 && h.state !== 'roll') { h.pos.x += dx / d * (q - d) * 0.5; h.pos.z += dz / d * (q - d) * 0.5; } }
  if (escort.mode !== 'home') { const dx = h.pos.x - escort.o.x, dz = h.pos.z - escort.o.z, d = hypot(dx, dz); if (d < 0.6 && d > 0.01) move(h.pos, dx / d * (0.6 - d), dz / d * (0.6 - d), 0.32, true); } // 노인과 겹치지 않게
  const sp = hypot(h.vel.x, h.vel.z), old = h.phase, fy = floorY(h.pos.x, h.pos.z), wy = waterY(h.pos.x, h.pos.z), deep = wy - fy;
  h.prone = damp(h.prone, h.swim ? smooth(0.5, 2, sp) : 0, h.swim ? 4 : 9, dt); const float = wy - 0.95 - lerp(0.28, 0.2, h.prone) + sin(game.time * 2.2) * 0.02;
  if (abs(fy - h.pos.y) > 6) { h.pos.y = deep > 1.05 ? float : fy; h.air = false; } // 멀리 옮겨졌을 때
  if (h.air) {
    h.vy -= 15 * dt; h.pos.y += h.vy * dt; const ground = deep > 1.05 ? float : fy;
    if (h.vy < 0 && h.pos.y <= ground) { const hard = clamp(-h.vy / 7, 0.25, 1); h.air = false; h.swim = deep > 1.05; h.dip = h.swim ? 0.5 * hard : 0; if (deep > 0.08) { splash(h.pos.x, h.pos.z, hard); sound.play('splash'); } else { h.pos.y = fy; sound.play(stepSnd(h.pos)); puff(h.pos, 6); } }
  } else if (!h.swim && h.pos.y - max(fy, deep > 1.05 ? float : -99) > 0.95) { h.air = true; h.vy = sp > 3 ? 3.4 : 0.6; } // 이보다 낮은 턱은 뛰지 않고 내려딛습니다
  else {
    const was = h.swim; h.swim = deep > (was ? 0.92 : 1.05); if (h.swim && !was) { splash(h.pos.x, h.pos.z, 0.3); sound.play('wade'); }
    h.dip = damp(h.dip ?? 0, 0, 3.5, dt); h.pos.y = h.swim ? damp(h.pos.y, max(float - h.dip, fy), 7, dt) : max(damp(h.pos.y, fy, 20, dt), h.pos.y - max(4, sp * 1.1) * dt);
  }
  // 바라볼 것: 가까운 몬스터, 없으면 가까운 마을 사람
  { const m = nearest(h.gaze ? 10 : 8.5); if (m) seen.set(m.pos.x, m.pos.y + m.y + m.r * 0.9, m.pos.z); else { let d = 5.5, v = null; for (const f of folk.looks) { const q = hypot(f.x - h.pos.x, f.z - h.pos.z); if (q < d) { d = q; v = f; } } if (v) seen.set(v.x, floorY(v.x, v.z) + 1.45, v.z); else seen.y = -99; } if (game.talk) { const f = game.talk.f; seen.set(f.x, f.y + 1.5 * f.size, f.z); } h.gaze = seen.y > -50 ? seen : null; }
  // 물결 고리, 물 튀김, 젖은 옷
  h.depth = h.air ? 0 : max(0, deep); h.surf = deep > 0.12 ? wy : -99; h.ringT = (h.ringT ?? 0) - dt; const inW = h.depth > 0.06, f1 = sin(h.yaw), f2 = cos(h.yaw);
  if (h.swim) { const a = h.swimT; h.swimT += dt * lerp(0.4, 0.82, h.prone); if (h.prone > 0.5) for (const at of [0.30, 0.42, 0.8]) if (a % 1 < at && h.swimT % 1 >= at) { // 팔은 물속에서 젓습니다. 손이 지나간 자리에는 물결만 일고, 물은 발이 찰 때만 튑니다
    const kick = at > 0.5; if (at > 0.35) sound.play('stroke'); for (const e of [-1, 1]) if (kick) splashLite(h.pos.x - f1 * 0.75 + f2 * e * 0.3, h.pos.z - f2 * 0.75 - f1 * e * 0.3, wy, 0.35); else { hand.setFromMatrixPosition(h.J[e < 0 ? 'handR' : 'handL'].matrixWorld); addRing(hand.x, hand.z, 0.11); } } }
  { const a = h.swim ? 0.62 : 0.2; setWake(h.pos.x + f1 * a, h.pos.z + f2 * a, sp > 0.3 ? h.vel.x / sp : f1, sp > 0.3 ? h.vel.z / sp : f2, h.swim ? h.prone * smooth(0.8, 3, sp) * 0.6 : 0, dt); }
  if (inW && h.ringT <= 0) { const go = smooth(0.3, 2, sp), a = h.swim ? 0.5 * h.prone : 0.1; h.ringT = lerp(0.95, h.swim ? 0.5 : 0.29, go); addRing(h.pos.x + f1 * a, h.pos.z + f2 * a, lerp(0.05, 0.15, go) * smooth(0, 0.25, h.depth)); }
  if (inW) { h.wetH = max(h.wetH ?? 0, h.swim ? 1.5 : h.depth + 0.06); h.wet = 1; } else { h.wet = max(0, (h.wet ?? 0) - dt / 7); if (!h.wet) h.wetH = 0; if (h.wetH > 0.4 && Math.random() < dt * 26 * h.wet) parts.emit(h.pos.x + (Math.random() - 0.5) * 0.45, h.pos.y + 0.35 + Math.random() * min(0.7, h.wetH), h.pos.z + (Math.random() - 0.5) * 0.45, { kind: 2, col: [0.8, 0.95, 1.05], a: 0.7, size: 0.028, life: 0.5, g: 9 }); }
  U.uWet.value.set(h.swim ? wy + 0.32 : h.pos.y + (h.wetH ?? 0), smooth(0, 0.5, h.wet)); updateRings(dt); h.phase += dt * gait(sp).rate;
  if (Math.floor(old / PI) !== Math.floor(h.phase / PI) && sp > 1.2 && h.state === 'idle' && !h.swim && !h.air) { if (inW) { sound.play('wade'); const e = Math.floor(h.phase / PI) % 2 ? 0.1 : -0.1; splashLite(h.pos.x + f1 * 0.2 + f2 * e, h.pos.z + f2 * 0.2 - f1 * e, wy, sp / 4); } else if (sp > 2) { sound.play(stepSnd(h.pos)); if (sp > 4) puff(h.pos, 2, 0.6); } }
}
// 발이나 손이 물을 차는 작은 물 튀김
function splashLite(x, z, y, s = 0.7) { for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283, v = 0.4 + Math.random() * 1.1 * s; parts.emit(x, y + 0.02, z, { kind: 2, col: [0.82, 0.96, 1.05], a: 0.5, size: 0.016 + Math.random() * 0.03, life: 0.6, vx: sin(a) * v + hero.vel.x * 0.35, vz: cos(a) * v + hero.vel.z * 0.35, vy: 0.7 + Math.random() * 1.5 * s, g: 9.8, drag: 0.4, wet: y }); } }
const look = new THREE.Vector3(), eye = new THREE.Vector3();
function updateCamera(dt) {
  cam.idle += dt; cam.yaw += ((keys.has('cl') ? 1 : 0) - (keys.has('cr') ? 1 : 0)) * 2.2 * dt; if (keys.has('cl') || keys.has('cr')) cam.idle = 0;
  let dist = cam.dist, pitch = cam.pitch, side = 0.35, up = 1.42 - 0.45 * (hero.sitK ?? 0);
  if (camera.aspect < 0.8) dist *= 1.25;
  if (game.demo) {
    game.cutT = (game.cutT ?? 0) - dt; const t = nearest(9); if (game.cutT <= 0) { game.cutT = 7 + Math.random() * 3; game.cut = { off: (Math.random() - 0.5) * 2.2, spin: (Math.random() - 0.5) * 0.22, dist: 4.2 + Math.random() * 2.6, pitch: 0.14 + Math.random() * 0.2 }; }
    const c = game.cut, want = (t ? Math.atan2(t.pos.x - hero.pos.x, t.pos.z - hero.pos.z) : hero.yaw) + c.off; c.off += c.spin * dt; cam.yaw += angDiff(cam.yaw, want) * (1 - Math.exp(-1.1 * dt)); cam.zoom = damp(cam.zoom ?? 5, c.dist + (game.king ? 2.5 : 0), 1.5, dt); dist = cam.zoom; cam.pitch = damp(cam.pitch, c.pitch, 1.2, dt); pitch = cam.pitch;
  } else {
    const sp = hypot(hero.vel.x, hero.vel.z); if (cam.idle > 1.2 && sp > 2 && hero.state === 'idle' && input.z > -0.3) cam.yaw += angDiff(cam.yaw, hero.yaw) * (1 - Math.exp(-0.75 * dt)) * min(1, abs(input.x) + 0.15);
    if (game.king) dist += 1.6; cam.zoom = damp(cam.zoom ?? dist, dist, 3, dt); dist = cam.zoom;
  }
  cam.at.x = damp(cam.at.x, hero.pos.x, 12, dt); cam.at.z = damp(cam.at.z, hero.pos.z, 12, dt); cam.at.y = damp(cam.at.y, hero.pos.y + (hero.swim ? 0.3 : 0), 7, dt);
  const fx = sin(cam.yaw), fz = cos(cam.yaw); look.set(cam.at.x - fz * side, cam.at.y + up, cam.at.z + fx * side);
  let d = dist; for (let i = 3; i <= 12; i++) { const q = dist * i / 12, x = look.x - fx * cos(pitch) * q, z = look.z - fz * cos(pitch) * q, y = look.y + sin(pitch) * q; const inHouse = HOUSES.some(h => { const a = x - h.x, b = z - h.z; const u = a * h.c - b * h.s, v = a * h.s + b * h.c; return y < h.y + h.h + 2 && h.solid.some(s => u > s[0] - 0.4 && u < s[1] + 0.4 && v > s[2] - 0.4 && v < s[3] + 0.4); }); if (inHouse) { d = max(1.2, dist * (i - 1) / 12); break; } }
  eye.set(look.x - fx * cos(pitch) * d, look.y + sin(pitch) * d, look.z - fz * cos(pitch) * d); eye.y = max(eye.y, floorY(eye.x, eye.z) + 0.55, waterY(eye.x, eye.z) + 0.45);
  // 흔들림은 실제 시간으로 돌려서 히트스톱으로 세상이 멈춘 동안에도 떨립니다
  cam.t = (cam.t ?? 0) + dt; cam.shake = max(0, cam.shake - dt * (0.7 + cam.shake * 1.6)); const s = cam.shake ** 2 * 1.15, t = cam.t * 52, rx = sin(t) * 0.65 + sin(t * 1.73 + 2) * 0.35, ry = sin(t * 1.31 + 1) * 0.65 + sin(t * 2.11) * 0.35;
  for (let left = dt; left > 1e-5; left -= 0.008) { const h = min(0.008, left); for (const a of ['x', 'y', 'z']) { cam.kv[a] += (-cam.k[a] * 260 - cam.kv[a] * 22) * h; cam.k[a] += cam.kv[a] * h; } } // 맞은 쪽으로 밀렸다 돌아오는 용수철
  eye.x += fz * rx * s + cam.k.x; eye.z -= fx * rx * s - cam.k.z; eye.y += ry * s + cam.k.y; look.x += fz * rx * s * 0.4 + cam.k.x * 0.5; look.z -= fx * rx * s * 0.4 - cam.k.z * 0.5; look.y += ry * s * 0.4 + cam.k.y * 0.5;
  cam.tk = clamp((cam.tk ?? 0) + (game.talk ? dt / 0.75 : game.scene ? dt / 1.5 : -dt / (cam.tour ? 1.3 : 0.75))); const tk = cam.shot ? smooth(0, 1, cam.tk) : 0; if (tk > 0) { eye.lerp(cam.shot.eye, tk); look.lerp(cam.shot.look, tk); }
  camera.position.copy(eye); camera.lookAt(look); camera.rotateZ(sin(t * 0.83 + 3) * s * 0.16);
  cam.punch = damp(cam.punch ?? 0, 0, 9, dt); const f = 52 + smooth(4, 6, hypot(hero.vel.x, hero.vel.z)) * 3; cam.fov = damp(cam.fov, f, 4, dt); camera.fov = lerp(cam.fov - cam.punch * 5.5, cam.shot?.fov ?? 52, tk); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
const lu = new THREE.Vector3(), lv = new THREE.Vector3(), c3 = new THREE.Vector3(); lu.set(0, 1, 0).cross(SUN).normalize(); lv.copy(SUN).cross(lu);
function updateSun() { // 그림자 칸에 맞춰 움직여 떨림을 막습니다.
  // 구운 그림자는 해 자리를 굽던 때 그대로 둡니다
  if (bakedOn) return;
  c3.set(focus.x + (game.scene && !game.scene.intro ? 0 : sin(cam.yaw) * 13), focus.y, focus.z + (game.scene && !game.scene.intro ? 0 : cos(cam.yaw) * 13)); const q = 68 / SM; for (const a of [lu, lv]) { const d = c3.dot(a); c3.addScaledVector(a, Math.round(d / q) * q - d); }
  sun.target.position.copy(c3); sun.position.copy(c3).addScaledVector(SUN, 90); sun.target.updateMatrixWorld();
}
let smokeT = 0, dropT = 0;
// 배경음: 왕슬라임 곁에서는 전투 곡, 마을 안과 마을을 처음 보여 주는 장면에서는 마을 곡, 밖에서는 초원 곡. 왕슬라임을 이긴 직후에는 축하 가락만 납니다
// 강물, 물레방아, 분수, 모닥불 소리는 카메라가 가까울수록 커집니다. 모닥불은 탁탁 튀는 소리가 적은 fire_soft(예전 audio/campfire는 안 씀)
let camps = null;
// 풀이 나지 않는 맨땅: 흙길, 야영지 둘레, 물가(grass.js가 풀을 심지 않는 곳과 같은 기준)
const bare = (x, z) => { const y = height(x, z), w = waterY(x, z); return pathD(x, z) < 1.6 || trodden(x, z) || y < w + 0.45 || (mask(x, z, 3) > 0.6 && y < w + 2); };
// 나루터 널빤지, 돌다리와 돌길, 흙길, 그 밖의 풀밭
const stepSnd = p => (onDock(p.x, p.z) ? 'step_wood' : onBridge(p.x, p.z) || paved(p.x, p.z) > 0.5 ? 'step_stone' : bare(p.x, p.z) ? 'step' : 'step_grass');
function updateAudio(dt) {
  const h = hero.pos, c = camera.position, K = game.king, fight = K?.alive && hypot(K.pos.x - h.x, K.pos.z - h.z) < 45;
  if (game.ready) sound.music(fight ? 'boss' : game.winT > 0 ? null : (game.scene && !game.scene.intro) || inVillage(h.x, h.z, 2) ? 'village' : 'field'); sound.update(dt);
  camps ??= village.userData.lamps.filter(l => l.fire >= 1); let f = 0; for (const l of camps) f = max(f, smooth(16, 2, hypot(l.x - c.x, l.z - c.z)));
  sound.ambient('fire_soft', f * 1.4); sound.ambient('river', smooth(30, 4, riverD(c.x, c.z)) * 0.8);
  const W = village.userData.wheel.position, F = village.userData.fountain; sound.ambient('mill', smooth(26, 5, hypot(W.x - c.x, W.z - c.z)) * 0.7); sound.ambient('fountain', smooth(16, 2, hypot(F.x - c.x, F.z - c.z)) * 0.8); // 물레방아와 분수는 가까이 가면 들립니다
}
function frame(real) {
  // 히트스톱: 거의 멈춤 → 큰 타격 뒤에는 잠깐 느린 동작 → 원래 속도
  game.stop = max(0, game.stop - real); const held = game.stop > 0; if (!held) game.slow = max(0, (game.slow ?? 0) - real); const dt = held ? real * 0.02 : real * (game.slow > 0 ? lerp(1, 0.35, smooth(0, 0.18, game.slow)) : 1); game.time += dt; U.uTime.value = game.time;
  if (!game.freeze) {
    updateHero(dt); hero.pose(dt, game.time); updateScene(real); loot.update(dt, game.time, hero); escort.update(dt, hero, monsters, game.talk?.f === old || !!game.scene); if (game.kingDue && !escort.active && !game.talk && !game.scene && !inVillage(hero.pos.x, hero.pos.z, 0) && hero.state !== 'down' && (game.kingT = (game.kingT ?? 0) - dt) < 0) { game.kingT = 0.5; callKing(); }
    if (!game.talk && !game.scene) for (const m of [...monsters]) m.update(dt, hero, monsters, event); // 이야기하는 동안 몬스터는 멈춰 있습니다
    for (let i = monsters.length - 1; i >= 0; i--) if (monsters[i].gone) { monsters[i].dispose(scene); monsters.splice(i, 1); }
    if (held) for (const m of monsters) if (m.hitT > 0) { const q = sin(performance.now() * 0.11) * 0.055 * min(1.6, m.r * 2); m.root.position.x += cos(hero.yaw) * q; m.root.position.z -= sin(hero.yaw) * q; } // 멈춘 동안 맞은 쪽만 부르르 떱니다
    game.spawnT -= dt; if (!game.king && game.spawnT <= 0) { game.spawnT = 2.2; const [x, z] = spawnSpot(hero.pos, monsters), away = p => hypot(p.x - hero.pos.x, p.z - hero.pos.z);
      if (monsters.length >= 7) { const f = monsters.reduce((a, b) => (away(b.pos) > away(a.pos) ? b : a)); if (f.state === 'idle' && away(f.pos) > away({ x, z }) + 58) { f.dispose(scene); monsters.splice(monsters.indexOf(f), 1); } } // 아주 멀어진 몬스터는 용사 둘레로 옮겨 옵니다
      if (monsters.length < 7) monsters.push(new Monster(scene, ['slime', 'berry', 'shroom'][Math.floor(Math.random() * 3)], x, z)); }
    const A = ATTACKS[hero.combo]; trail.update(dt, hero.hilt, hero.tip, hero.state === 'attack' && hero.t > A.hit[0] - 0.07 && hero.t < A.hit[1] + 0.04, hero.combo === 2, hero.J.armR.getWorldPosition(new THREE.Vector3()));
  }
  U.uHero.value.set(hero.pos.x, hero.pos.y + hero.hop, hero.pos.z); const fxT = held ? real * 0.35 : dt; rings.update(fxT); if (!game.freeze) magic.update(dt, fxT); parts.update(fxT); flyers(game.time); folk.update(game.time, hero.pos, game.winT > 0, camera.position); feetShade();
  { const s = dyer?.a; if (s) { s.updateMatrixWorld(); vats.userData.stir(dt, s.getWorldPosition(stirAt), stirDir.set(0, 1, 0).transformDirection(s.matrixWorld)); } } // 염색집 주인의 막대기를 따라 물감이 돕니다
  if (game.scene && !game.scene.intro && cam.tk > 0.5) { const e = cam.shot.eye, l = cam.shot.look, d = hypot(l.x - e.x, l.z - e.z) || 1, k = min(d, 22) / d; focus.x = e.x + (l.x - e.x) * k; focus.z = e.z + (l.z - e.z) * k; focus.y = 1.2; } else { focus.x = hero.pos.x; focus.y = hero.pos.y; focus.z = hero.pos.z; }
  village.userData.wheel.rotation.x = game.time * 0.55; village.userData.flag(game.time);
  dropT -= dt; if (dropT <= 0) { dropT = 0.05; const f = village.userData.fountain; if (hypot(f.x - focus.x, f.z - focus.z) < 32) spray(parts); }
  smokeT -= dt; if (smokeT <= 0) { smokeT = 0.2; for (const s of village.userData.smoke) if (Math.random() < 0.6 && hypot(s.x - focus.x, s.z - focus.z) < 100) parts.emit(s.x, s.y, s.z, { kind: 1, col: [0.8, 0.82, 0.86], a: s.thin ? 0.13 : 0.32, size: s.thin ? 0.30 : 0.55, grow: 3, life: 4.5, vx: 0.5, vz: 0.28, vy: 0.9, drag: 0.12 }); 
    const w = village.userData.wheel.position, wy = w.y - 1.45; if (hypot(w.x - focus.x, w.z - focus.z) < 60) for (let i = 0; i < 4; i++) { const a = Math.random() * PI, r = 2.1; parts.emit(w.x + (Math.random() - 0.5) * 1.1, w.y + sin(a) * r, w.z + cos(a) * r, { kind: 2, col: [0.82, 0.96, 1.05], a: 0.8, size: 0.03 + 0.03 * Math.random(), life: 1.4, vz: -cos(a) * 0.4, g: 9.8, drag: 0.2, wet: wy }); } } // 물레방아: 올라간 물받이에서 물방울이 떨어집니다(연기처럼 보이는 김은 쓰지 않음)
  updateLamps(real); updateCamera(real); updateAudio(real); updateSun(); sky.position.copy(camera.position); mountains.position.set(camera.position.x * 0.9, 0, camera.position.z * 0.9); meadow.lod(camera.position); trees.lod(camera.position); rocks.lod(camera.position); village.userData.lod(camera.position); trees.fall(dt, camera.position); pebbles.lod(camera.position); paving.lod(camera.position);
  // 그림자 지도는 shadowEvery 장에 한 번 새로 그립니다(1초에 30장 이하로 그릴 때는 2장 간격도 매번으로). 반사를 그릴 때는 새로 그리지 않습니다
  if (bakeWant && bakedOn && game.ready) bakeShadows();
  game.hurt = max(0, game.hurt - real * 1.4); const S = renderer.shadowMap; S.autoUpdate = S.needsUpdate = false; water.reflect(camera); S.needsUpdate = !bakedOn && sun.castShadow && (shadowEvery === 1 || (shadowEvery === 2 && cap && cap <= 30) || beat++ % shadowEvery === 0); post.render(game.hurt, cam.punch); overlay(real);
}
// cap 1초에 그릴 장수의 한도(0은 화면 주사대로), due 다음 장을 그릴 때, gaps 화면 주사 간격(ms)들, roof 버거웠던 화질 (다시 올리지 않습니다), shown 프레임 수 표시용 셈
let last = 0, due = 0, slow = 0, winN = 0, fps = 60, beat = 0, cap = opt.fps === 'auto' ? (LITE ? 60 : 0) : +opt.fps || 0, tick = 0, gaps = [], roof = game.quality, good = 0, bad = 0, shown = { n: 0, t: 0 };
// 1초에 그릴 장수 '제한 없음': 화면 주사를 기다리지 않고 한 장을 다 그리면 바로 다음 장을 그립니다. 화면에는 주사율만큼만 보이지만, 프레임 수는 이 기기가 1초에 그려 낼 수 있는 장수입니다.
// 탭이 가려지면 보통처럼 주사에 맞춰(가려진 동안은 멈춤) 그래픽카드를 쉬게 합니다
const ticker = new MessageChannel(); ticker.port1.onmessage = () => loop(performance.now());
const nextFrame = () => { if (opt.fps === 'free' && !document.hidden && !game.pause) ticker.port2.postMessage(0); else requestAnimationFrame(loop); };
function loop(now) {
  nextFrame(); gaps.push(now - tick); tick = now; if (gaps.length > 900) gaps.length = 0;
  // 한도가 있으면 정해 둔 때가 된 주사에만 그립니다. 60Hz 화면에서 24장은 두 번·세 번 주사마다 번갈아 그려 평균 24장이 됩니다 (120Hz 휴대폰이 두 배로 그려 뜨거워지지 않게도 합니다)
  if (cap) { const step = 1000 / cap; if (now < due - 4) return; due = (now - due > step ? now : due) + step; }
  const raw = (now - last) / 1000; last = now; if (game.pause) return; const t0 = performance.now(); frame(bag.on ? 1e-5 : clamp(raw, 0.001, 0.05)); // 아이템 창이 열려 있으면 세상이 멈춥니다
  if (probe) probeStep(t0, min(raw, 0.1)); // 처음 장면에서 자동 값을 고르는 동안에는 게임 중 자동 조절을 쉽니다
  if (raw < 0.2) fps = lerp(fps, 1 / max(raw, 0.001), 0.03); game.fps = fps; slow += min(raw, 0.2); winN++;
  { const wf = winN / slow; if (slow > 3 || (slow > 1.5 && wf < 30)) { slow = 0; winN = 0; if (!probe) tune(wf); } } // 3초마다 맞추고, 1초에 30장도 안 되면 1.5초마다 맞춥니다. 그동안 그린 장수로 잽니다
  if (opt.show || opt.fps === 'free') { shown.n++; if (now - shown.t > 500) { $('fps').textContent = `${Math.round(shown.n * 1000 / (now - shown.t))} fps` + (cap ? ` / ${cap}` : opt.fps === 'free' ? ' (제한 없음)' : ''); shown.n = 0; shown.t = now; } }
}
// 3초마다 맞춥니다. 화질이 자동이면 해상도를 먼저 낮추고, 그다음 자동인 항목(반사·그림자·풀·화면 효과·먼 나무)을 한 단계씩 줄이고, 장수가 자동이면 가장 낮은 화질로도 버거울 때 60 → 30 → 24장으로 낮춥니다.
// 화질을 바꿀 때마다 화면 버퍼를 새로 만드느라 멈칫하므로, 한 번 버거웠던 화질로는 돌아가지 않습니다. 바꿀 때는 화면 위에 알립니다
// PC는 목표의 88%(60장 목표면 53장) 밑으로 두 번 잇달아 떨어지면 낮춥니다. 예전 70%(42장)로는 45~55장에서 끊겨 보여도 그대로였습니다
// 목표의 절반도 안 되면(예: 60장 목표에 30장 미만) 해상도와 항목을 한꺼번에 낮춰 빨리 따라잡습니다
// 자동 조절이 내릴 해상도의 최저. 설정의 기기에 맞춤은 내장·소프트웨어 그래픽에서 50%, 다른 기기는 60%
const AUTO_LOW = gpu.weak || gpu.soft ? 0.5 : QUAL.low;
function tune(f) {
  const vs = gaps.sort((a, b) => a - b)[gaps.length >> 2], goal = cap === 60 && vs > 9.5 && vs < 12.8 ? 45 : cap || 60, q = game.quality, low = opt.qmin === 'auto' ? AUTO_LOW : +opt.qmin / 100, autoQ = opt.q === 'auto', autoF = opt.fps === 'auto'; let to = q, next = cap;
  const canQ = autoQ && q > low + 0.001, canLook = lookLv < LOOKS.length - 1 && lookAutoAny(), lookDown = () => { lookLv++; applyLook(); note(`자동 조절 중: ${lookWords()}`); };
  if (f < goal * (LITE ? 0.85 : 0.88)) { good = 0; bad++; } else { bad = 0; good = f > goal * 0.95 ? good + 1 : 0; }
  if (f < goal * 0.5 && (canQ || canLook)) { bad = 0; if (canQ) { roof = min(roof, q * 0.97); to = max(low, q * 0.75); } if (canLook) lookDown(); }
  else if (bad >= 2 || f < goal * 0.6) { bad = 0; if (canQ) { roof = min(roof, q * 0.97); to = max(low, q * 0.86); } else if (canLook) lookDown(); else if (autoF && cap !== 24) { next = cap === 30 ? 24 : 30; if (autoQ) roof = to = max(q, 0.8); } } // 1초에 그릴 장수를 줄이면 한 장에 쓸 시간이 늘어 화질을 조금 되돌립니다
  else if (autoQ && good >= 4 && q < roof) { good = 0; to = min(roof, q * 1.06); }
  gaps.length = 0;
  if (next !== cap) { note(`자동 조절 중: 1초에 그릴 장수 ${cap || '최대'} → ${next}`); cap = next; fps = cap; due = performance.now(); }
  else if (to !== q) note(`자동 조절 중: 화질(해상도) ${Math.round(q * 100)}% → ${Math.round(to * 100)}%`);
  game.cap = cap; if (to !== q) { game.quality = to; resize(); } options.autoLook(lookWords());
}
// 휴대폰이 다른 앱을 쓰는 사이 그래픽 메모리를 거둬 가면 그림이 되살아나지 않으므로 새로 엽니다
// 그림판이 끊기면 한 번만 다시 불러옵니다. 준비 중에 끊겼거나 다시 불러온 뒤 30분 안에 또 끊기면 메모리가 모자란 것이니, 되풀이하지 않고 화면에 알립니다
$('view').addEventListener('webglcontextlost', () => {
  game.pause = true; let prev = 0; try { prev = +sessionStorage.getItem('gh-lost') || 0; sessionStorage.setItem('gh-lost', Date.now()); } catch { }
  if (!game.ready || Date.now() - prev < 1800000) { window.__report?.('그래픽이 끊겼습니다 (WebGL context lost)', game.ready ? `다시 불러온 뒤 ${Math.round((Date.now() - prev) / 1000)}초 만에 또 끊겼습니다. 그래픽 메모리가 모자란 것 같습니다.` : '준비하는 도중에 끊겼습니다. 그래픽 메모리가 모자란 것 같습니다.'); return; }
  const again = () => { if (!document.hidden) location.reload(); }; document.addEventListener('visibilitychange', again); setTimeout(again, 500);
});

// ---------- 화면 글자 ----------
function hud() {
  $('count').classList.toggle('off', !game.metChief); // 부탁을 받기 전에는 세지 않습니다
  showHearts(hero.hp, hero.maxHp);
  $('quest').innerHTML = game.done ? '평화' : game.king ? '왕슬라임' : `${min(game.kills, GOAL)}<small> / ${GOAL}</small>`; $('count').setAttribute('aria-label', game.done ? '마을을 지켜냈습니다' : game.king ? '왕슬라임을 물리치세요' : `초원의 몬스터 ${GOAL}마리 가운데 ${min(game.kills, GOAL)}마리`);
}
const ask = new THREE.Vector3(), spells = [...document.querySelectorAll('[data-cool]')];
let bannerT = 0; function banner(a, b, t = 3.6) { $('banner').innerHTML = `<b>${a}</b><span>${b}</span>`; $('banner').classList.add('on'); bannerT = t; }
function overlay(dt) {
  for (const e of spells) { const k = e.dataset.cool, c = magic.cool[k] / SPELLS[k].cool; if (e.c !== c) { e.c = c; e.style.setProperty('--c', c.toFixed(3)); e.classList.toggle('wait', c > 0); } }
  { // 통나무 위에 뜨는 물음. 앉은 뒤에는 화면 아래에서 일어나기로 바뀝니다
    const a = $('ask'), sat = hero.state === 'sit' && hero.t > 0.8, s = sat ? null : seatNear(), f = sat || s ? null : talkNear(), on = sat || !!s || !!f, word = sat ? '일어나기' : f ? '말하기' : '앉아서 쉬기'; if (a.on !== on) { a.on = on; a.classList.toggle('on', on); }
    if (on && a.word !== word) { a.word = word; a.lastChild.textContent = word; }
    if (sat) a.style.transform = `translate(${innerWidth / 2}px,${innerHeight * (SM > 2000 ? 0.80 : 0.64)}px) translate(-50%,-50%)`; else if (s || f) { if (s) ask.set(s.x, s.y + 1.75, s.z); else ask.set(f.x - cos(cam.yaw) * 0.75, f.y + 1.15, f.z + sin(cam.yaw) * 0.75); const v = ask.project(camera), x = clamp((v.x + 1) / 2, 0.12, 0.88), y = clamp((1 - v.y) / 2, 0.16, 0.80); a.style.transform = `translate(${x * innerWidth}px,${y * innerHeight}px) translate(-50%,-50%)`; }
  }
  quests.update(game.time, camera, !!game.talk || !!game.scene || game.demo); dialog.update(dt); updateMap(hero.pos, hero.yaw, game.king, escort.mode === 'home' ? null : old, quests.givers); updateSoft(dt, camera, ask, !!game.talk || (!!game.scene && !game.scene.intro));
  { const G = goalNow(), a = G?.text ?? '', e = $('aim'); updateGoal(dt, hero.pos, G); updateGot(dt); if (e.now !== a) { e.now = a; if (a) e.textContent = a; e.classList.toggle('on', !!a); } }
  if (game.tips === undefined) game.tips = 16; if (game.started && !game.talk && !game.scene) game.tips = max(0, game.tips - dt); const full = game.tips > 0; if (game.tipOn !== full) { game.tipOn = full; $('keys').classList.toggle('short', !full); } // 조작 안내는 처음에만 펼쳐 두고 H로 다시 봅니다
  bannerT -= dt; if (bannerT <= 0) $('banner').classList.remove('on');
}

window.__game = { game, sound, begin, get shots() { return shots; }, options, opt, tune: f => tune(f ?? fps), gpu, get bake() { return { on: bakedOn, want: bakeWant }; }, bakeShadows, get probe() { return probe; }, get tuned() { return tuned; }, get cap() { return cap; },get escort() { return escort; }, get loot() { return loot; }, get shop() { return shop; }, get quests() { return quests; }, startIntro, SEATS, bag, openBag, goalNow, dialog, startTalk, talkNear, get hero() { return hero; }, monsters, cam, camera, scene, renderer, get meadow() { return meadow; }, get trees() { return trees; }, get pebbles() { return pebbles; }, get paving() { return paving; }, get water() { return water; }, get parts() { return parts; }, get post() { return post; }, get fps() { return fps; }, press, setDemo, callKing, frame, get magic() { return magic; }, get folk() { return folk; }, keys, THREE, Monster, start };
// 지난번 실행이 불러오는 중이나 게임 중에 꺼졌으면(메모리가 모자라 휴대폰이 끈 것) 설정을 한 단계 낮추고 시작 화면에 알립니다
{
  const crash = lastCrash(); clearRun();
  if (crash) {
    const how = lowerFor(opt), when = crash.phase === 'load' ? `불러오는 도중('${crash.stage ?? ''}')에` : '게임 중에';
    if (how) { applyOptions(opt); options.mark(); $('tnote').textContent = `지난번 실행이 ${when} 꺼졌습니다. 메모리가 모자랐던 것 같아 ${how} 낮췄습니다. 화질 설정에서 바꿀 수 있습니다.`; $('tnote').hidden = false; }
    else window.__report?.(`지난번 실행이 ${when} 꺼졌습니다`, '설정이 이미 가장 낮습니다. 이 기기에서는 메모리가 모자란 것 같습니다.');
  }
  addEventListener('pagehide', clearRun); addEventListener('pageshow', e => { if (e.persisted && game.loading) markRun(game.ready ? 'play' : 'load'); }); // 정상으로 떠날 때는 지웁니다
  const q = new URLSearchParams(location.search); if (q.has('demo') || q.has('compare')) start(); else $('load').classList.add('ready');
}
