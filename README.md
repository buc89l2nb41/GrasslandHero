# 초원의 용사 (GrasslandHero)

한손검과 방패를 든 용사가 강이 흐르는 초원 마을에서 몬스터를 잡는 웹 게임입니다. Three.js와 Vite로 만들었습니다.

## 실행

Node.js 22.12 이상이 필요합니다.

```sh
npm ci
npm run dev      # http://localhost:5187
npm run build    # dist/ 에 배포용 파일 생성
```

## 폴더

- `src/` 게임 코드
- `public/` 게임이 불러오는 모델, 지도, 이펙트
- `assets/` 지도 원본 (게임에는 `public/map`의 구운 결과만 사용)
- `tools/` 지도를 굽고 살펴보는 스크립트

## 배포

Vercel에서 이 저장소를 가져오면 `vercel.json` 설정대로 빌드됩니다. 환경 변수는 없습니다.
