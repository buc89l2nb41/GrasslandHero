// 마을 사람과의 대화: 할 말, 마주 설 자리, 두 사람을 잡는 카메라 자리
import * as THREE from 'three';
import { PI, sin, cos, abs, min, max, clamp, hypot, floorY, move, blocked } from './world.js';

// ---------- 할 말 ----------
// first 처음, more 다시 걸 때 차례로, king 왕슬라임이 나타났을 때, done 이긴 뒤. left는 남은 몬스터 수
const LINES = {
  '촌장': {
    first: [], // 처음 부탁과 보답은 quests.js에
    more: [c => [c.left > 0 ? `아직 초원에 *${c.left}마리*쯤 더 줄여야 하네. 서두르지는 말게.` : '초원이 한결 조용해졌구먼.'], ['저 다리도 예배당도 할아버지의 할아버지 때 쌓은 걸세.', '돌 하나 허투루 놓은 게 없지.']],
    king: [['*왕슬라임*이라니! 이야기로만 들었는데.', '*붉게 떨면* 곧 뛰어오른다고 했네. 그때는 무조건 피하게!']],
    done: [['자네 덕에 양 떼가 다시 초원에 나간다네.', '이 늙은이도 오늘은 발 뻗고 자겠네.']],
  },
  '대장장이': {
    first: [[{ text: '어서 와. 쇠가 식기 전에 말해 줘. 뭐가 궁금해?', pick: [['검 쓰는 법', ['짧게 끊지 말고 *세 번*을 이어서 휘둘러 봐.', '마지막 *세 번째*가 제일 묵직해. 거기서 다들 나가떨어지지.']], ['방패 쓰는 법', ['방패는 *앞쪽*만 막아 줘. 상대를 똑바로 보고 들어야 해.', '옆이나 뒤에서 오면 막을 생각 말고 *굴러서* 피해.']], ['그냥 들렀어요', ['그래, 불구경은 공짜야. 불똥만 조심해.']]] }]],
    more: [[{ text: '또 왔네. 이번엔 뭐야?', pick: [['검 쓰는 법', ['세 번 이어서 휘두르기. 마지막이 *제일 세다*. 이것만 기억해.']], ['방패 쓰는 법', ['앞만 막아 준다. 상대를 *똑바로 보고* 들어.']], ['아니에요', ['그래. 검 이가 나가면 바로 가져와.']]] }]],
    king: [['왕슬라임? 그 덩치는 방패로 막아도 밀려날 거야.', '뛰어올랐다 *떨어진 직후*를 노려. 그때가 틈이야.']],
    done: [['검 좀 보자. 허, 이가 하나도 안 나갔네.', '검이 좋은 건지 네 솜씨가 좋은 건지. 둘 다라고 해 두자.']],
  },
  '빵집 주인': {
    first: [['어머, 손님! 잠깐만요, 지금 빵을 꺼내야 해서요.', '여기 화덕은 하루도 꺼진 적이 없어요. 새벽에 빵 냄새가 나면 다들 일어나거든요.']],
    more: [['겉이 *짙은 갈색*이 되면 꺼낼 때예요. 조금만 늦어도 타 버려요.'], ['밀가루는 강가 *물레방아*에서 빻아 와요.', '물살이 센 날엔 가루가 더 곱답니다.']],
    king: [['밖이 왜 이렇게 시끄러워요? 설마, 그 커다란 게 온 거예요?', '다녀오시면 갓 구운 빵을 남겨 둘게요. 꼭 오셔야 해요!']],
    done: [['오늘 구운 빵 중에 제일 큰 건 용사님 거예요!']],
  },
  '어부': {
    first: [['쉿. 아, 괜찮아. 물고기는 여기까지 못 들으니까.', '몬스터가 그물을 다 찢어 놔서 사흘째 *그물코*만 깁고 있다네.']],
    more: [['강에 들어갈 거면 깊은 데서는 *헤엄*을 쳐야 해.', '헤엄치는 동안엔 검을 못 쓰니 조심하고.'], ['강을 따라 내려가면 *호수*가 나와. 나루터에서 보는 물빛이 참 좋지.']],
    king: [['강물이 다 울렁거리더라니, 그놈 때문이었구먼.', '급하면 *물속*으로 피하는 것도 방법이야.']],
    done: [['이제야 그물을 던지러 가겠어. 큰 놈 잡으면 자네도 부르지.']],
  },
  '염색집 주인': {
    first: [['그 파란 망토, 물이 참 곱게 들었네요. 저도 그런 색을 내고 싶은데….', '*염료 재료*가 전부 초원에 있거든요. 몬스터 때문에 석 달째 구하러 가지를 못했어요.', '남은 건 이 붉은 물 한 통뿐이에요. 누가 *왕슬라임*만 쫓아내 준다면 좋을 텐데.']],
    more: [['초록 방울은 *옥색*, 분홍 방울은 *딸기색*, 버섯 갓은 *주홍색*이 나와요.', '몬스터가 떨어뜨리면 *주워* 두세요. 나중에 용사님 옷을 물들여 드릴게요.'], ['색이 빠지지 않게 잡아 주는 건 *왕슬라임의 방울*뿐이에요. 그게 없으면 비 한 번에 다 씻겨 나가죠.']],
    king: [['저게 왕슬라임이에요! 물리치면 *커다란 방울*이 나올 거예요. 부디 조심하세요!']],
    done: [['왕슬라임을 물리치셨다면서요!']],
  },
  '목수': {
    first: [['어이쿠, 거기 톱밥 조심해.', '강 건너 *무너진 망루* 봤지? 저 들보를 언젠간 내가 다시 올릴 거야.']],
    more: [['나무는 결을 따라 켜야 해. 거스르면 톱이 먼저 지치지.'], ['울타리가 자꾸 부서져서 말이야. 버섯돌이 녀석들이 *냅다 들이받거든*.']],
    king: [['그 덩치가 마을로 들어오면 집이고 뭐고 남아나질 않아. 부탁한다!']],
    done: [['덕분에 이제 새 들보를 켤 수 있겠어. 망루 꼭대기에 깃발도 새로 달 거야.']],
  },
  '석공': {
    first: [['광장 바닥돌은 전부 우리 집안에서 깎았어. 밟아 보면 알 거야.', '윗면은 *쪼갠 그대로* 두고 옆만 맞추는 게 비결이지. 비 오는 날에도 안 미끄러져.']],
    more: [['돌은 거짓말을 안 해. 잘못 치면 바로 갈라지거든.'], ['다리 난간에 기대 봤어? 백 년은 더 버틸 거야.']],
    king: [['그놈이 내려찍으면 *가까이 있는 것만으로* 다쳐. 멀찍이 떨어져!']],
    done: [['광장에 네 이름을 새긴 돌을 하나 깔까 하는데. 싫다고 해도 깔 거야.']],
  },
  '여관 주인': {
    first: [['어서 오세요! 보시다시피 방은 텅텅 비었답니다.', '몬스터가 나온 뒤로 길손이 뚝 끊겼거든요. 매일 쓸어도 *발자국* 하나 없어요.']],
    more: [['밖에서 잘 거면 *야영지*로 가 보세요. 모닥불 앞 *통나무*에 앉아 있으면 기운이 돌아올 거예요.'], ['이 빗자루요? 할머니께서 엮어 주셨어요. 3년을 써도 멀쩡하네요.']],
    king: [['다들 문 걸어 잠그라고 할게요. 용사님도 위험하면 *모닥불*까지 물러나세요!']],
    done: [['소문이 벌써 퍼졌나 봐요. 오늘 저녁에 손님이 *셋*이나 온대요!']],
  },
  '할머니': {
    first: [['아이고, 어린 것이 칼을 차고. 밥은 먹고 다니니?', '이 *양배추*가 다 크면 국을 끓일 거란다. 그때 꼭 들르렴.']],
    more: [['밭은 매일 들여다봐야 해. 하루만 게을러도 풀이 이긴단다.'], ['딸기처럼 생긴 *슬라임*이 있지? 달게 생겼다고 먹으면 큰일 난다.']],
    king: [['무서우면 도망쳐도 된단다. 살아 있으면 다시 싸울 수 있으니까.']],
    done: [['장하다, 장해! 국에 양배추를 두 포기는 넣어야겠구나.']],
  },
  '약초사': {
    first: [['이 사과는 조금 멍들었네. 앗, 손님! 이건 제가 먹을 거예요.', { text: '초원에 나가세요? 그럼 *몬스터* 이야기 좀 해 드릴까요?', pick: [['슬라임은요?', ['초록 슬라임은 느긋하지만 딸기 슬라임은 *더 빨라요*.', '둘 다 *움츠러들면* 곧 달려든다는 뜻이에요.']], ['버섯돌이는요?', ['제일 *멀리서* 달려들어요. 게다가 더 튼튼하고요.', '몸을 뒤로 젖히면 바로 옆으로 구르세요!']], ['괜찮아요', ['네, 그럼 조심히 다녀오세요!']]] }]],
    more: [[{ text: '어떤 *몬스터*가 궁금하세요?', pick: [['슬라임', ['움츠러들면 곧 달려들어요. 딸기 쪽이 더 *재빨라요*.']], ['버섯돌이', ['멀리서도 달려드니 *거리*를 믿지 마세요.']], ['아니에요', ['필요하면 또 물어보세요!']]] }]],
    king: [['왕슬라임은 *작은 슬라임*을 불러내기도 한대요. 둘러싸이지 않게 하세요!']],
    done: [['초원에 약초를 캐러 갈 수 있게 됐어요. 전부 용사님 덕분이에요!']],
  },
  '다리지기': {
    first: [['오, 나를 바래다준 용사로군! 덕분에 다시 내 자리요.', '이 장대로 떠내려오는 나뭇가지를 건져 낸다오. 쌓이면 *다리*가 막히거든.'], ['마법을 쓸 줄 안다면서? *파이어볼*은 맞은 자리에서 터지고, *라이트닝볼트*는 맞은 놈이 잠깐 굳는다오.']],
    more: [['이쪽은 *초원*, 다리 건너는 마을이라오. 해 지기 전에 돌아오시오.'], ['길을 잃거든 *지도*를 보시오. 빨간 불꽃이 쉬어 갈 야영지라오.']],
    king: [['땅이 울렸소! 이 다리는 내가 지킬 테니 저놈을 부탁하오!']],
    done: [['오늘부터 이 다리는 활짝 열어 두겠소. 지나가시오, 용사!']],
  },
};
export const PITCH = { '촌장': 128, '대장장이': 112, '빵집 주인': 250, '어부': 120, '염색집 주인': 222, '목수': 136, '석공': 104, '여관 주인': 150, '할머니': 205, '약초사': 270, '다리지기': 140, '길 잃은 노인': 140 };
export const linesFor = (o, c) => o.script?.(c) ?? baseLines(o, c); // script: 부탁이나 길 잃은 노인처럼 차례가 있는 이야기
export function baseLines(o, c) {
  const L = LINES[o.name], mode = c.done ? 'done' : c.king ? 'king' : 'talk', n = (o.said ??= {})[mode] = (o.said[mode] ?? -1) + 1, list = mode === 'talk' ? [...L.first, ...L.more] : L[mode], f = L.first.length; // 처음 하는 말은 한 번만, 그 뒤로는 나머지를 돌아가며
  const p = mode !== 'talk' || n < f ? list[n % list.length] : L.more[(n - f) % L.more.length]; return typeof p === 'function' ? p(c) : p;
}

