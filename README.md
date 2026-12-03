# Short-Drama Storyboard Plugin (`shortdrama-storyboard`)

一个基于 TypeScript 开发的短剧分镜管理插件（`v0.2.0`），提供 **Agent 分镜 CRUD 工具**、**审批门控删除**、**双入口工作台侧栏面板（含总时长与调试区）**，并完整实现 **`0.1.0 → 0.2.0` 热升级验证**与 **`plugins pack` 干净环境打包安装验证**。全程可使用内置 Demo 模型运行，**不需要任何 API Key**。

---

## 1. 仓库结构与推荐阅读顺序

建议按以下顺序阅读本项目：

1. **[README.md](./README.md)**（当前文档）：安装、一条命令启动、测试、演示脚本与假设说明。
2. **[docs/DESIGN.md](./docs/DESIGN.md)**：架构图、删除审批设计权衡、双入口面板实现、`0.1.0 → 0.2.0` 热升级数据兼容性深度分析与权限最小化审计。
3. **[package.json](./package.json)**：`agnes.provides`、`capabilities`、`hostProvidedExternals` 与双语元数据声明。
4. **后端核心源码**：
   - [src/schema.ts](./src/schema.ts)：TypeBox 参数/输出 schema（含 `v0.1.0` 与 `v0.2.0` `cameraMovement` 定义）。
   - [src/store.ts](./src/store.ts)：基于 `OwnedStore` 的事务仓储、领域校验、总时长汇总与未知字段透传保留。
   - [src/tools.ts](./src/tools.ts)：4 个 Agent 工具（`storyboard_list`、`storyboard_create`、`storyboard_update`、`storyboard_delete`）。
   - [src/services.ts](./src/services.ts)：3 个 `profile` 服务（`storyboard.list`、`storyboard.mutate`、`storyboard.delete` 含 `prepare()` 与审批策略）。
   - [src/plugin.ts](./src/plugin.ts) / [src/index.ts](./src/index.ts)：Cordis 插件注册入口。
5. **前端工作台面板**：
   - [client/agnes.client.json](./client/agnes.client.json)：浏览器模块声明（`lifetime: "profile"`、`services` 白名单、`homeEntries`）。
   - [client/index.js](./client/index.js)：零构建纯 ESM React 面板（同时注册右侧 `workbenchPanels` Dock 与左侧 `homeEntries` 侧栏页，含中英文切换、操作回执持久化恢复与调试演练区）。
6. **测试与自动化验证脚本**：
   - [test/plugin.test.mjs](./test/plugin.test.mjs)：工具与 `profile` 服务双向同步、持久化、参数校验与卸载清理。
   - [test/approval.test.mjs](./test/approval.test.mjs)：基于 `createAuthorTestkit` 的删除审批拒绝/批准端到端验证。
   - [test/panel.test.mjs](./test/panel.test.mjs)：基于 `@agnes/web-client/testkit` 的双语 DOM 交互、右 Dock 注册、审批挂起恢复与调试面板测试。
   - [test/hot-upgrade.test.mjs](./test/hot-upgrade.test.mjs)：`0.1.0 → 0.2.0` 代际 pin、宿主激活围栏与 `0.1.0 → 0.2.0 → 回滚 0.1.0 → 0.2.0` 无损兼容测试。
   - [scripts/dev.sh](./scripts/dev.sh)、[scripts/verify-pack.sh](./scripts/verify-pack.sh)、[scripts/demo-hot-upgrade.sh](./scripts/demo-hot-upgrade.sh)、[Makefile](./Makefile)。
7. **AI 协作记录**：[ai-logs/README.md](./ai-logs/README.md)（完整会话与工具调用 trace、日常 3 个月用量热力图）。

---

## 2. 环境准备与安装

### 前置依赖

- **Node.js 24.10+**（建议使用 `mise` 安装宿主机仓库 `.node-version` 锁定的 `24.20.0`）
- **Host 源码构建**：检出宿主仓库 `commit 780821a`，执行以下构建（一次性）：

