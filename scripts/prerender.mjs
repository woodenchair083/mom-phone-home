// data/snapshot.json을 첫 HTML과 영역별 별도 페이지에 정적 렌더링합니다.
// 검색·심사 도구가 스크립트 없이 읽어도 후보, 근거, 출처·설치 링크, 분석을 볼 수 있게 합니다.
// 사용법: node scripts/prerender.mjs   (스냅샷 갱신 후 실행)
import { readFile, writeFile, mkdir } from "node:fs/promises";

const SITE = "https://woodenchair083.github.io/mom-phone-home/";
const data = JSON.parse(await readFile("data/snapshot.json", "utf8"));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const term = (name) => encodeURIComponent(name.replace(/\s*\(.*?\)\s*/g, "").trim());
const installLinks = (name) =>
  `<span class="install"><a href="https://play.google.com/store/search?q=${term(name)}&amp;c=apps" target="_blank" rel="noopener">플레이스토어에서 설치</a>` +
  `<a href="https://apps.apple.com/kr/search?term=${term(name)}" target="_blank" rel="noopener">앱스토어에서 설치</a></span>`;
const ease = (c) => c.parentEase ? ` <strong class="ease">부모님 난이도: ${esc(c.parentEase)}</strong> — ${esc(c.parentEaseReason)}.` : "";

// 앱별 별도 주소용 슬러그 (후보 18개 + 기본 앱 카카오톡)
const APP_SLUGS = {
  "카카오뱅크": "kakaobank", "토스뱅크": "tossbank", "KB국민은행": "kb-bank",
  "컬리 (Kurly)": "kurly", "쿠팡": "coupang", "배달의민족": "baemin",
  "넷플릭스": "netflix", "TVING": "tving", "쿠팡플레이": "coupang-play",
  "네이버 지도": "naver-map", "티맵": "tmap", "구글 지도": "google-maps",
  "굿닥": "goodoc", "닥터나우": "doctor-now", "똑닥": "ddockddock",
  "WhatsApp Messenger": "whatsapp", "Signal": "signal", "Discord": "discord",
  "카카오톡": "kakaotalk",
};
const slugOf = (name) => APP_SLUGS[name] || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "app";
const appHref = (name, prefix = "") => `${prefix}apps/${slugOf(name)}.html`;

// AI 추천과 부모님 현실의 괴리 지수 (0~100). app.js와 같은 식.
// 지수 = 60 × 언급 가중 난이도 부담(쉬움 0, 보통 0.5, 과함 1) + 40 × (1 − 1위 언급률)
// 앞 항은 "AI가 자주 추천하는 앱일수록 부모님께 어려운가", 뒤 항은 "AI 추천이 갈리는가"를 잽니다.
const EASE_W = { "쉬움": 0, "보통": 0.5, "과함": 1 };
function gapIndex(area) {
  const tot = area.candidates.reduce((n, c) => n + c.mentions, 0) || 1;
  const burden = area.candidates.reduce((n, c) => n + c.mentions * (EASE_W[c.parentEase] ?? 0.5), 0) / tot;
  const topRate = area.candidates[0] ? area.candidates[0].mentions / area.candidates[0].attempts : 0;
  return Math.round(60 * burden + 40 * (1 - topRate));
}
const gapLabel = (g) => g >= 60 ? "괴리가 큼" : g >= 40 ? "괴리 중간" : "괴리 작음";
// 앱 단위 괴리 기여도 = 언급률 × 난이도 부담. 자주 추천될수록, 어려울수록 큽니다.
const appGap = (c) => Math.round((c.mentions / c.attempts) * 100 * (EASE_W[c.parentEase] ?? 0.5));

