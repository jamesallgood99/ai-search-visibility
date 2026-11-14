// Product tour for the public demo: an intro and the four views worth seeing.
// Opens on a first visit (or with ?tour in the URL); the ribbon's "Take the tour" button reopens it.
// Numbers use the demo defaults: all engines, last 4 weeks, unbranded questions.
import { esc } from "./charts.js";

const SEEN = "asv-tour-seen";
const seen = () => { try { return localStorage.getItem(SEEN) === "1"; } catch { return false; } };
const markSeen = () => { try { localStorage.setItem(SEEN, "1"); } catch { /* private mode: fine */ } };
const pct = (v) => Math.round(v * 100) + "%";
const ECOL = ["var(--e1)", "var(--e2)", "var(--e3)", "var(--e4)"];

function facts(E) {
  const f = { engine: "all", window: 4, branded: "unbranded" };
  const s = E.summary(f), eng = E.byEngine(f), pt = E.promptTable({ ...f, branded: "all" }), acc = E.accuracy({ window: 26 }), ev = E.eventImpact(), recs = E.recommendations(f);
  return { s, eng, lost: pt.filter((p) => p.status === "lost").sort((a, b) => b.gap - a.gap).slice(0, 3), wrong: acc.filter((a) => !a.accurate && a.rate > 0.04), erp: ev.find((e) => e.id === "erp"), recs: recs.slice(0, 3), n: E.prompts.length, E };
}
const v = {
  intro: (f) => `<div class="tf-intro"><div class="tf-funnel">${f.eng.map((e, i) => `<div class="tf-stage" style="border-top-color:${ECOL[i]}"><span>${esc(e.name)}</span><b>${pct(e.visibility)}</b><small>mention Acme</small></div>`).join("")}</div>
    <div class="tf-scale"><span><b>${f.n}</b> buyer questions</span><span><b>4</b> engines</span><span><b>3</b> samples a week</span><span><b>26</b> weeks</span><span>every answer simulated</span></div></div>`,
  lost: (f) => `<div class="tf-post">${f.lost.map((p) => `<div class="tf-post-row"><span>${esc(p.text)}</span><b>${pct(p.us.visibility)}</b><small>${esc(p.comp.name)} ${pct(p.comp.visibility)}</small></div>`).join("")}<div class="tf-note">Acme's share of answers vs. the leading competitor, last 4 weeks.</div></div>`,
  wrong: (f) => `<div class="tf-post">${f.wrong.map((a) => `<div class="tf-post-row"><span>“${esc(a.text)}”</span><b>${pct(a.early)} → ${pct(a.late)}</b><small>${a.trend}</small></div>`).join("")}<div class="tf-note">Share of answers mentioning Acme that repeat each wrong claim: first 6 weeks vs. last 4.</div></div>`,
  launch: (f) => `<div class="tf-post">${f.erp.per.map((p, i) => `<div class="tf-post-row"><span><span class="engine-dot" style="background:${ECOL[i]}"></span>${esc(p.name)}</span><b>${pct(p.pre)} → ${pct(p.post)}</b><small>${p.pickup == null ? "not yet clear" : p.pickup === 0 ? "picked up the same week" : `picked up after ${p.pickup} wks`}</small></div>`).join("")}<div class="tf-note">Acme's visibility on integration questions after the ERP connector docs launched.</div></div>`,
  actions: (f) => `<div class="tf-two tf-opt"><div class="tf-recs">${f.recs.map((r) => `<div class="tf-rec ${r.severity}"><div><b>${esc(r.title)}</b><small>${esc(r.metric || "")}</small></div></div>`).join("")}</div>
    <div class="tf-deck" aria-hidden="true"><div class="tf-slide"><i></i><i></i><i></i></div><div class="tf-slide"><i></i><i></i></div><div class="tf-slide"><i></i><i></i><i></i></div><span>Leadership deck<br><b>.pptx, editable</b></span></div></div>`,
};

