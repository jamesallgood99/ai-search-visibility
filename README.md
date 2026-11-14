# AI Search Visibility

How AI answer engines describe your brand. Every week the tracker asks ChatGPT, Perplexity, Claude and Gemini the same buyer questions, three times each, and measures whether your brand shows up, where it ranks, which sources the answers cite, and what they get wrong. It also shows whether the content you publish changes the answers.

**Live demo:** https://jamesallgood99.github.io/ai-search-visibility/ (add `?tour` for the guided tour)

## What it answers

- **How visible are we?** Share of answers that mention Acme Flow, by engine and week, with 95% intervals. The headline uses unbranded questions only, because a question that names you always mentions you.
- **Which buyer questions are we losing?** For each of 40 questions, the status (Acme leads, contested, competitor wins), the leading competitor and the sources engines cite. Several questions come straight from buyer language in the [Win/Loss Engine](https://github.com/jamesallgood99/win-loss-engine).
- **Who owns which conversations?** Share of voice, first-mention rate and position by brand and question type.
- **What sources drive the answers?** Every cited source, how often Acme appears when it's cited vs. when it isn't, and which sources show up in answers that leave Acme out.
- **What do AI answers get wrong?** Claims about Acme checked against a fact sheet, by engine, tracked weekly.
- **Did our content work?** Before-and-after visibility for each launch on the questions it targeted, and the week each engine picked it up.
- **What should we do?** Ranked recommendations, a one-click editable PowerPoint readout and a CSV of weekly metrics.

## Why three samples a week

AI answers change from run to run. A single screenshot of one answer proves nothing, and neither does a week-over-week swing within sampling noise. The tracker asks each question three times per engine per week: 40 questions × 4 engines × 3 samples comes to 480 answers a week. It reports intervals and only calls a change when it clears a significance test.

## Metrics

- **Visibility:** share of answers mentioning the brand, with a 95% Wilson interval. Week-over-week changes use a two-proportion z-test.
- **Share of voice:** the brand's mentions divided by all tracked-brand mentions. **Mentioned first** and **average position** come from the order brands appear in.
- **Citation lift:** Acme's mention rate when a source is cited, divided by its rate when that source isn't cited.
- **Accuracy:** claims are checked against the fact sheet. A wrong claim is *fading* when its last-4-week rate falls under 40% of its first-6-week rate, and *persisting* when it stays over 75%.
- **Launch pickup:** the first week after launch where the 3-week average visibility on the targeted questions beats the pre-launch level by 15 points.

## The demo data

`generator/generate.py` (standard library only, seeded) simulates 26 weekly runs, May to October 2026: 12,480 answers. Acme Corp, its competitors (Flowgrid, Tasklane, Relaywork and Pipewell, the same ones as in the Win/Loss Engine) and every cited site are fictional, and all domains use the reserved `.example` TLD. **The engine names are real products, but every answer is simulated, not collected from them.**

The generator plants known patterns, and `tests/engine.test.mjs` checks that the engine finds each one:

| Planted | Found |
|---|---|
| Trust center + SOC 2 report (week 8) lifts security-question visibility | Up on all four engines; Perplexity picks it up first, Claude weeks later |
| ERP connector docs (week 12) lift integration-question visibility | Up on all four engines, from 15–31% to 50–82% |
| Flowgrid comparison page (week 18) lifts comparison questions | Up on all four engines |
| "No SOC 2" and "no ERP integration" claims fade after the facts are published | 31%→2% and 25%→3% |
| "Per-seat pricing only" is never corrected | Persists at about 25% of mentions |
| Answers citing the review site mention Acme far more often | 1.75x lift |
| A trade publication covers competitors, not Acme | 0.79x |
| Relaywork owns AI questions | Leads with about 90% visibility |

## Run it locally

```bash
python3 generator/generate.py          # writes docs/data/visibility.json and tests/truth.json
node tests/engine.test.mjs             # checks the engine against the planted patterns
python3 -m http.server 8000 -d docs    # open http://localhost:8000
```

## Project layout

```
generator/generate.py   simulated weekly answers (schema asv/1)
docs/                   the GitHub Pages site
  js/engine.js          visibility, share of voice, question status, citations, accuracy, launch impact, recommendations
  js/app.js             dashboard views and the answers explorer
  js/deck.js            leadership deck (.pptx)
  js/tour.js            guided tour (?tour)
tests/                  engine tests and the generator's answer key
```

## Production

A collector runs the question set against each engine on a schedule, through each engine's API with web search where it's available, and stores raw answers. Claude then extracts brands, order, sentiment, citations and claims into the same `asv/1` format, so the dashboard works unchanged. The question set should be refreshed quarterly from win/loss interviews, sales calls and search data.

## Connections

- Buyer questions come from the [Win/Loss Engine](https://jamesallgood99.github.io/win-loss-engine/)'s buyer language and objections.
- Same Acme Corp as [Full-Funnel Attribution](https://jamesallgood99.github.io/full-funnel-attribution/) and the Win/Loss Engine.
- Competitor positioning feeds the [Competitive Intel Tracker](https://jamesallgood99.github.io/competitive-intel-tracker/).

## License

MIT
