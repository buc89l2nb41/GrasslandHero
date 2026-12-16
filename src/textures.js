// 재질 질감: 시작할 때 그래픽카드로 한 번 구워서 모든 재질이 나눠 씁니다.
// 한 칸(RGBA) = 색의 밝기(틈의 그늘 포함), 가로 기울기, 세로 기울기, 높이
import * as THREE from 'three';

// size: 무늬 한 장이 덮는 크기(m), depth: 가장 깊은 곳까지의 깊이(m). 번호는 배열 순서입니다
const LAYERS = [
  // 0 낡은 나무: 긴 결, 갈라진 틈, 옹이. x가 결 방향
  { size: [1.6, 0.5], depth: 0.0062, code: `
    vec2 q=uv; q.y+=fbm(uv,ivec2(3,3),3,1)*.035; float knot=0.,ring=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 c=ivec2(floor(uv*vec2(2,3)))+ivec2(x,y); vec3 r=hash(c,ivec2(2,3),9); if(r.z<.52)continue;
      vec2 d=((vec2(c)+.2+.6*r.xy)/vec2(2,3)-uv)*vec2(1.6,.5); float s=.010+.012*fract(r.z*31.); float e=exp(-(d.x*d.x/(s*s*22.)+d.y*d.y/(s*s*2.6))); q.y+=d.y*e*1.5; float l=length(d*vec2(.72,1.))/s; knot=max(knot,1.-smoothstep(.75,1.15,l)); ring+=sin(l*13.)*(1.-smoothstep(.6,1.5,l)); }
    float g1=noise(q,ivec2(2,34),2),g2=noise(q,ivec2(4,96),3),g3=noise(q,ivec2(10,260),4),big=fbm(uv,ivec2(2,3),3,5);
    float run=noise(q,ivec2(3,11),6)+.5*noise(q,ivec2(9,23),16);
    float c1=(1.-smoothstep(.0,.085,abs(noise(q,ivec2(2,15),7))))*smoothstep(.02,.30,run),c2=(1.-smoothstep(.0,.16,abs(noise(q,ivec2(5,62),8))))*smoothstep(-.05,.30,-run+.25*g1);
    float bite=smoothstep(.25,.6,noise(q,ivec2(30,150),11));
    h=.66+.30*g1+.26*g2+.16*g3+.10*big-.62*c1-.30*c2-.16*bite*step(.0,run); h=mix(h,.52+.09*ring,knot);
    mul=.98+.42*g1+.36*g2+.26*g3+.36*big; mul*=1.-.62*c1; mul*=1.-.36*c2; mul=mix(mul,.48+.10*ring,knot*.85);` },
  // 1 다듬은 돌: 정으로 쫀 면, 깨진 자리, 실금, 잔구멍
  { size: [1.2, 1.2], depth: 0.022, code: `
    vec2 q=uv+vec2(fbm(uv,ivec2(4),4,21),fbm(uv,ivec2(4),4,22))*.045; vec4 a=cells(q,ivec2(7),23),b=cells(q,ivec2(19),24);
    float f=fbm(uv,ivec2(5),6,25),fin=fbm(uv,ivec2(44),4,26),cr=(1.-smoothstep(.0,.05,cells(q,ivec2(3),27).y))*smoothstep(-.05,.25,noise(uv,ivec2(5),28)),pit=1.-smoothstep(.10,.30,cells(uv,ivec2(52),29).x); pit*=step(.1,noise(uv,ivec2(9),30));
    h=.58+.42*f+.16*(a.z-.5)+.10*a.w+.10*(b.z-.5)+.06*b.w+.16*fin-.45*cr-.07*pit;
    mul=.98+.50*f+.34*fin+.22*(a.z-.5)+.16*(b.z-.5); mul*=1.-.45*cr; mul*=1.-.10*pit;` },
  // 2 회벽: 흙손 자국, 모래알, 잔금, 떨어진 자리
  { size: [2.2, 2.2], depth: 0.010, code: `
    vec2 q=uv+vec2(fbm(uv,ivec2(3),3,41),fbm(uv,ivec2(3),3,42))*.10; float st=noise(q,ivec2(7,24),43)*.6+noise(vec2(q.x+2.*q.y,q.y-2.*q.x),ivec2(6,18),44)*.5,grit=noise(uv,ivec2(150),45)+.7*noise(uv,ivec2(300),46),big=fbm(uv,ivec2(3),5,47);
    float cr=(1.-smoothstep(.0,.022,cells(q,ivec2(4),48).y))*smoothstep(.0,.2,noise(uv,ivec2(4),49)); float off=smoothstep(.27,.31,big+.10*grit);
    h=.66+.26*st+.10*grit+.16*big-.42*cr-.34*off; mul=1.+.16*st+.13*grit+.30*big; mul*=1.-.42*cr; mul*=1.-.20*off;` },
  // 3 천: 굵은 실을 엮은 짜임과 보풀, 큰 구김
  { size: [0.30, 0.30], depth: 0.0030, code: `
    vec2 q=uv+vec2(noise(uv,ivec2(7),61),noise(uv,ivec2(7),62))*.004; vec2 p=q*44.,f=fract(p)-.5; float k=mod(floor(p.x)+floor(p.y),2.);
    float ux=sqrt(max(0.,1.-f.y*f.y*4.)),uy=sqrt(max(0.,1.-f.x*f.x*4.)); float A=ux*(.55+.45*cos(f.x*3.14)),B=uy*(.55+.45*cos(f.y*3.14)); float w=k<.5?max(A,B*.45):max(B,A*.45);
    float twist=k<.5?noise(q,ivec2(88,176),63):noise(q,ivec2(176,88),64); float fuzz=fbm(uv,ivec2(60),3,65),big=fbm(uv,ivec2(4),4,66); vec3 r=hash(ivec2(floor(k<.5?p.yy:p.xx)),ivec2(44),67);
    h=.18+.62*w+.12*twist+.10*fuzz+.12*big; mul=.52+.56*w+.16*twist+.20*fuzz+.30*big+.16*(r.x-.5);` },
  // 4 쇠: 망치 자국, 긁힘, 녹 얼룩
  { size: [0.55, 0.55], depth: 0.0028, code: `
    vec2 q=uv+vec2(noise(uv,ivec2(6),81),noise(uv,ivec2(6),82))*.02; vec4 a=cells(q,ivec2(15),83); float dent=smoothstep(.0,.75,a.x),big=fbm(uv,ivec2(4),5,84),pit=smoothstep(.20,.5,fbm(uv,ivec2(40),3,85));
    vec2 r1=vec2(uv.x+2.*uv.y,uv.y-2.*uv.x),r2=vec2(3.*uv.x-uv.y,uv.x+3.*uv.y); float s=smoothstep(.42,.60,noise(r1,ivec2(3,210),86))+smoothstep(.44,.60,noise(r2,ivec2(2,170),87))+.7*smoothstep(.40,.60,noise(uv,ivec2(3,240),88));
    h=.5+.34*dent-.18*s-.30*pit+.10*big; mul=.92+.16*dent+.42*big+.42*s-.36*pit;` },
  // 5 나무껍질: 깊게 터진 세로 골과 거친 판. x가 줄기 방향
  { size: [2.0, 1.0], depth: 0.062, code: `
    vec2 q=uv+vec2(fbm(uv,ivec2(5),4,101)*.05,fbm(uv,ivec2(4,6),4,102)*.085); float r1=abs(noise(q,ivec2(4,8),103)),r2=abs(noise(q,ivec2(9,21),104)),r3=abs(noise(q,ivec2(20,52),105));
    float plate=smoothstep(.0,.24,r1)*.62+smoothstep(.0,.22,r2)*.38,br=smoothstep(.0,.10,abs(noise(q,ivec2(17,7),106))),fin=fbm(q,ivec2(24,60),4,107),flake=noise(q,ivec2(12,90),108);
    h=.10+.60*plate*(.72+.28*br)+.14*smoothstep(.0,.2,r3)+.18*fin+.08*flake; mul=.34+.66*plate*(.78+.22*br)+.36*fin+.16*flake+.10*r3;` },
  // 6 가죽: 잔주름과 오톨도톨한 알갱이
  { size: [0.24, 0.24], depth: 0.0016, code: `
    vec2 q=uv+vec2(fbm(uv,ivec2(6),3,121),fbm(uv,ivec2(6),3,122))*.03; vec4 a=cells(q,ivec2(46),123); float big=fbm(uv,ivec2(4),5,124),cr=1.-smoothstep(.0,.07,abs(noise(q,ivec2(6,13),125))); float sc=smoothstep(.45,.6,noise(vec2(uv.x+2.*uv.y,uv.y-2.*uv.x),ivec2(3,60),126));
    h=.35+.45*smoothstep(.0,.35,a.y)+.22*big-.35*cr; mul=.84+.24*smoothstep(.0,.3,a.y)+.60*big; mul*=1.-.30*cr; mul+=.30*sc;` },
  // 7 암벽: 크고 작은 덩어리로 쪼개진 면과 깊은 금
  { size: [3.6, 3.6], depth: 0.24, code: `
    vec2 q=uv+vec2(fbm(uv,ivec2(5),5,141),fbm(uv,ivec2(5),5,142))*.075; float f=0.,amp=1.,ed=1.; ivec2 n=ivec2(4,3);
    for(int i=0;i<4;i++){ vec4 a=cells(q,n,143+i*3); f+=amp*((a.z-.5)*.55+a.w*.75); ed=min(ed,mix(1.,smoothstep(.0,i==0?.16:.22,a.y),amp*.9)); n=n*2+1; amp*=.46; }
    float fin=fbm(uv,ivec2(22),6,160),st=fbm(q,ivec2(3,16),4,161);
    h=.50+.36*f+.20*fin+.16*st-.22*(1.-ed); mul=1.02+.36*f+.52*fin+.26*st; mul*=mix(.56,1.,ed);` },
  // 8 흙길과 물가: 모래알과 박힌 자갈
  { size: [1.5, 1.5], depth: 0.030, code: `
    float fin=fbm(uv,ivec2(40),5,181),big=fbm(uv,ivec2(5),5,182),peb=0.,tone=0.; for(int i=0;i<2;i++){ ivec2 n=ivec2(i==0?16:37); vec4 a=cells(uv+fbm(uv,ivec2(12),2,183)*.008,n,184+i); float s=.34+.26*fract(a.z*17.); float on=step(i==0?.62:.50,a.z)*smoothstep(-.1,.2,big+.2); float b=on*(1.-smoothstep(.35,1.,a.x/s))*smoothstep(.0,.22,a.y); if(b>0.){ peb=max(peb,b*(i==0?.8:.28)); tone=fract(a.z*53.)-.35; } }
    h=.40+.11*fin+.24*big+.24*peb; mul=1.+.22*fin+.40*big; mul=mix(mul,1.26+.50*tone+.16*fin,smoothstep(.0,.25,peb));` },
  // 9 이끼와 잔디 뿌리: 폭신한 덩어리
  { size: [1.1, 1.1], depth: 0.026, code: `
    vec2 q=uv+vec2(fbm(uv,ivec2(8),3,201),fbm(uv,ivec2(8),3,202))*.03; vec4 a=cells(q,ivec2(22),203),b=cells(q,ivec2(61),204); float fin=fbm(uv,ivec2(90),3,205),big=fbm(uv,ivec2(4),4,206);
    h=.22+.42*(1.-a.x*a.x)+.22*(1.-b.x*b.x)+.16*fin+.16*big; mul=.36+.46*(1.-a.x*a.x)+.30*(1.-b.x*b.x)+.42*fin+.26*big;` },
  // 10 잔물결: 마루가 뾰족한 물결을 여러 방향으로 겹친 수면. 깊이는 크게 굽고 쓸 때 줄입니다
  { size: [5, 5], depth: 0.42, code: `
    vec2 q=uv+vec2(noise(uv,ivec2(3),301),noise(uv,ivec2(3),302))*.03; h=0.;
    for(int i=0;i<32;i++){ vec3 r=hash(ivec2(i,3),ivec2(64),303); float m=2.+pow(float(i)/32.,1.3)*26.,a=(r.x-.5)*2.7; vec2 k=floor(vec2(cos(a),sin(a))*m+.5); h+=exp(1.7*sin(6.2832*(dot(k,q)+r.y))-1.7)*1.3/m; }
    h=h*.34; mul=1.;` },
  // 11 풀 밑의 흙: 부서진 흙덩이, 잔뿌리와 마른 부스러기
  { size: [1.3, 1.3], depth: 0.060, code: `
    vec2 q=uv+vec2(fbm(uv,ivec2(7),4,321),fbm(uv,ivec2(7),4,322))*.05; vec4 a=cells(q,ivec2(11),323),b=cells(q,ivec2(27),324),c=cells(q,ivec2(64),325); float fin=fbm(uv,ivec2(50),4,326),big=fbm(uv,ivec2(4),5,327);
    float twig=0.; for(int i=0;i<3;i++){ vec2 r=i==0?vec2(uv.x+2.*uv.y,uv.y-2.*uv.x):i==1?vec2(3.*uv.x-uv.y,uv.x+3.*uv.y):vec2(uv.x-uv.y,uv.x+uv.y); twig=max(twig,smoothstep(.40,.52,noise(r+fbm(uv,ivec2(5),2,330)*.06,ivec2(7,90),328+i*5))); }
    h=.20+.26*(1.-a.x*a.x)*(.5+a.z)+.17*(1.-b.x*b.x)*(.4+b.z)+.08*(1.-c.x)+.12*fin+.22*big+.035*twig;
    mul=.40+.30*(1.-a.x*a.x)+.28*(1.-b.x*b.x)+.34*(c.z-.5)+.40*fin+.40*big; mul=mix(mul,1.25+.4*fin,twig*.35);` },
  // 12 물가 자갈: 크기가 다른 둥근 돌 세 겹. 큰 돌 사이를 작은 돌이 채웁니다
  { size: [2.4, 2.4], depth: 0.085, code: `
    vec2 q=uv+vec2(fbm(uv,ivec2(14),3,341),fbm(uv,ivec2(14),3,342))*.012; float fin=fbm(uv,ivec2(60),4,343); h=.06+.06*fin; mul=.30+.2*fin;
    for(int i=0;i<3;i++){ ivec2 n=ivec2(i==0?52:i==1?25:11); vec4 a=cells(q,n,344+i*7); float on=i==0?1.:step(i==1?.34:.52,a.z),e=min(a.y*1.05,(.64-a.x)*1.25); if(on>0.&&e>0.){ float d=sqrt(clamp(e/.46,0.,1.)),top=i==0?.16:i==1?.34:.62,t=fract(a.z*37.7),bh=top*(.28+.72*d)+.05*fin+a.w*top*.35; if(bh>h||i>0){ h=max(h,bh); mul=(.42+1.02*t+.42*fin)*smoothstep(-.05,.16,e); } } }` },
  // 13 켠 석회암: 평평하게 다듬은 면. 고운 알갱이와 얼룩, 얇게 벗겨진 자리, 실금, 드문 잔구멍
  { size: [1.7, 1.7], depth: 0.0080, code: `
    vec2 q=uv+vec2(fbm(uv,ivec2(6),5,361),fbm(uv,ivec2(6),5,362))*.05; float big=fbm(uv,ivec2(3),6,363),med=fbm(q,ivec2(11),6,364),fin=fbm(uv,ivec2(64),5,365),spk=noise(uv,ivec2(340),366);
    float sp=fbm(q,ivec2(5),6,367),spall=smoothstep(.10,.15,sp)*.6+smoothstep(.25,.29,sp)*.4; // 겉이 얇게 벗겨져 한 단 낮은 자리
    float tool=noise(vec2(uv.x+2.*uv.y,uv.y-2.*uv.x),ivec2(14,96),369)*smoothstep(.0,.3,noise(uv,ivec2(5),370))*(1.-spall);
    float hair=(1.-smoothstep(.0,.020,abs(fbm(q,ivec2(4),5,373))))*smoothstep(.10,.35,noise(uv,ivec2(4),374));
    vec4 a=cells(q,ivec2(58),371); float pit=(1.-smoothstep(.06,.30,a.x+.25*fin))*step(.84,a.z);
    h=.68+.10*big+.22*med+.26*fin+.12*tool-.22*spall*(1.+.5*fin)-.22*hair-.22*pit; mul=1.02+.42*big+.46*med+.46*fin+.22*spk+.12*tool; mul*=1.-.13*spall; mul*=1.-.26*hair; mul*=1.-.20*pit;` },
  // 14 쪼갠 바위 면: 결을 따라 층지게 떨어진 자리, 패이고 솟은 덩어리, 망치에 떨어져 나간 조각 자국
  { size: [2.6, 2.6], depth: 0.042, code: `
    vec2 q=uv+vec2(fbm(uv,ivec2(6),5,381),fbm(uv,ivec2(6),5,382))*.06; float big=fbm(uv,ivec2(6),4,383),med=fbm(q,ivec2(15),5,384),fin=fbm(uv,ivec2(70),5,385);
    float x=(fbm(q,ivec2(4),6,386)+.10*med)*6.+20.,fx=fract(x),led=(floor(x)+fx*.30+smoothstep(.76,.98,fx)*.70-20.)/6.; vec4 a=cells(q,ivec2(13),387); float scar=step(.55,a.z)*(1.-smoothstep(.15,.62,a.x));
    h=.52+.46*led+.50*big+.17*med+.040*fin-.10*scar*(.6+a.w); mul=1.+.20*led+.16*big+.20*med+.30*fin-.04*scar+.14*smoothstep(.70,.90,fx)*(1.-smoothstep(.95,1.,fx));` },
  // 15 삭은 나무: 결을 따라 깊게 패인 골, 결을 가로질러 토막 난 금, 부스러져 나간 자리. x가 결 방향
  { size: [1.2, 0.5], depth: 0.015, code: `
    vec2 q=uv; q.y+=fbm(uv,ivec2(3,4),4,401)*.05; float g1=noise(q,ivec2(2,22),402),g2=noise(q,ivec2(6,70),403),fin=fbm(uv,ivec2(40,60),4,404);
    float a=1.-smoothstep(.0,.20,abs(noise(q,ivec2(2,13),405))),b=1.-smoothstep(.0,.22,abs(noise(q,ivec2(5,37),406)));
    float cut=(1.-smoothstep(.0,.07,abs(noise(q,ivec2(16,7),407))))*smoothstep(.0,.3,noise(uv,ivec2(5,4),408)),gone=smoothstep(.08,.28,fbm(q,ivec2(5,9),5,409));
    h=.72+.16*g1+.12*g2+.14*fin-.40*a-.20*b-.20*cut-.26*gone*(1.+fin); mul=1.02+.30*g1+.26*g2+.44*fin; mul*=1.-.50*a; mul*=1.-.26*b; mul*=1.-.34*cut; mul*=1.-.22*gone;` },
];
export const TEX = { wood: 0, stone: 1, plaster: 2, cloth: 3, iron: 4, bark: 5, leather: 6, cliff: 7, soil: 8, moss: 9, ripple: 10, loam: 11, pebble: 12, slab: 13, riven: 14, rot: 15 };
const f = n => Number(n).toFixed(4);
// 셰이더에서 쓰는 무늬 크기: SZ_wood 같은 이름
const SIZES = Object.entries(TEX).map(([k, i]) => `const vec2 SZ_${k}=vec2(${LAYERS[i].size.map(f)}); const float TX_${k}=${f(i)};`).join('\n');

