# Design & Architecture (`shortdrama-storyboard`)

本文档说明短剧分镜管理插件的架构设计、审批门控方案、权限最小化审计，以及 `0.1.0 → 0.2.0` 热升级与共享数据兼容性权衡。

---

## 1. 整体架构与双向同步

插件以官方 `tool-with-panel` 模板为基础，仅依赖宿主公开作者 API（`@agnes/plugin-runtime`、`@agnes/extension-api`、`@sinclair/typebox`、`react`、`@agnes/host/author-testkit`、`@agnes/web-client/testkit`），不引入任何 Host 私有模块。

```mermaid
flowchart LR
    subgraph Chat["Agent 会话 (CLI / Web Chat)"]
        T1["storyboard_list (readOnly, safe)"]
        T2["storyboard_create (write, never)"]
        T3["storyboard_update (write, never)"]
        T4["storyboard_delete (destructive, approval=always)"]
    end

    subgraph Runtime["AGH Host / Core"]
        POL["Tool Policy & Durable Approval Ledger"]
        STORE["OwnedStore (profile-scoped SQLite JSON)"]
        SVC["Profile Services (query / effect + journal)"]
    end

    subgraph Browser["Browser Client (ESM React, zero bundler)"]
        DOCK["Right Workbench Dock (ctx.workbenchPanels)"]
        HOME["Left Sidebar Page (ctx.homeEntries)"]
        DBG["Debug & Fault Simulation Panel"]
    end

    T1 & T2 & T3 --> STORE
    T4 --> POL -->|"allowed-once / rejected"| STORE
    DOCK & HOME & DBG -->|"query / effect (operationId) / readOperation"| SVC
    SVC -->|"storyboard.delete -> approval-required"| POL
    SVC <--> STORE
```

### 数据归属选择

| 候选存储 | 决策 | 原因 |
| --- | --- | --- |
| Workspace 文件（`ctx.fs`） | 弃用 | 面板页在无会话或切换工作区时仍应可用，且需要同时被工具与 `profile` 服务读写。 |
| **`OwnedStore`（`capabilities.store: true`）** | **采用** | 宿主绑定 `(owner, profile)` 命名空间，提供同步事务（`store.transaction`）、有界 JSON 校验与进程重启持久化；Agent 工具（`ctx.store`）与浏览器面板经由 profile 服务（`context.store`）天然读写同一份权威状态，实现真正的双向同步。 |

---

## 2. 工具拆分与删除审批设计

### 2.1 为什么拆为 4 个独立工具而非单一复用工具？

| 工具 | 安全元数据 | 设计理由 |
| --- | --- | --- |
| `storyboard_list` | `isReadOnly: true`, `isConcurrencySafe: true`, `replay: 'safe'`, `requiresApproval: 'never'` | 静态只读，允许在只读或 Plan 模式下调用，且支持 Core 并行调度与崩溃安全重放。 |
| `storyboard_create` | `isReadOnly: false`, `isDestructive: false`, `replay: 'never'`, `requiresApproval: 'never'` | 非破坏性创作写入；无真实幂等键去重时严格遵循 `replay: 'never'`。 |
| `storyboard_update` | `isReadOnly: false`, `isDestructive: false`, `replay: 'never'`, `requiresApproval: 'never'` | 支持按 `id` 或 `shotNumber` 定位更新；未提供变更字段时返回明确 `NO_FIELDS_TO_UPDATE`。 |
| **`storyboard_delete`** | `isReadOnly: false`, **`isDestructive: true`**, `replay: 'never'`, **`requiresApproval: 'always'`** | 强制触发 Core 默认策略（`defaultToolPolicy`）的持久化 `decision/state` 审批；附带 `meta.presentation` 与必填 `reason`，让审批卡片清晰呈现待删镜头与理由。 |