// app.js의 insight()와 같은 규칙 — 스냅샷 수치에서 해석 문장을 만듭니다.
const josa = (name, withFinal, withoutFinal) => { const c = name.trim().at(-1); return c >= "가" && c <= "힣" && (c.charCodeAt(0) - 0xac00) % 28 !== 0 ? withFinal : withoutFinal; };
function insight(area) {
  const [a, b] = area.candidates;
  if (!a || !b) return "";
  const gap = a.mentions - b.mentions;
  const rate = Math.round((a.mentions / a.attempts) * 100);
  let s;
  if (gap <= 2) s = `1위 ${a.name}${josa(a.name,"과","와")} 2위 ${b.name}의 언급 차이가 ${gap}번뿐이라 사실상 동률이에요. 부모님이 이미 쓰던 곳이 있으면 그쪽을 먼저 고르세요.`;
  else if (rate < 35) s = `1위 ${a.name}도 언급률이 ${rate}%라 AI 추천이 한곳으로 모이지 않는 영역이에요. 순위보다 부모님께 익숙한 곳을 우선하세요.`;
  else if (gap >= 20) s = `1위 ${a.name}${josa(a.name,"이","가")} 2위보다 ${gap}번 더 언급돼, AI 추천이 한곳으로 모이는 영역이에요.`;
  else s = `1위 ${a.name}의 언급률은 ${rate}%예요. 2위와 ${gap}번 차이니, 부모님 사용 습관에 맞춰 골라도 좋아요.`;
  if (area.defaultApp) s += ` 다만 이 영역 상위권은 해외 서비스라 부모님께는 과할 수 있어요. 그래서 ${area.defaultApp.name}${josa(area.defaultApp.name,"을","를")} 실제 순위(${area.defaultApp.rank}위)와 함께 기본 앱으로 따로 넣어드립니다.`;
  return s;
}

function candidateItems(area, prefix = "") {
  const items = [];
  if (area.defaultApp) {
    const c = area.defaultApp;
    const rate = Math.round((c.mentions / c.attempts) * 100);
    items.push(`<li><strong><a href="${appHref(c.name, prefix)}">${esc(c.name)}</a> (기본 앱)</strong> — AI 언급 순위는 이 영역 ${c.rank}위, 최근 4주 ${c.attempts}번 중 ${c.mentions}번(${rate}%) 언급. 순위와 상관없이 순서표 맨 앞에 넣습니다.${ease(c)} 처음 할 일: ${esc(c.firstTask)}. 주의: ${esc(c.caution)}. ${installLinks(c.name)}</li>`);
  }
  for (const c of area.candidates) {
    const rate = Math.round((c.mentions / c.attempts) * 100);
    items.push(`<li><strong>${c.rank}위 <a href="${appHref(c.name, prefix)}">${esc(c.name)}</a></strong> — “${esc(c.question)}” 등 이 영역 질문들에 AI 답변이 최근 4주 ${c.attempts}번 중 ${c.mentions}번(${rate}%) 언급했어요.${ease(c)} 처음 할 일: ${esc(c.firstTask)}. 주의: ${esc(c.caution)}. ${installLinks(c.name)}</li>`);
  }
  return items;
}
function areaSection(area, heading = "h3", prefix = "") {
  return `<section class="static-area" id="${area.key}">
    <${heading}>${esc(area.label)} — ${esc(area.description)}</${heading}>
    <p class="insight">괴리 지수 ${gapIndex(area)} — ${gapLabel(gapIndex(area))}. ${esc(insight(area))}</p>
    <ol>${candidateItems(area, prefix).join("\n    ")}</ol>
    <p class="source">출처: GenRank.com · ${esc(data.meta.measuredWeek)} 주 측정 · <a href="${esc(area.genrankUrl)}" target="_blank" rel="noopener">GenRank에서 ${esc(area.label)} 원본 순위 보기</a> · <a href="${prefix}${area.key}.html">${esc(area.label)}만 따로 보기</a></p>
  </section>`;
}