// 결과 요철을 읽는 공통 함수. m은 미터 단위 좌표
export const DETAIL = /* glsl */`
#ifndef DETAIL_FN
#define DETAIL_FN
uniform highp sampler2DArray uTex;
${SIZES}
vec4 tx(vec2 m,float layer,vec2 size){ return texture(uTex,vec3(m/size,layer)); }
vec2 slope(vec4 t){ return (t.yz-.502)*5.; }
// 면 위의 좌표 m을 따라 기울어진 만큼 법선을 돌립니다
vec3 bend(vec3 n,vec3 eye,vec2 m,vec2 s){
  vec3 q0=dFdx(eye),q1=dFdy(eye),p1=cross(q1,n),p0=cross(n,q0); vec2 a=dFdx(m),b=dFdy(m); vec3 T=p1*a.x+p0*b.x,B=p1*a.y+p0*b.y;
  float d=max(dot(T,T),dot(B,B)); return d<1e-20?n:normalize(n-(T*s.x+B*s.y)*inversesqrt(d));
}
// 세 방향에서 비춰 합친 질감. 돌려주는 값 (밝기, 높이), G는 그 공간에서의 기울기
vec2 tri3(vec3 p,vec3 n,float layer,vec2 size,out vec3 G){
  vec3 w=pow(abs(n),vec3(5.)); w/=w.x+w.y+w.z; vec4 a=tx(p.zy,layer,size),b=tx(p.xz,layer,size),c=tx(p.xy,layer,size); vec2 sa=slope(a),sb=slope(b),sc=slope(c);
  G=vec3(0.,sa.y,sa.x)*w.x+vec3(sb.x,0.,sb.y)*w.y+vec3(sc,0.)*w.z; G-=n*dot(G,n); return a.xw*w.x+b.xw*w.y+c.xw*w.z;
}
#endif
`;

