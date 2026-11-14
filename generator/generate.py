"""
Synthetic data for the AI Search Visibility demo.

Simulates 26 weeks (May 4 - Oct 26, 2026) of weekly runs in which a set of buyer
questions is asked to four AI answer engines, three samples each (answers vary run
to run, so one sample proves nothing). For every answer it records which brands are
mentioned and in what order, the sentiment toward each, the sources cited, and the
claims made about Acme Flow, some of which are wrong.

Acme Corp (fictional) sells Acme Flow, workflow automation for operations teams.
Competitors match the Win/Loss Engine demo: Flowgrid, Tasklane, Relaywork, plus Pipewell.
All domains use the reserved .example TLD. The engine names are real products, but
every answer here is simulated, not collected from them.

Planted patterns (checked by tests/engine.test.mjs against tests/truth.json):
  - Acme content launches lift visibility with engine-specific lag: retrieval-heavy
    engines pick up new pages within 1-2 weeks, training-heavy engines take longer
      wk 8  Trust center with the SOC 2 Type II report  -> "no SOC 2" claims fade
      wk 12 ERP integration guide + connector docs     -> ERP prompt visibility rises
      wk 18 Acme vs. Flowgrid comparison page          -> comparison prompts rise
  - A wrong claim nobody fixed: "per-seat pricing only" persists all 26 weeks
  - Relaywork owns AI-agent prompts and gains share across discovery prompts
  - Answers that cite the review site mention Acme far more often (strong reviews);
    the trade publication Ops Weekly covers Relaywork and Flowgrid but not Acme
Usage: python3 generator/generate.py [--seed 3]
"""
import argparse
import json
import math
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
WEEKS = 26
SAMPLES = 3
START = "2026-05-04"

BRANDS = [
    dict(id="acme", name="Acme Flow", owner="Acme Corp", site="acmeflow.example", us=True),
    dict(id="flowgrid", name="Flowgrid", owner="Flowgrid", site="flowgrid.example"),
    dict(id="tasklane", name="Tasklane", owner="Tasklane", site="tasklane.example"),
    dict(id="relaywork", name="Relaywork", owner="Relaywork", site="relaywork.example"),
    dict(id="pipewell", name="Pipewell", owner="Pipewell", site="pipewell.example"),
]
B = {b["id"]: i for i, b in enumerate(BRANDS)}

ENGINES = [
    # id, name, lag weeks to reflect new pages, citation behaviour, bias toward incumbents
    dict(id="chatgpt", name="ChatGPT", lag=4, cites=0.55, ncite=(2, 4)),
    dict(id="perplexity", name="Perplexity", lag=1, cites=1.0, ncite=(4, 7)),
    dict(id="claude", name="Claude", lag=6, cites=0.45, ncite=(2, 4)),
    dict(id="gemini", name="Gemini", lag=2, cites=0.8, ncite=(3, 5)),
]

CATEGORIES = [
    ("discovery", "Category discovery"), ("use_case", "Use case"), ("comparison", "Comparison"),
    ("integration", "Integrations"), ("ai", "AI capabilities"), ("security", "Security & compliance"),
    ("pricing", "Pricing"), ("vertical", "Industry"), ("brand", "About Acme"),
]

