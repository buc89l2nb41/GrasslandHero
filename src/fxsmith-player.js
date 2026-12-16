// FXSmith 이펙트를 three.js 게임에서 재생하는 파일입니다. three.js 말고는 필요한 것이 없습니다.
// (three.js r170, WebGLRenderer에서 확인했습니다. WebGPURenderer에서는 쓸 수 없습니다.)
//
//   import { FXPlayer } from './fxsmith-player.js';
//   const fx = new FXPlayer(scene);
//   await fx.load('hit', '/fx/hit_flipbook.json');      // 이미지(.png)는 같은 폴더에 두세요
//
//   fx.play('hit', { position: enemy.position, size: 3 }); // 한 번 재생하고 저절로 사라짐
//   const fire = fx.play('fire', { parent: torch });       // 반복 이펙트는 stop()까지, parent를 따라다님
//   fire.stop();
//
//   fx.update(dt);                                       // 매 프레임, 지난 시간(초)
//
// play에 줄 수 있는 것 (모두 생략 가능)
//   position  위치                        size     이펙트 한 칸의 크기(게임 단위, 기본 2)
//   parent    붙일 물체 (기본 scene)       anchor   위치에 맞출 지점 [가로, 세로], 0~1 (기본 가운데, 발밑은 [0.5, 0])
//   angle     화면에서 돌리기(라디안)       flat     true면 카메라를 보지 않음(바닥 문양: rotation.x = -Math.PI / 2)
//   color     곱할 색                     opacity  진하기 0~1
//   speed     빠르기 (기본 1)              loop     반복 (기본은 만들 때 정한 대로)
// 돌려받은 것은 three.js Mesh라서 position, scale, rotation, renderOrder를 그대로 바꿀 수 있습니다.
import * as THREE from 'three';

const vertexShader = `
uniform vec4 place; // anchor x, y, cos, sin
uniform float flat_;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec2 p = uv - place.xy;
  p = vec2(p.x * place.z - p.y * place.w, p.x * place.w + p.y * place.z);
  vec2 size = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
  vec4 facing = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0) + vec4(p * size, 0.0, 0.0);
  gl_Position = projectionMatrix * (flat_ > 0.5 ? modelViewMatrix * vec4(p, 0.0, 1.0) : facing);
}`;
const fragmentShader = `
uniform sampler2D map;
uniform vec4 grid; // cols, rows, half a texel of a cell, glow (1 adds light, 0 covers)
uniform float frame, opacity;
uniform vec3 color;
varying vec2 vUv;
void main() {
  vec2 cell = vec2(mod(frame, grid.x), floor(frame / grid.x));
  vec2 uv = clamp(vec2(vUv.x, 1.0 - vUv.y), grid.z, 1.0 - grid.z); // never reads the next frame
  vec4 t = texture2D(map, (cell + uv) / grid.xy);
  if (t.a < 0.002) discard;
  vec3 c = t.rgb / t.a;
  c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
  gl_FragColor = vec4(c * color, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb, 1.0 - grid.w) * t.a * opacity; // premultiplied
}`;

const geometry = new THREE.PlaneGeometry(1, 1);
geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.5); // whatever the anchor and angle

class FXSprite extends THREE.Mesh {
  constructor(effect, o) {
    super(geometry, effect.material);
    const { meta } = effect;
    this.effect = effect;
    this.time = 0;
    this.speed = o.speed ?? 1;
    this.loop = o.loop ?? meta.loop;
    this.angle = o.angle ?? 0;
    this.anchor = o.anchor ?? meta.pivot ?? [0.5, 0.5];
    this.flat = !!o.flat;
    this.color = new THREE.Color(o.color ?? 0xffffff);
    this.opacity = o.opacity ?? 1;
    if (o.position) this.position.copy(o.position);
    this.scale.setScalar(o.size ?? meta.worldUnitsPerCell ?? 2);
  }
  get frame() {
    const { frames, fps } = this.effect.meta, n = Math.floor(this.time * fps + 1e-4);
    return this.loop ? n % frames : Math.min(n, frames - 1);
  }
  // every copy of an effect shares one material; its own values go in right before it is drawn
  onBeforeRender() {
    const u = this.material.uniforms;
    u.frame.value = this.frame;
    u.opacity.value = this.opacity;
    u.color.value.copy(this.color);
    u.place.value.set(this.anchor[0], this.anchor[1], Math.cos(this.angle), Math.sin(this.angle));
    u.flat_.value = this.flat ? 1 : 0;
    this.material.uniformsNeedUpdate = true;
  }
  stop() { this.stopped = true; this.removeFromParent(); }
}

export class FXPlayer {
  constructor(scene) { this.scene = scene; this.effects = new Map(); this.playing = new Set(); }

  // onTop: true면 앞의 물체에 가려지지 않습니다
  // glow: false면 빛처럼 더하지 않고 덮어서 그립니다. 밝은 배경에서 불이 하얗게 보일 때 쓰세요
  async load(name, url, { onTop = false, glow } = {}) {
    const at = new URL(url, document.baseURI), res = await fetch(at);
    const meta = res.ok ? await res.json().catch(() => null) : null;
    if (meta?.format !== 'fxsmith-flipbook/1') throw new Error(`FXSmith 이펙트 설명 파일(.json)을 찾지 못했습니다: ${url}`);
    const map = await new THREE.TextureLoader().loadAsync(new URL(meta.image, at).href);
    map.flipY = false;
    map.premultiplyAlpha = true; // no dark rim when the picture is scaled
    if (meta.filter === 'nearest') { map.magFilter = map.minFilter = THREE.NearestFilter; map.generateMipmaps = false; }
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest: !onTop, side: THREE.DoubleSide, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        map: { value: map }, frame: { value: 0 }, opacity: { value: 1 }, color: { value: new THREE.Color() }, place: { value: new THREE.Vector4() }, flat_: { value: 0 },
        grid: { value: new THREE.Vector4(meta.cols, meta.rows, 0.5 / meta.cell, glow ?? meta.suggestedBlend === 'additive' ? 1 : 0) },
      },
    });
    this.effects.set(name, { meta, material });
  }

  play(name, options = {}) {
    const effect = this.effects.get(name);
    if (!effect) throw new Error(`불러오지 않은 이펙트입니다: ${name} (있는 것: ${[...this.effects.keys()].join(', ') || '없음'})`);
    const sprite = new FXSprite(effect, options);
    (options.parent ?? this.scene).add(sprite);
    this.playing.add(sprite);
    return sprite;
  }

  update(dt) {
    for (const s of this.playing) {
      s.time += dt * s.speed;
      const { frames, fps } = s.effect.meta;
      if (!s.loop && s.time >= frames / fps) s.stop();
      if (s.stopped) this.playing.delete(s);
    }
  }

  clear() { for (const s of this.playing) s.stop(); this.playing.clear(); }
}
