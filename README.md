[![Decision Autopsy — Legacy Decision Parity & Evidence Engine](docs/banner-title.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[![Your new system can quietly make the wrong call — Decision Autopsy shows where, and how much money is at risk](docs/banner-value.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[![Open the live demo](docs/banner-open.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

**English** · [Русский](README.ru.md) · [Español](README.es.md) · [中文](README.zh.md)

*This project was created by Nurlan Dyussembayev specifically for Kiroween 2026 and has not been used anywhere before.*

**[🔆 Open the live demo](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)** · [The problem](#-the-problem) · [Money at risk](#-how-much-money-is-at-risk) · [How it works](#-how-it-works) · [The revived table](#-the-revived-technology-a-living-decision-table) · [Proof](#-proof-you-can-check-yourself) · [Built with Kiro](#-how-we-built-it-with-kiro) · [Work with us](#-lets-work-together)

Category: **Resurrection** &nbsp;·&nbsp; Status: hackathon demo (not a finished product) &nbsp;·&nbsp; 72 tests passing &nbsp;·&nbsp; MIT License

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

One wrong decision is a problem. Hundreds of them is a disaster. **Batch Check** runs a whole stack of orders through both systems at once and shows the business result in plain numbers: how many decisions would change, and **how much money that puts at risk**.

![Batch Check: 24 orders, 5 decisions would change, $92,500 at risk](docs/screenshots/batch-check.png)

This is the heart of the product: not "we rewrote some code", but **"going live as-is would release $92,500 that should have been held."**

## 💡 How it works

Three simple steps — and the result is understandable without any technical training:

1. **Enter an order** (or load the ready example / a whole batch).
2. **Press one button.** Both systems decide, independently.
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

Decision Autopsy brings back a classic, almost-forgotten tool: the **rule-based decision table** — the simple yes/no (Y / N / –) rule sheet used in early enterprise systems. We don't just draw a picture of it. The app **reads it from a file and actually runs it** — and you can see exactly which rule fired.

![The decision table, read from a file and executed, with the matched rule highlighted](docs/screenshots/decision-table.png)

You can even **rewrite the rules yourself** inside the app and watch the decisions change — proof that this is a real, general engine, not logic hardcoded for one example. That also makes it useful for companies whose rules only live on paper or in someone's head: write the rule down as a table, and check whether the new software still follows it.

## 🧪 Proof you can check yourself

We don't ask you to take our word for it. A built-in **Test Lab** runs every scenario through the real engines, right in your browser, and 72 automated tests back the logic.

![The Test Lab dashboard: pass/fail, match/discrepancy, and the parity rate](docs/screenshots/test-lab.png)

Every result can be exported as a JSON audit report, and shared straight to **WhatsApp, Telegram or email** as a short summary with the live link.

## 🛠 How we built it with Kiro

- We first built and tested the **core engine** (the parser, the two engines, the comparison, the evidence).
- Then Kiro wrote the project's **specs** — requirements, design and tasks — from the real architecture, and those specs drove the interface and release stages.
- **Steering files** kept the work consistent across stages.

We describe only the Kiro features we actually used. We revive the *idea* of the decision table; we do not claim to run authentic historical COBOL. The migration defect in the modern engine is deliberate — it is the thing the product is built to catch.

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
node --test     # run the full test suite (72 tests)
```

### Status
A hackathon demo built for **Kiroween 2026** (Resurrection category). Not a finished commercial product.

### License
MIT © 2026 Nurlan Dyussembayev
