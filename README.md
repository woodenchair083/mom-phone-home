# 엄마 폰 첫 화면

부모님 새 스마트폰에 깔 생활 서비스를 GenRank AI 답변 언급 순위 근거와 함께 골라,
큰 글씨 설치 순서표로 인쇄·공유하는 웹앱입니다. GenRank 개발·영상 공모전 2027 개발 부문 출품작.

- 화면 표기: 출처: GenRank.com
- 순위는 품질·판매 순위가 아니라 AI 답변에 자주 등장한 순서입니다.

## 실행

```bash
python3 -m http.server 8000   # http://localhost:8000
```

정적 사이트입니다. `index.html`, `styles.css`, `app.js`, `data/snapshot.json`, `og.png`를 서빙하면 됩니다.
스냅샷을 갱신한 뒤에는 `node scripts/prerender.mjs`를 실행해 영역별 후보·출처·설치 링크를 첫 HTML에 다시 렌더링하세요.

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
- [ ] 1차 제출 후 심사평 반영, 마감 2027-01-11 23:59 전 최종 제출