// ---------- 마주 설 자리 ----------
// 그 사람이 돌아볼 수 있는 쪽에서 가장 가까운 자리를 찾습니다. 벽이나 물건에 막히면 그 자리는 버립니다
const wrap = a => Math.atan2(sin(a), cos(a));
export function standSpot(o, from, turn) {
  const ok = a => abs(wrap(a - o.yaw)) < turn + 1.35, A = Math.atan2(from.x - o.x, from.z - o.z), D = hypot(from.x - o.x, from.z - o.z); if (D > 1.25 && D < 1.9 && ok(A)) return [from.x, from.z];
  let best = null, q = 1e9; for (const r of [1.55, 1.8, 2.1, 1.3, 2.4]) for (let i = 0; i < 32; i++) {
    const a = i / 32 * PI * 2; if (!ok(a)) continue; const x = o.x + sin(a) * r, z = o.z + cos(a) * r, cost = hypot(x - from.x, z - from.z) * 0.6 + abs(r - 1.6) * 1.6 + abs(floorY(x, z) - o.y) * 4; if (cost >= q) continue;
    const p = { x: from.x, z: from.z }; for (let k = 0; k < 24; k++) { const dx = x - p.x, dz = z - p.z, d = hypot(dx, dz); if (d < 0.05) break; const s = min(d, 0.15); move(p, dx / d * s, dz / d * s, 0.32); } if (hypot(p.x - x, p.z - z) < 0.12 && abs(floorY(x, z) - o.y) < 0.8) { q = cost; best = [x, z]; }
  }
  return best ?? [from.x, from.z];
}