// 영역을 가로지르는 분석: 스냅샷 수치에서 직접 계산합니다.
function realityBlock() {
  const byKey = Object.fromEntries(data.areas.map((a) => [a.key, a]));
  const msg = byKey.messaging, shop = byKey.shopping, health = byKey.health, bank = byKey.banking;
  const top = (a) => a.candidates[0];
  const rate = (c) => Math.round((c.mentions / c.attempts) * 100);
  const facts = [];
  if (msg?.defaultApp) {
    const d = msg.defaultApp, t = top(msg);
    facts.push(`<li><strong>연락 영역은 AI 추천과 한국 부모님 현실이 가장 어긋납니다.</strong> 상위 3개가 모두 해외 서비스(${msg.candidates.map((c) => `${esc(c.name)} ${c.mentions}/${c.attempts}번·${rate(c)}%`).join(", ")})이고, 가족 연락에 사실상 필수인 ${esc(d.name)}은 실제 ${d.rank}위(${d.mentions}/${d.attempts}번·${rate(d)}%)입니다. 1위와의 차이는 ${t.mentions - d.mentions}번이라, 순위만 따라 깔면 정작 연락할 상대가 없는 앱부터 깔게 됩니다. 그래서 이 순서표는 ${esc(d.name)}을 순위와 상관없이 맨 앞에 둡니다.</li>`);
  }
  if (shop && health) facts.push(`<li><strong>AI 추천이 모이는 영역과 갈리는 영역이 뚜렷합니다.</strong> ${esc(health.label)} 1위 ${esc(top(health).name)}은 언급률 ${rate(top(health))}%로 한곳에 모이지만, ${esc(shop.label)} 1위 ${esc(top(shop).name)}은 ${rate(top(shop))}%에 그칩니다. 갈리는 영역일수록 순위보다 부모님이 이미 쓰던 곳을 우선하는 편이 낫습니다.</li>`);
  if (bank) { const [a, b] = bank.candidates; facts.push(`<li><strong>${esc(bank.label)} 1·2위는 사실상 동률입니다.</strong> ${esc(a.name)} ${a.mentions}번, ${esc(b.name)} ${b.mentions}번으로 차이가 ${a.mentions - b.mentions}번뿐입니다. 새 계좌를 만들기보다 기존 계좌가 있는 은행 앱부터 까는 것이 부모님께 쉽습니다.</li>`); }
  const easyCount = data.areas.flatMap((a) => a.candidates).filter((c) => c.parentEase === "쉬움").length;
  const hard = data.areas.flatMap((a) => a.candidates.map((c) => ({ a, c }))).filter(({ c }) => c.parentEase === "과함");
  facts.push(`<li><strong>순위 후보 ${data.areas.length * 3}개 중 부모님께 바로 쉬운 것은 ${easyCount}개뿐입니다.</strong> 각 후보에 붙인 “부모님 난이도”는 언급 순위가 아니라, 연락 상대가 있는지·기존 계좌나 주소 등록만으로 시작하는지·자동결제와 인증 절차를 챙겨야 하는지를 기준으로 매긴 자체 판단입니다.${hard.length ? ` 과함으로 표시한 후보는 ${hard.map(({ a, c }) => `${esc(a.label)}의 ${esc(c.name)}`).join(", ")}입니다.` : ""}</li>`);
  const gapRows = [...data.areas].sort((x, y) => gapIndex(y) - gapIndex(x)).map((a) => {
    const g = gapIndex(a);
    return `<tr><td><a href="${a.key}.html">${esc(a.label)}</a></td><td><strong>${g}</strong> ${gapLabel(g)}</td><td><span class="gap-bar" aria-hidden="true"><span style="width:${g}%"></span></span></td><td>${a.candidates.map((c) => `${esc(c.name)} ${esc(c.parentEase)}`).join(" · ")}</td></tr>`;
  }).join("\n      ");
  const worst = data.areas.flatMap((a) => a.candidates.map((c) => ({ a, c })))
    .sort((x, y) => appGap(y.c) - appGap(x.c)).slice(0, 4)
    .map(({ a, c }) => `<a href="${appHref(c.name)}">${esc(c.name)}</a>(${esc(a.label)}, 괴리 기여 ${appGap(c)})`).join(", ");
  facts.push(`<li><strong>그래서 영역마다 “괴리 지수”를 계산했습니다.</strong> 지수 = 60 × 언급 가중 난이도 부담(쉬움 0, 보통 0.5, 과함 1) + 40 × (1 − 1위 언급률)입니다. 앞 항은 AI가 자주 추천하는 앱일수록 부모님께 어려운지를, 뒤 항은 AI 추천 자체가 갈리는지를 잽니다. 앱 단위 괴리 기여도가 가장 큰 후보는 ${worst}입니다. 지수가 큰 영역일수록 순위표가 아니라 세팅 순서와 난이도를 먼저 봐야 합니다.</li>`);
  return `<!--REALITY:START-->
  <section class="reality" aria-label="AI 추천과 현실의 차이">
    <h2>AI 추천과 현실의 차이 — 괴리 지수</h2>
    <p class="lead">GenRank 순위를 그대로 따라 깔면 안 되는 이유를, 같은 데이터 안에서 찾았습니다.</p>
    <table class="gap-table">
      <caption>영역별 괴리 지수 (0~100, 클수록 AI 추천과 부모님 현실이 어긋남)</caption>
      <thead><tr><th>영역</th><th>괴리 지수</th><th aria-hidden="true"></th><th>후보 난이도</th></tr></thead>
      <tbody>
      ${gapRows}
      </tbody>
    </table>
    <ul>${facts.join("\n    ")}</ul>
    <p class="source">출처: GenRank.com · ${esc(data.meta.measuredWeek)} 주 측정, 최근 4주 AI 답변 언급 집계. 부모님 난이도는 이 페이지의 자체 기준입니다.</p>
  </section>
  <!--REALITY:END-->`;
}

