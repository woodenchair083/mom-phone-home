const $ = (s) => document.querySelector(s);
let data, chosenAreas = [], picks = [], idx = 0;

function show(id) {
  for (const s of ["#step-areas", "#step-pick", "#step-sheet", "#step-print"])
    $(s).hidden = s !== id;
  window.scrollTo(0, 0);
}

async function init() {
  try {
    const res = await fetch("data/snapshot.json");
    if (!res.ok) throw new Error(res.status);
    data = await res.json();
  } catch (e) {
    $("#error").hidden = false;
    $("#error").textContent = "데이터를 불러오지 못했어요. 잠시 후 다시 열어주세요.";
    return;
  }
  $("#week").textContent = data.meta.measuredWeek;
  $("#mock-note").hidden = !data.meta.isMock;
  const box = $("#areas");
  for (const area of data.areas) {
    const b = document.createElement("button");
    b.className = "area"; b.setAttribute("aria-pressed", "false");
    b.innerHTML = `${area.label}<small>${area.description}</small>`;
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
}

$("#to-pick").onclick = () => { idx = 0; picks = []; renderPick(); };
$("#skip").onclick = next;
$("#restart").onclick = () => location.href = location.pathname;
$("#print").onclick = () => { renderPrint(); show("#step-print"); };
$("#back").onclick = () => show("#step-sheet");
$("#share").onclick = async () => {
  const sheet = picks.map((p) => `${p.area.key}:${encodeURIComponent(p.cand.name)}`).join(",");
  const url = `${location.origin}${location.pathname}?sheet=${sheet}`;
  if (navigator.share) await navigator.share({ title: "엄마 폰 첫 화면 설치 순서표", url });
  else { await navigator.clipboard.writeText(url); $("#share").textContent = "링크를 복사했어요"; }
};

function renderPick() {
  const area = chosenAreas[idx];
  show("#step-pick");
  $("#progress").textContent = `${idx + 1} / ${chosenAreas.length} 영역`;
  $("#pick-title").textContent = area.label;
  $("#pick-desc").textContent = area.description + " — 하나만 골라주세요.";
  const box = $("#candidates"); box.innerHTML = "";
  if (area.defaultApp) {
    const c = area.defaultApp;
    const div = document.createElement("div"); div.className = "card default";
    div.innerHTML = `<p class="badge">기본 앱 — 순위와 상관없이 먼저 설치</p>
      <h3>${c.name}</h3>
      <p>가족·지인과 연락하려면 사실상 필수라, 아래 순위 후보와 따로 순서표 맨 앞에 넣어드립니다.</p>
      <p class="evidence">솔직히 말씀드리면 AI 언급 순위는 이 영역 ${c.rank}위예요. “${c.question}” 등 이 영역 질문들에 AI 답변이 최근 4주 ${c.attempts}번 중 ${c.mentions}번 언급했어요. (${data.meta.measuredWeek} 주 측정, 출처: GenRank.com)
      <a href="${area.genrankUrl}" target="_blank" rel="noopener">GenRank 원본 보기</a></p>
      <p>깔고 나서 처음 할 일: ${c.firstTask}</p>
      <p class="note">아래 후보는 추가로 쓰고 싶을 때만 고르세요. 건너뛰어도 카카오톡은 순서표에 들어갑니다.</p>`;
    box.appendChild(div);
  }
  for (const c of area.candidates) {
    const div = document.createElement("div"); div.className = "card";
    div.innerHTML = `<h3>${c.name}</h3>
      <p class="evidence">“${c.question}” 등 이 영역 질문들에 AI 답변이 최근 4주 ${c.attempts}번 중 ${c.mentions}번 언급했어요. (${data.meta.measuredWeek} 주 측정, 출처: GenRank.com)
      <a href="${area.genrankUrl}" target="_blank" rel="noopener">GenRank 원본 보기</a></p>
      <p>깔고 나서 처음 할 일: ${c.firstTask}</p>`;
    const b = document.createElement("button"); b.className = "primary";
    b.textContent = `${c.name} 고르기`;
    b.onclick = () => { picks.push({ area, cand: c }); next(); };
    div.appendChild(b); box.appendChild(div);
  }
}
function next() { idx++; idx < chosenAreas.length ? renderPick() : renderSheet(); }

function sheetItems(list) {
  // 기본 앱(카카오톡)은 고른 영역·공유 링크와 상관없이 항상 맨 앞에
  const defaults = data.areas.filter((a) => a.defaultApp)
    .map((a) => ({ area: a, cand: a.defaultApp, isDefault: true }));
  return [...defaults, ...picks].map((p) => `<li><label><input type="checkbox" class="check">${p.cand.name}${p.isDefault ? " (기본 앱)" : ""}
    <span class="sub">${p.area.label}${p.isDefault ? " · 순위와 상관없이 먼저 설치" : ""} · 처음 할 일: ${p.cand.firstTask}</span>
    <span class="warn">주의: ${p.cand.caution}</span></label></li>`).join("");
}
function renderSheet() { $("#sheet").innerHTML = sheetItems(); show("#step-sheet"); }
function renderPrint() { $("#print-list").innerHTML = sheetItems(); }

init();
