// 후처리: 빛 번짐, 햇살 줄기, 색 다듬기
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { SUN, U, LITE } from './shared.js';
import { grabUnder } from './water.js';

const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function makePost(renderer, scene, camera, sunLight, water) {
  // 장면을 깊이와 함께 그리고, 깊이로 구석의 그늘(AO)을 절반 크기로 계산해 곱합니다.
  const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: LITE ? 2 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const half = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), sizeUnder = grabUnder(water, renderer, main);
  const aoMat = new THREE.ShaderMaterial({
    uniforms: { dep: { value: main.depthTexture }, proj: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() }, sunMap: { value: null }, sunMat: { value: new THREE.Matrix4() }, cam: { value: new THREE.Matrix4() }, shafts: { value: 1 } }, vertexShader: vs, depthTest: false, depthWrite: false,
    fragmentShader: `#include <packing>
      varying vec2 v;uniform sampler2D dep,sunMap;uniform vec4 proj;uniform vec2 px;uniform mat4 sunMat,cam;uniform float shafts;
      // 공기 속의 햇빛: 눈에서 물체까지 걸어가며 햇빛이 닿는 곳이 얼마나 되는지 잽니다. 나무와 지붕에 가리면 빛줄기가 생깁니다
      float air(float z,float n){float end=min(z,32.),s=0.;vec3 r=vec3((v*2.-1.)/proj.xy,-1.);for(int i=0;i<14;i++){vec4 w=sunMat*(cam*vec4(r*end*(float(i)+n)/14.,1.));vec3 q=w.xyz/w.w;s+=(q.x<0.||q.x>1.||q.y<0.||q.y>1.||q.z>1.)?1.:step(q.z-.0006,unpackRGBAToDepth(textureLod(sunMap,q.xy,0.)));}return s/14.*end/32.;}
      float lin(vec2 q){float z=textureLod(dep,q,0.).r*2.-1.;return proj.w/(z+proj.z);}
      vec3 at(vec2 q){float z=lin(q);return vec3((q*2.-1.)/proj.xy*z,z);}
      void main(){vec3 p=at(v);float lit=shafts>.5?air(p.z,fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))):0.;if(p.z>90.){gl_FragColor=vec4(1.,lit,1.,1.);return;}
        vec3 r=at(v+vec2(px.x,0.)),l=at(v-vec2(px.x,0.)),u=at(v+vec2(0.,px.y)),d=at(v-vec2(0.,px.y));
        vec3 dx=abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l,dy=abs(u.z-p.z)<abs(d.z-p.z)?u-p:p-d;vec3 n=normalize(cross(dy,dx));
        float rnd=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283,occ=0.;float R=.55+p.z*.035;vec2 rad=min(vec2(R)*proj.xy*.5/p.z,vec2(.16));
        for(int i=0;i<14;i++){float k=(float(i)+.5)/14.,a=rnd+float(i)*2.4;vec2 q=v+vec2(cos(a),sin(a))*rad*sqrt(k);vec3 w=at(q)-p;float m=length(w);occ+=max(0.,dot(w,n)/(m+.001)-.12)*smoothstep(R*2.2,R*.5,m);}
        float ao=clamp(1.-occ/14.*2.1,0.,1.);gl_FragColor=vec4(mix(ao,1.,smoothstep(45.,90.,p.z)),lit,1.,1.);}`,
  }), quad = new FullScreenQuad(aoMat);
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
  const mix = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { pic: { value: main.texture }, ao: { value: half.texture }, dep: { value: main.depthTexture }, px: { value: aoMat.uniforms.px.value }, proj: { value: aoMat.uniforms.proj.value }, power: { value: 1 }, mist: { value: 1 }, beam: { value: 1 }, cam: { value: new THREE.Matrix4() }, uNoise: U.uNoise, uTime: U.uTime, sun: { value: SUN }, fire: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 1)) }, hot: { value: [0, 0, 0, 0] } }, vertexShader: vs,
    fragmentShader: `uniform vec4 fire[4];uniform float hot[4];varying vec2 v;uniform sampler2D pic,ao,dep,uNoise;uniform vec2 px;uniform vec4 proj;uniform float power,mist,beam,uTime;uniform mat4 cam;uniform vec3 sun;
      // 낮은 곳에 고이는 물안개. 해 쪽은 따뜻하게 빛납니다
      vec3 fogged(vec3 c,float z){
        vec3 r=vec3((v*2.-1.)/proj.xy,-1.); float len=length(r); vec3 d=normalize((cam*vec4(r,0.)).xyz),o=cam[3].xyz; bool sky=texture2D(dep,v).r>=.99999;
        float dist=sky?900.:min(z*len,900.),H=7.5,k=d.y/H,near=max(dist-15.,0.);
        float amt=.0080*exp(-clamp((o.y+d.y*9.+1.)/H,-1.2,9.))*(abs(k)<1e-4?near:(1.-exp(-clamp(near*k,-5.,40.)))/k);
        vec2 w=(o+d*min(dist,70.)).xz; float n=texture2D(uNoise,w*.0065+vec2(uTime*.0016,uTime*.0007)).r*.65+texture2D(uNoise,w*.021-vec2(uTime*.002,0.)).g*.35;
        float f=(1.-exp(-amt*(.45+1.25*smoothstep(.3,.7,n))))*mist*(sky?.62:.80);
        float s=pow(clamp(dot(d,sun)*.5+.5,0.,1.),5.);
        return mix(c,mix(vec3(.60,.69,.71),vec3(1.10,.93,.70),s*.85),f);
      }
      float lin(vec2 q){return proj.w/(texture2D(dep,q).r*2.-1.+proj.z);}
      // 불 둘레: 데워진 공기가 뒤 풍경을 일렁이게 하고(heat), 불빛이 공기에 번집니다(warm). 불보다 앞에 있는 것은 건드리지 않습니다
      // 불 바로 뒤에 선 사람은 덜 일렁이고(1m 안 30%, 10m 넘게 떨어진 먼 풍경은 그대로) 전체 세기도 조금 줄였습니다
      vec2 heat(float far,vec3 o,vec3 d){ vec2 off=vec2(0.); for(int i=0;i<4;i++){ if(hot[i]<.01)continue; vec3 to=fire[i].xyz-o; float b=dot(to,d),r=fire[i].w; if(b<.3||far<b-.2)continue; vec3 q=d*b-to; q.y-=r*.75; float m=smoothstep(1.,.15,length(q*vec3(1.,.5,1.))/r)*mix(.3,1.,smoothstep(1.,10.,far-b)); if(m<=0.)continue;
        vec2 k=vec2(dot(q,cam[0].xyz),q.y); float n1=texture2D(uNoise,k*vec2(.15,.085)-vec2(0.,uTime*.17)).g-.5,n2=texture2D(uNoise,k*vec2(.11,.07)+vec2(.4,-uTime*.13)).g-.5; off+=vec2(n1,n2*.6)*m*min(hot[i],1.6)*.16*proj.xy*.5/max(b,6.); } return off; }
      vec3 warm(float far,vec3 o,vec3 d){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ if(hot[i]<.01)continue; vec3 to=fire[i].xyz-o; float b=dot(to,d),h=sqrt(max(dot(to,to)-b*b,0.)+.12); s+=vec3(1.,.44,.09)*hot[i]*(atan((far-b)/h)+atan(b/h))/h*.0085*exp(-h*.35); } return s; }
      void main(){float z=lin(v),w=0.; vec3 fr=vec3((v*2.-1.)/proj.xy,-1.),fd=normalize((cam*vec4(fr,0.)).xyz); float far=min(z*length(fr),300.); vec2 ho=heat(far,cam[3].xyz,fd); if(lin(v+ho)<z*.6)ho=vec2(0.); vec4 c=texture2D(pic,v+ho);vec2 s=vec2(1.,0.);w=1.;if(power>0.||beam>0.){s=vec2(0.);w=0.;for(int i=-1;i<=2;i++)for(int j=-1;j<=2;j++){vec2 q=v+(vec2(i,j)-.5)*px;float g=1./(.02+abs(lin(q)-z)/z*12.);s+=texture2D(ao,q).rg*g;w+=g;}}
        float a=mix(1.,s.x/w,power); vec3 col=fogged(c.rgb*mix(vec3(.14,.19,.30),vec3(1.),a),z);
        float mu=dot(normalize((cam*vec4((v*2.-1.)/proj.xy,-1.,0.)).xyz),sun); col+=vec3(1.,.87,.66)*s.y/w*beam*(.035+.06*pow(mu*.5+.5,3.)+.40*pow(max(mu,0.),7.));
        col+=warm(far,cam[3].xyz,fd); gl_FragColor=vec4(col,1.);}`,
  }));
  c.addPass(mix);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.65, 0.92);
  const rays = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, sun: { value: new THREE.Vector3() } }, vertexShader: vs,
    fragmentShader: `varying vec2 v;uniform sampler2D tDiffuse;uniform vec3 sun;vec3 safe(vec3 c){float s=c.r+c.g+c.b;return s>=0.&&s<3000.?c:vec3(0.);}void main(){vec3 c=safe(texture2D(tDiffuse,v).rgb);
      if(sun.z>0.){vec2 d=(sun.xy-v)/26.*.85;float n=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));vec2 p=v+d*n;vec3 s=vec3(0.);float w=1.;for(int i=0;i<26;i++){if(p.x>=0.&&p.x<=1.&&p.y>=0.&&p.y<=1.){vec3 q=safe(texture2D(tDiffuse,p).rgb);s+=min(q,vec3(2.2))*smoothstep(.62,1.15,dot(q,vec3(.25,.6,.15)))*w;}w*=.955;p+=d;}
      float f=sun.z*(1.-smoothstep(.2,1.3,distance(v,sun.xy)));c+=s/26.*vec3(1.,.86,.6)*.15*f;}
      gl_FragColor=vec4(c,1.);}`,
  })); c.addPass(rays); c.addPass(bloom); // 햇살 단계에서 잘못된 값을 먼저 걸러 번짐으로 퍼지지 않게 합니다
  c.addPass(new OutputPass());
  // 화면보다 작게 그려 늘려 보일 때(화질을 낮췄을 때)만 가장자리 계단을 다듬습니다
  const fxaa = new ShaderPass(FXAAShader); fxaa.enabled = false; c.addPass(fxaa);
  // sharp: 선명하게 하는 세기. 작게 그려 늘릴수록 계단이 도드라지므로 줄입니다
  const grade = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, hurt: { value: 0 }, punch: { value: 0 }, sharp: { value: 1 }, px: { value: new THREE.Vector2() } }, vertexShader: vs,
    fragmentShader: `varying vec2 v;uniform sampler2D tDiffuse;uniform float hurt,punch,sharp;uniform vec2 px;void main(){vec3 c=texture2D(tDiffuse,v).rgb;
      vec3 b=(texture2D(tDiffuse,v+vec2(px.x,0.)).rgb+texture2D(tDiffuse,v-vec2(px.x,0.)).rgb+texture2D(tDiffuse,v+vec2(0.,px.y)).rgb+texture2D(tDiffuse,v-vec2(0.,px.y)).rgb)*.25;
      c+=clamp((c-b)*.35*sharp,-.06,.06);
      // 큰 타격: 가장자리가 가운데로 빨려드는 흐림
      if(punch>.01){vec2 d=(v-.5)*punch*.075*smoothstep(.10,.55,length(v-.5));vec3 s=c;for(int i=1;i<8;i++)s+=texture2D(tDiffuse,v-d*float(i)/7.).rgb;c=s/8.;}
      float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,.90);c=mix(c,c*c*(3.-2.*c),.12);
      c+=mix(vec3(.004,.008,.012),vec3(.020,.010,-.016),smoothstep(.12,.8,l));
      vec2 q=v-.5;float g=dot(q,q);c*=1.-g*.42;c=mix(c,vec3(.7,.06,.04),hurt*smoothstep(.08,.5,g));
      c+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/255.;gl_FragColor=vec4(c,1.);}`,
  })); c.addPass(grade);
  const p = new THREE.Vector3(), f = new THREE.Vector3(); let scale = 1, raysOn = true;
  return {
    ao: mix.uniforms.power, mist: mix.uniforms.mist, beam: mix.uniforms.beam,
    size(w, h, r) { c.setPixelRatio(r); c.setSize(w, h); const W = Math.round(w * r), H = Math.round(h * r); main.setSize(W, H); sizeUnder(W, H); half.setSize(W >> 1, H >> 1); aoMat.uniforms.px.value.set(2 / W, 2 / H); grade.uniforms.px.value.set(1 / W, 1 / H);
      const s = scale = r / (devicePixelRatio || 1); fxaa.enabled = s < 0.99 || main.samples === 0; fxaa.uniforms.resolution.value.set(1 / W, 1 / H); grade.uniforms.sharp.value = Math.min(1, Math.max(0, (s - 0.5) / 0.5)); }, // s: 화면 한 점에 그린 점의 비율
    // 설정의 '화면 효과': high 모두, mid 햇살 줄기(공기 속 빛줄기와 화면 햇살) 끔, low 구석 그늘(AO)·빛 번짐·MSAA까지 끔
    // 햇살 단계는 잘못된 값을 거르는 일도 하므로 끄지 않고 햇살만 뺍니다
    look(level) {
      const hi = level === 'high', lo = level === 'low'; raysOn = hi; mix.uniforms.power.value = lo ? 0 : 1; bloom.enabled = !lo;
      const n = lo ? 0 : LITE ? 2 : 4; if (main.samples !== n) { main.samples = n; main.dispose(); } fxaa.enabled = scale < 0.99 || n === 0; // MSAA를 끄면 FXAA로 대신합니다
    },
    // 불의 자리 {x, y, z, r 크기, k 세기}. 앞에서부터 네 개까지
    fires(l) { for (let i = 0; i < 4; i++) { const q = l[i]; mix.uniforms.hot.value[i] = q ? q.k : 0; if (q) mix.uniforms.fire.value[i].set(q.x, q.y, q.z, q.r); } },
    // 첫 화면을 그리기 전에 셰이더를 한꺼번에 준비시킵니다 (하나씩 하면 처음 실행할 때 오래 걸립니다)
    ready() { renderer.setRenderTarget(main); const p = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); return p; },
    render(hurt, punch = 0) {
      grade.uniforms.punch.value = punch; aoMat.uniforms.shafts.value = mix.uniforms.beam.value = raysOn && sunLight.castShadow ? 1 : 0; // 공기 속 빛줄기는 그림자 지도로 재므로 그림자를 끄면 같이 끕니다
      const e = camera.projectionMatrix.elements; aoMat.uniforms.proj.value.set(e[0], e[5], e[10], e[14]); mix.uniforms.cam.value.copy(camera.matrixWorld);
      renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera); U.uSoft.value = 0; aoMat.uniforms.sunMap.value = sunLight.shadow.map?.texture ?? null; aoMat.uniforms.sunMat.value.copy(sunLight.shadow.matrix); aoMat.uniforms.cam.value.copy(camera.matrixWorld); if (mix.uniforms.power.value > 0 || mix.uniforms.beam.value > 0) { renderer.setRenderTarget(half); quad.render(renderer); } renderer.setRenderTarget(null);
      camera.getWorldDirection(f); p.copy(camera.position).addScaledVector(SUN, 500).project(camera); const k = f.dot(SUN);
      rays.uniforms.sun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, raysOn && k > 0.1 ? Math.min(1, (k - 0.1) * 2) : 0); grade.uniforms.hurt.value = hurt; c.render();
    },
  };
}
