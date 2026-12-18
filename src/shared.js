// 모든 재질이 같이 쓰는 값: 노이즈 그림, 시간, 해, 초원 색, 구름 그림자, 안개
import * as THREE from 'three';
import { rng } from './world.js';
import { DETAIL, TEX } from './textures.js';

// 휴대폰·태블릿: 오래 켜 두면 뜨거워져 느려지므로 그리는 양을 줄입니다
export const LITE = !matchMedia('(pointer: fine)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
export const SUN = new THREE.Vector3(-0.72, 0.56, -0.42).normalize();
// 그래픽 카드에 올린 뒤에는 쓰지 않는 사본을 버립니다. 아이폰은 이 사본까지 메모리로 세어 넘치면 페이지를 다시 엽니다.
// 다시 올리거나(needsUpdate) 읽을(광선 검사 등) 일이 없는 것에만 씁니다. 개수(count)는 그대로 남습니다
export const forget = function () { this.array = new this.array.constructor(0); };
export function shed(g, skip = []) { if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox(); for (const k in g.attributes) if (!skip.includes(k)) g.attributes[k].onUpload(forget); g.index?.onUpload(forget); return g; }
// 여러 개를 한 번에 그리는 묶음(InstancedMesh)을 다시 나눈 뒤 부릅니다. 빈 묶음은 그리지 않고, 쓰는 것만 감싼 구로 화면·반사·그림자 밖이면 건너뜁니다.
// 바람에 흔들리는 만큼 pad m 넉넉히 잡습니다. CULL.on은 설정의 '나무·바위 건너뛰기'(끄면 예전처럼 모두 그림)
export const CULL = { on: true };
export function cull(m, pad = 3) {
  if (!CULL.on) { m.visible = true; m.frustumCulled = false; return; }
  m.visible = m.count > 0; if (!m.visible) return;
  m.computeBoundingSphere(); m.boundingSphere.radius += pad; m.frustumCulled = true;
}
// 압축 텍스처(사람·용사 모델)도 올린 뒤에는 원본 조각을 버립니다
// 이미 올라간 것(색을 읽으려고 먼저 그린 것)은 바로 버리고, 아직이면 올린 뒤에 버립니다
// 그래픽 카드에 올리기 전에 압축 텍스처의 큰 단계를 버립니다. 한 단계마다 메모리가 4분의 1로 줄어듭니다
// 크기는 설정의 '사람 텍스처'를 따르며, 게임을 시작할 때 main.js가 정합니다
export const texLimit = { max: 2048 };
export function shrink(t) {
  const M = t?.mipmaps; if (!t.isCompressedTexture) return;
  while (M?.length > 1 && M[0].width > texLimit.max && M[1].data?.length) { M.shift(); t.image = { width: M[0].width, height: M[0].height }; }
}
export const shrinkAll = root => root.traverse(o => { for (const m of [].concat(o.material ?? [])) for (const t of Object.values(m)) if (t?.isCompressedTexture) shrink(t); });
export function shedTextures(root, renderer) {
  const done = new Set(); root.traverse(o => { for (const m of [].concat(o.material ?? [])) for (const t of Object.values(m)) if (t?.isCompressedTexture && !done.has(t)) {
    done.add(t); const cut = () => { t.mipmaps = t.mipmaps.map(({ width, height }) => ({ width, height, data: new Uint8Array(0) })); t.onUpdate = null; };
    const sent = renderer.properties.get(t).__webglTexture; if (!sent) shrink(t);
    if (sent && t.version === renderer.properties.get(t).__version) cut(); else t.onUpdate = cut;
  } });
}

function noiseTexture() {
  const n = 256, R = rng(77), data = new Uint8Array(n * n * 4);
  const grids = [8, 16, 32, 64, 128].map(g => ({ g, v: Float32Array.from({ length: g * g }, R) }));
  const at = ({ g, v }, x, y) => {
    const a = x * g / n, b = y * g / n, i = Math.floor(a), j = Math.floor(b);
    let u = a - i, w = b - j; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w);
    const i1 = (i + 1) % g, j1 = (j + 1) % g;
    return (v[j * g + i] * (1 - u) + v[j * g + i1] * u) * (1 - w) + (v[j1 * g + i] * (1 - u) + v[j1 * g + i1] * u) * w;
  };
  for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++, k += 4) {
    const o = grids.map(q => at(q, x, y));
    data[k] = 255 * (o[0] * 0.55 + o[1] * 0.27 + o[2] * 0.18);
    data[k + 1] = 255 * (o[1] * 0.4 + o[2] * 0.33 + o[3] * 0.27);
    data[k + 2] = 255 * (o[2] * 0.3 + o[3] * 0.35 + o[4] * 0.35);
    data[k + 3] = 255 * R();
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export const U = {
  uNoise: { value: noiseTexture() },
  uTex: { value: null }, // textures.js에서 구운 질감 묶음
  uTime: { value: 0 },
  uSun: { value: SUN },
  uHero: { value: new THREE.Vector3() },
  // 그림자 범위가 기본(가로 68m, 깊이 180m)과 다를 때 번짐을 맞추는 배율: x 찾는 반경, y 번짐 폭, z 깊이 여유, w 기울기 여유. 실시간 그림자는 모두 1
  uShK: { value: new THREE.Vector4(1, 1, 1, 1) },
  // 그림자를 구웠을 때 몬스터와 마을 사람 발밑의 그늘(땅 셰이더). x, z, 반지름, 진하기. 실시간 그림자에서는 uFeetN이 0
  uFeet: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uFeetN: { value: 0 },
  // 물을 그리기 전에 떠 둔 뒤 풍경의 거리(water.js). 불과 연기가 닿는 곳에서 스며들게 합니다. uSoft는 본 화면을 그릴 때만 1
  uUnderZ: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uProj: { value: new THREE.Vector4() }, uSoft: { value: 0 },
  uFire: { value: new THREE.Vector3(0, -99, 0) }, uFireCol: { value: new THREE.Vector3() }, // 지금 가장 센 불빛 하나. 연기, 먼지, 물이 이 빛을 받습니다
  uWet: { value: new THREE.Vector2(-99, 0) }, // 용사가 젖은 높이와 젖은 정도
  // 비교 화면(?compare=1)에서만 씁니다. 평소에는 둘 다 0
  uOff: { value: 0 },
  uFlat: { value: 0 },
};

// behind(): 지금 그리는 점에서 뒤에 있는 물체까지의 거리(m)
export const SOFT = `uniform sampler2D uUnderZ;uniform vec2 uRes;uniform vec4 uProj;uniform float uSoft;
float behind(){ if(uSoft<.5)return 99.; return uProj.w/(texture2D(uUnderZ,gl_FragCoord.xy/uRes).r*2.-1.+uProj.z)-1./gl_FragCoord.w; }
`;
// 모든 불의 색: 속은 진한 황금색, 가장자리로 갈수록 주황과 붉은빛. web은 잡음의 등고선을 따라 생기는 가는 그물(찢어지는 불)
export const FIRE = `vec3 fireCol(float T){ vec3 c=mix(vec3(.62,.055,.002),vec3(1.22,.25,.006),smoothstep(.0,.22,T)); c=mix(c,vec3(1.42,.62,.022),smoothstep(.18,.46,T)); c=mix(c,vec3(1.58,.98,.11),smoothstep(.46,.82,T)); return mix(c,vec3(1.8,1.4,.42),smoothstep(.88,1.25,T)); }
float web(float n,float w){ return max(0.,1.-abs(n-.5)/w); }
`;
export const COMMON = /* glsl */`
#ifndef MEADOW_COMMON
#define MEADOW_COMMON
uniform sampler2D uNoise; uniform float uTime; uniform vec3 uSun; uniform vec3 uHero; uniform vec4 uShK;
float cloudShade(vec2 p){
  float n=texture2D(uNoise,p*.0031+vec2(uTime*.0021,uTime*.0012)).r*.72+texture2D(uNoise,p*.0083+vec2(uTime*.003,0.)).g*.28;
  return smoothstep(.47,.6,n);
}
float gustAt(vec2 p){
  float a=texture2D(uNoise,p*.011-vec2(uTime*.045,uTime*.02)).r;
  float b=texture2D(uNoise,p*.034-vec2(uTime*.09,uTime*.03)).g;
  return smoothstep(.3,.78,a*.66+b*.34);
}
vec3 srgb(vec3 c){return pow(c,vec3(2.2));}
vec3 meadow(vec2 p){
  vec4 w=texture2D(uNoise,p*.0052), m=texture2D(uNoise,p*.021+.37), s=texture2D(uNoise,p*.11);
  float k=smoothstep(.34,.68,w.r*.6+m.g*.4);
  // 맑은 초록 풀밭, 군데군데 마른 빛
  vec3 c=mix(srgb(vec3(.37,.455,.245)),srgb(vec3(.545,.61,.325)),k);
  c=mix(c,srgb(vec3(.68,.67,.36)),smoothstep(.52,.72,w.g*.55+m.r*.45)*.34);
  c=mix(c,srgb(vec3(.33,.43,.29)),(1.-smoothstep(.3,.55,m.r*.5+w.b*.5))*.45);
  return c*(.98+.32*s.b);
}
#endif
`;

// ---------- 빛 ----------
// 모든 재질이 같은 햇빛을 씁니다. 구름은 햇빛만 가리고 하늘빛은 남깁니다.
// sunDirect: 그림자와 구름을 거쳐 그 점에 실제로 닿은 햇빛. 잎을 통과하는 빛과 테두리 빛이 이 값을 씁니다.
{
  const C = THREE.ShaderChunk, swap = (k, a, b) => { if (!C[k].includes(a)) throw new Error('빛 셰이더를 고칠 자리를 찾지 못했습니다: ' + k); C[k] = C[k].replace(a, () => b); };
  C.lights_pars_begin = COMMON + 'vec3 sunDirect=vec3(0.);\n' + C.lights_pars_begin;
  const dir = C.lights_fragment_begin.indexOf('DirectionalLight directionalLight;'), head = C.lights_fragment_begin.slice(0, dir);
  C.lights_fragment_begin = head + C.lights_fragment_begin.slice(dir).replace('RE_Direct( directLight', () => `vec3 sunWp=cameraPosition-(vViewPosition*mat3(viewMatrix));
		directLight.color*=1.-.62*cloudShade(sunWp.xz); sunDirect=directLight.color;
		RE_Direct( directLight`);
  // 부드러운 그림자: 가리는 것이 멀수록 가장자리가 넓게 번집니다 (발밑은 또렷, 나무 꼭대기 그늘은 흐릿)
  const from = C.shadowmap_pars_fragment.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), to = C.shadowmap_pars_fragment.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )');
  if (dir < 0 || from < 0 || to < from) throw new Error('빛 셰이더를 고칠 자리를 찾지 못했습니다');
  swap('shadowmap_pars_fragment', C.shadowmap_pars_fragment.slice(from, to), /* glsl */`#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
			// K: 그림자 범위 크기에 맞춘 배율(uShK). 값을 받지 못한 재질은 기본 1
			vec4 K=uShK.x>0.?uShK:vec4(1.);
			vec2 texel=1./shadowMapSize; vec3 sdx=dFdx(shadowCoord.xyz),sdy=dFdy(shadowCoord.xyz); float sdet=sdx.x*sdy.y-sdx.y*sdy.x;
			// 굽은 면이 스스로를 가려 점무늬가 생기지 않게
			vec2 slope=abs(sdet)<1e-12?vec2(0.):vec2(sdy.y*sdx.z-sdx.y*sdy.z,sdx.x*sdy.z-sdy.x*sdx.z)/sdet; slope*=min(1.,.6/max(length(slope),1e-4)); shadowCoord.z-=.0001*K.z;
			float turn=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283,sum=0.,num=0.;
			for(int i=0;i<6;i++){ float a=turn+float(i)*2.4; vec2 o=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/6.)*.0048*K.x; float z=unpackRGBAToDepth(textureLod(shadowMap,shadowCoord.xy+o,0.)); if(z<shadowCoord.z+dot(slope,o)-.0003*K.z-length(o)*.05*K.w){sum+=z;num+=1.;} }
			// 못 찾아도 좁게 한 번 더 봐서 짧은 그림자를 놓치지 않습니다
			{ float wide=num>.5?clamp((shadowCoord.z-sum/num)*.115*K.y,texel.x*1.5,.0048*K.x):texel.x*1.5; shadow=0.;
				for(int i=0;i<10;i++){ float a=turn+float(i)*2.4; vec2 o=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/10.)*wide; shadow+=step(shadowCoord.z+dot(slope,o)-length(o)*.05*K.w,unpackRGBAToDepth(textureLod(shadowMap,shadowCoord.xy+o,0.))); } shadow*=.1; }

		`);
}
// 따로 셰이더를 고치지 않은 재질(용사, 몬스터, 마을 사람)에도 공통 값과 역광 테두리를 넣습니다
THREE.Material.prototype.onBeforeCompile = function (s) {
  if (!this.isMeshStandardMaterial && !this.isMeshLambertMaterial) return; Object.assign(s.uniforms, U); if (this.userData.tex) texturedShader(s, this);
  s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 V=normalize(vViewPosition),S=normalize((viewMatrix*vec4(uSun,0.)).xyz); float rim=pow(1.-clamp(dot(normal,V),0.,1.),3.2)*smoothstep(-.35,.75,dot(-V,S))*smoothstep(-.25,.5,dot(normal,S));
    outgoingLight+=sunDirect*rim*(.10+.55*diffuseColor.rgb); }
    #include <opaque_fragment>`);
};

