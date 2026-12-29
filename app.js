const $ = (s) => document.querySelector(s);
const SAVE_KEY = "momPhoneSheetV1";
let data, chosenAreas = [], picks = [], idx = 0, checks = new Set();

function show(id) {
  for (const s of ["#step-areas", "#step-pick", "#step-sheet", "#step-print"])
    $(s).hidden = s !== id;
  window.scrollTo(0, 0);
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const term = (name) => encodeURIComponent(name.replace(/\s*\(.*?\)\s*/g, "").trim());
const installLinks = (name) =>
  `<span class="install"><a href="https://play.google.com/store/search?q=${term(name)}&c=apps" target="_blank" rel="noopener">플레이스토어에서 설치</a>` +
  `<a href="https://apps.apple.com/kr/search?term=${term(name)}" target="_blank" rel="noopener">앱스토어에서 설치</a></span>`;

// scripts/prerender.mjs의 insight()와 같은 규칙 — 스냅샷 수치에서 해석 문장을 만듭니다.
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

function save(done) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      areas: chosenAreas.map((a) => a.key), idx, done: !!done,
      picks: picks.map((p) => ({ area: p.area.key, cand: p.cand.name })),
      checks: [...checks], savedAt: new Date().toISOString(),
    }));
  } catch (e) { /* 저장 공간이 없으면 조용히 넘어감 */ }
}
function loadSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; }
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }

async function init() {
  try {
    const res = await fetch("data/snapshot.json");
    if (!res.ok) throw new Error(res.status);
    data = await res.json();
  } catch (e) {
    $("#areas").innerHTML = "";
    $("#error").hidden = false;
    return;
  }
  $("#week").textContent = data.meta.measuredWeek;
  const box = $("#areas"); box.innerHTML = "";
  if (!data.areas.length) {
    box.innerHTML = `<p class="empty">지금은 보여드릴 후보가 없어요. 잠시 후 다시 열어주세요.</p>`;
    return;
  }
  for (const area of data.areas) {
    const b = document.createElement("button");
    b.className = "area"; b.setAttribute("aria-pressed", "false");
    b.innerHTML = `${esc(area.label)}<small>${esc(area.description)}</small>`;
    b.onclick = () => {
      const on = b.getAttribute("aria-pressed") === "true";
      b.setAttribute("aria-pressed", String(!on));
      chosenAreas = on ? chosenAreas.filter((a) => a !== area) : [...chosenAreas, area];
      $("#to-pick").disabled = chosenAreas.length === 0;
      $("#to-pick").textContent = chosenAreas.length
        ? `${chosenAreas.length}개 영역 후보 보기` : "고른 영역으로 후보 보기";
    };
    box.appendChild(b);
  }
  // 영역 페이지에서 들어온 경우 그 영역을 미리 선택
  const wantArea = new URLSearchParams(location.search).get("area");
  if (wantArea) {
    const area = data.areas.find((a) => a.key === wantArea);
    if (area) {
      chosenAreas = [area];
      const btn = [...box.children][data.areas.indexOf(area)];
      btn?.setAttribute("aria-pressed", "true");
      $("#to-pick").disabled = false;
      $("#to-pick").textContent = `${area.label} 후보 보기`;
    }
  }
  // 공유 링크로 들어온 경우 순서표 복원
  const q = new URLSearchParams(location.search).get("sheet");
  if (q !== null) {
    picks = q.split(",").filter(Boolean).map((pair) => {
      const [ak, name] = pair.split(":");
      const area = data.areas.find((a) => a.key === ak);
      const cand = area?.candidates.find((c) => c.name === decodeURIComponent(name || ""));
      return area && cand ? { area, cand } : null;
    }).filter(Boolean);
    return renderSheet(); // 기본 앱은 picks가 비어도 순서표에 들어감
  }
  // 지난번 선택이 남아 있으면 이어서 하기 안내
  const saved = loadSave();
  if (saved && (saved.picks?.length || saved.areas?.length)) {
    $("#resume").hidden = false;
    $("#resume-detail").textContent = saved.done
      ? `완성한 순서표(앱 ${saved.picks.length}개 선택)가 저장돼 있어요.`
      : `${saved.areas.length}개 영역 중 ${Math.min(saved.idx + 1, saved.areas.length)}번째까지 고르던 중이었어요.`;
    $("#resume-go").onclick = () => {
      chosenAreas = saved.areas.map((k) => data.areas.find((a) => a.key === k)).filter(Boolean);
      picks = saved.picks.map((p) => {
        const area = data.areas.find((a) => a.key === p.area);
        const cand = area?.candidates.find((c) => c.name === p.cand);
        return area && cand ? { area, cand } : null;
      }).filter(Boolean);
      checks = new Set(saved.checks || []);
      idx = Math.min(saved.idx || 0, chosenAreas.length);
      $("#resume").hidden = true;
      if (saved.done || idx >= chosenAreas.length) renderSheet(); else renderPick();
    };
    $("#resume-clear").onclick = () => { clearSave(); $("#resume").hidden = true; };
  }
}

$("#to-pick").onclick = () => { idx = 0; picks = []; checks = new Set(); save(false); renderPick(); };
$("#skip").onclick = next;
$("#restart").onclick = () => { clearSave(); location.href = location.pathname; };
$("#retry").onclick = () => location.reload();
$("#print").onclick = () => { renderPrint(); show("#step-print"); };
$("#back").onclick = () => show("#step-sheet");
$("#share").onclick = async () => {
  const sheet = picks.map((p) => `${p.area.key}:${encodeURIComponent(p.cand.name)}`).join(",");
  const url = `${location.origin}${location.pathname}?sheet=${sheet}`;
  if (navigator.share) await navigator.share({ title: "엄마 폰 첫 화면 설치 순서표", url });
  else { await navigator.clipboard.writeText(url); $("#share").textContent = "링크를 복사했어요"; }
};

