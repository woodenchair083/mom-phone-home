// GenRank API 스냅샷 수집 스크립트 (서버/로컬에서만 실행)
// 사용법: GENRANK_API_KEY=<발급받은 키> node scripts/collect.mjs
// 키는 환경변수로만 읽습니다. 코드·저장소·배포 사이트에 키를 넣지 마세요.
import { writeFile, readFile } from "node:fs/promises";

const KEY = process.env.GENRANK_API_KEY;
if (!KEY) {
  console.error("GENRANK_API_KEY 환경변수가 없습니다. 키 발급 후 다시 실행하세요.");
  process.exit(1);
}
const BASE = "https://www.genrank.com/api/v2";

async function get(path, params = {}) {
  const url = new URL(BASE + path);
  url.searchParams.set("language", "ko");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${KEY}` } });
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}

// 생활 영역 -> GenRank 카테고리 key 매핑.
// 키 발급 후 `node scripts/collect.mjs --list` 로 카테고리를 확인해 채우세요.
const AREA_CATEGORIES = {
  banking: "services-financial-banks",
  shopping: "services-food",
  video: "software-entertainment-videostreaming",
  transport: "software-lifestyle-navigation",
  health: "software-health-telemedicine",
  messaging: "software-social-messaging",
};
// 영역별 대표 질문 (questions 응답에서 고른 active 질문)
const AREA_QUESTIONS = {
  banking: "주거래 은행 어디가 좋아?",
  shopping: "새벽배송 장보기 어디가 좋아?",
  video: "가장 좋은 영상 스트리밍 앱은?",
  transport: "대중교통 길찾기 앱 뭐가 좋아?",
  health: "병원 진료 예약이나 접수 앱 추천해 줘",
  messaging: "가장 좋은 메신저 앱은?",
};

if (process.argv.includes("--list")) {
  const cats = await get("/categories");
  console.log(JSON.stringify(cats, null, 2));
  process.exit(0);
}

const runs = await get("/runs");
console.log("측정 실행 상태:", JSON.stringify(runs).slice(0, 500));

const prev = JSON.parse(await readFile("data/snapshot.json", "utf8"));
const areas = [];
for (const area of prev.areas) {
  const categoryKey = AREA_CATEGORIES[area.key];
  if (!categoryKey) {
    console.warn(`[건너뜀] ${area.label}: 카테고리 key 미지정 — 기존 스냅샷 유지`);
    areas.push(area);
    continue;
  }
  const rankings = await get(`/categories/${categoryKey}/rankings`);
  const matrix = await get(`/categories/${categoryKey}/matrix`);
  const prevByName = Object.fromEntries(area.candidates.map((c) => [c.name, c]));
  const totals = Object.fromEntries(matrix.rows.map((r) => [r.name, r.total]));
  const candidates = rankings.rankings.slice(0, 3).map((r) => ({
    name: r.name, rank: r.rank,
    mentions: totals[r.name]?.mentions ?? 0,
    attempts: totals[r.name]?.trials ?? 0,
    question: AREA_QUESTIONS[area.key],
    firstTask: prevByName[r.name]?.firstTask ?? "로그인하고 기본 설정 마치기",
    caution: prevByName[r.name]?.caution ?? "인증번호는 누구에게도 알려주지 않기",
    parentEase: prevByName[r.name]?.parentEase ?? "보통",
    parentEaseReason: prevByName[r.name]?.parentEaseReason ?? "설치 뒤 처음 할 일을 같이 확인해 주세요",
  }));
  // 기본 앱(예: 카카오톡)은 순위 후보와 분리해 실제 순위·언급 수치만 갱신
  let defaultApp = area.defaultApp;
  if (defaultApp) {
    const r = rankings.rankings.find((x) => x.name === defaultApp.name);
    if (r) defaultApp = { ...defaultApp, rank: r.rank,
      mentions: totals[r.name]?.mentions ?? 0,
      attempts: totals[r.name]?.trials ?? 0,
      question: AREA_QUESTIONS[area.key] };
  }
  areas.push({ ...area, categoryKey, candidates, defaultApp, weekStart: rankings.week_start,
    genrankUrl: `https://www.genrank.com/ko-kr/c/${categoryKey}` });
}

// 측정 주는 rankings 응답의 week_start를 우선 사용합니다(영역마다 같아야 정상).
const measuredWeek = areas.find((a) => a.weekStart)?.weekStart ?? prev.meta.measuredWeek;
for (const a of areas) delete a.weekStart;
const snapshot = {
  meta: { source: "GenRank.com", measuredWeek,
          collectedAt: new Date().toISOString(), language: "ko",
          note: prev.meta.note },
  areas,
};
// 주간 변경 내역 비교용: 새 스냅샷을 쓰기 전에 직전 스냅샷을 보관합니다.
if (prev.meta.measuredWeek !== measuredWeek)
  await writeFile("data/previous.json", JSON.stringify(prev, null, 2));
await writeFile("data/snapshot.json", JSON.stringify(snapshot, null, 2));
console.log("data/snapshot.json 저장 완료");