// 거리가 멀수록 푸른 공기색으로 물드는 안개. 모든 기본 재질에 들어갑니다.
export const HAZE = /* glsl */`
vec3 haze(vec3 c,float d){
  float f=.93*(1.-exp(-pow(max(d-16.,0.)*.0040,1.3)));
  return mix(c,mix(vec3(.36,.47,.50),vec3(.60,.72,.78),smoothstep(50.,430.,d)),f);
}`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying float vFogDepth;\n${HAZE}\n#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG\ngl_FragColor.rgb=haze(gl_FragColor.rgb,vFogDepth);\n#endif`;

// 양면 재질에서 뒷면의 법선이 뒤집히지 않게 합니다 (풀과 잎은 위쪽 빛을 그대로 받아야 부드럽습니다).
export const SOFT_NORMAL = `float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;`;

// 젖은 광택: 햇빛 반짝임과 비스듬히 볼 때 비치는 하늘빛. w는 젖은 정도를 담은 변수 이름
export const gloss = w => `{ vec3 gV=normalize(vViewPosition),gL=normalize((viewMatrix*vec4(uSun,0.)).xyz); float gH=max(dot(normal,normalize(gV+gL)),0.),gF=.04+.96*pow(1.-max(dot(normal,gV),0.),5.);
  outgoingLight+=${w}*(sunDirect*(pow(gH,110.)*1.1+pow(gH,16.)*.08)+vec3(.46,.62,.76)*gF*.5); }
  #include <opaque_fragment>`;

