// 첫 화면 그림 찍기: 초원 길에 선 용사가 다리 건너 마을을 바라보는 장면을 public/title.webp로 만듭니다.
// 쓰는 법: 1) node tools/icons-save.mjs  2) 1600×900 창으로 게임을 열고 콘솔에서
//   const t = await import('/tools/title.js'); await t.shoot(); await t.save()
// 몬스터를 치우고 화면 글자를 숨기므로 끝나면 페이지를 새로 엽니다
export async function shoot() {
  const g = window.__game, W = await import('../src/world.js'), T = g.THREE, run = n => { for (let i = 0; i < n; i++) g.frame(1 / 60); };
  g.game.pause = true; run(60); dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', cancelable: true })); run(60); g.dialog.close(); g.escort.mode = 'home'; g.game.seenTown = true;
  const st = document.createElement('style'); st.textContent = '.hud,#bagbtn,.touch,#ask,#pass,#bubble,.sign{display:none!important}'; document.head.append(st);
  for (const m of g.monsters) m.dispose(g.scene); g.monsters.length = 0; g.game.spawnT = 1e9;
  // 나비는 숨깁니다(카메라 바로 앞을 지나면 날개 한 장이 큰 하늘색 조각으로 찍혀 풀이 빠진 것처럼 보였습니다). 나비는 날개 두 장(꼭짓점 6개)에 색을 따로 칠한 묶음입니다
  g.scene.traverse(o => { if (o.isInstancedMesh && o.instanceColor && o.geometry.attributes.position.count === 6) o.visible = false; });
  const cam = g.camera, E = new T.Vector3(6.5, 3.6, 25.5), L = new T.Vector3(0.5, 3.0, -14), up = cam.updateProjectionMatrix.bind(cam);
  cam.lookAt = function () { this.position.copy(E); T.Object3D.prototype.lookAt.call(this, L); }; cam.updateProjectionMatrix = function () { this.fov = 46; up(); };
  const h = g.hero; h.pos.set(1.9, W.floorY(1.9, 17.8), 17.8); h.yaw = Math.PI + 0.08; h.state = 'idle'; h.vel.set(0, 0, 0); run(90);
  return (window.titleShot = g.renderer.domElement.toDataURL('image/webp', 0.8)).length;
}
export async function save() { const b = await (await fetch(window.titleShot)).blob(); await fetch('http://localhost:5199/title', { method: 'POST', body: new Blob([b], { type: 'text/plain' }), mode: 'no-cors' }); return b.size; }
