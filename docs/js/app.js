import { createEngine } from "./engine.js";
import { hbar, heatStyle, bindTooltips, esc, lineChart, spark } from "./charts.js";
import { buildDeck } from "./deck.js";
import { startTour } from "./tour.js";

const $ = (s, r = document) => r.querySelector(s);
const view = $("#view");
const pct = (v, d = 0) => (v == null || !isFinite(v) ? "–" : (v * 100).toFixed(d) + "%");
const fmtN = (v) => (v == null ? "–" : Math.round(v).toLocaleString("en-US"));
const pts = (v) => (v > 0 ? "+" : "") + Math.round(v * 100) + " pts";
const TABS = ["overview", "engines", "prompts", "competitors", "citations", "accuracy", "launches", "answers", "actions", "method"];
const ECOL = ["var(--e1)", "var(--e2)", "var(--e3)", "var(--e4)"];

let E;
const state = { engine: "all", window: 4, branded: "unbranded", tab: "overview", cat: "all", ansEngine: "all", ansPrompt: "all" };
try { Object.assign(state, JSON.parse(localStorage.getItem("asv-state") || "{}"), { tab: "overview" }); } catch { /* storage unavailable */ }
const save = () => { try { localStorage.setItem("asv-state", JSON.stringify({ engine: state.engine, window: state.window, branded: state.branded })); } catch { /* ignore */ } };
const F = (x = {}) => ({ engine: state.engine, window: state.window, branded: state.branded, ...x });
const wkLabel = (w) => E.weekDate(w).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const roll3 = (a) => a.map((_, i) => { const xs = a.slice(Math.max(0, i - 2), i + 1).filter((v) => v != null); return xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : null; });
const engName = () => (state.engine === "all" ? "all four engines" : E.engines.find((e) => e.id === state.engine).name);