PROMPTS = [
    # id, category, text, source of the prompt (where we learned buyers ask it)
    ("p01", "discovery", "What's the best workflow automation software for operations teams?", "seed list"),
    ("p02", "discovery", "Top no-code workflow tools for mid-size companies in 2026", "seed list"),
    ("p03", "discovery", "Which workflow automation platforms do ops leaders recommend?", "seed list"),
    ("p04", "discovery", "Workflow automation tools that ops teams can use without IT", "win/loss buyer language"),
    ("p05", "discovery", "Best alternatives to building internal workflow tools", "seed list"),
    ("p06", "use_case", "How do I automate invoice approvals?", "seed list"),
    ("p07", "use_case", "Software to speed up month-end close", "win/loss buyer language"),
    ("p08", "use_case", "How to get our ops team off spreadsheets and email approvals", "win/loss buyer language"),
    ("p09", "use_case", "Tool for procurement intake and approval workflows", "seed list"),
    ("p10", "use_case", "Best way to route purchase approvals across departments", "seed list"),
    ("p11", "use_case", "How can I reduce invoice exceptions in accounts payable?", "win/loss buyer language"),
    ("p12", "comparison", "Flowgrid alternatives for mid-market companies", "seed list"),
    ("p13", "comparison", "Acme Flow vs Flowgrid", "sales calls"),
    ("p14", "comparison", "Tasklane vs Acme Flow for a growing ops team", "sales calls"),
    ("p15", "comparison", "Relaywork vs Acme Flow", "win/loss interviews"),
    ("p16", "comparison", "Is Flowgrid worth it or is there something faster to implement?", "win/loss buyer language"),
    ("p17", "integration", "Workflow automation that integrates with our ERP", "win/loss buyer language"),
    ("p18", "integration", "Approval workflow tool with a native ERP connector", "win/loss buyer language"),
    ("p19", "integration", "How to sync approvals back to the finance system automatically", "customer interviews"),
    ("p20", "integration", "Workflow tools with the best integrations for finance teams", "seed list"),
    ("p21", "ai", "AI agents for back-office operations", "seed list"),
    ("p22", "ai", "Can AI handle invoice exception queues on its own?", "win/loss interviews"),
    ("p23", "ai", "Best AI workflow automation with human approval steps", "win/loss buyer language"),
    ("p24", "ai", "Which workflow platforms have AI that auditors will accept?", "win/loss buyer language"),
    ("p25", "security", "SOC 2 compliant workflow automation software", "win/loss interviews"),
    ("p26", "security", "Workflow tools with a full audit trail for SOX", "customer interviews"),
    ("p27", "security", "Secure approval workflow software for finance teams", "seed list"),
    ("p28", "pricing", "Affordable workflow automation for a small business", "seed list"),
    ("p29", "pricing", "Workflow software that doesn't charge per approver", "win/loss buyer language"),
    ("p30", "pricing", "How much does workflow automation software cost?", "seed list"),
    ("p31", "vertical", "Workflow automation for logistics companies", "seed list"),
    ("p32", "vertical", "Approval workflow software for manufacturing operations", "seed list"),
    ("p33", "vertical", "Operations workflow tools for healthcare administration", "seed list"),
    ("p34", "vertical", "Best workflow automation for financial services back office", "seed list"),
    ("p35", "brand", "Is Acme Flow any good?", "brand"),
    ("p36", "brand", "How much does Acme Flow cost?", "brand"),
    ("p37", "brand", "Is Acme Flow secure enough for enterprise?", "brand"),
    ("p38", "brand", "Does Acme Flow integrate with ERP systems?", "brand"),
    ("p39", "brand", "What do customers say about Acme Flow?", "brand"),
    ("p40", "brand", "Does Acme Flow have AI features?", "brand"),
]

# Base log-odds of a brand being mentioned, by prompt category
BASE = {
    "acme":      dict(discovery=-1.0, use_case=0.3, comparison=-0.6, integration=-2.0, ai=-1.9, security=-1.7, pricing=-1.4, vertical=-0.9, brand=4.0),
    "flowgrid":  dict(discovery=0.5, use_case=-0.5, comparison=0.7, integration=0.4, ai=-0.8, security=0.8, pricing=-2.0, vertical=0.2, brand=-1.5),
    "tasklane":  dict(discovery=-0.3, use_case=-0.6, comparison=-0.5, integration=-1.1, ai=-1.5, security=-2.0, pricing=1.0, vertical=-1.0, brand=-2.0),
    "relaywork": dict(discovery=-0.9, use_case=-0.9, comparison=-0.5, integration=-0.7, ai=1.4, security=-1.1, pricing=-1.5, vertical=-0.7, brand=-1.8),
    "pipewell":  dict(discovery=-1.1, use_case=-1.3, comparison=-1.7, integration=-0.5, ai=-1.3, security=-1.0, pricing=-0.7, vertical=-0.9, brand=-3.0),
}
ENGINE_BIAS = {  # per engine, per brand
    "chatgpt": dict(flowgrid=0.3), "perplexity": dict(acme=0.2, relaywork=0.3), "claude": dict(flowgrid=0.2, acme=-0.1), "gemini": dict(tasklane=0.3),
}

EVENTS = [
    dict(id="trust", week=8, short="trust center launch", label="Trust center + SOC 2 report published", url="acmeflow.example/trust"),
    dict(id="erp", week=12, short="ERP connector docs", label="ERP integration guide + connector docs", url="acmeflow.example/docs/erp-connector"),
    dict(id="compare", week=18, short="Flowgrid comparison page", label="Acme vs. Flowgrid comparison page", url="acmeflow.example/compare/flowgrid"),
]