// 카메라와 용사 사이를 가리는 나무는 점점이 비워서 용사가 늘 보이게 합니다.
export const SEE_THROUGH = `
  { vec3 toH=uHero+vec3(0.,1.,0.)-cameraPosition, toP=vWp-cameraPosition; float hl=length(toH), along=dot(toP,toH)/hl, off=length(toP-toH/hl*along);
    float clear=min(smoothstep(.55,1.35,off)+smoothstep(hl*.72,hl*.95,along)+step(along,0.),smoothstep(.8,2.4,length(toP)));
    if(clear<.02+.96*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))))discard; }`;

// 용사, 마을 사람, 몬스터 재질에 구운 질감을 입힙니다. 그림 좌표가 없는 몸은 세 방향에서 비춰 합칩니다.
// k 요철 세기, tone 얼룩 세기, size 무늬 크기(m), wear 닳은 곳이 드러나는 색(쇠와 칠)
export function textured(mat, name, { k = 1, tone = 1, size = 0, wear = 0 } = {}) {
  mat.userData.tex = { uTx: { value: new THREE.Vector4(TEX[name], size || 0.3, k, tone) }, uWear: { value: wear } };
  mat.customProgramCacheKey = () => 'textured'; return mat;
}
function texturedShader(s, mat) {
  Object.assign(s.uniforms, mat.userData.tex);
  s.vertexShader = 'varying vec3 vOp;varying vec3 vOn;varying vec3 vWq;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=position;vOn=normal;vWq=(modelMatrix*vec4(position,1.)).xyz;');
  s.fragmentShader = 'uniform vec2 uWet;varying vec3 vWq;uniform vec4 uTx;uniform float uWear;uniform mat3 normalMatrix;varying vec3 vOp;varying vec3 vOn;\n' + DETAIL + s.fragmentShader.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      vec3 tG=vec3(0.); vec2 tS=vec2(0.),tV;
      #ifdef USE_MAP
        vec2 tM=vMapUv*vec2(.75,1.05); { vec4 t=tx(tM,uTx.x,vec2(uTx.y)); tV=t.xw; tS=slope(t); }
      #else
        tV=tri3(vOp,normalize(vOn),uTx.x,vec2(uTx.y),tG);
      #endif
      diffuseColor.rgb*=mix(1.,2.*tV.x,uTx.w); float tW=smoothstep(.60,.78,tV.x)*uWear; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.60,.56),tW);
      // 물에 젖은 곳은 짙고 반들거립니다 (용사만)
      float wetK=uWet.y*smoothstep(.07,-.05,vWq.y-uWet.x+(tV.y-.5)*.08)*smoothstep(1.2,.7,distance(vWq.xz,uHero.xz)); diffuseColor.rgb*=1.-.45*wetK;`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(clamp(roughness*mix(1.45,.75,tV.y),.08,1.),.22,wetK*.8);')
    .replace('#include <normal_fragment_maps>', /* glsl */`
      #ifdef USE_MAP
        normal=bend(normal,-vViewPosition,tM,tS*uTx.z);
      #else
        normal=normalize(normal-normalMatrix*tG*uTx.z*(gl_FrontFacing?1.:-1.));
      #endif`);
}