const nav = data.areas.map((a) => `<a href="${a.key}.html">${esc(a.label)}</a>`).join("");
const block = `<!--STATIC:START-->
  <section class="static-list" aria-label="영역별 후보와 근거">
    <h2>영역별 후보와 근거</h2>
    <p class="lead">고르기 전에 전체 후보와 근거를 먼저 볼 수 있어요. 순위는 품질 순위가 아니라 AI 답변에 자주 등장한 순서입니다. 영역 이름을 누르면 그 영역만 따로 열리는 페이지로 갑니다.</p>
    <nav class="chips" aria-label="영역별 페이지">${nav}</nav>
  ${data.areas.map((a) => areaSection(a)).join("\n  ")}
  </section>
  <!--STATIC:END-->`;

let html = await readFile("index.html", "utf8");
html = html.replace(/<!--STATIC:START-->[\s\S]*?<!--STATIC:END-->/, block);
if (!html.includes("static-list")) throw new Error("STATIC 마커를 찾지 못했습니다");
html = html.replace(/<!--REALITY:START-->[\s\S]*?<!--REALITY:END-->/, realityBlock());
if (!html.includes("AI 추천과 현실의 차이")) throw new Error("REALITY 마커를 찾지 못했습니다");
await writeFile("index.html", html);

// 영역별 별도 페이지: 각자 제목·설명·og·canonical을 갖습니다.
for (const area of data.areas) {
  const title = `${area.label} 앱 고르기 — 엄마 폰 첫 화면`;
  const desc = `부모님 새 폰 ${area.label} 후보 ${area.candidates.map((c) => c.name).join(", ")}의 AI 답변 언급 근거, 부모님 난이도, 설치 링크. 출처: GenRank.com ${data.meta.measuredWeek} 주 측정.`;
  const others = data.areas.filter((a) => a.key !== area.key)
    .map((a) => `<a href="${a.key}.html">${esc(a.label)}</a>`).join("");
  const page = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${area.key}.html">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:url" content="${SITE}${area.key}.html">
<meta property="og:image" content="${SITE}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${SITE}og.png">
<link rel="stylesheet" href="styles.css">
</head>
<body>
<header class="top">
  <p class="brand"><a href="index.html">엄마 폰 첫 화면</a></p>
  <p class="source">출처: <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener">GenRank.com</a> · ${esc(data.meta.measuredWeek)} 주 측정</p>
</header>
<main>
  <p class="eyebrow">부모님 새 폰 설치 순서표</p>
  <h1>${esc(area.label)} 앱, 뭘 깔아 드릴까요?</h1>
  <p class="lead">${esc(area.description)}. 아래 후보는 AI 답변에 자주 등장한 순서이며, 좋은 앱 순위가 아닙니다.</p>
  <p><a class="start-link" href="index.html?area=${area.key}">이 영역부터 순서표 만들기</a></p>
  ${areaSection(area, "h2")}
  <nav class="chips" aria-label="다른 영역 페이지">${others}</nav>
  <p><a href="index.html">전체 영역으로 돌아가기</a></p>
</main>
<footer>
  <p>출처: <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener">GenRank.com</a> — AI 답변 언급 순위 데이터를 사용합니다. 순위는 주 1회 갱신되며 이 페이지는 수집 시점 스냅샷입니다.</p>
</footer>
</body>
</html>
`;
  await writeFile(`${area.key}.html`, page);
}

// 앱별 별도 페이지: 후보 18개 + 기본 앱. 각자 제목·설명·og·canonical을 갖습니다.
await mkdir("apps", { recursive: true });
const appPages = [];
for (const area of data.areas) {
  const entries = [...(area.defaultApp ? [{ ...area.defaultApp, isDefault: true }] : []),
    ...area.candidates.map((c) => ({ ...c, isDefault: false }))];
  for (const c of entries) {
    const slug = slugOf(c.name);
    const rate = Math.round((c.mentions / c.attempts) * 100);
    const title = `${c.name} 부모님 폰에 깔아도 될까요? — 엄마 폰 첫 화면`;
    const desc = `${area.label} AI 언급 ${c.rank}위 ${c.name}: 최근 4주 ${c.attempts}번 중 ${c.mentions}번(${rate}%) 언급, 부모님 난이도 ${c.parentEase}, 괴리 기여 ${appGap(c)}. 처음 할 일과 설치 링크. 출처: GenRank.com ${data.meta.measuredWeek} 주 측정.`;
    const siblings = entries.filter((x) => x.name !== c.name)
      .map((x) => `<a href="${slugOf(x.name)}.html">${esc(x.name)}</a>`).join("");
    const page = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}apps/${slug}.html">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:url" content="${SITE}apps/${slug}.html">
<meta property="og:image" content="${SITE}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${SITE}og.png">
<link rel="stylesheet" href="../styles.css">
</head>
<body>
<header class="top">
  <p class="brand"><a href="../index.html">엄마 폰 첫 화면</a></p>
  <p class="source">출처: <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener">GenRank.com</a> · ${esc(data.meta.measuredWeek)} 주 측정</p>
</header>
<main>
  <p class="eyebrow">${esc(area.label)} · ${c.isDefault ? "기본 앱" : `AI 언급 ${c.rank}위`}</p>
  <h1>${esc(c.name)}, 부모님 폰에 깔아도 될까요?</h1>
  <p class="lead">${c.isDefault
    ? `AI 언급 순위는 ${area.label} ${c.rank}위지만, 가족 연락에 사실상 필수라 순위와 상관없이 설치 순서표 맨 앞에 넣는 기본 앱입니다.`
    : `AI 답변에 자주 등장한 순서로 ${area.label} ${c.rank}위 후보입니다. 좋은 앱 순위가 아니라 언급 순위입니다.`}</p>
  <section class="card">
    <h2>근거</h2>
    <p class="evidence">“${esc(c.question)}” 등 이 영역 질문들에 AI 답변이 최근 4주 ${c.attempts}번 중 ${c.mentions}번(${rate}%) 언급했어요.
    <span class="bar" aria-hidden="true"><span style="width:${rate}%"></span></span>
    (${esc(data.meta.measuredWeek)} 주 측정, 출처: GenRank.com)
    <a href="${esc(area.genrankUrl)}" target="_blank" rel="noopener">GenRank에서 ${esc(area.label)} 원본 순위 보기</a></p>
    <p class="ease-line"><strong>부모님 난이도: ${esc(c.parentEase)}</strong> — ${esc(c.parentEaseReason)}</p>
    <p><strong>괴리 기여 ${appGap(c)}</strong> (언급률 ${rate}% × 난이도 부담 ${EASE_W[c.parentEase] ?? 0.5}). ${esc(area.label)} 영역 괴리 지수는 ${gapIndex(area)}(${gapLabel(gapIndex(area))})입니다. 자주 추천될수록, 부모님께 어려울수록 이 값이 커집니다.</p>
    <p>깔고 나서 처음 할 일: ${esc(c.firstTask)}</p>
    <p class="note">주의: ${esc(c.caution)}</p>
    ${installLinks(c.name)}
  </section>
  <p><a class="start-link" href="../index.html?area=${area.key}">30분 세팅 순서표에 넣기</a></p>
  <h2>${esc(area.label)} 다른 후보</h2>
  <nav class="chips" aria-label="같은 영역 다른 앱">${siblings}</nav>
  <p><a href="../${area.key}.html">${esc(area.label)} 영역 전체 보기</a> · <a href="../index.html">전체 영역으로 돌아가기</a> · <a href="../changes.html">주간 변경 내역</a></p>
</main>
<footer>
  <p>출처: <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener">GenRank.com</a> — AI 답변 언급 순위 데이터를 사용합니다. 순위는 주 1회 갱신되며 이 페이지는 수집 시점 스냅샷입니다.</p>
</footer>
</body>
</html>
`;
    await writeFile(`apps/${slug}.html`, page);
    appPages.push(`apps/${slug}.html`);
  }
}