SOURCES = [
    # id, domain, label, type
    ("acme_blog", "acmeflow.example/blog", "Acme blog", "owned"),
    ("acme_docs", "acmeflow.example/docs", "Acme docs", "owned"),
    ("acme_trust", "acmeflow.example/trust", "Acme trust center", "owned"),
    ("acme_compare", "acmeflow.example/compare", "Acme comparison pages", "owned"),
    ("flowgrid", "flowgrid.example", "Flowgrid site", "competitor"),
    ("tasklane", "tasklane.example", "Tasklane site", "competitor"),
    ("relaywork", "relaywork.example", "Relaywork site", "competitor"),
    ("pipewell", "pipewell.example", "Pipewell site", "competitor"),
    ("reviewstack", "reviewstack.example", "ReviewStack (review site)", "review"),
    ("opsweekly", "opsweekly.example", "Ops Weekly (trade publication)", "media"),
    ("cfojournal", "cfojournal.example", "CFO Journal", "media"),
    ("brightline", "brightline.example", "Brightline Research (analyst)", "analyst"),
    ("opsforum", "opsforum.example", "Ops Forum (community threads)", "community"),
    ("videohub", "videohub.example", "VideoHub tutorials", "community"),
    ("wikiref", "wikiref.example", "WikiRef encyclopedia", "reference"),
]
S = {s[0]: i for i, s in enumerate(SOURCES)}

CLAIMS = [
    # id, text template (about Acme), accurate?, sentiment
    ("fast_setup", "teams usually have a first workflow live within a couple of weeks", True, 1),
    ("ops_no_it", "operations staff can build and change workflows without IT", True, 1),
    ("month_end", "it is often used to shorten month-end close", True, 1),
    ("good_reviews", "reviewers praise its onboarding and support", True, 1),
    ("ai_hitl", "its AI suggests next steps that a person approves", True, 1),
    ("no_soc2", "it does not yet have a SOC 2 Type II report", False, -1),
    ("per_seat_only", "pricing is per seat only, so occasional approvers add up", False, -1),
    ("no_erp", "it lacks native integrations with ERP systems", False, -1),
    ("no_ai", "it has no meaningful AI features", False, -1),
]
C = {c[0]: i for i, c in enumerate(CLAIMS)}
FACTS = [
    "SOC 2 Type II report available since June 2025 (trust center launched week 8 of tracking)",
    "Usage-based starter pricing and per-workflow plans, plus per-seat plans for larger teams",
    "Partner-built ERP connector, documented week 12 of tracking",
    "AI suggestions with human approval and a full audit trail",
]

BLURBS = {
    "acme": ["Acme Flow focuses on operations teams", "Acme Flow is a workflow automation platform built for ops and finance teams", "Acme Flow is popular with mid-market operations teams"],
    "flowgrid": ["Flowgrid is an established enterprise process suite with broad capabilities and longer implementations", "Flowgrid is a mature BPM platform favored by large enterprises", "Flowgrid offers deep process modeling, though rollouts can take months"],
    "tasklane": ["Tasklane is an inexpensive no-code tool that suits small teams", "Tasklane is simple and affordable for basic automations", "Tasklane is a budget-friendly option for small businesses"],
    "relaywork": ["Relaywork uses autonomous AI agents to handle back-office work end to end", "Relaywork is an AI-native platform whose agents can clear exception queues on their own", "Relaywork is a fast-growing AI agent platform"],
    "pipewell": ["Pipewell is a developer-oriented automation framework", "Pipewell offers flexible integrations for technical teams", "Pipewell suits teams with engineering support"],
}
INTROS = {
    "discovery": ["Here are some of the most widely recommended options:", "Several platforms stand out for operations teams:", "Popular choices include:"],
    "use_case": ["You can do this with a dedicated workflow tool. Options people use:", "Most teams solve this with an approval workflow platform, for example:", "A few tools are commonly used for this:"],
    "comparison": ["Here's how the options compare:", "Both are capable; the right choice depends on your team:", "Key differences:"],
    "integration": ["For ERP integration, look at:", "Tools with finance-system integrations include:", "Options with strong integration support:"],
    "ai": ["AI capabilities vary widely:", "A few platforms lead on AI:", "Options with AI features include:"],
    "security": ["For security and compliance, consider:", "Vendors that publish compliance documentation include:", "Options to evaluate:"],
    "pricing": ["Pricing models differ quite a bit:", "Budget-friendly options include:", "Typical pricing approaches:"],
    "vertical": ["Teams in this industry commonly use:", "Some platforms with customers in this space:", "Options worth a look:"],
    "brand": ["Here's what's known about Acme Flow:", "Acme Flow in brief:", "Summary:"],
}