export function startTour(E) {
  let f = null;
  const steps = [
    { intro: true, kicker: "Product tour", tab: "overview", title: "How AI answers describe your brand",
      body: (x) => `Buyers now ask ChatGPT, Perplexity, Claude and Gemini before they ever visit a website. This tracker asks them the same ${x.n} buyer questions every week and measures whether Acme shows up, what the answers cite and what they get wrong. Acme Corp, its competitors and every answer here are fictional and simulated.`, visual: v.intro },
    { kicker: "Feature 1 of 4", tab: "prompts", title: "See which buyer questions you're losing", body: () => "Every question gets a status: Acme leads, contested, or a competitor wins. Click any question to read the answers behind it, with the sources each engine cited.", visual: v.lost, cta: "Open Questions" },
    { kicker: "Feature 2 of 4", tab: "accuracy", title: "Catch what AI gets wrong about you", body: () => "Claims about Acme are checked against the fact sheet every week. Two wrong claims faded after Acme published the facts. One nobody fixed is still in a quarter of answers.", visual: v.wrong, cta: "Open Accuracy" },
    { kicker: "Feature 3 of 4", tab: "launches", title: "Prove that content changes the answers", body: () => "Each launch is measured on the questions it targeted, engine by engine. Engines that search the web pick up new pages within days; engines that lean on training data take a month or more.", visual: v.launch, cta: "Open Content launches" },
    { kicker: "Feature 4 of 4", tab: "actions", title: "Turn it into a plan", body: () => "The Actions tab ranks what to fix: wrong claims, lost questions, sources that leave Acme out, and what's working. One click builds an editable PowerPoint readout.", visual: v.actions, cta: "Go to Actions" },
  ];
  const root = document.createElement("div");
  root.className = "tour"; root.hidden = true;
  root.innerHTML = `<div class="tour-backdrop" data-close></div>
  <div class="tour-dialog" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body">
    <div class="tour-bar"><span class="tour-kicker" id="tour-kicker"></span><button class="tour-x" type="button" data-close aria-label="Close the tour">×</button></div>
    <div class="tour-visual" id="tour-visual"></div>
    <div class="tour-copy"><h2 id="tour-title"></h2><p id="tour-body"></p><button class="tour-cta" type="button" id="tour-cta" data-close hidden></button></div>
    <div class="tour-foot"><ol class="tour-steps" id="tour-steps" aria-label="Tour steps"></ol>
      <div class="tour-buttons"><button class="btn" type="button" id="tour-back"></button><button class="btn primary" type="button" id="tour-next"></button></div></div>
    <p class="visually-hidden" aria-live="polite" id="tour-status"></p>
  </div>`;
  document.body.appendChild(root);
  const q = (id) => root.querySelector("#" + id);
  const dialog = root.querySelector(".tour-dialog");
  q("tour-steps").innerHTML = steps.map((s, i) => `<li><button type="button" data-step="${i}" aria-label="${i ? esc(s.title) : "Intro"}"></button></li>`).join("");
  let cur = 0, opener = null;
  function draw() {
    f ??= facts(E);
    const s = steps[cur], last = cur === steps.length - 1;
    dialog.classList.toggle("is-intro", !!s.intro);
    q("tour-kicker").textContent = s.kicker; q("tour-title").textContent = s.title;
    q("tour-body").innerHTML = s.body(f); q("tour-visual").innerHTML = s.visual(f);
    q("tour-cta").hidden = !s.cta; if (s.cta) q("tour-cta").textContent = s.cta + " →";
    q("tour-back").textContent = s.intro ? "Skip, I'll explore" : "Back";
    q("tour-next").textContent = s.intro ? "Show me around" : last ? "Start exploring" : "Next";
    q("tour-steps").querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-current", i === cur ? "step" : "false"));
    q("tour-status").textContent = s.intro ? "" : `${s.kicker}: ${s.title}`;
    if (location.hash.slice(1) !== s.tab) history.replaceState(null, "", "#" + s.tab), dispatchEvent(new HashChangeEvent("hashchange"));
    dialog.scrollTop = 0;
  }
  function open() { opener = document.activeElement; cur = 0; draw(); root.hidden = false; document.documentElement.classList.add("tour-on"); q("tour-next").focus({ preventScroll: true }); }
  function close() { markSeen(); root.hidden = true; document.documentElement.classList.remove("tour-on"); if (opener && document.contains(opener)) opener.focus(); }
  const go = (i) => { cur = Math.max(0, Math.min(steps.length - 1, i)); draw(); };
  q("tour-next").onclick = () => (cur === steps.length - 1 ? close() : go(cur + 1));
  q("tour-back").onclick = () => (steps[cur].intro ? close() : go(cur - 1));
  q("tour-steps").onclick = (e) => { const b = e.target.closest("[data-step]"); if (b) go(+b.dataset.step); };
  root.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) close(); });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key === "ArrowRight") { e.preventDefault(); if (cur < steps.length - 1) go(cur + 1); return; }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(cur - 1); return; }
    if (e.key !== "Tab") return;
    const els = [...dialog.querySelectorAll("button")].filter((b) => !b.hidden && b.offsetParent !== null);
    if (e.shiftKey && document.activeElement === els[0]) { e.preventDefault(); els.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === els.at(-1)) { e.preventDefault(); els[0].focus(); }
  });
  document.querySelectorAll("[data-tour-open]").forEach((b) => b.addEventListener("click", open));
  if (new URLSearchParams(location.search).has("tour") || !seen()) open();
}