```sh
cd /path/to/host-harness-checkout
mise trust
mise install
mise exec -- node tools/toolchain/run.mjs install --frozen-lockfile
mise exec -- node tools/toolchain/run.mjs --filter @agnes/cli build:local

# 为作者 SDK 类型检查及完整 createAuthorTestkit 测试构建声明与本地原生模块：
mise exec -- node tools/toolchain/run.mjs exec tsc -b packages/plugin-runtime packages/protocol packages/resource-control-runtime packages/web-client
mise exec -- node tools/toolchain/run.mjs --filter @agnes/host build:native
mise exec -- node tools/toolchain/run.mjs --filter @agnes/system-node build:native
```

### 配置环境变量并链接本地 Preview SDK

```sh
cp .env.example .env
# 编辑 .env，将 AGH_SOURCE 指向你的宿主源码检出绝对路径（无需任何模型 API Key）

make setup
make build
```

---

## 3. 一条命令启动演示页面

```sh
make dev
```

`make dev`（执行 [scripts/dev.sh](./scripts/dev.sh)）会自动：
1. 编译 TypeScript 产物并打包 `.tgz`；
2. 将插件安装、信任并启用到隔离的 `AGH_HOME`（默认 `/tmp/storyboard-demo-home`，profile 为 `local-dev`）；
3. 在 `http://127.0.0.1:4173` 启动 Web 工作台。

打开浏览器后即可在两个入口使用分镜面板：
- **左侧导航栏 → 短剧分镜（Storyboard）**：独立全页分镜视图，无需先开会话。
- **任意对话窗口右侧工作台 Dock → 短剧分镜（Storyboard）**：与对话并排展示分镜列表、总时长、状态/运镜切换及底部折叠式 **调试与异常演练区**。

---

## 4. 运行测试与选做验证

### 运行全部作者测试（`agh plugin test`）

```sh
make test
# 等价于：
# npm run build && node "$AGH_SOURCE/agnes.mjs" plugin test .
```

测试覆盖 4 个测试文件、共 6 组场景：
- `test/plugin.test.mjs`：工具 ↔ 面板 `profile` 服务双向同步、总时长计算、筛选、Host 重启持久化、参数校验错误、取消信号与卸载清理。
- `test/approval.test.mjs`：`createAuthorTestkit` 真实策略与审批账本——验证 `storyboard_delete` 拒绝时零副作用、批准 `allowed-once` 时删除并落账。
- `test/panel.test.mjs`：`en` 与 `zh-CN` 双语 DOM 测试——验证右 Dock 注册、列表/总时长渲染、状态与运镜切换、新增表单、删除审批挂起与跨 Tab 重开同 `operationId` 恢复、调试面板。
- `test/hot-upgrade.test.mjs`：`0.1.0 → 0.2.0` 实时热升级（旧会话保持 `0.1.0` pin、新会话采用 `0.2.0` 读取旧数据、旧会话触发 `CAPABILITY_DENIED` 激活围栏）以及 `0.1.0 → 0.2.0 → 回滚 0.1.0 → 0.2.0` 双向无损兼容。

### 验证选做 2：`plugins pack` + 全新干净 `AGH_HOME` 安装预览

```sh
make verify-pack
```

自动执行：构建 → `plugins pack` 打出独立 `.tgz`（无 `node_modules`）→ 在全新临时 `AGH_HOME` 中执行 `package inspect` 校验能力预览仅含 `ui: true`、`store: true` 且 `blockers: none` → `plugins add --yes` 安装启用 → 用 Demo 模型调用 `storyboard_create` 与 `storyboard_list` 验证端到端可用 → 自动停止临时 daemon 并清理目录。

### 验证选做 1：真实 Daemon `0.1.0 → 0.2.0` 在线热升级

```sh
make demo-hot-upgrade
```

自动从 `git tag v0.1.0` 与当前 `HEAD (0.2.0)` 分别构建并打包两个 `.tgz`，在全新 `AGH_HOME` 中安装 `0.1.0` 打开会话 A 写入分镜，不停服热升级到 `0.2.0` 后打开会话 B 读取会话 A 的数据（`cameraMovement` 自动默认 `static`）并写入新镜头，随后恢复会话 A 验证其仍 pin 在 `0.1.0` generation，并输出 `plugins generations --json` 展示 `draining (0.1.0)` 与 `active (0.2.0)` 并存状态。

---

## 5. 现场演示脚本（5 步走查）

