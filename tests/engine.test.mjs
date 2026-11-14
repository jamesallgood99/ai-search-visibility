// Run: node tests/engine.test.mjs
// Checks the engine against the patterns the generator planted (tests/truth.json).
import { readFileSync } from "node:fs";
import { createEngine } from "../docs/js/engine.js";

const raw = JSON.parse(readFileSync(new URL("../docs/data/visibility.json", import.meta.url)));
const truth = JSON.parse(readFileSync(new URL("./truth.json", import.meta.url)));
const E = createEngine(raw);
let fails = 0;
const check = (ok, msg) => { console.log(`${ok ? "PASS" : "FAIL"}  ${msg}`); if (!ok) fails++; };
const pct = (v) => Math.round(v * 100) + "%";

// 1. Every launch lifted visibility on its prompt category, on every engine
for (const ev of E.eventImpact()) {
  check(ev.per.every((p) => p.post > p.pre), `${ev.short}: visibility up on all engines (${ev.per.map((p) => `${p.name} ${pct(p.pre)}→${pct(p.post)}`).join(", ")})`);
}
// 2. Retrieval-heavy engines pick up new pages first (planted lags: Perplexity 1, Gemini 2, ChatGPT 4, Claude 6 weeks)
for (const id of ["trust", "erp"]) {
  const ev = E.eventImpact().find((e) => e.id === id);
  const pk = Object.fromEntries(ev.per.map((p) => [p.engine, p.pickup ?? 99]));
  check(pk.perplexity <= Math.min(pk.chatgpt, pk.claude, pk.gemini) && pk.claude >= pk.perplexity + 2, `${ev.short}: Perplexity picks it up first, Claude at least 2 weeks later (${JSON.stringify(pk)})`);
}
// 3. Wrong claims: the two that were fixed fade; the unfixed one persists
const acc = Object.fromEntries(E.accuracy({}).map((a) => [a.id, a]));
check(acc.no_soc2.trend === "fading" && acc.no_erp.trend === "fading", `"no SOC 2" ${pct(acc.no_soc2.early)}→${pct(acc.no_soc2.late)} and "no ERP" ${pct(acc.no_erp.early)}→${pct(acc.no_erp.late)} fade after the launches`);
check(acc[truth.unfixed_claim].trend === "persisting", `"${truth.unfixed_claim}" persists: ${pct(acc[truth.unfixed_claim].early)}→${pct(acc[truth.unfixed_claim].late)}`);
// 4. Citations: review site lifts Acme; the trade publication doesn't
const ct = E.citations({ window: 26 });
const src = Object.fromEntries(ct.list.map((s) => [s.id, s]));
check(src.reviewstack.lift > 1.3, `answers citing the review site mention Acme ${src.reviewstack.lift.toFixed(2)}x as often`);
check(src[truth.media_gap].lift < 1, `answers citing ${src[truth.media_gap].label} mention Acme less (${src[truth.media_gap].lift.toFixed(2)}x)`);
// 5. Relaywork leads AI questions
const ai = E.categoryMatrix({ window: 4 }).find((c) => c.id === "ai");
const lead = [...ai.brands].sort((a, b) => b.visibility - a.visibility)[0];
check(lead.id === truth.leader_ai, `AI questions are led by ${lead.name} (${pct(lead.visibility)})`);
// 6. Wilson intervals contain the point estimate
const s = E.summary({ window: 4 });
check(s.ci[0] <= s.visibility && s.visibility <= s.ci[1], `unbranded visibility ${pct(s.visibility)} (95% CI ${pct(s.ci[0])}–${pct(s.ci[1])})`);

console.log("\nRecommendations:");
E.recommendations({ window: 4 }).forEach((r) => console.log(`  [${r.severity}] ${r.title}`));
process.exit(fails ? 1 : 0);