async function init() {
  E = createEngine(await (await fetch("data/visibility.json")).json());
  $("#ctl-engine").innerHTML = `<option value="all">All engines</option>` + E.engines.map((e) => `<option value="${e.id}">${e.name}</option>`).join("");
  $("#ctl-engine").value = state.engine; $("#ctl-window").value = String(state.window); $("#ctl-branded").value = state.branded;
  $("#controls").addEventListener("change", () => { state.engine = $("#ctl-engine").value; state.window = +$("#ctl-window").value; state.branded = $("#ctl-branded").value; save(); render(); });
  $("#controls").addEventListener("submit", (e) => e.preventDefault());
  addEventListener("hashchange", route);
  route();
  startTour(E);
}
function route() {
  const h = location.hash.slice(1);
  state.tab = TABS.includes(h) ? h : "overview";
  document.querySelectorAll("#tabs a").forEach((a) => (a.dataset.tab === state.tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  render();
}
function render() {
  view.innerHTML = { overview, engines, prompts, competitors, citations, accuracy, launches, answers, actions, method }[state.tab]();
  bindTooltips(view);
  wire();
}

// ---------------------------------------------------------------------------
function kpis() {
  const s = E.summary(F());
  const c = (k, v, d, cls = "") => `<div class="kpi ${cls}"><span class="k">${k}</span><span class="v">${v}</span><span class="d">${d}</span></div>`;
  const ch = s.prevVisibility == null ? "" : `${pts(s.visibility - s.prevVisibility)} vs prior ${state.window} weeks${s.change.sig ? "" : " (within noise)"}`;
  return `<section class="kpis">
    ${c(state.branded === "unbranded" ? "Visibility, unbranded questions" : "Visibility, all questions", pct(s.visibility), `<span class="ci">95% CI ${pct(s.ci[0])}–${pct(s.ci[1])}</span> · ${ch}`, "post")}
    ${c("Share of voice", pct(s.sov), "of all tracked-brand mentions")}
    ${c("Mentioned first", pct(s.firstRate), `average position ${s.avgPos ? s.avgPos.toFixed(1) : "–"} when mentioned`)}
    ${c("Answers with a wrong claim", pct(s.wrongRate), "of answers that mention Acme")}
    ${c("Citations to Acme's site", pct(s.ownedShare), "of all sources cited")}
  </section>`;
}
function trendChart(f = {}) {
  const wk = E.weekly(F({ window: 26, ...f }));
  const series = wk.map((e, i) => ({ name: e.name, color: ECOL[i], values: e.series })).filter((x) => state.engine === "all" || x.name === E.engines.find((e) => e.id === state.engine).name);
  return `<div class="line-chart">${lineChart(series, { labels: Array.from({ length: E.W }, (_, w) => wkLabel(w)), events: E.events.map((ev) => ({ i: ev.week, label: ev.short })) })}</div>`;
}
function overview() {
  const s = E.summary(F());
  const recs = E.recommendations(F()).slice(0, 3);
  return `${kpis()}
  <section class="panel">
    <div class="panel-head"><h2>How often AI answers mention Acme Flow</h2><p>Share of answers that mention Acme, by engine and week, ${state.branded === "unbranded" ? "on questions that don't name Acme" : "on all questions"}. Each point is 3 samples per question. Dashed lines mark Acme content launches.</p></div>
    ${trendChart()}
  </section>
  <div class="grid-2">
    <section class="panel"><div class="panel-head"><h2>Share of voice</h2><p>${state.window} weeks, ${engName()}. Share of answers that mention each brand.</p></div>
      ${hbar(s.brands.map((b) => ({ label: b.name, value: b.visibility, display: pct(b.visibility), tip: `<b>${esc(b.name)}</b><br>In ${pct(b.visibility)} of answers · ${pct(b.sov)} share of voice<br>Mentioned first in ${pct(b.firstRate)}` })), { max: 1 })}
    </section>
    <section class="panel"><div class="panel-head"><h2>Top actions</h2><a href="#actions">All actions and the deck →</a></div><div class="recs">${recs.map(recCard).join("")}</div></section>
  </div>`;
}

function engines() {
  const rows = E.byEngine(F({ engine: "all" }));
  return `
  <section class="panel">
    <div class="panel-head"><h2>By engine</h2><p>Last ${state.window} weeks. Engines that search the web as they answer pick up new pages within days; engines that lean on training data can take a month or more.</p></div>
    <div class="tbl-wrap"><table><thead><tr><th>Engine</th><th class="n">Visibility</th><th class="n">95% CI</th><th class="n">Change</th><th class="n">Share of voice</th><th class="n">Mentioned first</th><th class="n">Avg position</th><th class="n">Wrong claims</th><th class="n">Answers</th></tr></thead>
    <tbody>${rows.map((e, i) => `<tr><td><span class="engine-dot" style="background:${ECOL[i]}"></span><b>${esc(e.name)}</b></td><td class="n">${pct(e.visibility)}</td><td class="n ci">${pct(e.ci[0])}–${pct(e.ci[1])}</td>
      <td class="n">${e.prevVisibility == null ? "–" : `<span class="${e.change.sig ? (e.visibility > e.prevVisibility ? "won" : "lost") : "muted"}">${pts(e.visibility - e.prevVisibility)}</span>`}</td>
      <td class="n">${pct(e.sov)}</td><td class="n">${pct(e.firstRate)}</td><td class="n">${e.avgPos ? e.avgPos.toFixed(1) : "–"}</td><td class="n">${pct(e.wrongRate)}</td><td class="n">${fmtN(e.answers)}</td></tr>`).join("")}</tbody></table></div>
    <p class="small muted" style="margin-top:8px">Change compares with the ${state.window} weeks before; grey means it's within sampling noise.</p>
  </section>
  <section class="panel"><div class="panel-head"><h2>Weekly visibility by engine</h2></div>${trendChart()}</section>`;
}

const STATUS = { won: "Acme leads", contested: "Contested", lost: "Competitor wins", absent: "Acme absent", branded: "Names Acme" };
function prompts() {
  let rows = E.promptTable(F({ branded: "all" }));
  if (state.cat !== "all") rows = rows.filter((p) => p.category === state.cat);
  const counts = {};
  E.promptTable(F({ branded: "all" })).forEach((p) => (counts[p.status] = (counts[p.status] || 0) + 1));
  return `
  <section class="panel">
    <div class="panel-head"><h2>Who wins each buyer question</h2><p>${E.prompts.length} questions buyers ask, ${state.window} weeks, ${engName()}. Several came straight from the Win/Loss Engine's buyer language. Click a question to read the answers.</p></div>
    <div class="chips" role="group" aria-label="Category">
      <button class="chip" data-cat="all" aria-pressed="${state.cat === "all"}">All</button>
      ${E.categories.map((c) => `<button class="chip" data-cat="${c.id}" aria-pressed="${state.cat === c.id}">${esc(c.label)}</button>`).join("")}
    </div>
    <p class="small muted" style="margin:10px 0">${Object.entries(STATUS).map(([k, v]) => `${v}: <b>${counts[k] || 0}</b>`).join(" · ")}</p>
    <div class="tbl-wrap"><table><thead><tr><th>Question</th><th>Status</th><th class="n">Acme</th><th>Leading competitor</th><th class="n">Acme vs. leader</th><th class="n">Acme position</th><th>Most-cited sources</th></tr></thead>
    <tbody>${rows.map((p) => `<tr role="button" tabindex="0" data-prompt="${p.id}" style="cursor:pointer">
      <td><b>${esc(p.text)}</b><span class="sub">${esc(E.CAT[p.category].label)} · from ${esc(p.origin)}</span></td>
      <td><span class="status ${p.status}">${STATUS[p.status]}</span></td>
      <td class="n">${pct(p.us.visibility)}</td><td>${esc(p.comp.name)} <span class="muted">${pct(p.comp.visibility)}</span></td>
      <td class="n ${p.gap > 0.25 ? "lost" : ""}">${p.branded ? "–" : pts(-p.gap)}</td><td class="n">${p.us.avgPos ? p.us.avgPos.toFixed(1) : "–"}</td>
      <td class="small">${p.topSrc.map((s) => esc(s.label.replace(/ \(.*\)/, ""))).join(", ") || '<span class="muted">none cited</span>'}</td></tr>`).join("")}</tbody></table></div>
  </section>`;
}

function competitors() {
  const s = E.summary(F());
  const cm = E.categoryMatrix(F());
  return `
  <section class="panel">
    <div class="panel-head"><h2>Share of voice</h2><p>${state.window} weeks, ${engName()}.</p></div>
    <div class="tbl-wrap"><table><thead><tr><th>Brand</th><th class="n">Visibility</th><th class="n">Share of voice</th><th class="n">Mentioned first</th><th class="n">Avg position</th><th class="n">Positive</th><th class="n">Negative</th></tr></thead>
    <tbody>${s.brands.map((b, i) => `<tr><td><b>${esc(b.name)}</b>${i === 0 ? ' <span class="tag src">You</span>' : ""}</td><td class="n">${pct(b.visibility)}</td><td class="n">${pct(b.sov)}</td><td class="n">${pct(b.firstRate)}</td><td class="n">${b.avgPos ? b.avgPos.toFixed(1) : "–"}</td><td class="n">${pct(b.positive)}</td><td class="n">${pct(b.negative)}</td></tr>`).join("")}</tbody></table></div>
  </section>
  <section class="panel">
    <div class="panel-head"><h2>Visibility by question type</h2><p>Unbranded questions only. Each cell is the share of answers mentioning that brand.</p></div>
    <div class="tbl-wrap"><table class="heat"><thead><tr><th>Question type</th>${E.brands.map((b) => `<th class="c">${esc(b.name)}</th>`).join("")}<th class="n">Answers</th></tr></thead>
    <tbody>${cm.map((c) => `<tr><td>${esc(c.label)}</td>${c.brands.map((b) => `<td class="cell" style="${heatStyle(b.visibility, 1)}" data-tip="${esc(`<b>${b.name}</b> on ${c.label.toLowerCase()} questions<br>${pct(b.visibility)} of answers`)}">${pct(b.visibility)}</td>`).join("")}<td class="n muted">${fmtN(c.answers)}</td></tr>`).join("")}</tbody></table></div>
  </section>`;
}

function citations() {
  const c = E.citations(F());
  return `
  <section class="kpis">
    <div class="kpi"><span class="k">Answers with citations</span><span class="v">${pct(c.citeRate)}</span><span class="d">${engName()}</span></div>
    <div class="kpi post"><span class="k">Citations to Acme's site</span><span class="v">${pct(c.ownedShare)}</span><span class="d">blog, docs, trust center, comparisons</span></div>
    <div class="kpi"><span class="k">Answers that leave Acme out</span><span class="v">${fmtN(c.lostAnswers)}</span><span class="d">but mention a competitor</span></div>
  </section>
  <section class="panel">
    <div class="panel-head"><h2>What engines cite, and whether Acme comes with it</h2><p>For each source: how often it's cited, how often answers mention Acme when it's cited vs. when it isn't, and how often it shows up in answers that mention competitors but leave Acme out. Sources under 1.0x are where competitors get their coverage.</p></div>
    <div class="tbl-wrap"><table><thead><tr><th>Source</th><th>Type</th><th class="n">Cited in</th><th class="n">Acme when cited</th><th class="n">Acme otherwise</th><th class="n">Lift</th><th class="n">In answers without Acme</th></tr></thead>
    <tbody>${c.list.filter((s) => s.cited > 0).map((s) => `<tr><td><b>${esc(s.label)}</b><span class="sub">${esc(s.domain)}</span></td><td><span class="tag ${s.type === "owned" ? "src" : ""}">${esc(s.type)}</span></td><td class="n">${pct(s.share)}</td><td class="n">${pct(s.acmeWhenCited)}</td><td class="n">${pct(s.acmeWhenNot)}</td>
      <td class="n"><b class="${s.lift > 1.2 ? "won" : s.lift < 0.9 ? "lost" : ""}">${s.lift ? s.lift.toFixed(2) + "x" : "–"}</b></td><td class="n">${pct(s.inLost)}</td></tr>`).join("")}</tbody></table></div>
  </section>`;
}

function accuracy() {
  const acc = E.accuracy(F({ window: 26 }));
  const wrong = acc.filter((a) => !a.accurate), right = acc.filter((a) => a.accurate);
  const row = (a) => `<div class="claim-row"><span>“Acme Flow… ${esc(a.text)}”</span>${a.perEngine.map((p) => `<span class="num" data-tip="${esc(`${E.engines.find((e) => e.id === p.engine).name}: ${p.k} of ${p.n} answers mentioning Acme`)}">${pct(p.rate)}</span>`).join("")}
    <span>${spark(a.series, { color: a.accurate ? "var(--good)" : "var(--crit)", max: Math.max(0.4, ...a.series) })}</span>
    <span>${a.accurate ? '<span class="verdict-tag right">Correct</span>' : `<span class="verdict-tag wrong">Wrong · ${a.trend}</span>`}</span></div>`;
  const head = `<div class="claim-row head"><span>Claim</span>${E.engines.map((e) => `<span>${esc(e.name)}</span>`).join("")}<span>26 weeks</span><span>Verdict</span></div>`;
  return `
  <section class="panel">
    <div class="panel-head"><h2>What AI answers get wrong about Acme</h2><p>Share of answers mentioning Acme that make each claim, all 26 weeks, checked against Acme's fact sheet. The sparkline shows the weekly rate.</p></div>
    ${head}${wrong.map(row).join("")}
  </section>
  <section class="panel"><div class="panel-head"><h2>What they get right</h2></div>${head}${right.map(row).join("")}</section>
  <section class="callout info"><h3>Acme's fact sheet</h3><ul class="small">${E.facts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></section>`;
}

function launches() {
  const ev = E.eventImpact();
  return `<p class="lede">Each launch targeted one type of question. The charts show Acme's visibility on those questions by engine (3-week rolling average); the table shows when each engine picked the page up.</p>
  ${ev.map((e) => `<section class="panel">
    <div class="panel-head"><h2>${esc(e.label)}</h2><p>Week of ${wkLabel(e.week)} · ${esc(E.CAT[e.category].label)} questions · <code>${esc(e.url)}</code></p></div>
    <div class="grid-2">
      <div class="line-chart">${lineChart(e.per.map((p, i) => ({ name: p.name, color: ECOL[i], values: roll3(p.series) })), { width: 640, height: 240, labels: Array.from({ length: E.W }, (_, w) => wkLabel(w)), events: [{ i: e.week, label: "Launch" }] })}</div>
      <div class="tbl-wrap"><table><thead><tr><th>Engine</th><th class="n">Before</th><th class="n">After</th><th class="n">Lift</th><th class="n">Picked up</th></tr></thead>
      <tbody>${e.per.map((p, i) => `<tr><td><span class="engine-dot" style="background:${ECOL[i]}"></span>${esc(p.name)}</td><td class="n">${pct(p.pre)}</td><td class="n">${pct(p.post)}</td><td class="n won">${pts(p.lift)}</td><td class="n">${p.pickup == null ? '<span class="muted">not yet clear</span>' : p.pickup === 0 ? "same week" : `after ${p.pickup} wk${p.pickup > 1 ? "s" : ""}`}</td></tr>`).join("")}</tbody></table>
      <p class="small muted">Before: 6 weeks before launch. After: from 8 weeks after launch to now. "Picked up" is the first week the 3-week average beat the before level by 15 points.</p></div>
    </div></section>`).join("")}`;
}

function highlight(text, claims) {
  let t = esc(text).replace(/Acme Flow/g, '<span class="us">Acme Flow</span>');
  for (const c of claims.filter((c) => !c.accurate)) t = t.replace(esc(c.text), `<span class="wrong" title="Wrong: contradicts Acme's fact sheet">${esc(c.text)}</span>`);
  return t;
}
function answers() {
  const list = E.answers({ engine: state.ansEngine, prompt: state.ansPrompt });
  const opt = (v, l, cur) => `<option value="${v}" ${cur === v ? "selected" : ""}>${esc(l)}</option>`;
  return `
  <section class="panel">
    <div class="panel-head"><h2>This week's answers</h2><p>Every answer from the latest run (week of ${wkLabel(E.W - 1)}), 3 samples per question per engine. Acme is highlighted; wrong claims are underlined. All answers are simulated.</p></div>
    <form class="filters" id="ans-form">
      <label class="ctl"><span>Engine</span><select id="ans-engine">${opt("all", "All engines", state.ansEngine)}${E.engines.map((e) => opt(e.id, e.name, state.ansEngine)).join("")}</select></label>
      <label class="ctl"><span>Question</span><select id="ans-prompt" style="min-width:320px">${opt("all", "All questions", state.ansPrompt)}${E.prompts.map((p) => opt(p.id, p.text, state.ansPrompt)).join("")}</select></label>
    </form>
    <p class="small muted" style="margin:12px 0">${list.length} answers${list.length > 60 ? ", showing 60" : ""}.</p>
    <div class="quotes">${list.slice(0, 60).map((a) => `<article class="answer">
      <div class="meta"><span class="engine-dot" style="background:${ECOL[E.engines.indexOf(a.engineRec)]}"></span><b>${esc(a.engineRec.name)}</b><span>sample ${a.sample + 1}</span><span class="sim">Simulated</span></div>
      <div class="q">“${esc(a.promptRec.text)}”</div>
      <p>${highlight(a.text, a.claims)}</p>
      <div class="meta">${a.brands.length ? a.brands.map((b, i) => `<span class="tag ${b.us ? "src" : ""}">${i + 1}. ${esc(b.name)}</span>`).join("") : '<span class="tag">No brands named</span>'}${a.citations.length ? `<span>Cites: ${a.citations.map((c) => esc(c.domain)).join(", ")}</span>` : "<span>No citations</span>"}</div>
    </article>`).join("")}</div>
  </section>`;
}

function recCard(r) {
  const sev = { critical: "Fix now", warning: "Act on", opportunity: "Opportunity", good: "Working" }[r.severity];
  return `<article class="rec ${r.severity}"><span class="stripe"></span><div class="body"><h3>${esc(r.title)}</h3><p>${esc(r.detail)}</p></div><div class="meta"><span class="sev">${sev}</span><span class="metric">${esc(r.metric || "")}</span></div></article>`;
}
function actions() {
  const recs = E.recommendations(F());
  return `<section class="panel opt-bar">
    <div><h2>Actions</h2><p class="lede">${recs.length} recommendations, most urgent first, from visibility, citations, accuracy and launch results.</p></div>
    <div class="btn-row"><button class="btn primary" id="btn-deck" type="button">Build leadership deck (.pptx)</button><button class="btn" id="btn-csv" type="button">Export weekly metrics (.csv)</button></div>
  </section>
  <div class="recs">${recs.map(recCard).join("")}</div>`;
}

function method() {
  return `<section class="panel method">
    <h2>How this works</h2>
    <p>Every week, the tracker asks each AI answer engine the same set of buyer questions, three times each, and records which brands the answer names and in what order, how it describes each one, the sources it cites and the claims it makes about Acme. Answers change from run to run, so a single screenshot proves nothing; three samples a week across 40 questions and four engines adds up to 480 answers a week.</p>
    <h3>The questions</h3>
    <p>The question set mixes category, use-case, comparison, integration, AI, security, pricing and industry questions with a few about Acme itself. Several come straight from buyer language in the <a href="https://jamesallgood99.github.io/win-loss-engine/">Win/Loss Engine</a>: "month-end close", "without IT", "ERP connector". The headline metric uses unbranded questions only, because a question that names Acme will always mention Acme.</p>
    <h3>Metrics</h3>
    <ul>
      <li><b>Visibility:</b> share of answers that mention the brand, with a 95% Wilson interval. Week-over-week changes are tested with a two-proportion z-test.</li>
      <li><b>Share of voice:</b> the brand's mentions divided by all tracked-brand mentions. <b>Mentioned first</b> and <b>average position</b> come from the order brands appear in.</li>
      <li><b>Citation lift:</b> how often Acme is mentioned when a source is cited, divided by how often it's mentioned when that source isn't cited.</li>
      <li><b>Accuracy:</b> claims about Acme are checked against a fact sheet. A wrong claim is "fading" if its last-4-week rate is under 40% of its first-6-week rate, and "persisting" if it's still over 75%.</li>
      <li><b>Launch pickup:</b> the first week after launch where the 3-week average visibility on the targeted questions beats the pre-launch level by 15 points.</li>
    </ul>
    <h3>What the demo plants</h3>
    <p>Three Acme launches (trust center, ERP connector docs, a Flowgrid comparison page) lift visibility with engine-specific lag; a wrong pricing claim is never corrected; answers citing the review site mention Acme far more often; a trade publication drives competitor coverage; Relaywork owns AI questions. <code>tests/engine.test.mjs</code> checks each one.</p>
    <h3>Production</h3>
    <p>The collector runs the question set against each engine's API or app on a schedule and writes the same <code>asv/1</code> format, so this dashboard works unchanged. The engine names are real products; every answer in this demo is simulated.</p>
  </section>`;
}

// ---------------------------------------------------------------------------
function wire() {
  view.querySelectorAll("[data-cat]").forEach((b) => b.addEventListener("click", () => { state.cat = b.dataset.cat; render(); }));
  view.querySelectorAll("[data-prompt]").forEach((r) => {
    const go = () => { state.ansPrompt = r.dataset.prompt; state.ansEngine = "all"; location.hash = "#answers"; };
    r.addEventListener("click", go);
    r.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  });
  const af = $("#ans-form");
  if (af) af.addEventListener("change", () => { state.ansEngine = $("#ans-engine").value; state.ansPrompt = $("#ans-prompt").value; render(); });
  const deck = $("#btn-deck");
  if (deck) deck.addEventListener("click", async () => {
    deck.disabled = true; deck.textContent = "Building deck…";
    try { await saveFile("Acme-AI-search-visibility.pptx", await buildDeck(E, { F: F(), state, pct, pts, wkLabel })); }
    catch (e) { toast("Couldn't build the deck: " + (e.message || e)); }
    finally { deck.disabled = false; deck.textContent = "Build leadership deck (.pptx)"; }
  });
  const csv = $("#btn-csv");
  if (csv) csv.addEventListener("click", () => {
    const lines = ["week_of,engine,question_set,acme_visibility"];
    E.weekly(F({ window: 26, engine: "all" })).forEach((e) => e.series.forEach((v, w) => lines.push([E.weekDate(w).toISOString().slice(0, 10), e.name, state.branded, v == null ? "" : v.toFixed(3)].join(","))));
    saveFile("Acme-AI-visibility-weekly.csv", new Blob([lines.join("\n")], { type: "text/csv" }));
  });
}
async function saveFile(filename, blob) {
  let dl = null;
  if (window.claude?.use) { try { dl = await Promise.race([window.claude.use("downloads"), new Promise((r) => setTimeout(() => r(null), 1500))]); } catch { dl = null; } }
  if (dl) { try { await dl.save({ filename, data: blob }); toast(`Saved ${filename}`); } catch (e) { if (e?.code !== "declined") toast("Download unavailable here: " + (e?.message || e?.code)); } return; }
  const url = URL.createObjectURL(blob); const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000); toast(`Downloaded ${filename}`);
}
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 3500); }

init().catch((e) => { view.innerHTML = `<div class="callout"><h2>Couldn't load the demo data</h2><p>${esc(e.message)}. If you opened index.html from disk, serve the folder instead: <code>python3 -m http.server -d docs</code>.</p></div>`; });
