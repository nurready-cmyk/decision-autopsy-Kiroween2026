**▶ [观看演示视频](https://youtu.be/YfSWUcXF7R4)**

[![Decision Autopsy — Legacy Decision Parity & Evidence Engine](docs/banner-title.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[![你的新系统可能在不知不觉中做出错误的决定 — Decision Autopsy 会告诉你在哪里、有多少钱面临风险](docs/banner-value.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[![打开在线演示](docs/banner-open.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · **中文**

[![tests](https://github.com/nurready-cmyk/decision-autopsy-Kiroween2026/actions/workflows/test.yml/badge.svg)](https://github.com/nurready-cmyk/decision-autopsy-Kiroween2026/actions/workflows/test.yml)

*本项目由 Nurlan Dyussembayev 专为 Kiroween 2026 创建，此前从未在任何地方使用过。*

**[🔆 打开在线演示](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)** · [问题](#-问题) · [面临风险的金额](#-有多少钱面临风险) · [工作原理](#-工作原理) · [复活的决策表](#-复活的技术一张活的决策表) · [验证](#-你可以自己验证) · [用 Kiro 构建](#-我们如何用-kiro-构建) · [合作](#-让我们合作)

类别：**Resurrection** &nbsp;·&nbsp; 状态：黑客松演示（尚非成品） &nbsp;·&nbsp; 151 项测试通过 &nbsp;·&nbsp; MIT 许可证

---

## 🎯 问题

企业经常用新软件替换旧软件。新系统看起来更快、更干净。但在重写代码时，**业务规则也被一并重写** —— 有时其中一条会悄悄出错。

新系统可以通过所有技术测试，却仍然做出**错误的业务决定**。通常没有人去核对 —— 于是这个错误一直被隐藏，直到造成金钱损失。

下面是**同一位客户**，在**两个**系统眼中的样子：

| | 🏛️ 旧系统 | 🆕 新系统 |
|---|---|---|
| 客户已欠款 | $92,000 | $92,000 |
| 新订单 | $15,000 | $15,000 |
| 它所计算的 | 欠款 **+ 新订单** | **仅欠款**（忽略了新订单） |
| 它核对的总额 | **$107,000** | **$92,000** |
| 信用额度 | $100,000 | $100,000 |
| **决定** | ⛔ **暂停发货**（正确） | ✅ **发货**（错误） |

没有崩溃，没有报错。新系统只是信心十足地批准了一笔本应被拦下的订单。

![分析页面：两个引擎得出不同的决定，并显示面临风险的金额](docs/screenshots/analysis.png)

## 💸 有多少钱面临风险

一个错误的决定是个问题，成百上千个则是灾难。**Batch Check（批量检查）** 一次性让一整批订单经过两个系统，并用清晰的数字展示业务结果：有多少决定会改变，以及**这会让多少钱面临风险**。可以粘贴订单、**选择 CSV 文件**（在浏览器中读取 —— 不上传任何内容）或**下载模板**；可选的第五列用旧表核对你自己系统的决定。当存在这些外部决定时，**“死因”** 面板会推断哪种简单行为能与它们全部一致（例如忽略发货金额），并给出能区分存活候选的最小探针订单集合（当所试的探针订单都无法区分其中两者时会明确说明）—— 表述为“与 N 条中的 N 条一致”，而非证明。

![Batch Check：24 笔订单，5 个决定会改变，$92,500 面临风险](docs/screenshots/batch-check.png)

这正是产品的核心：不是"我们重写了一些代码"，而是**"照现状上线会放走本应被拦下的 $92,500"。**

## 💡 工作原理

三个简单步骤 —— 无需任何技术培训就能看懂结果：

1. **输入一笔订单**（或加载现成示例／一整批）。
2. **结果随输入实时更新。** 每次修改时两个引擎都会自动重新计算 —— 无需按任何按钮（如需要，也提供“运行”按钮）。
3. **并排查看两个决定** —— 以及它们产生差异的确切原因和面临风险的金额。

```mermaid
flowchart LR
    A[一笔订单] --> B["旧引擎<br/>读取决策表"]
    A --> C["新引擎<br/>带有隐藏缺陷"]
    B --> D{"比较决定<br/>与证据"}
    C --> D
    D --> E["清晰的结论<br/>+ 面临风险的金额<br/>+ 证据"]
```

两个引擎从不查看对方的工作。一个独立的比较步骤会**根据实际发生的情况**解释差异 —— 没有任何外部或生成式 AI 参与决策。

## 🔎 复活的技术：一张活的决策表

决策表从未消失 —— 它们至今仍活在 DMN 等标准中。Decision Autopsy 复活的是更古老的、纯文本的**每条规则一列**的决策表，沿用 1960 年代 DETAB 家族的风格（DETAB-X 于 1962 年由 CODASYL 的 Systems Group 提出；后来的 DETAB/65 预处理器会把这类表编译成 COBOL）—— 即早期企业系统所用的简单是／否（Y / N / –）规则表。它**受该风格启发，而非真实复刻**，也不运行任何历史 COBOL。我们不只是画出它的样子 —— 应用程序会**从文件中读取并直接执行它**，而且你能看到究竟是哪条规则被触发。

![决策表：从文件读取并执行，匹配的规则被高亮显示](docs/screenshots/decision-table.png)

你甚至可以在应用内**自己重写规则**，看着决定随之改变 —— 这证明它是一个真正通用的引擎，而不是为单个示例写死的逻辑。这也让它对那些规则只存在于纸上或某人脑中的企业很有用：把规则写成一张表，然后检查新软件是否仍然遵循它。

## ▶️ 本地运行

这是一个静态站点 —— 无需构建，无依赖。在项目目录下用 HTTP 提供服务并在浏览器中打开：

```
python3 -m http.server 8000
```

然后打开 **http://localhost:8000**。任何静态文件服务器都可以；必须通过 HTTP 提供（而不是以 `file://` 路径打开），这样浏览器才能在严格的 CSP 下加载 ES 模块并用 `fetch` 获取决策表。

运行完整测试套件：

```
node --test        # 151 项测试，Node 内置运行器，无依赖
```

## ⏱ 给评委的 60 秒导览

时间紧？应用内的**“60 秒导览”**按钮会带你走完这五个视图。或者手动操作：

1. **Analysis** 以 GOLDEN 场景打开：旧系统 **暂停发货**、新系统 **发货**、**$15,000 面临风险**，顶部有一行通俗的根因说明。修改任意金额 —— 结论随输入实时更新。
2. **Batch Check → Load sample batch → Run batch：** 24 笔订单，5 个决定改变，**$92,500 面临风险**。加上第 5 列（`HOLD` 或 `SHIP`）即可用旧表核对*你自己的*系统，而非演示引擎。
3. **Decision Table：** 规则从文件读取并执行，命中的规则会高亮。编辑一条规则，看 Analysis 与 Batch Check 随之改变。
4. **Evidence：** 并排展示每个引擎究竟读取、计算并决定了什么。
5. **Test Lab：** 每个场景经过真实引擎，外加 1000 笔临界订单扫描与最小的一分钱反例。

## 🧪 你可以自己验证

我们不要求你只听我们说。内置的 **Test Lab（测试实验室）** 会用真实引擎在你的浏览器里运行每个场景，还会对信用额度临界处的 1000 笔订单做一次确定性扫描，报告最小的“超出一分钱”反例 —— 并有 151 项自动化测试为逻辑背书。Decision Table 页面还会对规则做一次逻辑**健康检查**（永不触发的规则、落入 ELSE 的组合、被顺序掩盖的冲突、从不影响结果的条件）；你下载的任何报告都可以**重新验证**：载入后在报告自带的表与输入上重跑引擎，并告诉你是否可复现。

![Test Lab 仪表板：pass/fail、match/discrepancy 以及一致率](docs/screenshots/test-lab.png)

**可以导出的内容：** 单笔订单的审计报告（JSON —— 输入、两个引擎的追踪、比较、你的复核，以及决策表源码及其 SHA-256）和批量报告（JSON —— 每笔订单的决定、状态与面临风险的金额、汇总以及被跳过的行）。**可以分享的内容：** 一行文字摘要加在线链接，在 **WhatsApp、Telegram 或电子邮件**中打开 —— 而不是 JSON 文件本身。

## 🛠 我们如何用 Kiro 构建

只列出仓库里确有的东西 —— 每一项都链接到你可以打开核对的文件：

- **先有核心引擎，后有规格。** 解析器、两个引擎、比较与证据是最先构建并测试的；随后 Kiro *依据这套真实架构* 编写了功能规格 —— [需求](.kiro/specs/decision-autopsy/requirements.md)、[设计](.kiro/specs/decision-autopsy/design.md)、[任务](.kiro/specs/decision-autopsy/tasks.md)，位于 [`.kiro/specs/decision-autopsy/`](.kiro/specs/decision-autopsy/)。
- **修复轮次先写规格。** 在提交前的修复轮次中，带 EARS 验收标准的修复规格是在动手修复*之前*写好的，位于 [`.kiro/specs/stage1-hardening/`](.kiro/specs/stage1-hardening/)。
- **接下来的功能轮次同样如此。** [`.kiro/specs/wave2-features/`](.kiro/specs/wave2-features/)（表健康检查、报告验证、导览、CSV 上传）是在这些功能代码*之前*单独提交的 —— git 历史中规格提交排在最前。
- **Steering 保持一致。** [`.kiro/steering/product.md`](.kiro/steering/product.md) 固定业务规则；[`.kiro/steering/tech.md`](.kiro/steering/tech.md) 固定约束（纯 ES 模块、无依赖、无 `package.json`，业务代码在 Node 与浏览器中都能运行）。

我们只描述仓库里确有的东西。我们复活的是纯文本决策表这一*理念*；并不运行真正的历史 COBOL。新引擎中的迁移缺陷是故意设置的 —— 它正是本产品要捕捉的目标。

## 🤝 让我们合作

我是 **Nurlan Dyussembayev**。我很乐意与以下各方合作：

- 正在升级旧系统的企业，
- 希望在试点项目中尝试本方案的团队，
- 业务自动化与 AI 领域的合作伙伴，
- **Kiro 社区** —— 我希望作为未来的 Kiro 大使，帮助**中亚和独联体地区**的企业与开发者了解 Kiro 和 AI 辅助开发。

📧 **kaznurlan@gmail.com**

---

### 简述
业务决策核对 · 旧系统现代化 · 业务规则验证 · 决策一致性 · 决策表引擎 · 迁移风险 · 面临风险的金额 · 审计证据 · 用 Kiro 构建 · Kiroween 2026 · Resurrection。

### 技术栈
HTML、CSS、纯 JavaScript（ES 模块）、Node.js 内置测试运行器、浏览器 localStorage。无框架、无服务器、无数据库、无外部 AI。作为静态站点运行在 GitHub Pages 上。

```
node --test     # 运行完整测试套件（151 项测试）
```

### 状态
为 **Kiroween 2026**（Resurrection 类别）创建的黑客松演示。并非成品商业产品。

### 许可证
MIT © 2026 Nurlan Dyussembayev