// 주간 변경 내역: data/previous.json이 있으면 지난주와 비교하고, 없으면 그 사실을 그대로 적습니다.
// 수집 스크립트가 새 스냅샷을 쓰기 전에 기존 스냅샷을 data/previous.json으로 보관합니다.
let prevData = null;
try { prevData = JSON.parse(await readFile("data/previous.json", "utf8")); } catch (e) { /* 첫 수집 전 */ }
let changesBody;
if (!prevData || prevData.meta.measuredWeek === data.meta.measuredWeek) {
  changesBody = `<p class="lead">아직 비교할 지난주 스냅샷이 없습니다.</p>
  <p>현재 스냅샷은 ${esc(data.meta.measuredWeek)} 주 측정입니다. 매주 월요일 10:00(KST) 수집이 돌면 직전 스냅샷을 보관해, 다음 수집부터 이 페이지에 영역별 순위 변동과 새로 들어온 후보가 자동으로 표시됩니다. 없는 변화를 지어내지 않기 위해, 비교 대상이 생기기 전까지는 이 안내만 둡니다.</p>
  <p>지금 확인할 수 있는 것: <a href="index.html">영역별 후보와 괴리 지수</a>, 각 영역의 GenRank 원본 순위 링크.</p>`;
} else {
  const rows = [];
  for (const area of data.areas) {
    const prevArea = prevData.areas.find((a) => a.key === area.key);
    if (!prevArea) continue;
    for (const c of area.candidates) {
      const p = prevArea.candidates.find((x) => x.name === c.name);
      if (!p) rows.push(`<li><strong>${esc(area.label)}에 ${esc(c.name)} 새로 진입</strong> — ${c.rank}위, 언급 ${c.mentions}/${c.attempts}번.</li>`);
      else if (p.rank !== c.rank || p.mentions !== c.mentions)
        rows.push(`<li><strong>${esc(area.label)} ${esc(c.name)}</strong> — 순위 ${p.rank}위 → ${c.rank}위, 언급 ${p.mentions}번 → ${c.mentions}번.</li>`);
    }
    for (const p of prevArea.candidates)
      if (!area.candidates.some((c) => c.name === p.name))
        rows.push(`<li><strong>${esc(area.label)}에서 ${esc(p.name)} 후보에서 빠짐</strong> — 지난주 ${p.rank}위였습니다.</li>`);
  }
  changesBody = `<p class="lead">${esc(prevData.meta.measuredWeek)} 주 → ${esc(data.meta.measuredWeek)} 주 비교입니다.</p>
  ${rows.length ? `<ul>${rows.join("\n  ")}</ul>` : "<p>이번 주에는 후보 순위와 언급 횟수에 변화가 없습니다.</p>"}`;
}
const changesPage = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>주간 변경 내역 — 엄마 폰 첫 화면</title>
<meta name="description" content="GenRank 주간 순위 갱신에 따른 부모님 폰 후보 순위 변동과 새로 들어온 앱. 출처: GenRank.com">
<link rel="canonical" href="${SITE}changes.html">
<meta property="og:title" content="주간 변경 내역 — 엄마 폰 첫 화면">
<meta property="og:description" content="지난주와 비교한 영역별 순위 변동. 출처: GenRank.com">
<meta property="og:type" content="article">
<meta property="og:url" content="${SITE}changes.html">
<meta property="og:image" content="${SITE}og.png">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="styles.css">
</head>
<body>
<header class="top">
  <p class="brand"><a href="index.html">엄마 폰 첫 화면</a></p>
  <p class="source">출처: <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener">GenRank.com</a> · ${esc(data.meta.measuredWeek)} 주 측정</p>
</header>
<main>
  <p class="eyebrow">매주 다시 확인할 이유</p>
  <h1>주간 변경 내역</h1>
  ${changesBody}
  <nav class="chips" aria-label="영역별 페이지">${nav}</nav>
  <p><a href="index.html">30분 세팅 순서표 만들기로 돌아가기</a></p>
</main>
<footer>
  <p>출처: <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener">GenRank.com</a> — 순위는 주 1회 갱신되며, 수집 후 이 페이지가 자동으로 다시 계산됩니다.</p>
</footer>
</body>
</html>
`;
await writeFile("changes.html", changesPage);

const urls = [SITE, ...data.areas.map((a) => `${SITE}${a.key}.html`), `${SITE}changes.html`,
  ...appPages.map((p) => `${SITE}${p}`)];
await writeFile("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`);
await writeFile("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);
console.log(`정적 렌더링 완료: index.html ${html.length}자, 영역 페이지 ${data.areas.length}개, 앱 페이지 ${appPages.length}개, 변경 내역 1개, sitemap ${urls.length}개 주소`);
