// 염색집 물감 통의 물: 강물처럼 잔물결이 일고 하늘을 비추며 햇빛에 반짝입니다. 색만 물감 색입니다
// 보통 재질을 고쳐 써서 처마 그림자와 햇빛을 다른 물체와 똑같이 받습니다
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DETAIL } from './textures.js';

const R = 0.41, { abs, sin, cos } = Math;
export function makeVats(vats) {
  const col = new THREE.Color(), parts = vats.map(({ p, c }, i) => {
    const g = new THREE.CircleGeometry(R, 28).rotateX(-Math.PI / 2).translate(p.x, p.y, p.z), n = g.attributes.position.count; col.setHex(c);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [col.r, col.g, col.b]).flat(), 3));
    g.setAttribute('aMid', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [p.x, p.z, i * 1.7]).flat(), 3)); return g;
  });
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0 });
  const st = { uTip: { value: new THREE.Vector2(0, -999) }, uVat: { value: new THREE.Vector2(0, -999) }, uStr: { value: 0 }, uSpin: { value: 0 }, uShear: { value: 0 } };
  mat.onBeforeCompile = function (s) {
    THREE.Material.prototype.onBeforeCompile.call(this, s); Object.assign(s.uniforms, st);
    s.fragmentShader = 'uniform vec2 uTip,uVat; uniform float uStr,uSpin,uShear;\n' + s.fragmentShader;
    s.vertexShader = 'attribute vec3 aMid; varying vec3 vMid; varying vec3 vWv;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMid=aMid; vWv=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vMid; varying vec3 vWv;\n' + DETAIL + s.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      // 통 가운데는 짙고 가장자리는 얕아 밝습니다. 물감의 결은 막대기로 저은 통에서만, 저은 만큼 돕니다
      vec2 dc=vWv.xz-vMid.xy; float dl=length(dc)/${R.toFixed(2)},mine=step(distance(vMid.xy,uVat),.05),da=vMid.z+mine*(uSpin+uShear*(1.-dl)); vec2 dq=mat2(cos(da),-sin(da),sin(da),cos(da))*dc;
      float streak=texture2D(uNoise,dq*.9+vMid.z).r*.6+texture2D(uNoise,dq*2.3-vMid.z).g*.4;
      diffuseColor.rgb*=mix(.5,1.05,smoothstep(.55,1.,dl))*(.8+.4*streak);`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
      { float stir=mine*uStr,drift=.12+.5*stir; // 젓지 않는 통은 바람에 이는 잔잔한 떨림만
        vec2 l1=slope(tx(dq*4.2+vec2(uTime*.23,uTime*.11)*drift,TX_ripple,SZ_ripple)),l2=slope(tx(vec2(dq.y,-dq.x)*6.8+vec2(uTime*.31,-uTime*.12)*drift,TX_ripple,SZ_ripple)); l2=vec2(-l2.y,l2.x);
        vec2 sl=(l1*.5+l2*.4)*(.05+.11*stir); vec2 ds=vWv.xz-uTip; float l=length(ds); sl+=ds/max(l,.01)*cos(l*85.-uTime*11.)*.08*exp(-l*6.)*stir; // 막대기 둘레로 퍼지는 물결
        normal=normalize((viewMatrix*vec4(-sl.x,1.,-sl.y,0.)).xyz); }`)
      .replace('#include <opaque_fragment>', /* glsl */`{ vec3 vv=normalize(cameraPosition-vWv),nw=normalize((vec4(normal,0.)*viewMatrix).xyz); float fres=.05+.95*pow(clamp(1.-max(dot(nw,vv),0.),0.,1.),5.),lit=1.;
        #if NUM_DIR_LIGHTS > 0
          lit=clamp(length(sunDirect)/max(length(directionalLights[0].color),1e-3),0.,1.); // 처마 그늘에서는 하늘빛과 반짝임이 줄어듭니다
        #endif
        vec3 sky=mix(vec3(.46,.72,.86),vec3(.12,.40,.72),clamp(reflect(-vv,nw).y*1.5,0.,1.))*(.4+.6*lit);
        outgoingLight=mix(outgoingLight,sky,min(fres,.4));
        float shine=clamp(dot(reflect(-vv,nw),uSun),0.,1.); outgoingLight+=vec3(1.,.95,.82)*(pow(shine,900.)*8.+pow(shine,50.)*.12)*lit; } // 강물과 같은 햇빛 반짝임
      #include <opaque_fragment>`);
  };
  const mesh = new THREE.Mesh(mergeGeometries(parts), mat); mesh.receiveShadow = true; mesh.name = 'dye';
  // 막대기(a: 한 점, d: 방향, 세상 좌표)가 물감 면을 지나는 자리를 따라 물감이 돕니다. 막대기가 멈추면 몇 초에 걸쳐 잦아듭니다
  let last = null, w = 0; mesh.userData.st = st;
  mesh.userData.stir = (dt, a, d) => {
    let hit = null, turn = 0, speed = 0; if (dt <= 0) return;
    if (a && abs(d.y) > 0.2) for (const v of vats) { const s = (v.p.y - a.y) / d.y, x = a.x + d.x * s, z = a.z + d.z * s; if (Math.hypot(x - v.p.x, z - v.p.z) < R) { hit = { v, x, z, ang: 0, moving: false }; break; } }
    // 도는 빠르기는 막대기가 움직이는 방향이 바뀌는 빠르기로 잽니다 (막대기가 그리는 원이 통 가운데를 벗어나 있어도 맞습니다)
    if (hit) { st.uVat.value.set(hit.v.p.x, hit.v.p.z); st.uTip.value.set(hit.x, hit.z); if (last?.v === hit.v) { hit.ang = Math.atan2(hit.z - last.z, hit.x - last.x); speed = Math.hypot(hit.x - last.x, hit.z - last.z) / dt; if (speed > 0.05 && last.moving) turn = Math.atan2(sin(hit.ang - last.ang), cos(hit.ang - last.ang)) / dt; hit.moving = speed > 0.05; } }
    last = hit; w += (turn * 0.45 - w) * (1 - Math.exp(-(speed > 0.05 ? 1.2 : 0.45) * dt));
    st.uSpin.value += w * dt; st.uShear.value = w * 0.5; st.uStr.value += (Math.min(1, speed / 0.8) - st.uStr.value) * (1 - Math.exp(-5 * dt));
  };
  return mesh;
}
