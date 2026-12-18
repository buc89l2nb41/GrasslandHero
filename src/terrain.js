// 땅, 바위, 강과 호수
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, COMMON, gloss, LITE, shed, cull } from './shared.js';
import { waterMaterial } from './water.js';
import { makeFountain, POOL_Y } from './fountain.js';
import { DETAIL } from './textures.js';
import { makePaving, bedded, SINK, EASE } from './paving.js';
import { height, pathD, openness, fbm, ROCKS, RIVER, rng, smooth, lerp, min, max, abs, hypot, sin, mask, edge, waterY, riverUV, riverD, CENTER, LAKE, PATHS, PLAZA, onBridge, onDock, paved } from './world.js';

// 자주 다니는 마을·사냥터는 촘촘하고, 멀어질수록 성긴 눈금
function ticks(mid, lo, hi) {
  const go = end => { const l = [], s = Math.sign(end - mid); let p = mid; while (s * (end - p) > 0) { const d = abs(p - mid); p += s * min(2.6, 0.55 + 0.011 * max(0, d - 42)); l.push(p); } return l; };
  return Float32Array.from([...go(lo).reverse(), mid, ...go(hi)]);
}

export function makeGround() {
  const xs = ticks(4, CENTER.x - 272, CENTER.x + 272), zs = ticks(4, CENTER.z - 272, CENTER.z + 272), W = xs.length, H = zs.length;
  const pos = new Float32Array(W * H * 3), info = new Float32Array(W * H * 3), msk = new Float32Array(W * H * 3), inside = new Uint8Array(W * H);
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
    const x = xs[i], z = zs[j], e = edge(x, z); if (e < -14) continue; inside[k] = 1;
    const y = height(x, z) - max(0, -e) * 2.4;
    pos.set([x, y - SINK * bedded(x, z), z], k * 3); info.set([min(9, pathD(x, z)), min(6, y - waterY(x, z)), openness(x, z)], k * 3); msk.set([mask(x, z, 2), mask(x, z, 3), paved(x, z)], k * 3);
  }
  const idx = [];
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + W; if (inside[a] && inside[b] && inside[a + 1] && inside[b + 1]) idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3)); g.setAttribute('aMask', new THREE.BufferAttribute(msk, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); g.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial();
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'uniform float uOff;attribute vec3 aInfo;attribute vec3 aMask;attribute vec3 aTo;attribute vec3 aToN;attribute float aBed;varying vec3 vInfo;varying vec3 vMask;varying vec3 vWp;varying vec3 vWn;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `
      // 판석의 거리 단계: 단순한 돌로, 다시 땅으로 서서히 옮깁니다 (땅에는 이 값이 없어 모두 0)
      float eD=distance(cameraPosition.xz,position.xz),eA=smoothstep(${EASE[0].toFixed(1)},${EASE[1].toFixed(1)},eD),eB=smoothstep(${EASE[2].toFixed(1)},${EASE[3].toFixed(1)},eD);
      vec3 eP=position+aTo*eA; eP.y+=aBed*eB; vec3 objectNormal=normalize(normal+aToN*eA); if(aBed!=0.)objectNormal=normalize(mix(objectNormal,vec3(0.,1.,0.),eB));`).replace('#include <begin_vertex>', `vec3 transformed=eP;
      vInfo=aInfo;vMask=aMask;vWp=eP;vWn=objectNormal;
      transformed.y+=uOff*sin(position.x*.75+.6)*cos(position.z*.5)*smoothstep(1.,1.6,aInfo.y);`);
    s.fragmentShader = 'uniform float uFlat;uniform vec4 uFeet[8];uniform int uFeetN;varying vec3 vInfo;varying vec3 vMask;varying vec3 vWp;varying vec3 vWn;\n' + COMMON + DETAIL + /* glsl */`
      vec2 h22(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.xx+p.yx)*p.yx*vec2(1.,1.7));}
      // 돌바닥: 칸마다 돌 하나. x 돌 가장자리까지 거리, y 돌마다 다른 값
      vec2 cobble(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),q=g+.5+(h22(i+g)-.5)*.62-f;q=abs(q);float d=max(q.x,q.y)*.65+length(q)*.45;if(d<a){b=a;a=d;id=h22(i+g+7.).x;}else b=min(b,d);}return vec2(b-a,id);}
      // 판석: 바위를 쪼개 옆만 맞춰 깎은 돌. 줄은 곧지만 옆선은 손으로 깎아 조금씩 흔들리고, 일부는 모서리가 닳거나 귀퉁이가 깨지거나 가운데에 금이 갔습니다
      // uv 미터(round면 x는 0~1 각도, y는 반지름). x 돌 가장자리까지 거리(m), yz 돌마다 다른 값, w 윗면의 높이(m)
      float zig(float x){return abs(fract(x)-.5)*4.-1.;}
      float rowAt(float i){return i+(h22(vec2(i,1.)).x-.5)*.10;}
      float cutAt(float j,float n,float s){return j+(h22(vec2(mod(j,n),s+3.)).x-.5)*.30;}
      vec4 flags(vec2 uv,float H,bool round){
        float i=floor(uv.y/H); if(uv.y<rowAt(i)*H)i-=1.; else if(uv.y>rowAt(i+1.)*H)i+=1.;
        float b0=rowAt(i)*H,b1=rowAt(i+1.)*H,L=mix(.72,1.02,h22(vec2(i,5.)).x),n=4096.,x=uv.x/L+h22(vec2(i,9.)).x*7.,s=i;
        if(round&&(i==5.||i==13.)){ float m=b0+.24; if(uv.y<m){ b1=m; L=1.15; s=i+53.; } else b0=m; } // 구역을 나누는 좁은 테두리 돌
        if(round){ n=max(5.,floor(3.14159*(b0+b1)/L+.5)); x=uv.x*n; L=6.28318*uv.y/n; }
        float j=floor(x); if(x<cutAt(j,n,s))j-=1.; else if(x>cutAt(j+1.,n,s))j+=1.;
        float c0=cutAt(j,n,s),c1=cutAt(j+1.,n,s); vec2 id=h22(vec2(mod(j,n)+11.,s+17.)),c=vec2((x-(c0+c1)*.5)*L,uv.y-(b0+b1)*.5),hs=vec2((c1-c0)*L,b1-b0)*.5-.008,k=h22(vec2(mod(j,n)+41.,s+71.)+step(0.,c)*vec2(3.,5.));
        float r=k.x<.16?.035+.085*k.y:.009,w=id.y>.75?.045:.018; vec2 ph=id*40.+step(0.,c)*9.,wv=sin(c.yx*vec2(16.,14.)+ph)+.65*sin(c.yx*vec2(39.,43.)+ph.yx*1.7)+.35*sin(c.yx*97.+ph*2.3); vec2 q=abs(c)-hs+r+wv*.0024; float d=r-length(max(q,0.))-min(max(q.x,q.y),0.); // 닳아서 둥근 귀퉁이
        if(k.x>.945){ vec2 a=hs-abs(c); float t=a.x-a.y; d=min(d,a.x*.8+a.y*.6-.05-.10*k.y+.012*zig(t*8.+k.y*9.)+.006*zig(t*23.)); } // 깨져 나간 귀퉁이
        if(id.x>.87){ float an=(id.y-.5)*1.3; vec2 e=vec2(cos(an),sin(an)); float t=dot(c,vec2(-e.y,e.x)),u=dot(c,e)+(id.y-.5)*.16+.026*zig(t*2.7+id.y*9.)+.010*zig(t*9.3)+.004*zig(t*27.); d=min(d,abs(u)*1.2-.0030); id.x=fract(id.x*7.+step(0.,u)*.14); } // 두 쪽으로 갈라진 금
        return vec4(d,id,.0065*smoothstep(0.,w,d)); }
      // 광장은 분수를 감싸는 둥근 줄, 길은 걷는 방향을 가로지르는 줄
      vec4 paving(vec2 p){ vec2 q=p-vec2(0.,-37.); float r=length(q); bool rd=r<10.8; vec2 uv=rd?vec2(atan(q.x,q.y)/6.28318+.5,r):abs(p.x)<6.5?p:p.yx+31.;
        vec4 f=flags(uv,rd?.60:.54,rd); float e=abs(r-10.8)-.006; f.x=min(f.x,e); f.w=min(f.w,.0065*smoothstep(0.,.011,e)); return f; }
      float bumpH=0.;
      ` + s.fragmentShader.replace('#include <normal_fragment_maps>', `
      { vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx); float det=dot(sx,r1);
      vec3 gr=sign(det)*(dFdx(bumpH)*r1+dFdy(bumpH)*r2); normal=normalize(abs(det)*normal-clamp(gr,-abs(det)*.7,abs(det)*.7)); gG-=gN*dot(gN,gG); normal=normalize(normal-mat3(viewMatrix)*gG); }`).replace('#include <color_fragment>', /* glsl */`
      vec2 p=vWp.xz; float far=length(vViewPosition);
      vec4 a=texture2D(uNoise,p*.045),b=texture2D(uNoise,p*.19),c=texture2D(uNoise,p*.83+.2);
      vec4 so=tx(p,TX_soil,SZ_soil),sb=tx(p,TX_stone,SZ_stone); vec3 gN=normalize(vWn); vec2 gS=slope(so); float So=2.*so.x;
      vec3 grass=meadow(p)*mix(.60,.94,smoothstep(5.,70.,far))*mix(1.,So,.45);
      grass=mix(grass,srgb(vec3(.60,.44,.36)),uFlat);
      grass*=1.+(b.b-.5)*.5+(c.b-.5)*.35;
      // 풀이 짧아지는 먼 곳은 풀포기 무늬를 땅 색으로 이어 줍니다
      grass*=1.+(texture2D(uNoise,p*.37).b-.5)*.5*smoothstep(30.,90.,far);
      // 흙길: 다져진 가운데, 부서진 가장자리, 잔돌
      float edge=vInfo.x+(a.g-.5)*1.5+(b.b-.5)*1.1+(so.w-.5)*.6;
      float road=1.-smoothstep(1.2,1.9,edge);
      // 풀 사이로 보이는 흙: 짙은 흙덩이와 부스러기, 군데군데 이끼. 멀어지면 풀밭 색에 섞입니다
      vec4 lo=tx(p,TX_loam,SZ_loam),pt=tx(p+(a.rg-.5)*.6,TX_pebble,SZ_pebble);
      vec3 loam=mix(srgb(vec3(.25,.22,.16)),srgb(vec3(.45,.395,.29)),lo.w)*2.*lo.x;
      loam=mix(loam,mix(srgb(vec3(.30,.35,.15)),srgb(vec3(.50,.53,.25)),lo.w)*2.*lo.x,smoothstep(.46,.62,b.g*.5+a.b*.5+(lo.w-.5)*.35)*.65);
      grass=mix(loam,grass,mix(.12,1.,smoothstep(7.,32.,far))*(1.-uFlat)+uFlat);
      float damp=smoothstep(.50,.66,a.g*.55+b.r*.45+(so.w-.5)*-.2);
      vec3 clay=mix(srgb(vec3(.53,.42,.30)),srgb(vec3(.76,.65,.49)),smoothstep(.3,.72,a.b*.5+b.g*.5)); clay=mix(clay,loam*1.35,.30*smoothstep(.4,.7,c.g)); clay*=1.-.40*damp;
      clay*=So*So*.35+So*.62; clay=mix(clay,vec3(dot(clay,vec3(.34)))*1.08,smoothstep(.62,.78,so.w)*.6); // 박힌 자갈은 회색
      clay*=1.-.26*smoothstep(.6,1.5,edge);
      vec3 col=mix(grass,clay,road);
      float shore=vInfo.y+(b.b-.5)*.34+(a.g-.5)*.3,beach=max(1.-smoothstep(.3,.62,shore),smoothstep(.45,.8,vMask.y+(b.g-.5)*.6)*(1.-smoothstep(.8,2.2,vInfo.y))*(1.-road));
      gS=mix(slope(lo)*1.15,slope(so)*2.1,max(road,beach));
      // 마을의 돌바닥: 닳은 돌과 이끼 낀 틈, 가장자리에서는 흙과 풀에 묻힙니다
      vec4 cb=vMask.z>.01?paving(p):vec4(.2,.5,.5,0.); float aa=far*.0009;
      // 돌마다 질감의 다른 자리를 씁니다. open: 이끼와 흙이 낀 틈
      vec2 so2=floor(cb.yz*37.)*.293; vec4 sl=textureGrad(uTex,vec3((p+so2)/SZ_slab,TX_slab),dFdx(p)/SZ_slab,dFdy(p)/SZ_slab);
      // 쪼갠 윗면: 보는 쪽으로 높이만큼 밀어 읽고(시차), 해 쪽에 솟은 데가 있으면 그늘을 드리웁니다
      float flip=cb.z>.5?1.:-1.,lit=1.; vec2 rd=flip/SZ_riven,gx=dFdx(p)*rd,gy=dFdy(p)*rd,ro=so2.yx*1.9; vec3 eyeV=normalize(cameraPosition-vWp); vec2 par=eyeV.xz/max(eyeV.y,.22)*.062*(1.-smoothstep(10.,32.,far)),rp=p;
      vec4 rv=textureGrad(uTex,vec3(rp*rd+ro,TX_riven),gx,gy);
      if(vMask.z>.01&&far<34.){ for(int i=0;i<2;i++){ rp=p-par*(rv.w-.55); rv=textureGrad(uTex,vec3(rp*rd+ro,TX_riven),gx,gy); }
        vec2 sd=normalize(uSun.xz); float up=uSun.y/length(uSun.xz),oc=0.; for(int i=1;i<5;i++){ float t=float(i*i)*.008; oc=max(oc,(textureGrad(uTex,vec3((rp+sd*t)*rd+ro,TX_riven),gx,gy).w-rv.w)*.062-t*up); } lit=1.-.50*smoothstep(.0,.008,oc)*(1.-smoothstep(12.,34.,far)); }
      cb.x+=(rv.w-.56)*.012; // 낮게 떨어진 자리는 가장자리도 함께 떨어져 나갑니다
      float open=smoothstep(.50,.66,b.r*.55+a.b*.45),gap=smoothstep(-.002-aa,.003+aa,cb.x),pave=smoothstep(.40,.60,vMask.z+(b.g-.5)*.5+(cb.y-.5)*.35);
      vec3 slab=mix(srgb(vec3(.65,.64,.61)),srgb(vec3(.83,.805,.75)),cb.y*.55+a.g*.25+b.b*.20)*mix(vec3(1.04,1.,.93),vec3(.95,.99,1.04),cb.z)*mix(1.,2.*sl.x,.55)*mix(1.,2.*rv.x,.85)*(.66+.62*rv.w)*lit;
      slab*=1.-.20*smoothstep(.50,.68,c.g*.45+b.r*.55); slab=mix(slab,slab*vec3(.80,.84,.68),.6*smoothstep(.56,.72,a.r*.5+c.b*.5)); slab*=.84+.16*smoothstep(.0,.05,cb.x);
      vec3 dust=slab*vec3(.46,.42,.36),weed=mix(srgb(vec3(.36,.33,.27)),srgb(vec3(.38,.41,.25)),smoothstep(.46,.60,a.b))*So;
      slab=mix(mix(dust,weed,open),slab,mix(gap,.86,smoothstep(26.,60.,far)));
      col=mix(col,slab,pave); gS=mix(gS,slope(sl)*.6+slope(rv)*flip*mix(.6,1.75,smoothstep(.0,.08,cb.x))+(cb.yz-.5)*.06,pave*gap);
      if(pave>.01&&far<34.&&cb.x<.05){ // 닳은 모서리와 금: 조금 옆의 높이를 재서 기울기를 구합니다
        float e=max(.004,far*.0011); gS+=clamp((vec2(paving(p+vec2(e,0.)).w,paving(p+vec2(0.,e)).w)-cb.w)/e,-1.,1.)*pave*(1.-smoothstep(12.,34.,far)); }
      // 가파른 곳과 바위 자리: 결이 있는 암벽, 위쪽엔 이끼
      vec3 an=abs(vWn); vec2 side=an.x>an.z?vWp.zy:vWp.xy;
      vec4 r1=texture2D(uNoise,side*vec2(.06,.16)),r3=texture2D(uNoise,p*.11); vec3 cG,cH; vec2 cl=tri3(vWp*.72,gN,TX_cliff,SZ_cliff,cG),cf=tri3(vWp,gN,TX_stone,SZ_stone,cH);
      float cliff=smoothstep(.80,.66,vWn.y+(b.g-.5)*.22+(c.b-.5)*.08);
      cliff=max(cliff,smoothstep(.35,.75,vMask.x+(b.g-.5)*.5)*smoothstep(.93,.84,vWn.y)*(1.-road))*(1.-pave);
      vec3 stone=mix(srgb(vec3(.58,.56,.54)),srgb(vec3(.84,.79,.69)),smoothstep(.32,.68,r1.g*.6+cl.y*.4));
      vec3 cF; float wideS=smoothstep(25.,90.,far); vec2 cw2=tri3(vWp*vec3(.135,.12,.135)+5.,gN,TX_cliff,SZ_cliff,cF); // 먼 절벽은 큰 덩어리와 골이 보이게
      stone*=mix(2.*cl.x*(.35+1.3*cf.x),pow(2.*cw2.x,1.5)*(.60+.40*2.*cl.x),wideS); cG=mix(cG,cF*1.3,wideS); cH*=1.-wideS;
      vec4 mo=tx(p+vWp.y*.6,TX_moss,SZ_moss); float ms=smoothstep(.62,.80,vWn.y+(r3.g-.5)*.7+(cl.y-.5)*.4+(mo.w-.4)*.2); stone=mix(stone,mix(srgb(vec3(.33,.40,.17)),srgb(vec3(.56,.61,.29)),mo.w)*2.*mo.x,ms*.85);
      col=mix(col,stone,cliff); vec3 gG=mix(vec3(gS.x,0.,gS.y)*.8,mix(cG+cH*.8,vec3(slope(mo).x,0.,slope(mo).y),ms*.7),cliff);
      // 물가: 자갈 모래, 물속은 이끼 낀 돌
      vec3 sand=mix(srgb(vec3(.52,.45,.34)),srgb(vec3(.78,.70,.55)),smoothstep(.25,.75,b.g))*So; sand=mix(sand,loam*1.5,.35*smoothstep(.45,.7,a.b*.6+c.g*.4)); sand=mix(sand,vec3(dot(sand,vec3(.34))),smoothstep(.58,.75,so.w)*.6);
      sand*=mix(1.,.58,1.-smoothstep(.02,.2,vInfo.y));
      col=mix(col,sand,beach); float gW=damp*road*.22*(1.-pave);
      // 나무 밑: 흙과 마른 낙엽
      float litter=smoothstep(.80,.45,vInfo.z+(b.g-.5)*.35)*(1.-pave)*(1.-cliff)*(1.-road)*smoothstep(.5,.9,vInfo.y);
      vec2 lc=cobble(p*7.+(c.rg-.5)*1.5); vec3 leaf=mix(srgb(vec3(.36,.27,.18)),mix(srgb(vec3(.62,.45,.25)),srgb(vec3(.55,.50,.28)),c.g),lc.y)*(.6+.5*smoothstep(.0,.2,lc.x));
      col=mix(col,mix(leaf,srgb(vec3(.40,.32,.21)),smoothstep(12.,35.,far)),litter*.8); bumpH+=litter*lc.y*.012*(1.-smoothstep(8.,24.,far));
      col*=mix(vec3(.30,.40,.52),vec3(1.),vInfo.z);
      { // 물속: 젖어 짙어진 바닥, 이끼 낀 돌, 물결에 일렁이는 빛 그물
        float wet=smoothstep(.10,-.20,vInfo.y),peb=smoothstep(.42,-.02,vInfo.y+(b.g-.5)*.9)*(1.-pave);
        // 강돌: 둥근 돌이 모래 위로 하나씩 드러납니다. 밝기에 따라 푸른 회색, 갈색, 상아색
        peb=smoothstep(.36,.60,peb+(pt.w-.40)*.75)*smoothstep(.0,.2,peb);
        { float tn=2.*pt.x; vec3 st=mix(srgb(vec3(.47,.50,.50)),srgb(vec3(.64,.53,.42)),smoothstep(.45,.85,tn)); st=mix(st,srgb(vec3(.82,.77,.67)),smoothstep(.90,1.30,tn)); st*=(.22+.80*tn)*(.55+.9*sb.x)*mix(vec3(1.),vec3(1.12,.95,.82),smoothstep(.42,.62,b.r));
          col=mix(col,st,peb); gS=mix(gS,slope(pt)*1.25+slope(sb)*.35,peb); }
        // 물이 막 빠진 자리: 짙고 번들거립니다
        float strand=smoothstep(.30,.04,vInfo.y+(b.g-.5)*.22)*smoothstep(-.05,.02,vInfo.y)*(1.-pave); col*=1.-.34*strand; gW=max(gW,strand*mix(.55,1.,peb));
        col=mix(col,col*mix(vec3(.80,.86,.76),vec3(.52,.78,.36),smoothstep(.47,.66,a.b)*smoothstep(-.25,-.7,vInfo.y)),wet); // 깊은 쪽은 이끼가 낍니다
        gG=mix(gG,vec3(gS.x,0.,gS.y)*.8,peb*(1.-cliff));
        vec2 cw=p*.42+vec2(uTime*.035,uTime*.022); float n1=texture2D(uNoise,cw).r,n2=texture2D(uNoise,p*.47-vec2(uTime*.028,-uTime*.03)+.4).r; float net=pow(1.-smoothstep(0.,.085,abs(n1-n2)),2.);
        col*=1.+wet*net*1.7*smoothstep(-2.6,-.3,vInfo.y); }
      // 발밑 그림자
      vec2 h=p-uHero.xz; col*=1.-.38*exp(-dot(h,h)*5.)*(1.-smoothstep(.2,1.4,uHero.y-vWp.y));
      // 구운 그림자에는 움직이는 것이 없으니, 가까운 몬스터와 마을 사람 발밑을 같은 방식으로 어둡게 합니다
      for(int i=0;i<8;i++){ if(i>=uFeetN) break; vec4 f=uFeet[i]; vec2 q=p-f.xy; col*=1.-f.w*exp(-dot(q,q)/(f.z*f.z)); }
      diffuseColor.rgb=col;`).replace('#include <opaque_fragment>', gloss('gW'));
  };
  const m = new THREE.Mesh(shed(g), mat); m.receiveShadow = true; m.name = 'ground'; m.frustumCulled = false; m.userData.paving = makePaving(mat); // 판석은 땅과 같은 재질을 입은 입체입니다
  return m;
}

// 바위 재질: 입체 투영한 결과 금, 윗면 이끼, 둥근 지의류 얼룩, 젖은 밑동
function rockMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.customProgramCacheKey = () => 'rock';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute float aWy;varying float vWy;varying vec3 vWp;varying vec3 vWn;varying float vLow;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vWy=aWy;vWp=(instanceMatrix*vec4(transformed,1.)).xyz; vWn=normalize(mat3(instanceMatrix)*normal); vLow=position.y;`);
    s.fragmentShader = 'varying float vWy;varying vec3 vWp;varying vec3 vWn;varying float vLow;\n' + COMMON + DETAIL + /* glsl */`
      vec4 tri(vec3 p,vec3 w,vec2 k){ return texture2D(uNoise,p.zy*k)*w.x+texture2D(uNoise,p.xz*k.xx)*w.y+texture2D(uNoise,p.xy*k)*w.z; }
      ` + s.fragmentShader.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      float far=length(vViewPosition),near=1.-smoothstep(10.,40.,far); vec3 w=pow(abs(vWn),vec3(4.)); w/=w.x+w.y+w.z;
      vec3 q=vWp+vec3(0.,vWp.x*.18+vWp.z*.11,0.),N=normalize(vWn),G1,G2; vec4 big=tri(q,w,vec2(.10,.17)),mid=tri(q,w,vec2(.33,.62));
      vec2 c1=tri3(q*1.35,N,TX_cliff,SZ_cliff,G1),c2=tri3(q,N,TX_stone,SZ_stone,G2); vec4 mo=tx(vWp.xz+vWp.y*.6,TX_moss,SZ_moss);
      vec3 col=diffuseColor.rgb*mix(vec3(.82,.82,.86),vec3(1.14,1.07,.95),smoothstep(.35,.65,big.r));
      col*=2.*c1.x*(.30+1.40*c2.x);
      float lich=smoothstep(.57,.62,mid.b*.45+big.b*.30+c2.y*.25)*smoothstep(-.1,.3,vWn.y); col=mix(col,srgb(vec3(.76,.76,.64))*(.5+c2.x),lich*.40*near);
      float moss=smoothstep(.60,.80,vWn.y*.62+mid.g*.36+big.g*.22+(c1.y-.5)*.30+(mo.w-.4)*.18)*smoothstep(-.4,.1,vLow);
      col=mix(col,mix(srgb(vec3(.33,.40,.16)),srgb(vec3(.58,.62,.28)),mo.w)*2.*mo.x,moss*.92);
      vec3 mG=vec3(slope(mo).x,0.,slope(mo).y); mG-=N*dot(N,mG); vec3 rG=mix(G1*.85+G2*.8,mG,moss*.7);
      // 물에 닿는 밑동은 짙고 번들거립니다 (vWy는 그 자리의 수면 높이)
      float up=vWp.y-vWy,wetR=smoothstep(.24,.05,up+(c1.y-.5)*.16); col*=1.-.36*wetR; float gW=wetR*smoothstep(-.03,.02,up)*(1.-.6*moss);
      diffuseColor.rgb=col;`).replace('#include <normal_fragment_maps>', 'normal=normalize(normal-mat3(viewMatrix)*rG);').replace('#include <opaque_fragment>', gloss('gW'));
  };
  return mat;
}
const waterLine = (g, list) => g.setAttribute('aWy', new THREE.InstancedBufferAttribute(Float32Array.from(list, r => waterY(r.x, r.z)), 1));
// 잔돌: 물가의 돌 무리 둘레와 흙길 가장자리에 흩어진 작은 입체 돌. 가까운 칸만 그립니다
export function makePebbles() {
  const group = new THREE.Group(), mat = rockMaterial(), R = rng(907), CELL = 20, cells = new Map(), o = new THREE.Object3D(), c = new THREE.Color(), gs = []; group.name = 'pebbles';
  for (let k = 0; k < 4; k++) { const g = mergeVertices(new THREE.IcosahedronGeometry(1, 2).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 0.82 + 0.42 * fbm(x * 1.3 + y + k * 9, z * 1.3 - y + k * 5, 2); p.setXYZ(i, x * q * 1.15, y * q * 0.62, z * q * 0.9); } g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(p.count * 3).fill(1), 3)); gs.push(g); }
  const put = (x, z, s) => { if (edge(x, z) < 4 || paved(x, z) > 0.1 || onBridge(x, z, 0.5) || onDock(x, z, 0.1)) return; const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); (cells.get(k) ?? cells.set(k, []).get(k)).push({ x, z, s, t: R(), y: height(x, z) }); };
  for (const r of ROCKS) if (r.peb) for (let i = 0; i < 12; i++) { const a = R() * 6.283, d = r.s + 1.5 * R() ** 1.5; put(r.x + sin(a) * d, r.z + Math.cos(a) * d, 0.028 + 0.10 * R() ** 2.5); }
  for (const p of PATHS) for (let i = 1; i < p.length; i++) { const [x0, z0] = p[i - 1], [x1, z1] = p[i], l = hypot(x1 - x0, z1 - z0) || 1; for (let n = 0; n < l * 1.6; n++) { const t = R(), e = (R() < 0.5 ? -1 : 1) * (0.5 + 1.3 * Math.sqrt(R())); put(lerp(x0, x1, t) - (z1 - z0) / l * e, lerp(z0, z1, t) + (x1 - x0) / l * e, 0.016 + 0.055 * R() ** 3); } }
  let k = 0; for (const [key, list] of cells) {
    const g = new THREE.BufferGeometry(), src = gs[k++ % 4]; for (const n in src.attributes) g.setAttribute(n, src.attributes[n]); g.setIndex(src.index); waterLine(g, list);
    const m = new THREE.InstancedMesh(g, mat, list.length), [i, j] = key.split(',').map(Number); m.userData = { x: (i + 0.5) * CELL, z: (j + 0.5) * CELL };
    list.forEach((r, n) => { o.position.set(r.x, r.y + r.s * 0.12, r.z); o.rotation.set((R() - 0.5) * 0.5, R() * 6.283, (R() - 0.5) * 0.5); o.scale.setScalar(r.s).multiply(c3.set(0.85 + R() * 0.5, 0.8 + R() * 0.5, 0.9 + R() * 0.3)); o.updateMatrix(); m.setMatrixAt(n, o.matrix); m.setColorAt(n, c.set([0xb7a78f, 0x8f7560, 0x9a9c98, 0x7d8488, 0xc9bea8][Math.floor(r.t * 5)]).multiplyScalar(0.8 + 0.4 * R())); });
    m.computeBoundingSphere(); m.receiveShadow = true; group.add(m);
  }
  group.lod = cam => { for (const m of group.children) { const d = hypot(m.userData.x - cam.x, m.userData.z - cam.z); m.visible = d < 52; m.castShadow = d < 26; } };
  return group;
}
const c3 = new THREE.Vector3();
// 바위: 여러 평면으로 쪼갠 돌덩이 네 가지. 큰 바위는 촘촘하게, 작은 바위는 가볍게 만듭니다.
// 모양은 방향만으로 정해지므로 같은 바위를 거칠게 쪼개도 윤곽이 같습니다. 멀어질수록 거친 모양으로 그립니다(나무처럼 몇 걸음마다 다시 나눔)
// ROCK_LV: 크기별(큰 바위, 작은 바위, 물가의 납작한 돌) 쪼갬 단계. ROCK_FAR: 그다음 단계로 바꾸는 거리(m)
const ROCK_LV = LITE ? [[7, 4, 2], [3, 2], [2]] : [[11, 5, 2], [4, 2], [2]], ROCK_FAR = [[30, 80], [25], []];
function rockShape(kind, detail) {
  const R = rng(40 + kind * 9), cuts = [], g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, col = [];
  for (let i = 0; i < 13; i++) { const h = 1 - 2 * (i + 0.5) / 13, a = i * 2.4 + R() * 0.9, s = Math.sqrt(1 - h * h); cuts.push(new THREE.Vector3(Math.cos(a) * s, h + (R() - 0.5) * 0.3, sin(a) * s).normalize().divideScalar(0.62 + 0.36 * R())); }
  const d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    // 모서리는 조금 닳아 둥급니다
    d.fromBufferAttribute(p, i).normalize(); let t = 0; for (const n of cuts) t += max(0, d.dot(n)) ** 16;
    const q = kind * 13.7, r = min(1.2, t ** (-1 / 16)) * (0.95 + 0.14 * (fbm(d.x * 2.6 + d.y * 1.7 + q, d.z * 2.6 - d.y * 1.9 + q, 3) - 0.5) * 2), y = d.y * r * [0.86, 0.62, 1.15, 0.74][kind];
    const ledge = y + 0.035 * sin(y * 17 + d.x * 2 + q); p.setXYZ(i, d.x * r, max(-0.5, ledge), d.z * r);
  }
  g.computeVertexNormals();
  for (let i = 0; i < p.count; i++) { const ao = lerp(0.5, 1, smooth(-0.3, 0.3, p.getY(i))); col.push(ao, ao, ao); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
export function makeRocks() {
  const group = new THREE.Group(), mat = rockMaterial(), o = new THREE.Object3D(), c = new THREE.Color(), sets = [];
  // 큰 바위 4종, 작은 바위 4종, 물가의 납작한 돌 4종
  for (let v = 0; v < 12; v++) {
    const size = v >> 2, kind = v % 4, list = ROCKS.filter((r, i) => i % 4 === kind && (r.peb ? 2 : r.s > 0.8 ? 0 : 1) === size); if (!list.length) continue;
    const rocks = list.map(r => {
      o.position.set(r.x, r.y + r.s * 0.1, r.z); o.rotation.set(r.t * 0.3, r.rot, 0);
      o.scale.set(r.s * (1.05 + r.t * 0.5), r.s * (0.8 + r.t * 0.4), r.s * 1.1); o.updateMatrix();
      if (r.peb) { o.scale.y *= 0.6; o.position.y -= r.s * 0.08; o.updateMatrix(); }
      return { x: r.x, z: r.z, m: o.matrix.clone(), c: c.set(r.peb ? [0xb9ab97, 0x9c8a78, 0xa9a79f][Math.floor(r.t * 3)] : r.t < 0.5 ? 0xaaa69a : 0x969b94).multiplyScalar(0.85 + r.t * 0.3).clone(), wy: waterY(r.x, r.z) };
    });
    const meshes = ROCK_LV[size].map(detail => {
      const g = rockShape(kind, detail); g.setAttribute('aWy', new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1));
      const m = new THREE.InstancedMesh(g, mat, list.length); m.count = 0; m.setColorAt(0, c); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m); return m;
    });
    sets.push({ rocks, meshes, far: ROCK_FAR[size] });
  }
  // cam 둘레 거리로 단계를 나눕니다. k는 거리 배율(그림자를 구울 때 0을 주면 모두 가장 촘촘한 모양)
  let ox = 1e9, oz = 1e9;
  // full: 설정의 '바위' 모두 촘촘하게. 켜면 한 번 모두 촘촘하게 나눠 두고 그 뒤로는 나누지 않습니다
  group.full = false;
  group.relod = cam => { ox = 1e9; group.lod(cam, group.full ? 0 : 1); };
  group.setFull = (on, cam) => { if (group.full === on) return; group.full = on; group.relod(cam); };
  group.lod = (cam, k = 1) => {
    if (k === 1 && (group.full || hypot(cam.x - ox, cam.z - oz) < 4)) return; ox = k === 1 ? cam.x : 1e9; oz = k === 1 ? cam.z : 1e9;
    for (const s of sets) {
      for (const m of s.meshes) m.count = 0;
      for (const r of s.rocks) { const d = hypot(r.x - cam.x, r.z - cam.z) * k; let lv = 0; while (lv < s.far.length && d > s.far[lv]) lv++; const m = s.meshes[lv], i = m.count++; m.setMatrixAt(i, r.m); m.setColorAt(i, r.c); m.geometry.attributes.aWy.array[i] = r.wy; }
      for (const m of s.meshes) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.geometry.attributes.aWy.needsUpdate = true; cull(m, 0.5); }
    }
  };
  group.lod({ x: 0, z: 0 });
  return group;
}

export function makeWater(renderer, scene, hide) {
  // 물이 있는 칸만 면을 깝니다. 강은 상류에서 호수까지 조금씩 내려갑니다.
  const X0 = -62, Z0 = -122, W = 262, H = 176, id = new Int32Array(W * H).fill(-1), pos = [], depth = [], riv = [], idx = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = X0 + i, z = Z0 + j; if (edge(x, z) < 2) continue;
    const y = waterY(x, z), d = y - height(x, z); if (d < -1.1 || (riverD(x, z) > 18 && d < -0.6)) continue;
    const [l, s, k] = riverUV(x, z), drop = (RIVER.length && k > 0.2) ? slopeAt(l) : 0;
    id[j * W + i] = depth.length; pos.push(x, y, z); depth.push(d); riv.push(l, s, k, smooth(0.07, 0.2, drop));
  }
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = id[j * W + i], b = id[(j + 1) * W + i], c = id[j * W + i + 1], d = id[(j + 1) * W + i + 1]; if (a >= 0 && b >= 0 && c >= 0 && d >= 0 && max(depth[a], depth[b], depth[c], depth[d]) > -0.2) idx.push(a, b, c, c, b, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  g.setAttribute('aRiv', new THREE.Float32BufferAttribute(riv, 4));
  g.setIndex(idx);
  const rt = new THREE.WebGLRenderTarget(LITE ? 576 : 960, LITE ? 324 : 540, { type: THREE.HalfFloatType, samples: LITE ? 0 : 2 });
  const texM = new THREE.Matrix4();
  // 물이 있는 자리를 12m 칸으로 묶어 두고, 화면에 들어오는 칸이 있는지 봅니다
  const spots = new Map(); for (let i = 0; i < pos.length; i += 3) { const k = Math.floor(pos[i] / 12) + ',' + Math.floor(pos[i + 2] / 12); if (!spots.has(k)) spots.set(k, new THREE.Sphere(new THREE.Vector3((Math.floor(pos[i] / 12) + 0.5) * 12, pos[i + 1], (Math.floor(pos[i + 2] / 12) + 0.5) * 12), 9.5)); }
  const cells = [...spots.values()], view = new THREE.Frustum(), vm = new THREE.Matrix4(); let turn = 1; const FADE = LITE ? [42, 58] : [75, 95]; // 강이 이만큼 멀면 하늘만 비춥니다
  const mat = waterMaterial(rt.texture, texM);
  const water = new THREE.Mesh(g, mat); water.frustumCulled = false; water.renderOrder = 2; water.name = 'water'; const pool = makeFountain(mat.uniforms); water.add(pool);

  // 수면에 비친 풍경을 먼저 그립니다 (풀은 빼서 가볍게). 카메라 앞쪽 강물의 높이를 거울 면으로 씁니다.
  const vcam = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), qv = new THREE.Vector4(), up = new THREE.Vector3(0, 1, 0);
  const look = new THREE.Vector3(), cp = new THREE.Vector3(), dir = new THREE.Vector3();
  // water.off: 설정에서 강물 반사를 끄면 장면을 한 번 더 그리지 않고 하늘만 비춥니다
  water.off = false;
  // water.half: 설정의 강물 반사 '2장에 한 번'. 휴대폰처럼 두 장에 한 번만 비친 풍경을 새로 그립니다
  water.half = false;
  water.reflect = camera => {
    if (water.off) { mat.uniforms.seen.value = 0; pool.userData.seen.value = 0; return; }
    camera.updateMatrixWorld(); cp.setFromMatrixPosition(camera.matrixWorld); dir.set(0, 0, -1).transformDirection(camera.matrixWorld);
    let best = 1e9, h = LAKE; for (const r of RIVER) { const d = hypot(r.x - cp.x - dir.x * 11, r.z - cp.z - dir.z * 11); if (d < best) { best = d; h = r.y; } }
    // 분수 가까이에서는 거울을 분수의 수면에 맞추고, 멀어지면 강으로 되돌립니다. 바뀌는 순간에는 둘 다 하늘만 비춥니다
    const fd = hypot(cp.x - PLAZA.x, cp.z - PLAZA.z), near = fd < 13, seen = pool.userData.seen; seen.value = near ? (1 - smooth(9.5, 13, fd)) * smooth(0.05, 0.4, cp.y - POOL_Y) : 0;
    mat.uniforms.seen.value = near ? 0 : (1 - smooth(FADE[0], FADE[1], best)) * smooth(13, 17, fd); if (near) h = POOL_Y; else if (best > FADE[1]) return;
    vm.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix); view.setFromProjectionMatrix(vm); if (!near && !cells.some(c => view.intersectsSphere(c))) return;
    // 휴대폰과 '2장에 한 번'에서는 두 프레임에 한 번
    if ((LITE || water.half) && turn++ % 2) return;
    vcam.position.set(cp.x, 2 * h - cp.y, cp.z);
    look.copy(dir); look.y *= -1; look.add(vcam.position);
    vcam.up.set(0, 1, 0).transformDirection(camera.matrixWorld); vcam.up.x *= -1; vcam.up.z *= -1;
    vcam.lookAt(look); vcam.near = camera.near; vcam.far = camera.far; vcam.updateMatrixWorld();
    vcam.projectionMatrix.copy(camera.projectionMatrix);
    texM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    texM.multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    // 물 아래쪽이 비치지 않도록 투영의 앞면을 수면에 맞춥니다.
    plane.set(up, 0.02 - h).applyMatrix4(vcam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = vcam.projectionMatrix.elements;
    qv.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(qv));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    const was = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; }); water.visible = false;
    const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, vcam); renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = sh;
    hide.forEach((o, i) => { o.visible = was[i]; }); water.visible = true;
  };
  return water;
}
function slopeAt(l) { for (let i = 1; i < RIVER.length; i++) if (RIVER[i].l >= l) { const a = RIVER[i - 1], b = RIVER[i]; return (a.y - b.y) / (b.l - a.l || 1); } return 0; }
