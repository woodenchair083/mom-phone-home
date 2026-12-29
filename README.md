# 엄마 폰 첫 화면

부모님 새 스마트폰에 깔 생활 서비스를 GenRank AI 답변 언급 순위 근거와 함께 골라,
큰 글씨 설치 순서표로 인쇄·공유하는 웹앱입니다. GenRank 개발·영상 공모전 2027 개발 부문 출품작.

- 화면 표기: 출처: GenRank.com
- 순위는 품질·판매 순위가 아니라 AI 답변에 자주 등장한 순서입니다.

## 실행

```bash
python3 -m http.server 8000   # http://localhost:8000
```

정적 사이트입니다. `index.html`, 영역별 페이지(`banking.html` 등 6개), `styles.css`, `app.js`, `data/snapshot.json`, `og.png`, `mobile-preview.png`, `sitemap.xml`, `robots.txt`를 서빙하면 됩니다.
스냅샷을 갱신한 뒤에는 `node scripts/prerender.mjs`를 실행해 첫 HTML의 후보·분석과 영역별 페이지를 다시 렌더링하세요.

## 부모님 화면 설계 기준

- 본문 20px, 첫 제목 44px(휴대폰 폭 36px), 순서표 앱 이름 26px
- 글자 #111111 / 배경 #fffdf7 고대비, 강조 버튼 #b3261e 배경에 흰 글자
- 영역 버튼 최소 높이 96px, 주요 버튼 글자 24px·위아래 여백 20px, 체크 상자 30×30px
- 키보드 초점 4px 테두리, 휴대폰 폭(560px 이하) 한 줄 배치 + 아래 고정 시작 버튼

![휴대폰 폭 첫 화면 미리보기](mobile-preview.png)

## 데이터에서 찾은 사실

첫 화면 "AI 추천과 현실의 차이" 코너는 스냅샷 수치에서 직접 계산합니다. 연락 영역 상위 3개가 모두 해외 서비스이고 카카오톡이 실제 4위라는 점, 영역별 1위 언급률 격차, 은행 1·2위 동률을 근거로, 순위만 따라 깔면 안 되는 이유를 보여줍니다. 후보마다 붙인 "부모님 난이도"는 연락 상대·기존 계좌·자동결제 부담을 기준으로 한 자체 판단입니다.

## 자동 갱신

`.github/workflows/weekly-snapshot.yml`이 매주 월요일 10:00 KST에 스냅샷을 수집하고 정적 HTML을 다시 렌더링해, 바뀐 경우에만 커밋합니다. 저장소 Secrets에 `GENRANK_API_KEY`를 등록해야 동작하며, 키는 화면·저장소에 노출되지 않습니다.

## 데이터 수집 (GenRank API)

- 베이스 URL: `https://www.genrank.com/api/v2` (전부 GET, `language=ko` 필수)
- 인증: `Authorization: Bearer <키>` — 키는 서버에서만 사용, 브라우저에 넣지 않습니다.
- 사용 경로: `/runs`, `/categories`, `/categories/{key}/rankings`, `/categories/{key}/matrix`, `/categories/{key}/questions`
- 순위는 주 1회 바뀌므로 응답을 JSON 스냅샷으로 저장해 서빙합니다.

```bash
GENRANK_API_KEY=<발급받은 키> node scripts/collect.mjs --list  # 카테고리 key 확인
GENRANK_API_KEY=<발급받은 키> node scripts/collect.mjs         # data/snapshot.json 갱신
```

`data/snapshot.json`은 2026-12-20 주 측정 실제 데이터입니다. mentions/attempts는 최근 4주 카테고리 질문 전체 집계입니다.

## 배포

- Vercel: 저장소 연결 후 프레임워크 "Other", 출력 디렉터리 루트 그대로 배포.
- Cloudflare Pages: 빌드 명령 없음, 출력 디렉터리 `/`.
- API 키는 배포 환경에도 넣지 않습니다(스냅샷만 서빙).

## AI 코딩 도구 사용 범위 (제출 기재 문안)

> 이 작품의 코드(화면, 스타일, 수집 스크립트)와 문안은 AI 코딩 도구(Muse)를 사용해 작성했고,
> 아이디어 선정·검토·최종 판단은 출품자가 했습니다. 데이터는 GenRank.com API 응답을 사용합니다.

## 제출물 체크리스트

- [x] 공모 등록 후 API 키 발급
- [x] 카테고리 key 매핑 후 실제 스냅샷 수집
- [x] 배포 주소 공개 (첫 HTML에 영역별 후보·출처 링크 정적 렌더링, og 이미지 포함)
- [x] GitHub 공개 저장소 + 커밋 주소 (API 키 미포함 확인)
- [x] 시연 영상 주소 (YouTube 공개)
- [x] 작품 이름·설명 + AI 도구 사용 범위 기재 (1차 제출 완료)
- [x] 화면 "출처: GenRank.com" 표기 확인
- [x] 재심사 심사평 반영 (영역별 별도 주소, 디자인 근거, 한 달 뒤 점검, AI 추천과 현실의 차이, 부모님 난이도, 주간 갱신 워크플로)
- [ ] 개선본 배포 후 제출 폼 커밋 주소를 최신으로 바꿔 재제출, 마감 2027-01-11 23:59 전 최종 제출
