# 2027 만다라트 차트 · Name That Channel

Name That Channel 멤버용 만다라트 차트 웹 페이지입니다.

👉 **바로 쓰기: https://jinhoops.github.io/ntc-mandalart/**

- **81칸 기본** / **21칸 간단** 두 가지 모드
- 가운데 블록의 세부 목표 ↔ 바깥 블록 가운데 칸 자동 연동
- 6가지 배경 테마(기본·줄공책·모눈종이·다이어리·벚꽃·미니멀), 5가지 글씨체, 캐릭터 선택(꿈돌이·랜더스·없음)
- 입력할 때마다 **브라우저(localStorage)에 자동 저장** — 서버 전송 없음
- 이미지(PNG) 저장, 백업 파일(JSON) 내보내기/불러오기, 인쇄/PDF
- 초기화·불러오기 후 되돌리기, 다른 탭 수정 내용 자동 반영

캐릭터: 대전광역시 꿈씨 패밀리(공공 이용 캐릭터)

## 개발

```bash
npm install
npm run dev      # 로컬 개발
npm run build    # dist/ 빌드
```

`main` 브랜치에 푸시하면 GitHub Actions가 GitHub Pages로 배포합니다.
