# AI Session Logs, Tool Traces & Usage Heatmap

本目录保存完成本项目全过程（从环境搭建、方案设计、编码实现、自动化测试、热升级与打包验证，到实机 Web 工作台验收）的完整未修改 AI 对话与工具调用 trace，以及最近 6 个月（超过 3 个月要求）的日常 AI Agent 用量热力图。

---

## 1. 使用的 AI 工具与模型

| 角色 | 工具 | 模型 | 说明 |
| --- | --- | --- | --- |
| 主开发 Agent | Antigravity IDE / Agent | Gemini 4 Neon (XHigh) | 环境构建、公开 API 调研、架构规划、代码编写、测试修复、打包与热升级验证、文档整理 |
| 浏览器验证子代理 | Antigravity Browser Subagent | Gemini Flash | 打开本地 Web 工作台（`http://127.0.0.1:4173`）实机检查插件页、侧栏页、右侧工作台 Dock、对话双向同步与控制台无报错 |

---

## 2. 导出文件与导出方式

全部记录均直接复制自 Antigravity 原生持久化日志目录 `~/.gemini/antigravity/brain/<conversation-id>/.system_generated/logs/`，未作筛选、删节或摘要；导出前通过正则扫描确认不包含任何真实 API Key、Token、Cookie 或 JWT（`redactions=0`）。

| 文件 | 会话 ID | 内容与导出方式 |
| --- | --- | --- |
| [antigravity-main-transcript.jsonl](./antigravity-main-transcript.jsonl) | `fa72a5af-5ca0-4805-9fb3-a3a3a8a5206d` | 主会话紧凑版完整记录（含每条用户指令、模型回复与全部工具调用及结果） |
| [antigravity-main-transcript-full.jsonl](./antigravity-main-transcript-full.jsonl) | `fa72a5af-5ca0-4805-9fb3-a3a3a8a5206d` | 主会话未截断完整记录（包含所有长文件读写与命令输出原文） |
| [subagent-browser-feishu-transcript-full.jsonl](./subagent-browser-feishu-transcript-full.jsonl) | `7f3b0872-e501-47d2-9254-7360c8983543` | 浏览器子代理 #1 完整 trace（登录并读取任务说明） |
| [subagent-browser-workbench-verifier-transcript-full.jsonl](./subagent-browser-workbench-verifier-transcript-full.jsonl) | `e524f24a-295d-46c8-bfc3-389f7c2cd395` | 浏览器子代理 #2 完整 trace（`http://127.0.0.1:4173` 实机验收） |
| [usage-heatmap/magpie-agent-usage-heatmap.jpg](./usage-heatmap/magpie-agent-usage-heatmap.jpg) | — | Magpie 本地多 Agent 观测面板原图截图（覆盖 8 个 Agent、178 天内 89 个活跃日、按天 Token 热力图） |
| [usage-heatmap/agent-usage-heatmap.png](./usage-heatmap/agent-usage-heatmap.png) | — | 基于本机原始会话日志生成的按工具拆分热力图（覆盖 `2026-06-01` 至 `2026-12-03`） |

---

## 3. 会话阶段与 Git 提交对应关系

本次任务在单一连续的主会话（`fa72a5af-5ca0-4805-9fb3-a3a3a8a5206d`，`2026-12-03 11:54` – `13:12 UTC+8`）内完成，各阶段与提交的对应关系如下：