**方案对比（独立工具 vs 单工具 + `ToolDef.classify`）**：
- AGH 也支持在单个工具上通过 `classify(args)` + `policyVersion` 动态返回每次调用的 `ResolvedToolCallPolicy`。
- 本插件选择**按风险等级静态拆分**，原因如下：
  1. **最小权限清晰可见**：只读查询 `storyboard_list` 不会因复用入口而被标成写工具，在受限策略或 tainted 上下文中仍能安全运行。
  2. **审批卡片与模型意图更明确**：删除动作拥有独立的 `meta.presentation` 和必填 `reason`，避免模型在“修改”调用中误传 `action: "delete"`。
  3. **对内置 Demo 模型友好**：确定性调用 `call storyboard_delete {...}` 语义直观，测试与演示成本最低。

### 2.2 面板侧删除审批与操作回执恢复

面板端将普通写入（`storyboard.mutate`）与破坏性删除（`storyboard.delete`）拆分为两个独立的 `scope: 'profile'` effect 服务：
- `storyboard.delete` 声明 `effectPolicy: { isDestructive: true, isOpenWorld: false, replay: 'never', requiresApproval: 'always', approvalScopes: ['storyboard.delete'] }`，并实现 `prepare()` 在查询权限下预先核对目标镜头是否存在、生成结构化审批展示摘要与 `resourceRevision`。
- 浏览器在派发 `services.effect(...)` **之前**将 `{ service, operationId, input }` 写入按 `[packageId, binding, revision]` 隔离的 `sessionStorage`：
  - 若写入 `sessionStorage` 失败，直接中止派发（绝不发出不可追踪的写请求）。
  - 收到 `approval-required` 时锁定并发写入，引导用户前往宿主 Approvals 页面审批，随后通过 **查询 / 恢复操作** 用**相同的 `operationId` 与 `input`** 续接，避免重复生成新操作 ID。

---

## 3. 参数校验与可理解错误策略

错误处理分两层：
1. **Schema 边界层（TypeBox）**：严格设置 `additionalProperties: false`、整数区间（`shotNumber: 1..999`）、有限时长（`durationSeconds: 0.5..300`）、枚举状态与长度上限；非法参数在进入 `execute` 之前即由 Core 拒绝并返回字段级修正提示。
2. **领域逻辑层（`StoryboardError` + `toolError`）**：捕获重复镜头号（`DUPLICATE_SHOT_NUMBER`）、空白画面描述（`INVALID_INPUT`）、缺失定位键、空更新（`NO_FIELDS_TO_UPDATE`）、目标不存在（`SHOT_NOT_FOUND`）、超上限（`CAPACITY_EXCEEDED`）与缺少存储能力（`STORE_UNAVAILABLE`），均返回带错误码和下一步建议的清晰英文提示；`AbortSignal` 取消异常不吞没，保持原样抛出以遵守协作取消契约。

---

## 4. 双入口工作台面板与调试区

浏览器端采用纯 ESM JavaScript + `React.createElement`（零前端构建步骤，直接消费宿主 import map 提供的 `react`），复用同一套组件注册两个公开入口：
- **右侧工作台 Dock（`ctx.workbenchPanels.register`，`edge: 'right'`）**：直接显示在对话窗口右侧，与文件/更改/终端并列，便于在对话期间实时观察分镜变化与总时长。
- **左侧边栏页面（`ctx.homeEntries.register`，`placement: 'secondary'`）**：无打开会话时也能独立浏览与编辑，并原生适配 `@agnes/web-client/testkit`。
- **调试与异常演练区**：内置一键触发参数校验失败、目标不存在（404）、审批拦截删除、以及复用上一笔 `operationId` 调用 `readOperation` 核对回执，满足现场演示与故障验证需求。

---

## 5. 热升级（`0.1.0 → 0.2.0`）与共享数据兼容性深度分析

`0.2.0` 在不改变任何能力声明的前提下，为分镜新增可选字段 `cameraMovement`（`static | pan | tilt | dolly_in | dolly_out | tracking | handheld`，默认 `static`），并在所有工具/服务返回体中暴露 `pluginVersion`。

