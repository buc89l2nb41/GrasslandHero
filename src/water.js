// 물 재질: 물 밑 장면을 따로 떠 두었다가 물결만큼 휘어 보이게 합니다(굴절).
// 물속으로 빛이 지나간 길이에 따라 투명 → 에메랄드 → 청록으로 물듭니다.
import * as THREE from 'three';
import { U, COMMON, HAZE } from './shared.js';
import { DETAIL } from './textures.js';

const RINGS = 14;
// 물결 고리: 용사가 걷거나 뛰어들 때 퍼집니다. (x, z, 나이 초, 세기)
// 지나온 앞머리 자리(물살의 길): 0번은 지금 앞머리, 그 뒤로 0.25m마다 남긴 자리. (x, z, 앞머리부터 길을 따라 잰 거리, 남길 때의 세기)
const TRAIL = 32, STEP = 0.25, LONG = 7.5;
export const rings = { uRip: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, 0, 0)) }, at: 0, uWake: { value: new THREE.Vector4(0, 0, 0, 1) }, uWakeK: { value: 0 }, uTrail: { value: Array.from({ length: TRAIL }, () => new THREE.Vector4()) }, uTrailN: { value: 0 } };
const trail = [];
// 헤엄칠 때 앞에서 갈라져 뒤로 벌어지는 물살. (x, z)는 물을 가르는 앞머리, (dx, dz)는 나아가는 쪽, k 세기.
// 앞머리 앞쪽은 나아가는 쪽을 빠르게 따르고, 뒤로 벌어지는 두 갈래는 지나온 길을 따라 휩니다. 이미 생긴 물살은 그 자리에 남아 1초 남짓에 걸쳐 잦아듭니다
export function setWake(x, z, dx, dz, k, dt) {
  const w = rings.uWake.value, e = 1 - Math.exp(-12 * dt); let a = Math.atan2(w.z, w.w), b = Math.atan2(dx, dz) - a; b = Math.atan2(Math.sin(b), Math.cos(b)); a += b * (rings.uWakeK.value < 0.02 ? 1 : e); w.set(x, z, Math.sin(a), Math.cos(a));
  const K = rings.uWakeK; K.value += (k - K.value) * (1 - Math.exp(-(k > K.value ? 3 : 1.6) * dt));
  // 순간이동했으면 길을 새로 시작합니다
  if (trail.length && Math.hypot(x - trail[0].x, z - trail[0].z) > 3) trail.length = 0;
  for (const t of trail) t.w *= Math.exp(-1.1 * dt);
  if (!trail.length || Math.hypot(x - trail[0].x, z - trail[0].z) > STEP) trail.unshift({ x, z, w: K.value });
  const P = rings.uTrail.value; P[0].set(x, z, 0, K.value); let s = 0, px = x, pz = z, n = 1, top = K.value;
  for (const t of trail) { if (n >= TRAIL || s > LONG) break; s += Math.hypot(t.x - px, t.z - pz); px = t.x; pz = t.z; P[n++].set(t.x, t.z, s, t.w); top = Math.max(top, t.w); }
  trail.length = Math.min(trail.length, n - 1); rings.uTrailN.value = top > 0.01 ? n : 0;
}
const born = new Float32Array(RINGS);
export function addRing(x, z, power) { const i = rings.at = (rings.at + 1) % RINGS; rings.uRip.value[i].set(x, z, 0, power); born[i] = power; }
export function updateRings(dt) { rings.uRip.value.forEach((r, i) => { if (r.w <= 0) return; r.z += dt; const k = 1 - r.z / 2.6; r.w = k > 0 ? born[i] * k * k : 0; }); }

