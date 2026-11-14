// Leadership readout deck, built in the browser with PptxGenJS. Charts and tables stay editable.
const C = { ink: "15171B", ink2: "4C4B48", muted: "7D7C77", line: "E0DFDA", soft: "F4F4F1", accent: "0B7285", good: "0CA30C", crit: "D03B3B", warn: "FAB219" };
const ENG = ["2A78D6", "E8743B", "8F5BD8", "C2457A"];
const FONT = "Arial";
const W = 13.333, H = 7.5;

export async function buildDeck(E, s) {
  const { F, state, pct, pts, wkLabel } = s;
  const pptx = new window.PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = "AI search visibility readout";
  const scope = `${state.engine === "all" ? "All engines" : E.engines.find((e) => e.id === state.engine).name} · last ${state.window} weeks · ${state.branded === "unbranded" ? "unbranded questions" : "all questions"}`;
  const sum = E.summary(F), recs = E.recommendations(F), eng = E.byEngine({ ...F, engine: "all" }), pt = E.promptTable({ ...F, branded: "all" });
  const ct = E.citations(F), acc = E.accuracy({ ...F, window: 26 }), ev = E.eventImpact(), cm = E.categoryMatrix(F);
  let n = 0;
  const base = (title, kicker) => {
    const sl = pptx.addSlide(); n++;
    sl.background = { color: "FFFFFF" };
    sl.addText(kicker.toUpperCase(), { x: 0.6, y: 0.35, w: 9, h: 0.3, fontFace: FONT, fontSize: 10, bold: true, color: C.accent, charSpacing: 1.5 });
    sl.addText(title, { x: 0.6, y: 0.62, w: W - 1.2, h: 0.85, fontFace: FONT, fontSize: 25, bold: true, color: C.ink, valign: "top", fit: "shrink" });
    sl.addShape(pptx.ShapeType.line, { x: 0.6, y: H - 0.5, w: W - 1.2, h: 0, line: { color: C.line, width: 0.75 } });
    sl.addText(`Acme Flow · AI search visibility · ${scope}`, { x: 0.6, y: H - 0.45, w: 10.5, h: 0.3, fontFace: FONT, fontSize: 9, color: C.muted });
    sl.addText(String(n), { x: W - 1.1, y: H - 0.45, w: 0.5, h: 0.3, fontFace: FONT, fontSize: 9, color: C.muted, align: "right" });
    return sl;
  };
  const stat = (sl, x, y, w, label, value, sub, color = C.ink) => {
    sl.addShape(pptx.ShapeType.rect, { x, y, w, h: 1.3, fill: { color: C.soft }, line: { color: C.soft } });
    sl.addText(label, { x: x + 0.18, y: y + 0.1, w: w - 0.3, h: 0.3, fontFace: FONT, fontSize: 11, color: C.ink2, fit: "shrink" });
    sl.addText(value, { x: x + 0.18, y: y + 0.4, w: w - 0.3, h: 0.55, fontFace: FONT, fontSize: 28, bold: true, color });
    if (sub) sl.addText(sub, { x: x + 0.18, y: y + 0.92, w: w - 0.3, h: 0.3, fontFace: FONT, fontSize: 9.5, color: C.muted, fit: "shrink" });
  };
  const table = (sl, head, rows, o) => {
    const h = head.map((t, j) => ({ text: t, options: { bold: true, color: C.ink2, fontSize: 10.5, fontFace: FONT, fill: { color: C.soft }, align: o.right?.includes(j) ? "right" : "left" } }));
    const b = rows.map((r) => r.map((t, j) => ({ text: String(t), options: { fontSize: 10.5, fontFace: FONT, color: C.ink, align: o.right?.includes(j) ? "right" : "left" } })));
    sl.addTable([h, ...b], { border: { type: "solid", color: C.line, pt: 0.5 }, rowH: 0.34, valign: "middle", ...o });
  };
  const weeks = Array.from({ length: E.W }, (_, w) => wkLabel(w));

  { // 1. title
    const sl = pptx.addSlide(); n++;
    sl.background = { color: C.ink };
    sl.addShape(pptx.ShapeType.ellipse, { x: 0.8, y: 1.5, w: 0.9, h: 0.9, fill: { color: C.accent }, line: { color: C.accent } });
    sl.addText("How AI answers describe us", { x: 0.8, y: 2.7, w: 11.5, h: 1, fontFace: FONT, fontSize: 40, bold: true, color: "FFFFFF" });
    sl.addText("AI search visibility readout", { x: 0.8, y: 3.65, w: 11, h: 0.5, fontFace: FONT, fontSize: 20, color: "C3C2B7" });
    sl.addText(`Acme Flow · ${E.prompts.length} buyer questions · ${E.engines.map((e) => e.name).join(", ")} · ${E.W} weeks, 3 samples per question per week`, { x: 0.8, y: 4.4, w: 11.8, h: 0.4, fontFace: FONT, fontSize: 13, color: "8F8E88" });
    sl.addText(`Prepared ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} · Demo on simulated answers`, { x: 0.8, y: 6.6, w: 11, h: 0.3, fontFace: FONT, fontSize: 10, color: "8F8E88" });
  }
  { // 2. summary
    const sl = base(`AI answers mention Acme ${pct(sum.visibility)} of the time; competitors lead on ${pt.filter((p) => p.status === "lost").length} buyer questions`, "Executive summary");
    const bw = (W - 1.2 - 0.6) / 5;
    stat(sl, 0.6, 1.6, bw, "Visibility", pct(sum.visibility), `95% CI ${pct(sum.ci[0])}–${pct(sum.ci[1])}`, C.accent);
    stat(sl, 0.6 + (bw + 0.15), 1.6, bw, "Share of voice", pct(sum.sov), "of tracked-brand mentions");
    stat(sl, 0.6 + 2 * (bw + 0.15), 1.6, bw, "Mentioned first", pct(sum.firstRate), "of answers");
    stat(sl, 0.6 + 3 * (bw + 0.15), 1.6, bw, "Wrong claims", pct(sum.wrongRate), "of answers mentioning Acme", C.crit);
    stat(sl, 0.6 + 4 * (bw + 0.15), 1.6, bw, "Owned citations", pct(sum.ownedShare), "of sources cited");
    sl.addText(recs.slice(0, 6).map((r) => ({ text: r.title, options: { bullet: { code: "25A0" }, paraSpaceAfter: 6 } })), { x: 0.6, y: 3.15, w: W - 1.2, h: 3.7, fontFace: FONT, fontSize: 15, color: C.ink, valign: "top", fit: "shrink" });
  }
  { // 3. trend
    const wk = E.weekly({ ...F, window: 26, engine: "all" });
    const sl = base("Visibility by engine, week by week", "Trend");
    sl.addChart(pptx.ChartType.line, wk.map((e) => ({ name: e.name, labels: weeks, values: e.series.map((v) => (v == null ? 0 : +(v * 100).toFixed(1))) })), {
      x: 0.5, y: 1.5, w: W - 1, h: 4.9, chartColors: ENG, lineSize: 2, lineDataSymbol: "none", showLegend: true, legendPos: "r", legendFontSize: 11, legendFontFace: FONT,
      valAxisMaxVal: 100, valAxisMinVal: 0, valAxisLabelFormatCode: '0"%"', valAxisLabelFontSize: 10, catAxisLabelFontSize: 9, catAxisLabelFrequency: 4, valGridLine: { color: C.line, size: 0.5 } });
    sl.addText(`Content launches: ${E.events.map((e) => `${e.short} (${wkLabel(e.week)})`).join(" · ")}`, { x: 0.6, y: H - 1.0, w: W - 1.2, h: 0.4, fontFace: FONT, fontSize: 10.5, color: C.ink2 });
  }
  { // 4. engines
    const sl = base("By engine", "Engines");
    table(sl, ["Engine", "Visibility", "95% CI", "Change", "Share of voice", "Mentioned first", "Wrong claims"],
      eng.map((e) => [e.name, pct(e.visibility), `${pct(e.ci[0])}–${pct(e.ci[1])}`, e.prevVisibility == null ? "–" : pts(e.visibility - e.prevVisibility) + (e.change.sig ? "" : " (noise)"), pct(e.sov), pct(e.firstRate), pct(e.wrongRate)]),
      { x: 0.6, y: 1.55, w: W - 1.2, colW: [2.4, 1.5, 1.8, 2, 1.5, 1.5, 1.43], right: [1, 2, 3, 4, 5, 6] });
  }
  { // 5. share of voice by category
    const sl = base("Where competitors own the conversation", "Share of voice");
    table(sl, ["Question type", ...E.brands.map((b) => b.name)], cm.map((c) => [c.label, ...c.brands.map((b) => pct(b.visibility))]),
      { x: 0.6, y: 1.55, w: W - 1.2, colW: [3.13, 1.8, 1.8, 1.8, 1.8, 1.8], right: [1, 2, 3, 4, 5] });
  }
  { // 6. lost questions
    const lost = pt.filter((p) => p.status === "lost" || p.status === "absent" || (p.status === "contested" && p.gap > 0.2)).sort((a, b) => b.gap - a.gap).slice(0, 10);
    const sl = base("Buyer questions competitors are winning", "Questions");
    table(sl, ["Question", "Acme", "Leader", "Gap", "Cited sources"], lost.map((p) => [p.text, pct(p.us.visibility), `${p.comp.name} ${pct(p.comp.visibility)}`, pts(-p.gap), p.topSrc.map((x) => x.label.replace(/ \(.*\)/, "")).join(", ")]),
      { x: 0.6, y: 1.55, w: W - 1.2, colW: [4.6, 0.9, 2, 1, 3.63], right: [1, 3], rowH: 0.36 });
  }
  { // 7. citations
    const top = ct.list.filter((x) => x.cited > 0).slice(0, 10);
    const sl = base("What engines cite, and whether Acme comes with it", "Citations");
    table(sl, ["Source", "Type", "Cited in", "Acme when cited", "Acme otherwise", "Lift"], top.map((x) => [x.label, x.type, pct(x.share), pct(x.acmeWhenCited), pct(x.acmeWhenNot), x.lift ? x.lift.toFixed(2) + "x" : "–"]),
      { x: 0.6, y: 1.55, w: W - 1.2, colW: [4.3, 1.5, 1.4, 1.8, 1.8, 1.33], right: [2, 3, 4, 5] });
  }
  { // 8. accuracy
    const wrong = acc.filter((a) => !a.accurate);
    const sl = base("What AI answers get wrong about Acme", "Accuracy");
    table(sl, ["Claim", ...E.engines.map((e) => e.name), "First 6 wks → last 4", "Status"], wrong.map((a) => [a.text, ...a.perEngine.map((p) => pct(p.rate)), `${pct(a.early)} → ${pct(a.late)}`, a.trend]),
      { x: 0.6, y: 1.55, w: W - 1.2, colW: [4.4, 1.2, 1.2, 1.2, 1.2, 1.8, 1.13], right: [1, 2, 3, 4, 5] });
    sl.addText(`Fact sheet: ${E.facts.join(" · ")}`, { x: 0.6, y: H - 1.5, w: W - 1.2, h: 0.8, fontFace: FONT, fontSize: 10.5, color: C.ink2, fit: "shrink" });
  }
  { // 9. launches
    const sl = base("What our content launches did", "Content launches");
    table(sl, ["Launch", "Question type", ...E.engines.map((e) => e.name + " lift"), "Fastest pickup"], ev.map((e) => {
      const fast = e.per.filter((p) => p.pickup != null).sort((a, b) => a.pickup - b.pickup)[0];
      return [e.label, E.CAT[e.category].label, ...e.per.map((p) => pts(p.lift)), fast ? `${fast.name}, ${fast.pickup === 0 ? "same week" : fast.pickup + " wks"}` : "–"];
    }), { x: 0.6, y: 1.55, w: W - 1.2, colW: [3.4, 1.9, 1.2, 1.2, 1.2, 1.2, 2.03], right: [2, 3, 4, 5] });
    sl.addText("Engines that search the web while answering pick up new pages in days; engines that lean on training data can take a month or more.", { x: 0.6, y: H - 1.2, w: W - 1.2, h: 0.5, fontFace: FONT, fontSize: 11.5, color: C.ink2 });
  }
  { // 10. recs
    const sl = base("What we'll do next", "Recommendations");
    const colW = (W - 1.2 - 0.3) / 2;
    recs.slice(0, 6).forEach((r, i) => {
      const x = 0.6 + (i % 2) * (colW + 0.3), y = 1.55 + Math.floor(i / 2) * 1.75;
      const color = { critical: C.crit, warning: C.warn, opportunity: C.accent, good: C.good }[r.severity];
      sl.addShape(pptx.ShapeType.rect, { x, y, w: 0.07, h: 1.55, fill: { color }, line: { color } });
      sl.addText(r.title, { x: x + 0.2, y, w: colW - 0.25, h: 0.5, fontFace: FONT, fontSize: 13, bold: true, color: C.ink, valign: "top", fit: "shrink" });
      sl.addText(r.detail.length > 270 ? r.detail.slice(0, 267).replace(/\s+\S*$/, "") + "…" : r.detail, { x: x + 0.2, y: y + 0.5, w: colW - 0.25, h: 1.05, fontFace: FONT, fontSize: 9.5, color: C.ink2, valign: "top", fit: "shrink" });
    });
  }
  { // 11. method
    const sl = base("How to read these numbers", "Method");
    const items = [
      ["Collection", `${E.prompts.length} buyer questions asked to ${E.engines.length} engines every week, 3 samples each, because answers vary run to run.`],
      ["Visibility", "Share of answers mentioning the brand, with 95% Wilson intervals. Headline uses questions that don't name Acme."],
      ["Citations", "Lift = Acme's mention rate when a source is cited, divided by its rate when that source isn't."],
      ["Accuracy", "Claims about Acme checked against the fact sheet; trend compares the first 6 weeks with the last 4."],
      ["Data", "Simulated answers and fictional brands and sites, from the AI Search Visibility demo."],
    ];
    sl.addTable(items.map(([a, b]) => [{ text: a, options: { bold: true, color: C.ink, fontSize: 12 } }, { text: b, options: { color: C.ink2, fontSize: 11.5 } }]), { x: 0.6, y: 1.6, w: W - 1.2, colW: [2.2, W - 3.4], fontFace: FONT, border: { type: "solid", color: C.line, pt: 0.5 }, valign: "top", margin: 0.1 });
  }
  return pptx.write({ outputType: "blob" });
}