const BASE = /* glsl */`precision highp float; precision highp int;
vec3 hash(ivec2 i,ivec2 per,int seed){ i=((i%per)+per)%per; uvec3 v=uvec3(i,seed)*1664525u+1013904223u; v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y; return vec3(v>>8u)/16777215.; }
float gr(ivec2 i,ivec2 per,int s,vec2 d){ float a=hash(i,per,s).x*6.2832; return dot(vec2(cos(a),sin(a)),d); }
float noise(vec2 uv,ivec2 per,int s){ vec2 p=uv*vec2(per),i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); ivec2 c=ivec2(i); return 1.5*mix(mix(gr(c,per,s,f),gr(c+ivec2(1,0),per,s,f-vec2(1,0)),u.x),mix(gr(c+ivec2(0,1),per,s,f-vec2(0,1)),gr(c+ivec2(1,1),per,s,f-vec2(1,1)),u.x),u.y); }
float fbm(vec2 uv,ivec2 per,int oct,int s){ float r=0.,a=.55; for(int k=0;k<oct;k++){ r+=a*noise(uv,per,s+k*131); per*=2; a*=.52; } return r; }
// 돌멩이 같은 칸: x 가운데까지 거리, y 옆 칸과의 경계까지, z 칸마다 다른 값, w 칸마다 다르게 기운 면
vec4 cells(vec2 uv,ivec2 per,int s){ vec2 p=uv*vec2(per),i=floor(p),f=p-i,bd=vec2(0); float d1=9.,d2=9.,id=0.; vec2 tilt=vec2(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 r=hash(ivec2(i)+ivec2(x,y),per,s); vec2 d=vec2(x,y)+.08+.84*r.xy-f; float l=length(d); if(l<d1){d2=d1;d1=l;bd=d;id=r.z;tilt=hash(ivec2(i)+ivec2(x,y),per,s+71).xy-.5;}else d2=min(d2,l); } return vec4(d1,d2-d1,id,dot(bd,tilt)*1.6); }
`;