1. **查看插件元数据与能力声明**：
   - 执行 `make dev`，打开 `http://127.0.0.1:4173` → **插件（Plugins）** → 点击 **短剧分镜管理（`shortdrama-storyboard`）**。
   - 展示版本 `0.2.0`、类型 **4 个工具 · 1 个界面**、状态 **就绪**、能力声明仅包含 `ui` 与 `store`（零多余权限）。
2. **展示核心功能与双向同步**：
   - 打开左侧 **短剧分镜** 页面新增 1 号镜头（或直接打开新会话），观察总镜头数与总时长实时更新；切换其状态为 **待生成**。
   - 新建对话（选用内置 **Demo 模型**），发送：
     `call storyboard_create {"shotNumber":2,"visualDescription":"天台雨夜特写反打","dialogue":"你还是来了。","durationSeconds":3.5,"status":"draft","cameraMovement":"tracking"}`
   - 打开对话右侧工作台 Dock → **短剧分镜**（点击刷新），立即看到 Agent 新建的 2 号镜头与总时长更新；在面板修改 2 号镜头状态为 **已完成** 后，在对话中发送 `call storyboard_list {}`，确认 Agent 立即读到最新状态。
3. **展示异常边界与删除审批**：
   - **参数错误**：在对话中发送 `call storyboard_create {"shotNumber":1,"visualDescription":"重复镜头号","durationSeconds":2}`（触发 `DUPLICATE_SHOT_NUMBER`），或在面板展开 **调试与异常演练区** 点击 **触发参数校验失败** / **触发目标不存在 (404)**。
   - **删除审批**：在对话中发送 `call storyboard_delete {"shotNumber":2,"reason":"剪辑精简片长"}`（或点击面板删除按钮），展示 Core 审批拦截（拒绝保留数据 / 批准后删除）。
4. **运行自动化测试与打包验证**：
   - 终端运行 `make test`（6/6 通过）与 `make verify-pack`。
5. **展示 `0.1.0 → 0.2.0` 热升级**：
   - 终端运行 `make demo-hot-upgrade`，展示不停服热升级后的 `plugins generations --json` 输出与跨版本数据兼容性。

---

## 6. 核心设计取舍摘要

详细论述见 [docs/DESIGN.md](./docs/DESIGN.md)：

- **工具按风险等级静态拆分**：将只读 `storyboard_list`、普通写 `storyboard_create` / `storyboard_update`、破坏性 `storyboard_delete`（`isDestructive: true`, `requiresApproval: 'always'`）分开，而不是塞进单一工具；同时在面板侧将 `storyboard.delete` 拆为独立审批 `effect` 并实现 `prepare()` 与 `sessionStorage` 同 `operationId` 恢复。
- **双入口零构建 UI**：使用 `React.createElement` 避免额外前端打包链，既注册右侧工作台 Dock（对话旁实时可见），又注册左侧边栏页（无会话可用且兼容 `web-client/testkit`）。
- **热升级数据保护**：明确区分宿主 `profileActivations` 围栏（阻止旧代际脑裂写入，并将 RPC 拒绝翻译为清晰提示）与存储层未知字段保留（保障回滚到 `0.1.0` 后再升级 `0.2.0` 不丢失 `cameraMovement`）。

---

## 7. 使用的 AI 工具与关键假设

### AI 工具与模型

- **Antigravity IDE / Agent**（主开发模型：Gemini 4 Neon；浏览器实机验收子代理：Gemini Flash）。
- 完整未经修改的对话与工具调用 trace 见 [ai-logs/](./ai-logs/)，说明见 [ai-logs/README.md](./ai-logs/README.md)。

### 关键假设

1. **宿主版本**：假设评审环境运行在宿主仓库 `commit 780821a` 及 Node.js `24.10+`（推荐 `.node-version` 指定的 `24.20.0`）。
2. **数据作用域**：分镜数据存储在 profile 级 `OwnedStore` 中，按当前 profile 共享而非按单次会话隔离，从而满足“无会话也可在侧栏查看编辑、新旧会话共享同一份分镜表”的需求；单表上限设定为 100 个镜头、单镜头时长 `0.5–300` 秒。
3. **无外部模型依赖**：全部开发、测试与现场演示均可直接使用内置 Demo 模型（`call <tool_name> <json>`）完成，无需配置外部 LLM API Key；因此 `.env.example` 中仅包含路径与端口配置，不包含任何密钥字段。