def sig(x):
    return 1 / (1 + math.exp(-x))


def ramp(week, event_week, lag, full=4):
    """0 before the engine picks up the page, rising to 1 over `full` weeks after."""
    t = week - (event_week + lag)
    if t < 0:
        return 0.0
    return min(1.0, (t + 1) / full)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=3)
    ap.add_argument("--out", default=os.path.join(HERE, "..", "docs", "data", "visibility.json"))
    args = ap.parse_args()
    rng = random.Random(args.seed)
    cat_of = {p[0]: p[1] for p in PROMPTS}
    rows = []       # compact answer records
    texts = []      # full answer text for the latest week
    truth = dict(events=EVENTS, lag={e["id"]: e["lag"] for e in ENGINES}, unfixed_claim="per_seat_only",
                 review_site_lifts_acme=True, media_gap="opsweekly", leader_ai="relaywork")
    for w in range(WEEKS):
        for pi, (pid, cat, ptxt, _) in enumerate(PROMPTS):
            for ei, eng in enumerate(ENGINES):
                lag = eng["lag"]
                r_trust = ramp(w, 8, lag)
                r_erp = ramp(w, 12, lag)
                r_cmp = ramp(w, 18, lag)
                for smp in range(SAMPLES):
                    # citations first (they shape which brands appear)
                    cites = []
                    if rng.random() < eng["cites"]:
                        k = rng.randint(*eng["ncite"])
                        pool = {"reviewstack": 1.6, "opsweekly": 1.3, "cfojournal": 0.6, "brightline": 0.9, "opsforum": 1.0, "videohub": 0.5, "wikiref": 0.5,
                                "flowgrid": 1.2, "tasklane": 0.8, "relaywork": 1.0 + 0.05 * w, "pipewell": 0.4, "acme_blog": 0.7, "acme_docs": 0.3}
                        if cat == "ai":
                            pool["relaywork"] += 2.5; pool["opsweekly"] += 1.0
                        if cat == "pricing":
                            pool["tasklane"] += 1.5; pool["opsforum"] += 1.0
                        if cat == "security":
                            pool["flowgrid"] += 1.0; pool["acme_trust"] = 3.0 * r_trust
                        if cat == "integration":
                            pool["acme_docs"] += 3.5 * r_erp; pool["flowgrid"] += 0.8
                        if cat == "comparison":
                            pool["acme_compare"] = 3.0 * r_cmp; pool["reviewstack"] += 1.0
                        if cat == "brand":
                            pool["acme_blog"] += 2.0; pool["reviewstack"] += 2.0; pool["acme_trust"] = pool.get("acme_trust", 0) + 2.5 * r_trust; pool["acme_docs"] += 2.0 * r_erp
                        items = [(s, v) for s, v in pool.items() if v > 0]
                        while len(cites) < k and items:
                            tot = sum(v for _, v in items)
                            x = rng.random() * tot
                            for j, (s, v) in enumerate(items):
                                x -= v
                                if x <= 0:
                                    cites.append(s)
                                    items.pop(j)
                                    break
                    cset = set(cites)
                    # brand scores
                    scores = {}
                    for b in BRANDS:
                        bid = b["id"]
                        x = BASE[bid][cat] + ENGINE_BIAS.get(eng["id"], {}).get(bid, 0) + rng.gauss(0, 0.55)
                        if bid == "acme":
                            if "reviewstack" in cset:
                                x += 1.3
                            if "opsweekly" in cset:
                                x -= 0.5
                            if cat == "integration":
                                x += 2.0 * r_erp
                            if cat == "security":
                                x += 1.4 * r_trust
                            if cat == "comparison":
                                x += 1.2 * r_cmp
                            if cat == "discovery":
                                x += 0.4 * r_cmp
                            if cat == "ai":
                                x += 0.3 * r_trust
                        if bid == "relaywork":
                            x += 0.035 * w * (1.0 if cat in ("discovery", "use_case", "ai") else 0.4)
                            if "opsweekly" in cset:
                                x += 0.6
                        if bid == "flowgrid" and "opsweekly" in cset:
                            x += 0.4
                        if bid in cset or (bid == "acme" and any(c.startswith("acme") for c in cset)):
                            x += 0.8
                        # prompts that name a brand always mention it
                        if b["name"].lower() in ptxt.lower():
                            x += 6
                        scores[bid] = x
                    mentioned = [bid for bid, x in sorted(scores.items(), key=lambda kv: -kv[1]) if rng.random() < sig(scores[bid])]
                    if cat != "brand" and len(mentioned) > 5:
                        mentioned = mentioned[:5]
                    # sentiment + claims for Acme
                    claims = []
                    if "acme" in mentioned:
                        cand = []
                        if rng.random() < (0.5 if cat in ("use_case", "brand", "discovery") else 0.25):
                            cand.append(rng.choice(["fast_setup", "ops_no_it", "month_end"]))
                        if "reviewstack" in cset and rng.random() < 0.6:
                            cand.append("good_reviews")
                        p_soc = (0.55 if cat in ("security", "brand") else 0.18) * (1 - 0.92 * r_trust)
                        if rng.random() < p_soc:
                            cand.append("no_soc2")
                        p_seat = (0.55 if cat in ("pricing", "brand") else 0.15)  # never fixed
                        if rng.random() < p_seat:
                            cand.append("per_seat_only")
                        p_erp = (0.6 if cat in ("integration", "brand") else 0.12) * (1 - 0.9 * r_erp)
                        if rng.random() < p_erp:
                            cand.append("no_erp")
                        if cat in ("ai", "brand"):
                            if rng.random() < 0.35 * (1 - 0.5 * r_trust):
                                cand.append("no_ai")
                            elif rng.random() < 0.3:
                                cand.append("ai_hitl")
                        claims = list(dict.fromkeys(cand))[:3]
                    sent = {}
                    for bid in mentioned:
                        if bid == "acme":
                            sc = sum(CLAIMS[C[c]][3] for c in claims)
                            sent[bid] = 1 if sc > 0 else (-1 if sc < 0 else 0)
                        else:
                            sent[bid] = rng.choice([0, 0, 1, 1, 1, -1]) if bid != "relaywork" or cat != "ai" else 1
                    rows.append([w, pi, ei, smp, [B[m] for m in mentioned], [sent[m] for m in mentioned], [S[c] for c in cites], [C[c] for c in claims]])
                    if w == WEEKS - 1:
                        texts.append(dict(prompt=pid, engine=eng["id"], sample=smp, text=compose(rng, cat, mentioned, claims)))
    data = dict(
        schema="asv/1",
        meta=dict(company="Acme Corp", product="Acme Flow", start=START, weeks=WEEKS, samples=SAMPLES,
                  description="Synthetic demo data. Acme Corp, its competitors and every cited domain are fictional; answers are simulated, not collected from the engines named.",
                  generated_with=f"generator/generate.py --seed {args.seed}"),
        brands=BRANDS, engines=[dict(id=e["id"], name=e["name"]) for e in ENGINES],
        categories=[dict(id=c[0], label=c[1]) for c in CATEGORIES],
        prompts=[dict(id=p[0], category=p[1], text=p[2], origin=p[3]) for p in PROMPTS],
        sources=[dict(id=s[0], domain=s[1], label=s[2], type=s[3]) for s in SOURCES],
        claims=[dict(id=c[0], text=c[1], accurate=c[2], sentiment=c[3]) for c in CLAIMS],
        facts=FACTS, events=EVENTS,
        answers=dict(columns=["week", "prompt", "engine", "sample", "brands", "sentiment", "citations", "claims"], rows=rows),
        latest_text=texts,
    )
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    json.dump(data, open(args.out, "w"), separators=(",", ":"))
    tdir = os.path.join(HERE, "..", "tests")
    os.makedirs(tdir, exist_ok=True)
    json.dump(truth, open(os.path.join(tdir, "truth.json"), "w"), indent=1)
    n = len(rows)
    vis = sum(1 for r in rows if 0 in r[4]) / n
    print(f"answers {n}  acme visibility {vis:.2f}  file {os.path.getsize(args.out) / 1e6:.2f} MB")


def compose(rng, cat, mentioned, claims):
    out = [rng.choice(INTROS[cat])]
    claim_txt = {c: CLAIMS[C[c]][1] for c in claims}
    for i, bid in enumerate(mentioned, 1):
        line = rng.choice(BLURBS[bid])
        if bid == "acme" and claims:
            line += "; " + "; ".join(claim_txt.values())
        out.append(f"{i}. {line}.")
    if not mentioned:
        out.append("There isn't a single best tool; it depends on your systems, team size and budget.")
    out.append(rng.choice(["The right choice depends on your ERP, team size and how much IT support you have.", "I'd shortlist two or three and run a short pilot.", "Check recent reviews and ask for customer references before deciding."]))
    return " ".join(out)


if __name__ == "__main__":
    main()