export function bakeTextures(renderer, S = 1024) {
  const opt = { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping };
  const raw = new THREE.WebGLRenderTarget(S, S, { ...opt, type: THREE.HalfFloatType }), out = new THREE.WebGLArrayRenderTarget(S, S, LAYERS.length, opt), t = out.texture;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = false;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(); quad.frustumCulled = false; sc.add(quad);
  const vs = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', mats = [], old = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  const draw = (fragmentShader, uniforms, target, layer) => { const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader, uniforms, depthTest: false, depthWrite: false }); mats.push(m); quad.material = m; renderer.setRenderTarget(target, layer); renderer.render(sc, cam); };
  LAYERS.forEach((L, i) => {
    draw(`${BASE} varying vec2 vUv; void main(){ vec2 uv=vUv; float h=.5,mul=1.; ${L.code} gl_FragColor=vec4(h,mul,0.,1.); }`, {}, raw, 0);
    // 높이에서 기울기를 재고, 주위보다 낮은 곳은 그늘로 어둡게 합니다
    draw(`varying vec2 vUv; uniform sampler2D src; const vec2 size=vec2(${L.size.map(f)}); const float S=${f(S)},D=${f(L.depth)}; float H(vec2 o){return texture2D(src,vUv+o/S).x;}
      void main(){ vec2 c=texture2D(src,vUv).xy; vec2 g=vec2(H(vec2(1,0))-H(vec2(-1,0)),H(vec2(0,1))-H(vec2(0,-1)))*.5*S/size*D; float low=0.;
      for(int r=1;r<=3;r++)for(int k=0;k<8;k++){ float a=float(k)*.7854+float(r)*.4,q=${f(S / 1024)}*float(r*r)*2.4; low+=max(0.,H(vec2(cos(a),sin(a))*q)-c.x)/24.; }
      float ao=1./(1.+low*5.); gl_FragColor=vec4(clamp(c.y*ao*.5,.015,1.),clamp(g/5.+.502,0.,1.),clamp(c.x,0.,1.)); }`, { src: { value: raw.texture } }, out, i);
  });
  // 멀리서도 깜빡이지 않게 작은 판을 만듭니다 (배열 그림은 three가 대신해 주지 않아서 직접 합니다)
  const gl = renderer.getContext(); renderer.setRenderTarget(null); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(t).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  renderer.toneMapping = old; for (const m of mats) m.dispose(); raw.dispose(); quad.geometry.dispose(); return t;
}