// ---------- 카메라 자리 ----------
// 사람마다 둘레 5m 안의 벽·기둥·가판 삼각형만 미리 모아 둡니다. 마을 전체를 훑으면 한 번에 70ms나 걸립니다
export function gatherWalls(village, looks, R = 5) {
  const out = looks.map(() => []), v = [0, 1, 2].map(() => new THREE.Vector3()); village.updateMatrixWorld(true);
  village.traverse(m => {
    // 먼 집의 거친 조각(twin)은 빼고, 거리 때문에 숨은 원래 조각(lod)은 넣습니다
    if (!m.isMesh || (!m.visible && !m.userData.lod) || m.userData.twin) return; const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count, M = m.matrixWorld; if (!P) return;
    for (let i = 0; i < n; i += 3) { v[0].fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(M); for (let k = 0; k < looks.length; k++) { const o = looks[k]; if (abs(v[0].x - o.x) > R || abs(v[0].z - o.z) > R) continue; v[1].fromBufferAttribute(P, I ? I.getX(i + 1) : i + 1).applyMatrix4(M); v[2].fromBufferAttribute(P, I ? I.getX(i + 2) : i + 2).applyMatrix4(M); if (max(v[0].y, v[1].y, v[2].y) < o.y + 0.5 || min(v[0].y, v[1].y, v[2].y) > o.y + 2.6) continue; for (const q of v) out[k].push(q.x, q.y, q.z); } }
  });
  looks.forEach((o, k) => { o.walls = new Float32Array(out[k]); });
}
const ray = new THREE.Ray(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), H = new THREE.Vector3(), dir = new THREE.Vector3();
function clear(T, a, b) { // a에서 b까지 가리는 것이 없는지. 카메라 바로 앞 여유도 둡니다
  dir.copy(b).sub(a); const L = dir.length() + 0.25; dir.normalize(); ray.set(a, dir); for (let i = 0; i < T.length; i += 9) { A.fromArray(T, i); B.fromArray(T, i + 3); C.fromArray(T, i + 6); if (ray.intersectTriangle(A, B, C, false, H) && H.distanceTo(a) < L) return false; } return true;
}
// 용사의 어깨 너머 비스듬한 옆에서 두 사람을 잡습니다
export function frameShot(o, spot, aspect) {
  const [hx, hz] = spot, d = hypot(o.x - hx, o.z - hz) || 1, nx = (o.x - hx) / d, nz = (o.z - hz) / d, hy = floorY(hx, hz), face = new THREE.Vector3(o.x, o.y + 1.5 * o.size, o.z), chest = face.clone().setY(o.y + 1.05), mine = new THREE.Vector3(hx, hy + 1.5, hz); let best = null, q = -1;
  const wide = (aspect < 0.8 ? 1.25 : 1) + max(0, d - 1.55) * 0.5; for (const [side, back] of [[1.45, 0.45], [1.2, 0.8], [1.8, 0.1], [0.95, 1.0], [2.2, 0.1], [0.75, 1.5]]) for (const s of [1, -1]) {
    const eye = new THREE.Vector3(hx - nx * back * wide + nz * side * s * wide, 0, hz - nz * back * wide - nx * side * s * wide); eye.y = max(o.y + 1.5, floorY(eye.x, eye.z) + 0.9); if (blocked(eye.x, eye.y, eye.z)) continue;
    const v = (clear(o.walls, face, eye) ? 4 : 0) + (clear(o.walls, chest, eye) ? 2 : 0) + (clear(o.walls, mine, eye) ? 1 : 0); if (v > q) { q = v; best = { eye, s }; } if (v === 7) break;
  }
  best ??= { eye: new THREE.Vector3(hx - nx * 1.2 + nz * 0.7, hy + 1.7, hz - nz * 1.2 - nx * 0.7) }; best.score = q;
  best.look = new THREE.Vector3(hx + (o.x - hx) * 0.53, o.y + 1.12, hz + (o.z - hz) * 0.53); best.fov = clamp(2 * Math.atan(Math.tan(0.36) / min(aspect, 0.95)) * 180 / PI, 41, 74); return best;
}