export function waterMaterial(mirror, texM) {
  return new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
    uniforms: { ...U, uRip: rings.uRip, uWake: rings.uWake, uWakeK: rings.uWakeK, uTrail: rings.uTrail, uTrailN: rings.uTrailN, mirror: { value: mirror }, texM: { value: texM }, seen: { value: 1 }, under: { value: null }, underZ: { value: null }, res: { value: new THREE.Vector2(1, 1) }, proj: { value: new THREE.Vector4() } },
    vertexShader: /* glsl */`
    attribute float aDepth; attribute vec4 aRiv; uniform mat4 texM;
    varying float vD; varying vec4 vR; varying vec3 w; varying vec4 m;
    void main(){vD=aDepth;vR=aRiv;w=position;m=texM*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: COMMON + HAZE + DETAIL + /* glsl */`
    uniform vec3 uFire,uFireCol; uniform sampler2D mirror,under,underZ; uniform float seen; uniform vec2 res; uniform vec4 proj; uniform vec4 uRip[${RINGS}]; uniform vec4 uWake; uniform float uWakeK; uniform vec4 uTrail[${TRAIL}]; uniform int uTrailN; uniform mat4 projectionMatrix;
    varying float vD; varying vec4 vR; varying vec3 w; varying vec4 m;
    vec2 rip(vec2 p){ return slope(tx(p,TX_ripple,SZ_ripple)); }
    float lin(vec2 q){ return proj.w/(texture2D(underZ,q).r*2.-1.+proj.z); }
    void main(){
      float run=vR.z,fast=vR.w,speed=1.+fast*1.5; vec2 q=vR.xy,p=w.xz;
      vec3 toCam=cameraPosition-w; float dist=length(toCam); vec3 v=toCam/dist;
      // 크기가 다른 잔물결 세 겹. 강에서는 물길을 따라 흐르고 호수에서는 서로 엇갈립니다
      vec2 l1=rip(p*.62+vec2(uTime*.17,uTime*.07)),l2=rip(vec2(p.y,-p.x)*1.25+vec2(uTime*.26,-uTime*.05)),l3=rip(p*.16-vec2(uTime*.06,uTime*.03)); l2=vec2(-l2.y,l2.x);
      vec2 r1=rip(q*.55-vec2(uTime*.38*speed,0.)),r2=rip(q*1.2-vec2(uTime*.70*speed,uTime*.04));
      vec2 s=mix(l1*.44+l2*.34+l3*.42,(r1*.85+r2*.60)*(1.+fast*.6)+l3*.12,run)*.135;
      s*=mix(.62,1.15,smoothstep(.3,.7,texture2D(uNoise,p*.017+uTime*.004).r)); // 바람이 스치는 곳과 잔잔한 곳
      s*=smoothstep(-.02,.35,vD)*.75+.25;
      vec2 ring=vec2(0.); for(int i=0;i<${RINGS};i++){ vec4 k=uRip[i]; if(k.w<=0.)continue; vec2 d=p-k.xy; float l=length(d),e=l-.12-k.z*1.25; ring+=d/max(l,.06)*k.w*exp(-e*e*11.)*cos(e*17.); }
      // 갈라진 물 마루와 부서진 물거품. 앞머리 뒤쪽은 지나온 길에서 가장 가까운 곳을 찾아, 길을 따라 잰 거리(b)와 길에서 옆으로 떨어진 거리(l)로 그립니다
      float cut=0.; if(uTrailN>1&&distance(p,uWake.xy)<10.){ vec2 d=p-uWake.xy,f=uWake.zw,o=vec2(f.y,-f.x); float b=-dot(d,f),l=dot(d,o),W=uWakeK;
        if(b>0.){ float bd=1e9; for(int i=0;i<${TRAIL - 1};i++){ if(i+1>=uTrailN)break; vec4 a=uTrail[i],c=uTrail[i+1]; vec2 sg=c.xy-a.xy; float sl=length(sg); if(sl<1e-3)continue; vec2 dr=sg/sl; float u=dot(p-a.xy,dr),t=clamp(u,0.,sl),dd=distance(p,a.xy+dr*t);
          // 길 끝 너머는 마지막 방향으로 1.5m까지만 곧게 이어 봅니다
          if(i+2>=uTrailN&&u>sl&&u<sl+1.5){ t=u; dd=abs(dot(p-a.xy,vec2(dr.y,-dr.x))); }
          // 선분 양 끝 바깥에 붙은 점은 옆 거리 대신 끝점까지의 실제 거리로 잽니다(옆 거리만 재면 몸을 돌릴 때 옛 방향으로 곧은 줄이 뻗었습니다)
          if(dd<bd){ bd=dd; b=a.z+t; f=-dr; o=vec2(f.y,-f.x); l=dot(p-a.xy,o); l=mix(l,(l<0.?-1.:1.)*dd,step(.001,abs(u-t))); W=mix(a.w,c.w,clamp(t/sl,0.,1.)); } } }
        if(b>-.5&&b<7.){
        float bb=max(b,0.),wob=(texture2D(uNoise,p*.35+uTime*.05).r-.5)*.16*min(bb,1.5),e=length(vec2(l,min(b,0.)*1.2))-(.13+bb*.36)+wob,wd=.075+bb*.045; vec2 g=normalize(o*(l<0.?-1.:1.)+f*.36);
        float live=W*exp(-bb*.55)*smoothstep(-.4,-.05,b); ring+=g*(e/wd)*exp(-e*e/(wd*wd))*live*1.15; ring+=g*sin((e+.02)*26.)*exp(-e*e*9.)*step(e,0.)*live*.20;
        cut=live*1.5*exp(-bb*.55)*exp(-e*e/(wd*wd)*1.6)*smoothstep(.36,.60,texture2D(uNoise,p*1.7-f*uTime*.12).b*.6+texture2D(uNoise,p*4.3).r*.4); } }
      s+=ring;
      vec3 n=normalize(vec3(-s.x,1.,-s.y));
      // 물 밑 장면을 물결만큼 휘어서 읽습니다. 물 앞에 있는 것은 휘지 않습니다
      vec2 uv=gl_FragCoord.xy/res; float zw=1./gl_FragCoord.w,z0=lin(uv),th=max(z0-zw,0.);
      vec2 off=(viewMatrix*vec4(s.x,0.,s.y,0.)).xy*vec2(projectionMatrix[0][0],projectionMatrix[1][1])*.5/zw*min(th,1.6)*.85; off=clamp(off,-.05,.05)*(1.-uWakeK*1.25*smoothstep(1.9,.7,distance(p,uHero.xz))); // 헤엄치는 몸 바로 둘레는 덜 휘어서 젓는 팔이 알아보입니다
      float z1=lin(uv+off); if(z1<zw+.02){ off=vec2(0.); z1=z0; }
      vec3 bottom=texture2D(under,uv+off).rgb; float thick=max(z1-zw,0.)*dist/zw; thick=min(thick,max(vD,.0)*9.+.6);
      float sunny=1.-.34*cloudShade(p);
      vec3 pass=exp(-thick*vec3(.60,.105,.135)); float cloud=1.-exp(-thick*.21);
      vec3 tint=mix(srgb(vec3(.12,.60,.50)),srgb(vec3(.02,.50,.60)),smoothstep(.3,2.0,vD))*sunny;
      vec3 col=bottom*pass*(1.-cloud*.75)+haze(tint,dist)*cloud;
      // 하늘과 둘레 풍경
      float fres=.02+.98*pow(clamp(1.-max(dot(n,v),0.),0.,1.),5.);
      vec3 sky=mix(vec3(.46,.72,.86),vec3(.12,.40,.72),clamp(reflect(-v,n).y*1.5,0.,1.));
      vec3 refl=mix(sky,texture2D(mirror,m.xy/m.w+vec2(-s.x,-s.y)*vec2(.16,.30)).rgb,seen*.85);
      col=mix(col,haze(refl,dist),min(fres,.68)*smoothstep(.0,.12,vD+.04));
      // 물결 마루에서 조각나 반짝이는 햇빛
      vec2 fine=s*1.5+(rip(p*2.7+vec2(uTime*.31,-uTime*.22))+rip(vec2(-p.y,p.x)*4.3+uTime*.27))*.085*smoothstep(45.,6.,dist); // 가까이서는 더 잘게
      vec3 h=reflect(-v,normalize(vec3(-fine.x,1.,-fine.y))); float g=clamp(dot(h,uSun),0.,1.); col+=vec3(1.,.95,.82)*(pow(g,1400.)*12.+pow(g,60.)*.16)*sunny; col+=vec3(.75,.95,1.)*smoothstep(.14,.40,length(ring))*.13;
      { vec3 fl=uFire-w; float fd=length(fl); fl/=fd; vec3 fc=uFireCol/(1.+.06*max(uFireCol.r,uFireCol.b)); fc.g+=fc.r*.12; vec3 fh=reflect(-v,normalize(vec3(-fine.x*1.7,1.,-fine.y*1.7))); float fg=max(dot(fh,fl),0.); col+=fc*(pow(fg,90.)*.22+pow(fg,12.)*.012+.004)/(1.+fd*fd*.10); } // 불빛이 물결에 길게 비칩니다
      // 물가에 닿는 얇은 물빛과 여울의 흰 물
      float rp=texture2D(uNoise,q*vec2(.22,.6)-vec2(uTime*.13*speed,0.)).g;
      float foam=smoothstep(mix(.05,.22,run),0.,vD+(rp-.5)*mix(.08,.30,run)+.03*sin(uTime*1.4+q.x*.6))*smoothstep(.42,.62,texture2D(uNoise,mix(p,q,run)*.9-vec2(uTime*.07,0.)).b+.06)*mix(.10,.42,run);
      float white=fast*smoothstep(.42,.62,texture2D(uNoise,q*vec2(.16,.5)-vec2(uTime*.34,0.)).b*.6+rp*.4);
      col=mix(col,vec3(.90,.97,1.)*sunny,clamp(foam+white*.8+cut*.75,0.,1.));
      gl_FragColor=vec4(col,smoothstep(-.10,-.02,vD));
    }`,
  });
}

// 장면을 그리는 중간, 물을 그리기 바로 전에 지금까지 그린 색과 깊이를 떠 둡니다. (장면을 두 번 그리지 않아도 됩니다)
export function grabUnder(water, renderer, main) {
  const copy = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType), minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), u = water.material.uniforms, gl = renderer.getContext(), P = renderer.properties;
  u.under.value = copy.texture; u.underZ.value = U.uUnderZ.value = copy.depthTexture;
  water.onBeforeRender = (_r, _s, camera) => {
    if (renderer.getRenderTarget() !== main) return; const from = P.get(main).__webglMultisampledFramebuffer ?? P.get(main).__webglFramebuffer, to = P.get(copy).__webglFramebuffer, st = renderer.state, e = camera.projectionMatrix.elements;
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, from); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to); gl.blitFramebuffer(0, 0, main.width, main.height, 0, 0, main.width, main.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, null); st.bindFramebuffer(gl.FRAMEBUFFER, from); u.res.value.set(main.width, main.height); u.proj.value.set(e[0], e[5], e[10], e[14]); U.uRes.value.copy(u.res.value); U.uProj.value.copy(u.proj.value); U.uSoft.value = 1;
  };
  return (w, h) => { copy.setSize(w, h); renderer.initRenderTarget(copy); };
}
