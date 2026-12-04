**▶ [Watch the demo video](https://youtu.be/YfSWUcXF7R4)**

[![Decision Autopsy — Legacy Decision Parity & Evidence Engine](docs/banner-title.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[![Your new system can quietly make the wrong call — Decision Autopsy shows where, and how much money is at risk](docs/banner-value.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[![Open the live demo](docs/banner-open.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

**English** · [Русский](README.ru.md) · [Español](README.es.md) · [中文](README.zh.md)

[![tests](https://github.com/nurready-cmyk/decision-autopsy-Kiroween2026/actions/workflows/test.yml/badge.svg)](https://github.com/nurready-cmyk/decision-autopsy-Kiroween2026/actions/workflows/test.yml)

*This project was created by Nurlan Dyussembayev specifically for Kiroween 2026 and has not been used anywhere before.*

**[🔆 Open the live demo](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)** · [The problem](#-the-problem) · [Money at risk](#-how-much-money-is-at-risk) · [How it works](#-how-it-works) · [The revived table](#-the-revived-technology-a-living-decision-table) · [Proof](#-proof-you-can-check-yourself) · [Built with Kiro](#-how-we-built-it-with-kiro) · [Work with us](#-lets-work-together)

Category: **Resurrection** &nbsp;·&nbsp; Status: hackathon demo (not a finished product) &nbsp;·&nbsp; 151 tests passing &nbsp;·&nbsp; MIT License

---

## 🎯 The problem

Companies replace old software with new software all the time. The new system looks faster and cleaner. But when the code is rewritten, the **business rules get rewritten too** — and sometimes one of them quietly breaks.

The new system can pass every technical test and still make the **wrong business decision**. Usually nobody checks — and the mistake stays hidden until it costs money.

Here is the **same customer**, seen by **both** systems:

| | 🏛️ Old system | 🆕 New system |
|---|---|---|
| Customer already owes | $92,000 | $92,000 |
| New order | $15,000 | $15,000 |
| What it counts | the debt **+ the new order** | **only the debt** (ignores the new order) |
| So the total it checks | **$107,000** | **$92,000** |
| Credit limit | $100,000 | $100,000 |
| **Decision** | ⛔ **HOLD** (correct) | ✅ **SHIP** (wrong) |

Nothing crashed. No error appeared. The new system simply, confidently, approved an order it should have stopped.

![The Analysis screen: the two engines reach different decisions, with the money at risk shown](docs/screenshots/analysis.png)

## 💸 How much money is at risk

One wrong decision is a problem. Hundreds of them is a disaster. **Batch Check** runs a whole stack of orders through both systems at once and shows the business result in plain numbers: how many decisions would change, and **how much money that puts at risk**. Paste the orders, **choose a CSV file** (read in your browser — nothing is uploaded) or **download a template**; an optional fifth column checks your own system's decision against the legacy table. When those external decisions are present, a **Cause of death** panel works out which simple behaviour is consistent with all of them (for example, ignoring the shipment value) and offers the smallest set of probe orders to separate the surviving candidates — saying when none of the probe orders it tries separates two of them — stated as "consistent with N of N", never as proof.

![Batch Check: 24 orders, 5 decisions would change, $92,500 at risk](docs/screenshots/batch-check.png)

This is the heart of the product: not "we rewrote some code", but **"going live as-is would release $92,500 that should have been held."**

## 💡 How it works

Three simple steps — and the result is understandable without any technical training:

1. **Enter an order** (or load the ready example / a whole batch).
2. **Watch it update as you type.** Both engines re-run automatically on every edit — no button to press (a “Run now” button is there if you want it).
3. **See the two decisions side by side** — with the exact reason they differ and the money at risk.

```mermaid
flowchart LR
    A[One order] --> B["Legacy engine<br/>reads the decision table"]
    A --> C["Modern engine<br/>has a hidden defect"]
    B --> D{"Compare decisions<br/>and evidence"}
    C --> D
    D --> E["Clear verdict<br/>+ money at risk<br/>+ proof"]
```

The two engines never see each other's work. A separate comparison step explains the difference **from what actually happened** — no outside or generative AI makes any decision.

## 🔎 The revived technology: a living decision table

Decision tables never disappeared — they live on today in standards like DMN. What Decision Autopsy revives is the older, plain-text, **column-per-rule** table in the style of the 1960s DETAB family (DETAB-X, introduced in 1962 by CODASYL's Systems Group; later the DETAB/65 preprocessor compiled such tables to COBOL): the simple yes/no (Y / N / –) rule sheet used in early enterprise systems. It is inspired by that style, **not an authentic reproduction**, and runs no historical COBOL. We don't just draw a picture of it — the app **reads it from a file and executes it directly**, and you can see exactly which rule fired.

![The decision table, read from a file and executed, with the matched rule highlighted](docs/screenshots/decision-table.png)

You can even **rewrite the rules yourself** inside the app and watch the decisions change — proof that this is a real, general engine, not logic hardcoded for one example. That also makes it useful for companies whose rules only live on paper or in someone's head: write the rule down as a table, and check whether the new software still follows it.

## ▶️ Run locally

It's a static site — no build step, no dependencies. From the project folder, serve it over HTTP and open it in a browser:

```
python3 -m http.server 8000
```

Then open **http://localhost:8000**. Any static file server works; it must be served over HTTP (not opened as a `file://` path) so the browser can load the ES modules and `fetch` the decision table under the strict Content-Security-Policy.

Run the full test suite with:

```
node --test        # 151 tests, Node's built-in runner, no dependencies
```

## ⏱ 60-second judge walkthrough

Short on time? A **60-second tour** button in the app walks these five views for you. Or do it by hand:

1. **Analysis** opens on the GOLDEN scenario: legacy **HOLD**, modern **SHIP**, **$15,000 at risk**, with a one-line plain-language root cause at the top. Edit any amount — the verdict updates as you type.
2. **Batch Check → Load sample batch → Run batch:** 24 orders, 5 decisions change, **$92,500 at risk**. Add a 5th column (`HOLD` or `SHIP`) to check *your own* system against the legacy table instead of the demo engine.
3. **Decision Table:** the rules are read from a file and executed, with the matched rule highlighted. Edit a rule and watch Analysis and Batch Check follow it.
4. **Evidence:** exactly what each engine read, calculated and decided, side by side.
5. **Test Lab:** every scenario through the real engines, plus a 1,000-order boundary sweep with the smallest one-cent counterexample.

## 🧪 Proof you can check yourself

We don't ask you to take our word for it. A built-in **Test Lab** runs every scenario through the real engines, right in your browser, plus a deterministic 1,000-order boundary sweep that reports the smallest one-cent counterexample — and 151 automated tests back the logic. The Decision Table page also runs a logical **health check** of the rules (unreachable rules, ELSE gaps, order-hidden conflicts, dead conditions), and you can **verify any report** you downloaded by loading it back: it re-runs the engines on the report's own stored table and inputs and tells you whether it reproduces.

![The Test Lab dashboard: pass/fail, match/discrepancy, and the parity rate](docs/screenshots/test-lab.png)

**What you can export:** the single-order **audit report** (JSON — the input, both engine traces, the comparison, your review, and the decision-table source with its SHA-256) and the **batch report** (JSON — every order's decisions, status and amount at risk, the totals, and any skipped rows). **What you can share:** a one-line text summary plus the live link, opened in **WhatsApp, Telegram or email** — never the JSON file itself.

## 🛠 How we built it with Kiro

Only what is in the repository — each item links to files you can open and check:

- **Core engine first, then the spec.** The parser, the two engines, the comparison and the evidence were built and tested first; Kiro then wrote the feature spec *from that real architecture* — [requirements](.kiro/specs/decision-autopsy/requirements.md), [design](.kiro/specs/decision-autopsy/design.md), [tasks](.kiro/specs/decision-autopsy/tasks.md) in [`.kiro/specs/decision-autopsy/`](.kiro/specs/decision-autopsy/).
- **Hardening was spec-first.** For the pre-submission correctness round, the bugfix spec with EARS acceptance criteria was written *before* the fixes, in [`.kiro/specs/stage1-hardening/`](.kiro/specs/stage1-hardening/).
- **So was the next feature round.** [`.kiro/specs/wave2-features/`](.kiro/specs/wave2-features/) (table health, report verification, the tour, CSV upload) was committed on its own *before* any of that feature code — the git history shows the spec commit first.
- **Steering keeps it consistent.** [`.kiro/steering/product.md`](.kiro/steering/product.md) pins the business rules; [`.kiro/steering/tech.md`](.kiro/steering/tech.md) pins the constraints (vanilla ES modules, no dependencies, no `package.json`, business code runs in both Node and the browser).

We describe only what is in the repo. We revive the *idea* of the plain-text decision table; we do not run authentic historical COBOL. The migration defect in the modern engine is deliberate — it is the thing the product is built to catch.

## 🤝 Let's work together

I'm **Nurlan Dyussembayev**. I'd be glad to work with:

- companies modernizing their old systems,
- teams who want to try this on a pilot project,
- partners in business automation and AI,
- the **Kiro community** — I'd like to help bring Kiro and AI-assisted building to businesses and developers across **Central Asia and the CIS**, as a future Kiro ambassador.

📧 **kaznurlan@gmail.com**

---

### In short
Business decision checking · legacy system modernization · business-rule validation · decision parity · decision-table engine · migration risk · money at risk · audit evidence · built with Kiro · Kiroween 2026 · Resurrection.

### Built with
HTML, CSS, plain JavaScript (ES modules), Node.js built-in test runner, browser localStorage. No frameworks, no server, no database, no outside AI. Runs as a static site on GitHub Pages.

```
node --test     # run the full test suite (151 tests)
```

### Status
A hackathon demo built for **Kiroween 2026** (Resurrection category). Not a finished commercial product.

### License
MIT © 2026 Nurlan Dyussembayev