function easeLine(c) {
  return c.parentEase ? `<p class="ease-line"><strong>부모님 난이도: ${esc(c.parentEase)}</strong> — ${esc(c.parentEaseReason)}</p>` : "";
}
function evidence(area, c) {
  const rate = Math.round((c.mentions / c.attempts) * 100);
  return `<p class="evidence">“${esc(c.question)}” 등 이 영역 질문들에 AI 답변이 최근 4주 ${c.attempts}번 중 ${c.mentions}번(${rate}%) 언급했어요.
    <span class="bar" aria-hidden="true"><span style="width:${rate}%"></span></span>
    (${esc(data.meta.measuredWeek)} 주 측정, 출처: GenRank.com)
    <a href="${esc(area.genrankUrl)}" target="_blank" rel="noopener">GenRank 원본 보기</a></p>`;
}

function renderPick() {
  const area = chosenAreas[idx];
  show("#step-pick");
  $("#progress").textContent = `${idx + 1} / ${chosenAreas.length} 영역`;
  $("#progress-fill").style.width = `${((idx + 1) / chosenAreas.length) * 100}%`;
  $("#pick-title").textContent = area.label;
  $("#pick-desc").textContent = area.description + " — 하나만 골라주세요.";
  $("#pick-insight").textContent = insight(area);
  const box = $("#candidates"); box.innerHTML = "";
  if (area.defaultApp) {
    const c = area.defaultApp;
    const div = document.createElement("div"); div.className = "card default";
    div.innerHTML = `<p class="badge">기본 앱 — 순위와 상관없이 먼저 설치</p>
      <h3>${esc(c.name)}</h3>
      <p>가족·지인과 연락하려면 사실상 필수라, 아래 순위 후보와 따로 순서표 맨 앞에 넣어드립니다.</p>
      <p class="evidence">솔직히 말씀드리면 AI 언급 순위는 이 영역 ${c.rank}위예요.</p>
      ${evidence(area, c)}
      ${easeLine(c)}
      <p>깔고 나서 처음 할 일: ${esc(c.firstTask)}</p>
      ${installLinks(c.name)}
      <p class="note">아래 후보는 추가로 쓰고 싶을 때만 고르세요. 건너뛰어도 카카오톡은 순서표에 들어갑니다.</p>`;
    box.appendChild(div);
  }
  if (!area.candidates.length) {
    box.innerHTML += `<p class="empty">이 영역은 지금 보여드릴 후보가 없어요. 건너뛰기를 눌러 다음 영역으로 가주세요.</p>`;
  }
  for (const c of area.candidates) {
    const div = document.createElement("div"); div.className = "card";
    div.innerHTML = `<p class="rank">${c.rank}위</p><h3>${esc(c.name)}</h3>
      ${evidence(area, c)}
      ${easeLine(c)}
      <p>깔고 나서 처음 할 일: ${esc(c.firstTask)}</p>
      ${installLinks(c.name)}`;
    const b = document.createElement("button"); b.className = "primary";
    b.textContent = `${c.name} 고르기`;
    b.onclick = () => { picks.push({ area, cand: c }); next(); };
    div.appendChild(b); box.appendChild(div);
  }
}
function next() {
  idx++;
  if (idx < chosenAreas.length) { save(false); renderPick(); }
  else renderSheet();
}

function sheetItems() {
  // 기본 앱(카카오톡)은 고른 영역·공유 링크와 상관없이 항상 맨 앞에
  const defaults = data.areas.filter((a) => a.defaultApp)
    .map((a) => ({ area: a, cand: a.defaultApp, isDefault: true }));
  return [...defaults, ...picks].map((p) => `<li><label><input type="checkbox" class="check" data-name="${esc(p.cand.name)}"${checks.has(p.cand.name) ? " checked" : ""}>${esc(p.cand.name)}${p.isDefault ? " (기본 앱)" : ""}
    <span class="sub">${esc(p.area.label)}${p.isDefault ? " · 순위와 상관없이 먼저 설치" : ""} · 처음 할 일: ${esc(p.cand.firstTask)}</span>
    <span class="warn">주의: ${esc(p.cand.caution)}</span></label>
    <span class="no-print">${installLinks(p.cand.name)}</span></li>`).join("");
}
function renderSheet() {
  $("#sheet").innerHTML = sheetItems();
  $("#sheet-empty").hidden = picks.length > 0;
  for (const el of document.querySelectorAll("#sheet .check")) {
    el.onchange = () => {
      el.checked ? checks.add(el.dataset.name) : checks.delete(el.dataset.name);
      save(true);
    };
  }
  for (const el of document.querySelectorAll(".monthly-check")) {
    el.checked = checks.has(el.dataset.name);
    el.onchange = () => {
      el.checked ? checks.add(el.dataset.name) : checks.delete(el.dataset.name);
      save(true);
    };
  }
  const savedAt = loadSave()?.savedAt;
  if (savedAt) {
    const d = new Date(savedAt); d.setMonth(d.getMonth() + 1);
    $("#monthly-date").textContent = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일쯤, 부모님과 같이 아래를 확인해 보세요. 체크는 이 기기에 저장됩니다.`;
  }
  save(true);
  show("#step-sheet");
}
function renderPrint() { $("#print-list").innerHTML = sheetItems(); }

init();