### 新旧版本能读同一份数据吗？——双层机制详解

通过实机 daemon 与 `createAuthorTestkit` 实测，热升级对数据的影响分为 **宿主运行时围栏层** 与 **应用存储协议层**：

1. **宿主运行时围栏层（Session Pinning + `profileActivations` Fence）**
   - 热升级 `0.1.0 → 0.2.0` 发布新的不可变 generation：
     - **已打开的旧会话**继续 pin 在 `0.1.0` generation（`draining` 状态），其工具注册表与参数 schema 仍为 `0.1.0`（传入 `cameraMovement` 会在 Core 校验层触发 `TOOL_ARGS_INVALID`）。
     - **新会话**自动绑定 `0.2.0` generation（`active` 状态），使用新增的 `cameraMovement` 能力。
   - **关键发现（`OwnedStore` 激活围栏）**：`OwnedStore` 属于 profile 级单一激活资源，宿主在每次读写前都会校验 `profileActivations.require(owner, integrity, ..., revision)`。因此一旦 `0.2.0` 成为当前 profile 的活跃版本：
     - 新会话（`0.2.0`）直接读取旧会话（`0.1.0`）写入同一 `(owner, profile)` 命名空间的全部记录，且**读时将缺失的 `cameraMovement` 规范化为 `'static'`**（零停机前向兼容）。
     - 旧会话（`0.1.0`）若尝试继续读写 profile 级 `OwnedStore`，宿主会主动返回结构化 RPC 拒绝 `CAPABILITY_DENIED`（防止旧 schema 与新 schema 并发写产生脑裂）。插件在 `v0.2.0` 中专门识别该 RPC 错误对象并翻译为可读迁移指引（提示新建会话或迁移会话），避免暴露 `[object Object]`。

2. **应用存储协议层（回滚与未知字段无损保留）**
   - 当运维通过 `agh package rollback` 将活跃版本从 `0.2.0` 回退回 `0.1.0` 时，`0.1.0` 会重新获得 `OwnedStore` 激活权限并读取 `0.2.0` 写入的数据。
   - 为避免回滚期间发生破坏性丢数，本插件从 `v0.1.0` 第一版开始就在存储层实现了两项保障：
     - **严格输出投影（`projectShotV1`）**：读取时仅向输出 schema 投影合法的 v1 字段，忽略 `cameraMovement` 等未知字段，绝不因新字段导致 schema 报错。
     - **未知字段写时保留（`{ ...current, ...patch }`）**：在 `store.transaction()` 更新记录时保留原有未知属性。因此即使回滚到 `0.1.0` 修改了镜头状态，再次升级到 `0.2.0` 时原先的 `cameraMovement` 依然完整无损。
   - 这两条路径均已由 [test/hot-upgrade.test.mjs](../test/hot-upgrade.test.mjs) 中的自动化测试覆盖验证。

---

## 6. 权限声明最小化审计

| 声明项 | 值 | 对应行为 |
| --- | --- | --- |
| `agnes.provides` | `["tool", "ui"]` | 注册 4 个分镜工具 + 1 个双入口浏览器模块。 |
| `capabilities.ui` | `true` | 注册 `homeEntries` 与 `workbenchPanels`。 |
| `capabilities.store` | `true` | 使用宿主 `OwnedStore` 持久化分镜数据。 |
| `capabilities.tools` | `prefix: "storyboard_"`, 4 个精确工具名 | 与 `src/tools.ts` 注册列表 1:1 对齐，驱动插件页精确展示「4 个工具 · 1 个界面」。 |
| `network` / `filesystem` / `exec` / `secrets` / `model` | **未声明** | 插件全程零外部网络、零宿主文件读写、零子进程、零密钥依赖，可完全离线使用 Demo 模型运行。 |