| 序号 | Commit Hash | 时间 (UTC+8) | 提交说明 | 对应会话阶段 |
| --- | --- | --- | --- | --- |
| 0 | — | 11:54 – 12:28 | — | 环境准备（`mise`、`node@24.20.0`、源码 `build:local`、`hello-tool` 跑通）与 `/plan` 方案评审 |
| 1 | `c6ba1b0` | 12:37:15 | `docs: initialize repository README with project overview` | 创建公开仓库并推送仅含 `README.md` 的首个 commit |
| 2 | `f1e3bf5` | 12:42:01 | `chore: scaffold plugin package from tool-with-panel template` | 使用 `create-agh-plugin.mjs` 初始化脚手架并验证基线构建与测试 |
| 3 | `b61e85c` | 12:44:37 | `feat: implement storyboard domain model and OwnedStore repository` | 编写 `src/schema.ts`、`src/store.ts`（含未知字段透传保留与精确时长汇总） |
| 4 | `7947baa` | 12:45:25 | `feat: add storyboard CRUD tools with approval-gated delete` | 实现 4 个分镜工具与 `storyboard_delete` 审批元数据 |
| 5 | `43e3c4a` | 12:46:27 | `feat: add profile query and effect services for panel synchronization` | 实现 3 个 `profile` 服务与 `storyboard.delete` 的 `prepare()` / `effectPolicy` |
| 6 | `23ebe22` | 12:48:20 | `feat: build bilingual storyboard workbench panel with debug console` | 实现双入口（右 Dock + 左导航页）中英文 React 面板与调试演练区 |
| 7 | `5c2e41b` | 12:50:51 | `test: add backend, approval-gate, and client panel test suites` | 补齐 `0.1.0` 全套测试（含 `createAuthorTestkit` 审批单测），打 `v0.1.0` 标签 |
| 8 | `7c7c3df` | 12:53:44 | `feat: upgrade plugin to 0.2.0 with cameraMovement and backward-compatible storage` | 升级 `0.2.0` 新增 `cameraMovement` 运镜字段与面板支持 |
| 9 | `77912e5` | 12:57:08 | `test: add hot-upgrade generation pinning and bidirectional store compatibility tests` | 新增 `test/hot-upgrade.test.mjs` 与结构化 `CAPABILITY_DENIED` 错误提示，6/6 测试通过 |
| 10 | `a936f5c` | 13:05:44 | `chore: add dev launcher, pack verification, hot-upgrade demo scripts, and design docs` | 添加 `Makefile`、一键启动/`verify-pack`/`demo-hot-upgrade` 脚本、Web 实机验收修复、`docs/DESIGN.md` 与完整 `README.md` |
| 11 | `4ed06d8` | 13:11:10 | `docs: add AI session logs, trace metadata, and usage heatmap` | 导出完整 AI 会话与 trace、基于本地日志的 6 个月 Agent 用量热力图与说明文档 |
| 12 | *(本提交)* | 13:21 | `docs: add Magpie built-in AI agent usage heatmap screenshot` | 补充未裁剪的 Magpie 自带多 Agent 用量观测热力图原图并更新索引与最新会话记录 |

---

## 4. 日常 AI Agent 用量热力图说明

### 4.1 工具自带多 Agent 观测热力图（Magpie，优先采用）

![Magpie Built-in AI Agent Usage Heatmap](./usage-heatmap/magpie-agent-usage-heatmap.jpg)

- **来源**：本机 Magpie 观测面板（`观测 / 用量 / 会话`）原图截图，未裁剪未修改。
- **覆盖范围与核心数据**：覆盖近 6 个月（178 天内 **89 个活跃日**，**最长连续 47 天**，累计活跃时长 **991 小时 47 分**，单日峰值 **11 月 23 日 75M token**），涵盖日常使用的全部 8 个 AI Agent（含 Codex 510M token、Antigravity 426M token、ZCode 41M token、DeepSeek Harness 22M token、Claude Code 11M token 等）。

### 4.2 按工具拆分的本机原始日志热力图（补充）

![Daily AI Agent Usage Heatmap](./usage-heatmap/agent-usage-heatmap.png)

- **统计区间**：`2026-06-01` 至 `2026-12-03`（覆盖完整 6 个月，满足「至少最近 3 个月」要求；图内同时标注最近 90 天统计）。
- **统计口径**：直接读取本机各日常 AI Agent 工具的原始会话记录，按本地日期（`UTC+8`）统计每日会话数（Daily Sessions），不裁剪、不修改真实数据：
  - **Codex CLI**：`~/.codex/sessions/` 与 `~/.codex/archived_sessions/`（`1,855` 个会话 / `57` 个活跃日；近 90 天 `1,843` 个会话）。
  - **Antigravity**：`~/.gemini/antigravity/conversations/*.db` 与 `~/.gemini/antigravity/brain/`（`140` 个会话 / `18` 个活跃日；近 90 天 `139` 个会话）。
  - **Claude Code**：`~/.claude/history.jsonl` 与 `~/.claude/projects/**/*.jsonl`（`66` 个会话 / `19` 个活跃日；近 90 天 `43` 个会话）。
  - **Kiro**：`~/.kiro/sessions/`（`4` 个会话 / `4` 个活跃日）。
  - **合计**：`2,065` 个会话，覆盖 `86` 个活跃日（近 90 天 `2,029` 个会话、`68` 个活跃日，单日峰值 `223` 个会话）。
- **无可用本地统计数据的工具说明**：本机虽安装有 `Cursor`（`~/.cursor/`）与 `WorkBuddy`（`~/.workbuddy/`），但二者本地目录中未保存可按日统计的完整会话用量记录，故未纳入热力图统计。