// 마을 재질: 조각마다 붙은 번호(aMat), 조각 가운데에서 잰 좌표(aLoc, x가 긴 쪽), 반쪽 크기와 씨앗(aSize)으로
// 결의 방향, 닳은 모서리, 못 자국까지 그립니다.
// 0 단색, 1 나무, 2 회벽, 3 돌, 4 기와, 5 천, 6 쇠·유리, 7 불빛, 8 불 켠 창
export function crafted() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  mat.customProgramCacheKey = () => 'crafted';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute vec4 aLoc;attribute vec4 aSize;attribute vec4 aDamp;varying vec4 vDamp;varying vec3 vLoc;varying vec4 vSize;varying float vMat;varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vLoc=aLoc.xyz;vSize=aSize;vMat=aLoc.w;vDamp=aDamp;vWp=(modelMatrix*vec4(transformed,1.)).xyz;`);
    s.fragmentShader = 'varying vec4 vDamp;varying vec3 vLoc;varying vec4 vSize;varying float vMat;varying vec3 vWp;\n' + COMMON + DETAIL + s.fragmentShader.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      int id=int(vMat+.5); vec3 L=vLoc,Z=vSize.xyz; float seed=vSize.w,far=length(vViewPosition),rough=.9,metal=0.,k=1.; vec3 col=diffuseColor.rgb;
      // 지금 보이는 면이 조각의 어느 쪽인지 찾아 그 면 위의 좌표를 씁니다
      vec3 fa=abs(cross(dFdx(L),dFdy(L))); bool top=fa.z>=max(fa.x,fa.y),end=!top&&fa.x>fa.y; vec2 P=top?L.xy:end?L.yz:L.xz,H=top?Z.xy:end?Z.yz:Z.xz,E=H-abs(P),shift=vec2(seed*17.3,fract(seed*7.7)*9.1);
      float ly=id==15||id==17?TX_bark:id==16||id==18?TX_wood:id==19?TX_loam:id==1?TX_wood:id==2||id==10?TX_plaster:id==5?TX_cloth:id==6?TX_iron:id==9?TX_moss:id==12?TX_slab:id==14?TX_riven:TX_stone; vec2 sz=id==15||id==17?SZ_bark:id==16||id==18?SZ_wood:id==19?SZ_loam:id==9?SZ_moss:id==1?SZ_wood:id==2||id==10?SZ_plaster:id==5?SZ_cloth:id==6?SZ_iron:id==12?SZ_slab:id==14?SZ_riven:SZ_stone;
      // 석회벽(10)은 벽이 보는 쪽에 맞춰 좌표를 골라서 비스듬한 벽에서도 무늬가 늘어나지 않습니다
      vec2 M=(id==2||id==5||id==10?vec2(vWp.x+vWp.z,vWp.y):P)+shift; if(id==5)M=P+shift; if(id==10){ vec3 wn=cross(dFdx(vWp),dFdy(vWp)); M=vec2(abs(wn.z)>abs(wn.x)?vWp.x:vWp.z,vWp.y); } if(id==1&&end)M=M*vec2(1.,.6);
      vec4 t=tx(M,ly,sz),u=tx(M*.31+3.7,ly,sz); vec2 sl=slope(t)+slope(u)*.5; float T=2.*t.x,Q=2.*u.x;
      vec2 W=vec2(vWp.x*.8+vWp.z*.75,vWp.y); vec4 blot=texture2D(uNoise,W*.055+seed*.2),mid=texture2D(uNoise,W*.31);
      float wide=min(H.x,H.y),wr=min(id==3?.045:.020,wide*.36),eg=min(E.x,E.y)+(t.w-.5)*wr*1.7+(mid.b-.5)*wr,worn=(1.-smoothstep(0.,wr,eg))*step(.012,wide);
      // 모서리를 둥글게: 가장자리로 갈수록 바깥쪽을 봅니다
      vec2 round_=sign(P)*(1.-smoothstep(vec2(0.),vec2(wr*1.15),E))*step(.012,wide);
      if(id==1){
        float gray=dot(col,vec3(.35,.45,.2)),young=step(vDamp.w,-.5); col=mix(col,vec3(gray)*vec3(1.20,1.06,.90),(1.-young*.85)*(.30+.45*smoothstep(.35,.7,blot.g*.6+seed*.4))); // young: 새로 갈아 끼운 나무(-1로 적어 둡니다). 비바람에 바랜 빛
        col*=mix(.72,1.22,fract(seed*5.3)); col*=mix(1.,T,1.)*(.55+.45*Q); col*=mix(vec3(1.),vec3(.80,.86,.74),smoothstep(.55,.78,mid.g)*.5);
        col=mix(col,vec3(gray*1.5+.05)*vec3(1.16,1.0,.80),worn*.62*smoothstep(.12,.5,t.x)); k=1.35; rough=mix(.95,.70,t.w);
        if(end){ float r=length(L.yz*vec2(1.,1.15)+wide*vec2(.3,-.2)); col*=.62+.16*sin(r*420.+mid.b*9.); k=.5; }
        // 판자 끝의 못
        if(top&&Z.x>.24&&Z.y>.035&&Z.y<.32&&Z.z<.075){ float nd=length(vec2(abs(L.x)-Z.x+min(.08,Z.x*.16),abs(L.y)-Z.y*(Z.y<.06?0.:.52))),nf=fwidth(nd); col*=1.-.55*(1.-smoothstep(.010,.030,nd)); col=mix(col,vec3(.055,.050,.048)*(1.+t.x),1.-smoothstep(.0095-nf,.0095+nf,nd)); }
      }
      else if(id==2){ float st=smoothstep(.36,.70,blot.g*.6+mid.r*.4); col*=mix(vec3(.70,.65,.56),vec3(1.04),st)*T*(.5+.5*Q); k=1.2; rough=.96; }
      else if(id==3){
        if(wide>1.2&&!end){ // 넓은 돌벽: 줄마다 어긋나게 쌓은 돌과 줄눈
          float row=floor(P.y/.40); vec2 b=vec2(P.x/.86+fract(sin(row*12.99)*43.7)+(mid.g-.5)*.04,P.y/.40+(mid.r-.5)*.10); row=floor(b.y); vec2 bf=fract(b); float bid=fract(sin(floor(b.x)*7.13+row*91.7)*437.5);
          vec2 be=min(bf,1.-bf)*vec2(.86,.40); float jw=.030+(t.w-.5)*.03,jt=smoothstep(jw*.35,jw,min(be.x,be.y)); col*=mix(.50,.84+.32*bid,jt); sl-=sign(bf-.5)*(1.-smoothstep(vec2(jw*.5),vec2(jw*2.2),be))*.6; }
        col*=T*(.35+.65*Q); col=mix(col,col*vec3(.72,.82,.52),smoothstep(.50,.68,blot.g+(t.w-.5)*.3)*.6); col=mix(col,col*1.35+.015,worn*.65); k=1.; sl+=slope(u)*.5; rough=mix(.98,.80,t.w); }
      else if(id==12){ // 다듬은 돌: 밝고 얼룩이 옅은 면, 파인 자국, 닳아서 밝은 모서리, 빗물이 흐른 자국
        float run=texture2D(uNoise,vec2(W.x*.55,W.y*.06)).g; col*=mix(1.,T,.74)*(.75+.25*Q)*(.90+.20*blot.g); col=mix(col,col*vec3(.74,.72,.66),smoothstep(.50,.70,run)*.55); col=mix(col,col*vec3(.74,.82,.58),smoothstep(.56,.74,blot.g*.7+mid.g*.3+(t.w-.5)*.25)*.55);
        col=mix(col,col*1.22+.01,worn*.40); k=1.1; rough=.95; }
      else if(id==14){ // 쪼갠 바위 면: 밟고 다니는 돌의 윗면
        vec4 sb=tx(M,TX_slab,SZ_slab); col*=vec3(.88,.82,.73)*mix(1.,T,.85)*mix(1.,2.*sb.x,.55)*(.52+.86*t.w)*(.90+.20*blot.g); col=mix(col,col*vec3(.74,.82,.58),smoothstep(.56,.74,blot.g*.7+mid.g*.3)*.45); col=mix(col,col*1.18,worn*.4); sl=slope(t)*mix(.7,1.9,smoothstep(.0,.08,min(E.x,E.y)))+slope(sb)*.6; k=1.; rough=.95; }
      else if(id==4){ col*=mix(1.,T,.85)*(.6+.4*Q); col=mix(col,srgb(vec3(.42,.45,.28))*T,smoothstep(.54,.72,blot.b*.5+mid.r*.5+(t.w-.5)*.2)*.5); col=mix(col,col*1.4+.01,worn*.5); k=.75; rough=.88; }
      else if(id==5){ float close=smoothstep(22.,5.,far); col*=mix(1.,T,.35+.65*close)*(.72+.5*mid.r); k=1.; rough=1.; }
      else if(id==6){ if(col.b>col.r*1.5&&wide>.05){ rough=.16; k=0.; sl=vec2(0.); round_=vec2(0.); col*=.8+.4*mid.b; } // 유리
        else { float rust=smoothstep(.50,.66,mid.g*.6+(1.-t.x)*.5); col*=mix(1.,T,.9); col=mix(col,srgb(vec3(.40,.25,.16))*T,rust*.45); col=mix(col,col*2.+.03,worn*.6); metal=.72*(1.-rust*.7); rough=mix(.62,.34,t.x)+rust*.25; k=1.1; } }
      else if(id==7){ float fl=.86+.14*sin(uTime*9.+vWp.x*3.)*sin(uTime*5.3+vWp.z*2.); totalEmissiveRadiance+=srgb(vec3(1.,.72,.34))*3.4*fl; k=0.; } // 등불과 불꽃
      else if(id==10){ float st=smoothstep(.30,.72,texture2D(uNoise,W*.055).g*.6+mid.r*.4); col*=mix(vec3(.80,.765,.69),vec3(1.04),st)*mix(1.,T,.20)*(.88+.12*Q); k=.40; rough=.97; round_=vec2(0.); } // 석회를 바른 빈 벽: 금 대신 붓자국과 옅은 얼룩만
      else if(id==8||id==11){ rough=.18; k=0.; float lit=id==11?1.35:step(.62,fract(seed*37.7)); totalEmissiveRadiance+=srgb(vec3(1.,.70,.38))*(.06+.36*mid.r)*lit; } // 안에 불을 켠 창
      // 야영지 (camp.js). vSize에 값이 담겨 옵니다
      else if(id==15){ // 껍질: 깊은 골은 어둡게. vSize.y만큼 껍질이 벗겨져 매끈한 속살이 보입니다
        vec4 wd=tx(M*vec2(1.,1.3),TX_wood,SZ_wood); float off=smoothstep(.47,.56,vSize.y+(t.w-.5)*.75+(mid.g-.5)*1.1); vec3 wn=normalize(vNormal)*mat3(viewMatrix);
        col*=.24+1.7*t.x; col=mix(col,srgb(vec3(.44,.49,.25))*(.25+1.3*t.x),smoothstep(.54,.70,mid.g*.7+blot.r*.3+wn.y*.06)*.55); col=mix(col,srgb(vec3(.66,.53,.38))*(.35+1.15*wd.x),off); sl=mix(sl*1.1,slope(wd)*1.2,off); round_=vec2(0.); rough=mix(.95,.72,off); }
      else if(id==16){ // 짚: 올마다 색이 다르고 비를 맞아 군데군데 잿빛
        float ro=P.y*150.+(u.w-.5)*4.,si=floor(ro),sv=fract(sin(si*12.99+floor(P.x*2.2+fract(si*.37)*7.)*78.2)*43758.5),fw=smoothstep(.9,.3,fwidth(ro)); col*=mix(1.,.55+.85*sv,fw)*(.45+1.05*t.x); col*=mix(1.,.62,(1.-smoothstep(.0,.22,abs(fract(ro)-.5)*-1.+.5))*fw);
        col=mix(col,vec3(dot(col,vec3(.35,.45,.2)))*vec3(1.08,1.02,.92),.06+.30*smoothstep(.42,.68,mid.g)); col*=.85+.40*blot.g; round_=vec2(0.); k=1.2; rough=.97; }
      else if(id==17){ // 타는 나무: vSize.y 탄 정도, vSize.z 달아오른 정도. 숯의 금 사이가 붉게 빛납니다
        float bu=smoothstep(.22,.55,vSize.y+(mid.g-.5)*.5+(t.w-.5)*.2); col*=.24+1.7*t.x; col=mix(col,vec3(.014,.012,.011)*(.4+2.*t.x),bu); col=mix(col,vec3(.30,.285,.27)*(.5+t.x),smoothstep(.66,.86,t.w+(mid.b-.5)*.5)*bu*.65);
        float br=.65+.35*sin(uTime*2.3+mid.r*19.+seed*9.),gl=vSize.z*bu*(1.-smoothstep(.22,.50,t.w+(mid.b-.5)*.3)); totalEmissiveRadiance+=mix(srgb(vec3(1.,.22,.04)),srgb(vec3(1.,.55,.16)),gl)*gl*3.2*br; round_=vec2(0.); k=1.1; rough=.95; }
      else if(id==18){ // 톱으로 자른 면: 나이테, 마르며 벌어진 금, 둘레의 껍질
        float rr=length(P)+(mid.b-.5)*.012,e1=rr/vSize.x,an=atan(P.y,P.x),rg=sin(rr*760.+(blot.g-.5)*5.),ck=(1.-smoothstep(.0,.05+.05*e1,abs(sin(an*1.5+seed*20.+(t.w-.5)*.5))))*smoothstep(.12,.5,e1);
        col*=(.62+.22*rg*smoothstep(14.,4.,far)+.45*t.x)*mix(1.,.72,smoothstep(.2,.0,e1)); col=mix(col,vec3(dot(col,vec3(.35,.45,.2)))*vec3(1.1,1.,.88),.35); col*=1.-.70*ck; col=mix(col,srgb(vec3(.27,.21,.16))*(.5+t.x),smoothstep(.86,.93,e1)); col=mix(col,vec3(.013,.012,.011)*(.5+t.x),smoothstep(.25,.6,vSize.y)); sl=vec2(0.); round_=vec2(0.); k=0.; rough=.92; }
      else if(id==19){ // 재와 숯덩이. vSize.y 달아오른 정도
        float lump=smoothstep(.34,.52,t.w),rim=smoothstep(.42,.64,length(P)+(mid.g-.5)*.18); col*=.75+.45*t.x; col=mix(col,srgb(vec3(.30,.235,.17))*(.4+1.2*t.x),rim); col=mix(col,vec3(.018,.016,.015)*(.6+t.x),lump*smoothstep(.40,.62,mid.g+vSize.y*.3)*.92*(1.-rim)); float gl=vSize.y*lump*smoothstep(.42,.60,mid.r*.5+vSize.y*.35+(t.x-.5)*.3); totalEmissiveRadiance+=srgb(vec3(1.,.30,.06))*gl*2.6*(.7+.3*sin(uTime*1.9+mid.g*25.)); round_=vec2(0.); rough=1.; k=.9; }
      else if(id==9){ col*=.35+T*1.1; col=mix(col*vec3(.7,.9,.8),col*vec3(1.25,1.15,.7),t.w); k=1.6; } // 화분과 화단의 잎 뭉치
      else { col*=.8+.4*mid.b; k=0.; rough=.6; }
      // 강의 물기. vDamp: 물 위 높이, 땅 위 높이, 강의 영향(0~1), 물보라(0~1). village.js의 Kit이 적어 둡니다
      float soak=max(vDamp.w,0.); if(vDamp.z+soak>.02&&(id<=4||id==6||id==10||id==12||id==14)&&id>0){
        bool wood=id==1; float S=max(vDamp.z,soak),hw=vDamp.x,run=texture2D(uNoise,vec2(W.x*1.7,W.y*.10)).g;
        // 나무는 결을 타고 삐죽삐죽하게, 돌은 얼룩처럼 번지며 올라갑니다
        float lift=wood?(run-.5)*1.1+(t.w-.5)*.14:(blot.r-.5)*.5+(mid.r-.5)*.7+(t.w-.5)*.12;
        float wick=(1.-smoothstep(.05,wood?.75:.90,vDamp.y-lift))*vDamp.z;
        if(wood){ // 세운 널은 잘린 아래 끝으로 물을 빨아들입니다
          vec2 ga=vec2(dFdx(L.x),dFdy(L.x)),gb=vec2(dFdx(vWp.y),dFdy(vWp.y)); float up=dot(ga,gb)/max(dot(ga,ga),1e-14),foot=Z.x+L.x*sign(up); wick=max(wick,smoothstep(.75,.92,abs(up))*step(.3,Z.x)*(1.-smoothstep(.0,.50,foot-lift*.8))*.85*vDamp.z); }
        float tide=(1.-smoothstep(.30,wood?.62:.90,hw-lift*(wood?.5:.9)))*vDamp.z,wet=clamp(max(max(wick,tide),soak*(.75+1.6*(run-.5))),0.,1.);
        vec3 wn=normalize(vNormal)*mat3(viewMatrix); float shade=smoothstep(.30,-.45,dot(normalize(wn.xz+vec2(1e-4)),normalize(uSun.xz)));
        if(wood){
          col=mix(col,vec3(dot(col,vec3(.35,.45,.2)))*vec3(1.30,1.27,1.20),(1.-wet)*S*(1.-shade*.6)*.60); // 해를 받는 마른 나무는 은회색
          vec4 r=tx(M,TX_rot,SZ_rot); float rot=smoothstep(.40,.90,wet+(r.w-.5)*.4); col*=mix(1.,1.9*r.x,rot*.85); sl=mix(sl,slope(r)*1.1,rot); }
        else if(id==6){ col=mix(col,srgb(vec3(.42,.24,.14))*T,wet*.6*step(col.b,col.r*1.5)); }
        col*=mix(vec3(1.),wood?vec3(.46,.41,.36):vec3(.47,.46,.41),wet*(id==6?.3:1.));
        col*=1.-.35*smoothstep(.10,.28,hw-lift*.4)*(1.-smoothstep(.36,.58,hw-lift*.5))*vDamp.z; // 물이 오르내리는 검은 띠
        float slime=(1.-smoothstep(.06,.30,hw-lift*.4))*vDamp.z; col=mix(col,srgb(vec3(.25,.29,.16))*(.35+.65*T),slime*(.25+.50*smoothstep(.38,.62,mid.g)));
        float moss=id==6?0.:smoothstep(.61,.84,wet*.30+shade*.16+mid.g*.62+max(wn.y,0.)*.14+(.5-t.w)*.35)*smoothstep(.08,.45,wet+shade*.22)*max(vDamp.z,soak*.45); vec4 ms=tx(M,TX_moss,SZ_moss);
        if(!wood&&id!=6){ float salt=4.*wick*(1.-wick)*smoothstep(.50,.66,mid.b*.6+blot.b*.4)*(1.-moss); col=mix(col,srgb(vec3(.76,.74,.68))*(.6+.4*T),salt*.38); } // 물이 마르며 남긴 소금기
        col=mix(col,srgb(vec3(.36,.39,.21))*(.18+1.5*ms.x),moss*.80); sl=mix(sl,slope(ms)*1.1,moss*.8); rough=mix(rough,.48,wet*.7*(1.-moss)); }
      sl=sl*k-round_*.75*step(.01,k);
      diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
      .replace('#include <normal_fragment_maps>', 'normal=bend(normal,-vViewPosition,P,sl);');
  };
  return mat;
}

// 벽, 나무, 돌에 손으로 칠한 듯한 얼룩과 구름 그림자를 얹습니다.
export function painterly(mat, amount = 0.4, seeThrough = false) {
  mat.customProgramCacheKey = () => 'paint' + amount + seeThrough;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wpos=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      wpos=instanceMatrix*wpos;
      #endif
      vWp=(modelMatrix*wpos).xyz;`);
    s.fragmentShader = 'varying vec3 vWp;\n' + COMMON + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      ${seeThrough ? SEE_THROUGH : ''}
      float pn=texture2D(uNoise,vWp.xz*.21+vWp.y*vec2(.17,.23)).g*.5+texture2D(uNoise,vec2(vWp.x+vWp.z,vWp.y*.35)*.6).b*.5;
      diffuseColor.rgb*=1.+(pn-.5)*${(amount * 2).toFixed(3)};`);
  };
  return mat;
}
