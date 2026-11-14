/*
 * AI Search Visibility engine (schema "asv/1").
 * Reads weekly runs of buyer prompts across AI answer engines (several samples per prompt,
 * because answers vary run to run) and measures how often and how well a brand shows up.
 * Runs in the browser or Node. Brand index 0 is the tracked company.
 */
const US = 0;

export function wilson(k, n, z = 1.96) {
  if (!n) return [0, 0];
  const p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
function ztest(k1, n1, k2, n2) {
  if (!n1 || !n2) return { z: 0, p: 1 };
  const p = (k1 + k2) / (n1 + n2), se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  const z = se ? (k1 / n1 - k2 / n2) / se : 0;
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), dd = 0.3989423 * Math.exp((-z * z) / 2);
  const q = dd * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return { z, p: 2 * q };
}

export function createEngine(raw) {
  const { brands, engines, categories, prompts, sources, claims, events, meta } = raw;
  const W = meta.weeks;
  const R = raw.answers.rows.map((r) => ({ w: r[0], p: r[1], e: r[2], s: r[3], b: r[4], sent: r[5], c: r[6], cl: r[7] }));
  const branded = prompts.map((p) => p.category === "brand" || p.text.toLowerCase().includes(brands[US].name.toLowerCase()));
  const CAT = Object.fromEntries(categories.map((c) => [c.id, c]));
  const claimIdx = Object.fromEntries(claims.map((c, i) => [c.id, i]));
  const srcIdx = Object.fromEntries(sources.map((s, i) => [s.id, i]));
  const cache = new Map();
  const memo = (k, f) => (cache.has(k) ? cache.get(k) : (cache.set(k, f()), cache.get(k)));
  const weekDate = (w) => { const d = new Date(meta.start + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 7 * w); return d; };
  const windows = { 4: "Last 4 weeks", 13: "Last 13 weeks", 26: "All 26 weeks" };

  // f: { engine: "all"|id, window: 4|13|26, category: "all"|id, branded: "unbranded"|"all"|"branded", weeks?: [a,b) }
  function sel(f = {}) {
    const win = +(f.window || 4);
    const [a, b] = f.weeks || [W - win, W];
    const ei = f.engine && f.engine !== "all" ? engines.findIndex((e) => e.id === f.engine) : -1;
    const br = f.branded || "unbranded";
    return R.filter((r) => r.w >= a && r.w < b && (ei < 0 || r.e === ei) && (!f.category || f.category === "all" || prompts[r.p].category === f.category)
      && (br === "all" || (br === "branded") === branded[r.p]) && (f.prompt == null || r.p === f.prompt));
  }
  const key = (f) => JSON.stringify(f);

  function brandStats(rows) {
    return brands.map((b, bi) => {
      let k = 0, first = 0, posSum = 0, pos = 0, neg = 0;
      for (const r of rows) {
        const j = r.b.indexOf(bi);
        if (j < 0) continue;
        k++; posSum += j + 1;
        if (j === 0) first++;
        if (r.sent[j] > 0) pos++; else if (r.sent[j] < 0) neg++;
      }
      return { id: b.id, name: b.name, mentions: k, visibility: rows.length ? k / rows.length : 0, ci: wilson(k, rows.length), firstRate: rows.length ? first / rows.length : 0, avgPos: k ? posSum / k : null, positive: k ? pos / k : 0, negative: k ? neg / k : 0 };
    });
  }

  function summary(f) {
    return memo("sum" + key(f), () => {
      const rows = sel(f);
      const win = +(f.window || 4);
      const prev = sel({ ...f, weeks: [Math.max(0, W - 2 * win), W - win] });
      const bs = brandStats(rows);
      const totalMentions = bs.reduce((a, b) => a + b.mentions, 0) || 1;
      const us = bs[US];
      const prevK = prev.filter((r) => r.b.includes(US)).length;
      const t = ztest(us.mentions, rows.length, prevK, prev.length);
      const acmeRows = rows.filter((r) => r.b.includes(US));
      const wrong = acmeRows.filter((r) => r.cl.some((c) => !claims[c].accurate)).length;
      let cites = 0, owned = 0;
      for (const r of rows) for (const c of r.c) { cites++; if (sources[c].type === "owned") owned++; }
      return { answers: rows.length, visibility: us.visibility, ci: us.ci, prevVisibility: prev.length ? prevK / prev.length : null, change: { ...t, sig: t.p < 0.05 && prev.length > 0 },
        sov: us.mentions / totalMentions, firstRate: us.firstRate, avgPos: us.avgPos, positive: us.positive, negative: us.negative,
        wrongRate: acmeRows.length ? wrong / acmeRows.length : 0, ownedShare: cites ? owned / cites : 0, brands: bs.map((b) => ({ ...b, sov: b.mentions / totalMentions })) };
    });
  }

  function byEngine(f) {
    return engines.map((e) => ({ ...e, ...summary({ ...f, engine: e.id }) }));
  }

  function weekly(f) {
    return memo("wk" + key(f), () => engines.map((e, ei) => ({ id: e.id, name: e.name, series: Array.from({ length: W }, (_, w) => {
      const rows = sel({ ...f, engine: e.id, weeks: [w, w + 1] });
      return rows.length ? rows.filter((r) => r.b.includes(US)).length / rows.length : null;
    }) })));
  }

  function categoryMatrix(f) {
    return memo("cm" + key(f), () => categories.filter((c) => c.id !== "brand").map((c) => {
      const rows = sel({ ...f, category: c.id, branded: "all" }).filter((r) => !branded[r.p]);
      return { ...c, answers: rows.length, brands: brandStats(rows) };
    }));
  }

  // Prompt-level: who wins each buyer question
  function promptTable(f) {
    return memo("pt" + key(f), () => prompts.map((p, pi) => {
      const rows = sel({ ...f, prompt: pi, branded: "all", category: "all" });
      const bs = brandStats(rows);
      const comp = bs.filter((_, i) => i !== US).sort((a, b) => b.visibility - a.visibility)[0];
      const cc = {};
      rows.forEach((r) => r.c.forEach((c) => (cc[c] = (cc[c] || 0) + 1)));
      const topSrc = Object.entries(cc).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => sources[c]);
      const us = bs[US];
      const status = branded[pi] ? "branded" : us.visibility >= 0.5 && us.firstRate >= comp.firstRate ? "won" : us.visibility < 0.35 && comp.visibility >= 0.5 ? "lost" : us.visibility < 0.15 ? "absent" : "contested";
      return { ...p, index: pi, branded: branded[pi], answers: rows.length, us, comp, gap: comp.visibility - us.visibility, topSrc, status };
    }));
  }

  // Sources: what engines cite, and which sources travel with (or without) us
  function citations(f) {
    return memo("ct" + key(f), () => {
      const rows = sel(f);
      const withC = rows.filter((r) => r.c.length);
      const n = sources.map(() => 0), withUs = sources.map(() => 0), lostAns = sources.map(() => 0);
      let lostN = 0;
      for (const r of withC) {
        const us = r.b.includes(US);
        const lost = !us && r.b.length > 0;
        if (lost) lostN++;
        for (const c of new Set(r.c)) { n[c]++; if (us) withUs[c]++; if (lost) lostAns[c]++; }
      }
      const base = withC.length ? withC.filter((r) => r.b.includes(US)).length / withC.length : 0;
      const list = sources.map((s, i) => {
        const notCited = withC.length - n[i];
        const usNot = withC.filter((r) => r.b.includes(US)).length - withUs[i];
        const pCited = n[i] ? withUs[i] / n[i] : null, pNot = notCited ? usNot / notCited : null;
        return { ...s, cited: n[i], share: withC.length ? n[i] / withC.length : 0, acmeWhenCited: pCited, acmeWhenNot: pNot, lift: pCited != null && pNot ? pCited / pNot : null, inLost: lostN ? lostAns[i] / lostN : 0 };
      }).sort((a, b) => b.cited - a.cited);
      const owned = list.filter((s) => s.type === "owned");
      return { answersWithCitations: withC.length, citeRate: rows.length ? withC.length / rows.length : 0, base, list, lostAnswers: lostN, ownedShare: list.reduce((a, s) => a + (s.type === "owned" ? s.cited : 0), 0) / Math.max(1, list.reduce((a, s) => a + s.cited, 0)), owned };
    });
  }

  // Accuracy: claims engines make about us, right and wrong, by engine and over time
  function accuracy(f) {
    return memo("acc" + key(f), () => {
      const out = claims.map((c, ci) => {
        const perEngine = engines.map((e) => {
          const rows = sel({ ...f, engine: e.id, branded: "all" }).filter((r) => r.b.includes(US));
          const k = rows.filter((r) => r.cl.includes(ci)).length;
          return { engine: e.id, rate: rows.length ? k / rows.length : 0, k, n: rows.length };
        });
        const series = Array.from({ length: W }, (_, w) => {
          const rows = sel({ ...f, branded: "all", weeks: [w, w + 1] }).filter((r) => r.b.includes(US));
          return rows.length ? rows.filter((r) => r.cl.includes(ci)).length / rows.length : 0;
        });
        const early = series.slice(0, 6).reduce((a, b) => a + b, 0) / 6, late = series.slice(-4).reduce((a, b) => a + b, 0) / 4;
        const all = perEngine.reduce((a, x) => ({ k: a.k + x.k, n: a.n + x.n }), { k: 0, n: 0 });
        return { ...c, perEngine, series, early, late, rate: all.n ? all.k / all.n : 0,
          trend: c.accurate ? null : late < early * 0.4 ? "fading" : late > early * 0.75 ? "persisting" : "improving" };
      });
      return out;
    });
  }

  // Content launches: before/after on the related prompt category, and when each engine picked it up
  const EVENT_CAT = { trust: "security", erp: "integration", compare: "comparison" };
  function eventImpact() {
    return memo("ev", () => events.map((ev) => {
      const cat = EVENT_CAT[ev.id];
      const per = engines.map((e) => {
        const series = Array.from({ length: W }, (_, w) => {
          const rows = sel({ engine: e.id, category: cat, branded: "unbranded", weeks: [w, w + 1] });
          return rows.length ? rows.filter((r) => r.b.includes(US)).length / rows.length : null;
        });
        const pre = sel({ engine: e.id, category: cat, branded: "unbranded", weeks: [Math.max(0, ev.week - 6), ev.week] });
        const post = sel({ engine: e.id, category: cat, branded: "unbranded", weeks: [Math.min(W - 4, ev.week + 8), W] });
        const preV = pre.length ? pre.filter((r) => r.b.includes(US)).length / pre.length : 0;
        const postV = post.length ? post.filter((r) => r.b.includes(US)).length / post.length : 0;
        let pickup = null;
        // pickup week: first week after launch where the 3-week rolling average clears the pre level by 15 points
        for (let w = ev.week; w < W - 2; w++) {
          const avg = ((series[w] ?? 0) + (series[w + 1] ?? 0) + (series[w + 2] ?? 0)) / 3;
          if (avg >= preV + 0.15) { pickup = w - ev.week; break; }
        }
        return { engine: e.id, name: e.name, pre: preV, post: postV, lift: postV - preV, pickup, series };
      });
      return { ...ev, category: cat, per };
    }));
  }

  function answers(f = {}) {
    return raw.latest_text.filter((t) => (!f.engine || f.engine === "all" || t.engine === f.engine) && (!f.prompt || f.prompt === "all" || t.prompt === f.prompt))
      .map((t) => {
        const pi = prompts.findIndex((p) => p.id === t.prompt), ei = engines.findIndex((e) => e.id === t.engine);
        const row = R.find((r) => r.w === W - 1 && r.p === pi && r.e === ei && r.s === t.sample);
        return { ...t, promptRec: prompts[pi], engineRec: engines[ei], brands: row.b.map((b) => brands[b]), citations: row.c.map((c) => sources[c]), claims: row.cl.map((c) => claims[c]) };
      });
  }

  function recommendations(f) {
    return memo("rec" + key(f), () => {
      const out = [];
      const pct = (v) => Math.round(v * 100) + "%";
      const acc = accuracy({ window: 26 });
      const pt = promptTable({ ...f, window: f.window || 4 });
      const ct = citations({ ...f, window: 13 });
      const ev = eventImpact();
      const cm = categoryMatrix({ ...f, window: f.window || 4 });
      const sum = summary(f);
      // 1. wrong claims still circulating
      for (const c of acc.filter((x) => !x.accurate && x.trend === "persisting" && x.rate > 0.08)) {
        const worst = [...c.perEngine].sort((a, b) => b.rate - a.rate)[0];
        out.push({ kind: "accuracy", severity: "critical", title: `AI answers still say Acme Flow ${c.text.split(",")[0]}`,
          detail: `${pct(c.late)} of recent answers that mention Acme repeat it (${pct(worst.rate)} on ${engines.find((e) => e.id === worst.engine).name}), and it's wrong: ${raw.facts[1]}. Unlike the SOC 2 and ERP claims, nothing has corrected it. Publish a pricing page that states the plans plainly, update the ReviewStack profile, and add the facts to llms.txt.`,
          metric: `${pct(c.late)} of mentions`, claim: c.id });
      }
      // 2. lost prompts -> content
      const lost = pt.filter((p) => p.status === "lost" || p.status === "absent").sort((a, b) => b.gap - a.gap);
      if (lost.length) {
        const byCat = {};
        lost.forEach((p) => (byCat[p.category] ??= []).push(p));
        const cats = Object.entries(byCat).sort((a, b) => b[1].length - a[1].length);
        const [cat, ps] = cats[0];
        const leader = ps[0].comp;
        const list = cats.map(([c, xs]) => `${xs.length} ${CAT[c].label.replace(/^AI/, "AI").toLowerCase().replace("ai ", "AI ")}`).join(", ");
        out.push({ kind: "content", severity: "warning", title: `Competitors win ${lost.length} buyer questions where Acme barely appears (${list})`,
          detail: `For questions like "${ps[0].text}", ${leader.name} appears in ${pct(leader.visibility)} of answers and Acme in ${pct(ps[0].us.visibility)}. Engines cite ${ps[0].topSrc.map((s) => s.label).slice(0, 2).join(" and ")} for these. Publish a page that answers the question directly, and get Acme into the sources engines already cite.`,
          metric: `${lost.length} questions lost`, category: cat });
      }
      // 3. citation gap: media that drives competitor answers
      const gap = ct.list.filter((s) => s.type === "media" && s.lift != null && s.lift < 0.9 && s.cited > 30).sort((a, b) => b.inLost - a.inLost)[0];
      if (gap) out.push({ kind: "pr", severity: "warning", title: `${gap.label} is cited in ${pct(gap.inLost)} of answers that leave Acme out`,
        detail: `When engines cite it, Acme appears in ${pct(gap.acmeWhenCited)} of answers, against ${pct(gap.acmeWhenNot)} when they don't. Its coverage features competitors, not Acme. Pitch a customer story and a month-end close benchmark to its editors.`, metric: `${gap.lift.toFixed(2)}x when cited`, source: gap.id });
      // 4. review site
      const rv = ct.list.find((s) => s.type === "review");
      if (rv && rv.lift > 1.3) out.push({ kind: "reviews", severity: "good", title: `Reviews are Acme's best AI visibility asset`,
        detail: `Answers that cite ${rv.label} mention Acme ${pct(rv.acmeWhenCited)} of the time, against ${pct(rv.acmeWhenNot)} otherwise. Keep a steady flow of fresh reviews, and ask reviewers to mention specifics engines repeat, like month-end close and ERP sync.`, metric: `${rv.lift.toFixed(1)}x lift`, source: rv.id });
      // 5. what worked: launches
      for (const e of ev.filter((x) => x.per.some((p) => p.lift > 0.15))) {
        const fast = e.per.filter((p) => p.pickup != null).sort((a, b) => a.pickup - b.pickup);
        const slow = e.per.filter((p) => p.pickup == null || p.pickup >= 5);
        out.push({ kind: "launch", severity: "good", title: `The ${e.short} worked`,
          detail: `Acme's visibility on ${CAT[e.category].label.toLowerCase()} questions rose from ${pct(e.per.reduce((a, p) => a + p.pre, 0) / e.per.length)} to ${pct(e.per.reduce((a, p) => a + p.post, 0) / e.per.length)}. ${fast[0] ? `${fast[0].name} picked it up within ${fast[0].pickup + 1} week${fast[0].pickup ? "s" : ""}` : ""}${slow.length ? `; ${slow.map((s) => s.name).join(" and ")} took ${slow.some((s) => s.pickup == null) ? "longer than we've tracked so far" : "5+ weeks"}` : ""}. Expect a lag of a month or more on engines that rely on training data.`,
          metric: `+${Math.round((e.per.reduce((a, p) => a + p.lift, 0) / e.per.length) * 100)} pts`, event: e.id });
      }
      // 6. competitor owning a category
      const ai = cm.find((c) => c.id === "ai");
      if (ai) {
        const lead = [...ai.brands].sort((a, b) => b.visibility - a.visibility)[0];
        if (lead.id !== brands[US].id) out.push({ kind: "competitor", severity: "opportunity", title: `${lead.name} owns AI questions`,
          detail: `${lead.name} appears in ${pct(lead.visibility)} of answers to AI questions and Acme in ${pct(ai.brands[US].visibility)}. Buyers asking about AI their auditors will accept are Acme's opening: publish a governed-AI explainer with the human-approval workflow and audit trail, and pitch it as the answer to "AI agents for back office".`, metric: `${pct(lead.visibility)} vs ${pct(ai.brands[US].visibility)}`, category: "ai" });
      }
      // 7. owned content share
      if (sum.ownedShare < 0.15) out.push({ kind: "owned", severity: "opportunity", title: `Only ${pct(ct.ownedShare)} of citations point to Acme's own site`,
        detail: `Engines mostly cite reviews, trade press and competitors. Every Acme page that earned citations answered a specific buyer question (trust center, ERP connector docs, comparison page). Keep shipping question-shaped pages, starting with the lost questions on the Prompts tab.`, metric: `${pct(ct.ownedShare)} owned` });
      const rank = { critical: 0, warning: 1, opportunity: 2, good: 3 };
      return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
    });
  }

  return { facts: raw.facts, meta, brands, engines, categories, CAT, prompts, sources, claims, events, branded, windows, W, weekDate, claimIdx, srcIdx,
    summary, byEngine, weekly, categoryMatrix, promptTable, citations, accuracy, eventImpact, answers, recommendations };
}
