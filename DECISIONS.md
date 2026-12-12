# DECISIONS.md — 决策日志

> 记录所有对产品/架构/成本/安全有影响的决策及理由。
> 内部实现变更可自主追加记录；基线级变更须先经确认再记录。
> 格式：`[编号] 决策 | 理由 | 状态 | 日期`

---

## D-001 语言与类型：TypeScript（strict）

- **决策**：全项目 TypeScript，`strict: true`。
- **理由**：消息在 content/background/panel 间传递，强类型能在编译期挡住大量结构错误；执行 Agent 修 TS 错误比修运行时 bug 便宜。
- 状态：冻结 ｜ 2026-07-23

## D-002 构建工具：Vite + `@crxjs/vite-plugin`

- **决策**：用 Vite 打包，CRXJS 插件处理 MV3 manifest、HMR、多入口（background/content/panel/options）。
- **理由**：MV3 多入口手写 Rollup 配置成本高；CRXJS 是当前社区最成熟的 MV3 + Vite 方案，支持热重载，显著加快原型迭代。备选（webpack、手写 esbuild）配置更重，收益不明显。
- **回退**：若 CRXJS 与 MV3 未来版本冲突，回退到 Vite 手写多入口 + `manifest.json` 静态维护。
- 状态：冻结 ｜ 2026-07-23

## D-003 UI 框架：React 18 + TypeScript

- **决策**：Side Panel 与 Options 页用 React 18 函数组件 + Hooks。
- **理由**：Side Panel 有会话列表、消息流、设置表单等有状态 UI，React 生态与招聘/AI 生成代码支持最好；对非专业前端也最易读。备选 Vue/Svelte 同样可行，选 React 纯粹因生态与 Agent 友好度。
- 状态：冻结 ｜ 2026-07-23

## D-004 样式：Tailwind CSS

- **决策**：Tailwind 原子类，少量全局 CSS 变量控制主题。
- **理由**：扩展 UI 小而多，Tailwind 免去命名与切文件，AI 生成一致性高。
- 状态：冻结 ｜ 2026-07-23

## D-005 状态管理：Zustand + chrome.storage 持久化封装

- **决策**：面板内轻状态用 Zustand；跨上下文持久数据走统一 `storage` 封装（chrome.storage.local）。
- **理由**：Redux 对本项目过重；Zustand 极简、无 boilerplate，适合 MVP。持久层单独封装以便未来迁移。
- 状态：冻结 ｜ 2026-07-23

## D-006 存储：chrome.storage.local 统一封装（带 schema 版本号）

- **决策**：所有持久数据经 `lib/storage` 读写，每类数据带 `schemaVersion`，预留迁移函数。
- **理由**：MV3 Service Worker 随时休眠，内存态不可靠，必须落 storage；版本号防止未来数据结构变更破坏旧数据。
- 状态：冻结 ｜ 2026-07-23

## D-007 AI Provider 抽象：公共协议骨架 + 独立适配器 + 能力探针（v1.2 修订）

- **决策（v1.2 修订版，由 D-021 补充、D-030 定稿）**：
  - 定义公共 `Provider` 协议骨架（`chat()` / `chatStream()` / `abort()` / capabilities 声明），基于 OpenAI 兼容 `chat/completions` 组装请求。
  - 每个 Provider（DeepSeek / UUAPI / OpenRouter）是**独立适配器**，可各自覆写：请求头、模型名映射、流式解析差异、工具调用格式、错误/限流响应格式、usage 字段差异。
  - ~~"差异仅在 baseURL / model / headers"~~ 该原表述**作废**——中转端点在流式工具调用、结构化输出、错误格式上的差异真实存在，必须由 **Capability 探针（D-021）** 验证后才可使用对应能力。
- **理由**：三家宣称 OpenAI 兼容，但兼容程度只有探针能证明；把差异面预设得过窄会导致适配器无处安放实测差异。
- **联网核实（2026-07-23）**：来源：https://api-docs.deepseek.com/ 、 https://uuapi.net/docs
- 状态：冻结（v1.2 替代原 D-007；模型名策略见 D-034）｜ 2026-07-24

## D-008 Provider 路由 + 手动切换（含用户补充）

- **决策**：
  - 默认路由：**文本 → DeepSeek**（成本最低）；原“视觉 → UUAPI”已由 D-038 的 OpenRouter 视觉默认与 D-080 的 DeepSeek Flash 视觉候选替代；视觉实际可用性始终以探针为准。
  - **手动切换（用户明确要求）**：设置页可**分别配置**"文本 Provider"和"视觉 Provider"；Side Panel 顶部提供 **Provider 下拉**，用户可随时手动指定当前对话使用哪家 + 哪个 model。**手动选择优先级高于默认路由**。
  - 安全护栏：当用户手动把视觉请求指向未通过视觉探针的 Provider/model 时，UI 明确提示并阻止发送，建议切换到已验证视觉路线（不静默失败）。
- **理由**：成本/能力在 DeepSeek/UUAPI/OpenRouter 间因任务而异，自动路由只能给默认；把控制权交回用户，符合"真实优先"与可验证原则。
- 状态：冻结 ｜ 2026-07-23

## D-009 API Key 处理：BYOK + 可信上下文隔离存储（v1.1 修订，P0-1/P0-2）

- **决策**：
  - Key 仅存 `chrome.storage.local`，初始化即 `setAccessLevel('TRUSTED_CONTEXTS')`，Content Script 无访问权。
  - 凭据用独立结构 `ProviderCredential` + 独立接口 `credential-store`（唯一明文读取点；v1.2 由 D-028 细化：Options 只 write/delete、Background 只 read/inject、Content 禁止导入）；不进 UI 状态/Session/日志/导出/消息载荷。
  - 数据流向准确表述：Key 与请求数据发送到**用户选择并授权的 API 端点**（中转端点可能转交上游），扩展不承诺控制第三方后续处理；设置页披露 Provider/Host/模型/流向/中转性质/换端点风险。
  - 明示浏览器存储非加密保险箱；BYOK 限个人原型；建议专用/可撤销/限额 Key。
- **理由**：原表述"绝不发往任何第三方服务器"与 BYOK 直连中转端点矛盾；storage.local 默认对 Content Script 暴露，必须显式限制。
- **首次填入真实 Key 仍为强制确认节点**。
- 状态：冻结（v1.1 替代原 D-009）｜ 2026-07-24

## D-010 GitHub 数据获取：DOM 优先 + 匿名 REST API，v1 无 Token（v1.1 修订，P0-7）

- **决策**：
  - 页面能读的优先 DOM；结构化数据走 GitHub REST API，**匿名调用**（core 60 次/小时；search 独立且更低配额，分桶见 D-032）。
  - 缓解限额：本地缓存 + 按 resource 分桶节流（D-032 细化）+ 超限降级纯 DOM 并提示。
  - **v1 不保存、不使用任何 GitHub Token**；无 Token 设置界面；私有仓库/无权限页面直接提示"不在当前版本支持范围内"，零出站。
  - 只有真实测试证明匿名限额阻塞 MVP，才另立决策评估细粒度 Token（基线变更）。
- **理由**：Token 引入第二套敏感凭据、更复杂权限模型与更大测试面，与"仅公开页面"的 MVP 不成比例；原 `scope:'readonly'` 也不是 GitHub 细粒度 Token 的准确表达。
- 状态：冻结（v1.1 替代原 D-010）｜ 2026-07-24

## D-011 DOM 解析策略：按页面类型的解析器 + 稳定选择器优先

- **决策**：以 URL + 页面特征识别页面类型（repo/issue/pr/releases/blob/search 等），每类型一个 parser 模块；选择器优先用语义/ARIA/稳定属性，避免依赖易变 class；解析失败要降级不报错。
- **理由**：GitHub 会改版，解析必须容错、可局部替换。
- 状态：冻结 ｜ 2026-07-23

## D-012 视觉模型策略：结构化不足才截图，局部优先

- **决策**：仅当 DOM/API 无法获取（图片/流程图/canvas/特殊渲染/用户明确框选视觉关系）时，截**局部**图调用视觉 Provider；调用前提示消耗额度；设置可全局关闭视觉。
- 状态：冻结 ｜ 2026-07-23

## D-013 工具调用：白名单 + 参数 schema 校验（v1.2 修订：openPage 拆分限域）

- **决策**：模型只能调用预定义白名单工具，每工具参数用 zod 校验，越权/写操作类工具 v1 不提供。
- **v1.2 修订（导航工具拆分）**：
  - 原 `openPage` 拆为：`openGitHubPage`（仅 `https://github.com/*`，navigation 类）+ `openExternalLink`（外部链接，逐次确认 external 类）+ 下载类操作（逐次确认 download 类）。
  - 所有导航/打开类工具**拒绝非 `https:` Scheme**（`javascript:` / `data:` / `file:` / `chrome:` / `chrome-extension:` / `blob:` / `vbscript:` 等），zod 校验 + 执行端二次校验双层拦截。
- **理由**：防模型幻觉误操作、防 Prompt Injection 越权；单一 openPage 若可开任意 URL，等于给注入内容一个受信跳板。
- 状态：冻结（v1.2 修订）｜ 2026-07-24

## D-014 测试：Vitest（单元/组件）+ Playwright（扩展集成，后期）

- **决策**：逻辑与解析用 Vitest + jsdom/fixtures；扩展端到端用 Playwright（`--load-extension`），集成测试在后期阶段引入，不阻塞早期。
- **理由**：Vitest 与 Vite 同源、快；Playwright 是 MV3 E2E 事实标准。
- 状态：冻结 ｜ 2026-07-23

## D-015 校验库：zod

- **决策**：工具参数、存储数据、Provider 配置统一用 zod 校验。
- 状态：冻结 ｜ 2026-07-23

## D-016 日志：分级 logger 封装 + 开发/生产开关

- **决策**：`lib/logger` 统一封装（debug/info/warn/error），生产默认只 warn/error；**日志绝不记录 API Key / Token / 完整页面内容**。
- 状态：冻结 ｜ 2026-07-23

## D-017 代码规范：ESLint + Prettier + TypeScript strict

- **决策**：ESLint（含 `@typescript-eslint`）+ Prettier，CI 前置检查。
- 状态：冻结 ｜ 2026-07-23

## D-018 包管理与 Node：pnpm + Node LTS

- **决策**：pnpm（磁盘友好、快）；Node 版本锁 `.nvmrc` / `package.json#engines`。
- 状态：冻结 ｜ 2026-07-23

## D-019 国际化：v1 仅中文（zh-CN），但文案集中化

- **决策**：UI 文案集中在 `locales/zh-CN`，为未来多语言留结构，但 v1 不做多语言切换。
- **理由**：目标用户是中文用户，多语言是非目标；集中化只为可维护。
- 状态：冻结 ｜ 2026-07-23

---

# v1.1 定向修订新增决策（2026-07-24，依据《修订任务单》）

## D-020 固定 Provider 端点，v1 禁自定义 Base URL（P0-3）

- **决策**：v1 仅支持三个预定义 API Host（`api.deepseek.com` / `uuapi.net` / `openrouter.ai`）。用户可填 Key、可选 model，**不能修改 Base URL**。manifest host 权限静态列举这三域 + github 两域，闭合一致。
- **理由**："任意 Base URL"与"少量固定 host 权限"不兼容；个人 MVP 固定端点最简单且安全。自定义端点延后（届时须 `optional_host_permissions` + 运行时授权 + HTTPS 强制 + 精确域名校验，属基线变更）。
- 状态：冻结 ｜ 2026-07-24

## D-021 Provider Capability 模型 + 能力探针（P0-6；对 D-007 的能力验证补充）

- **决策**：每个 Provider 声明 `ProviderCapabilities`（streaming/vision/toolCalls/structuredOutput/usage/abort/imageInputFormat/toolCallStreamingFormat/errorResponseFormat）。首次 Provider 阶段（Phase 4）运行**能力探针**：文本、流式、取消、图片输入、工具调用、结构化输出、错误与限流响应。探针结果写入 `capabilities.probedAt`，**未经探针验证的能力不得写成既定事实**；structuredOutput 不可用时降级为 prompt 约束 + 本地 zod 校验重试。
- **与 D-007 的关系**：D-007（v1.2）定义"公共协议骨架 + 独立适配器"，D-021 提供其能力验证机制；两者共同替代原 D-007 "差异仅在 baseURL/model/headers" 的过窄假设。
- **理由**："OpenAI 兼容"是宣传口径，不同中转端点在流式工具调用、结构化输出、usage 返回上差异真实存在。
- 状态：冻结 ｜ 2026-07-24

## D-022 v1 移除 GitHub Token 与私有仓库支持（P0-7）

- **决策**：见 D-010（v1.1 修订）。数据模型删除 `GitHubTokenConfig`；偏好删除 `allowPrivateRepos`；删除相关设置界面与确认节点。
- 状态：冻结 ｜ 2026-07-24

## D-023 Git 基线、阶段提交与回滚（P0-8）

- **决策**：
  - `C:\AI_GitHelper-CN` = 唯一项目根 = 唯一本地 Git 仓库根，禁止嵌套项目根。
  - 执行 Agent 首轮：若非 Git 仓库则 `git init` + 建 `.gitignore`（node_modules/、dist/、.env、.env.*、密钥文件、临时截图、测试输出、构建缓存、浏览器本地数据副本）+ 把冻结规划文件作为基线提交。
  - 每 Phase 通过验收 → 更新 STATUS + 记录测试证据 → 本地 commit（信息含 Phase 号与完成内容）。
  - 阶段失败：优先修复；无法安全修复 → 回退到最近通过验收的阶段提交；禁止删测试/降标准过关。
  - 未经用户明确授权禁止：加 Remote、Push、Force Push、建远程仓库、公开 Release、发布扩展、改工作目录外文件、改系统代理、改全局 Chrome/Node 配置、安装来源不明脚本。
- **理由**：Codex 长时间自主执行必须有可回滚基线。
- 状态：冻结 ｜ 2026-07-24

## D-024 操作策略收紧 + 高风险不可永久放行（C-3）

- **决策**：`operationPolicy` 类型收紧为 `navigation/search: 'auto'|'confirm'`，`downloads: 'confirm'|'deny'`（无 auto），`accountChanges: 'deny'`（固定，v1 无账号写入）。确认弹窗只有 [允许本次]/[拒绝]，**无"始终允许该类"**。
- 状态：冻结 ｜ 2026-07-24

## D-025 规划文件唯一权威 + Claude_Prompt 降级（C-1）

- **决策**：8 份规划文件只在根目录保留唯一版本，不复制到 `docs/`（docs 只放派生使用文档）。`Claude_Prompt.md` 移至 `references/`，仅历史追溯；冲突时以基线→AGENTS→SECURITY→EXECUTION_PLAN→ACCEPTANCE 顺序裁决。
- 状态：冻结 ｜ 2026-07-24

## D-026 存储分区与容量淘汰（P1-1）

- **决策**：storage.session 放即时页面状态；storage.local（TRUSTED_CONTEXTS）放偏好/配置/索引/摘要/凭据（独立前缀）；IndexedDB 预留（逼近配额才启用）；截图不持久保存。限额与淘汰顺序见 ARCHITECTURE §8；`getBytesInUse()` 写入前检查。
- 状态：冻结 ｜ 2026-07-24

## D-027 消息协议安全（P1-3）

- **决策**：统一信封含协议版本/请求 ID/固定 type；收端 zod 校验 + sender 来源检查 + 最大载荷 + 超时 + 类型化错误；SW 拒绝代 fetch 任意 URL（域名白名单）；凭据永不进消息。
- 状态：冻结 ｜ 2026-07-24

---

# v1.2 最终定点修订新增决策（2026-07-24）

## D-028 凭据录入与保存路径（细化 D-009R）

- **决策**：
  - `credential-store` 为**仅可信扩展上下文可导入**的共享模块，职责按上下文分离：**Options 只 write/delete；Background 只 read/inject（Header 注入路径唯一）**；Content Script **禁止导入**。
  - 双重保护：运行时 `storage.local` TRUSTED_CONTEXTS 访问级 + 构建期 lint/import 边界（禁止 `src/content/**` 引用 credential-store）。
  - 明文 Key 的合法短暂存在窗口**只有一个**：Options 页用户主动录入的 `<input type="password">`；保存成功后立即清空输入框与受控组件状态。
  - 已保存明文**不回显**（仅尾 4 位掩码，Background 计算下发），不进 Zustand/Session/日志/普通消息/导出。
- **理由**：原"明文不出现于 DOM/状态"是不可实现的绝对条件（用户录入瞬间明文必然在 input DOM 与组件状态中）；改为精确定义唯一合法窗口 + 保存后清空 + 已存明文不回显，才是可测试的真实边界。
- 状态：冻结 ｜ 2026-07-24

## D-029 截图坐标换算由 Phase 0 探针 B 实测定稿

- **决策**：
  - 删除规划期写死的"矩形 × dpr × 缩放，扣除滚动偏移"公式；**最终换算方法以 Phase 0 探针 B 真实环境实测结论为准**（记入 `scripts/probe-results.md` 并回写 ARCHITECTURE §3.5）。
  - 探针首选假设：`scaleX = 截图实际像素宽 / 视口 CSS 宽`（`scaleY` 同理），天然吸收 DPI/缩放/Side Panel 挤压的综合影响。
  - `getBoundingClientRect()` 返回**视口坐标**，**不得默认再次扣除 scroll**；滚动补偿只在坐标来源为文档坐标时才考虑。
  - `SelectedRegion` 增加 `viewport: {cssWidth, cssHeight}` 字段供比例计算。
- **理由**：dpr×zoom 推导公式在 Windows 高 DPI + 浏览器缩放 + Side Panel 挤压视口的组合下有多个已知坑；提前写死会诱导执行 Agent 跳过实测。
- 状态：冻结 ｜ 2026-07-24

## D-030 D-007 修订定稿：公共协议骨架 + 独立适配器

- **决策**：正式作废 D-007 原表述"Provider 差异仅在 baseURL/model/headers"；定稿为**公共协议骨架（chat/chatStream/abort/capabilities）+ 每 Provider 独立适配器（可覆写请求头/模型映射/流式解析/工具调用格式/错误格式/usage 差异）+ D-021 能力探针验证**。
- **关系标注**：D-007（v1.2 修订版）为接口定义，D-021 为能力验证机制，D-030 记录本次修订关系。
- 状态：冻结 ｜ 2026-07-24

## D-031 Phase 4 Provider 可用性判定与降级（不因单家失败阻塞 MVP）

- **决策**：
  - **代码完成度要求**：三个 Provider 适配器 + Mock 测试**必须全部完成**（不受真实端点可用性影响）。
  - **真实端点要求**：MVP 只强制**至少一个文本 Provider + 一个视觉 Provider** 经真实探针可用。
  - 单个外部 Provider 真实探针失败 → 在 `capabilities`/探针报告记录失败原因 → UI 标记该 Provider 不可用并禁用选择 → **继续推进，不阻塞**。
  - **仅当所有文本路线全失败，或所有视觉路线全失败**时，才触发暂停找用户（属外部依赖阻塞，非代码问题）。
- **理由**：外部中转服务的可用性不受项目控制；把三家全部真实可用设为硬门槛会让 MVP 被第三方单点故障劫持。
- 状态：冻结 ｜ 2026-07-24

## D-032 GitHub API 限流按 resource 分桶 + 禁持续指数重试

- **决策**：
  - 区分 `core` / `search` / `code_search` 三类独立配额（GitHub 匿名限额各不相同），按 `X-RateLimit-Resource` 头归桶。
  - 每桶读取 `X-RateLimit-Remaining` / `X-RateLimit-Reset` 与 `Retry-After` 头维护本地节流状态。
  - **命中限流（403/429 且 Remaining=0）时禁止持续指数重试**——静默等待到 Reset/Retry-After 时刻，期间同桶请求直接走降级。
  - 降级路径：`search` 受限 → 引导打开 GitHub 网页搜索或用本地 DOM 结果；`core` 受限 → 纯 DOM 解析 + 中文提示。
- **理由**：指数重试对配额型限流无效且加速封禁；search 匿名限额（10 次/分钟）远低于 core，必须分桶。
- 状态：冻结 ｜ 2026-07-24

## D-033 数据清除三分

- **决策**：Options 页提供三个**独立**清除操作：
  1. 清除会话/偏好（**不删除**任何 Provider Key）；
  2. 单独删除某 Provider 的 API Key（经 credential-store delete）；
  3. 经明确二次确认后清除**全部本地数据**（会话+偏好+全部凭据，弹窗说明内容与不可恢复性）。
  - 每种清除配套断言：目标数据无残留、非目标数据完好。
- **理由**：原"一键清"把 Key 与会话耦合，用户清会话会意外丢 Key，或想删 Key 却删不干净。
- 状态：冻结 ｜ 2026-07-24

## D-034 DeepSeek 模型策略（精确化 D-007 联网核实结论）

- **决策**：
  - **精确事实（联网核实 2026-07-24，来源：DeepSeek 官方 API Change Log）**：`deepseek-chat` 与 `deepseek-reasoner` 别名于 **2026-07-24 15:59 UTC 起完全停用**（此前过渡期分别映射到 `deepseek-v4-flash` 的非思考/思考模式）。**DeepSeek Provider 不得依赖这两个别名**。
  - DeepSeek 官方端点**推荐预填模型：`deepseek-v4-flash`**（成本低、速度快、简单 Agent 任务表现足够）；同时保留 **`deepseek-v4-pro`** 供复杂任务选择（模型下拉可选）。
  - **模型名不是冻结常量**：实际可用模型经 Provider 配置、模型列表接口（若端点提供 `/models`）或 Phase 4 能力探针确认；推荐模型不可用 → 提示用户改选其他模型，**不阻塞整个扩展**。
- 状态：冻结 ｜ 2026-07-24

## D-035 manifest 最低浏览器版本

- **决策**：manifest 声明 `"minimum_chrome_version": "114"`。
- **理由**：Side Panel API 需 Chrome ≥114；`storage.local.setAccessLevel` 需 ≥102，114 一并覆盖。声明后低版本浏览器直接拒装，避免运行时才发现 API 缺失。
- 状态：冻结 ｜ 2026-07-24

## D-036 Phase 0 截图换算与最小权限定稿

- **决策**：
  - 截图坐标使用 `scaleX = capturedWidth / viewport.cssWidth`、`scaleY = capturedHeight / viewport.cssHeight`，矩形各分量分别乘对应比例并四舍五入，随后 clamp 到截图边界。
  - `getBoundingClientRect()` 产生的视口坐标不扣 scroll、不做 GitHub 固定页头补偿。
  - v1 最终 API 权限为 `sidePanel` / `storage` / `activeTab`；不申请 `tabs` / `scripting` / `<all_urls>`。
- **实测证据**：Windows 1.5× DPI + Chrome 125% zoom + scrollY≈914 + Side Panel 开启，三个真实 GitHub 元素的预期/实测像素矩形完全一致；Content storage 访问被 TRUSTED_CONTEXTS 拒绝。详见 `scripts/probe-results.md`。
- 状态：已验证 ｜ 2026-07-24

## D-037 CRXJS/Vite 多入口 basename 唯一化

- **决策**：MV3 Background 与 Content 构建入口使用唯一 basename：`service-worker.ts` / `content-script.ts`；当前 CRXJS 2.7.1 + Vite 8.1.5 生产构建关闭 sourcemap。
- **理由**：实测两个入口都名为 `index.ts` 时，CRXJS 产物名碰撞会让 `service-worker-loader.js` 错误导入 Content bundle；开启 sourcemap 时 Content IIFE 尾部会被拼入 `sourceMappingURL` 行注释导致语法错误。唯一入口名与关闭 sourcemap 后，实际 loader、注入、SW 消息和截图链路全部通过。
- **范围**：仅构建兼容调整，不改变模块职责、权限、安全边界或 MVP。
- 状态：已验证 ｜ 2026-07-24

## D-038 OpenRouter 视觉 fallback

- **决策**：
  - OpenRouter 文本默认保留 `~openai/gpt-latest`；视觉默认/fallback 使用 `openrouter/free`。
  - 视觉探针先验证已配置型号；若报错或返回空内容，则尝试明确 fallback。fallback 通过后保存实际视觉型号，后续 Panel 不再继续使用已失败型号。
  - 视觉样例使用 `32×32` PNG，避免 `1×1` 图片造成端点兼容性假阴性。
- **实测证据**：第二轮 `~openai/gpt-latest` 视觉返回空内容；加入 fallback 后第三轮 OpenRouter 文本与视觉均在 Options UI 显示“已验证”。完整记录见 `scripts/provider-probe-report.md`。
- **范围**：Provider 内部模型路由与探针可靠性修正，不新增 Host、Chrome 权限、数据类型或 MVP 功能。
- 状态：已验证 ｜ 2026-07-24

## D-039 DeepSeek V4 默认使用非思考模式

- **决策**：
  - DeepSeek 适配器对 `deepseek-v4-flash` / `deepseek-v4-pro` 请求显式发送 `thinking: { type: "disabled" }`；v1 不把 Thinking 隐式作为默认能力。
  - Options 增加单 Provider 能力复测入口；指定单家时只调用该 Provider，并保留其他 Provider 已持久化的探针结果。
  - 若未来增加 Thinking 开关，须单独设计 reasoning 上下文续传、成本披露与安全展示；不得把 `reasoning_content` 当最终回答兜底。
- **理由**：DeepSeek 官方 V4 文档显示 Thinking 默认为 enabled，`max_tokens` 同时覆盖 reasoning 与最终回答。Phase 4 文本探针仅给 16 tokens，真实端点 HTTP 成功但最终 `content` 为空，与预算被默认 reasoning 消耗的行为一致。显式非思考模式既修正假阴性，也符合本项目“文本默认 DeepSeek、成本最低”的冻结路由原则。
- **证据**：适配器回归测试验证非流式/流式共用请求体覆写；Options/UI/消息路由测试验证 `providerId=deepseek` 的单家复测不会触发其他端点。第四轮真实单家复测中，DeepSeek 文本由“未验证/不可用”变为“已验证”。
- **范围**：Provider 内部请求参数与探针触发粒度调整；不新增 Host、Chrome 权限、数据类型或 MVP 功能。
- 状态：已验证 ｜ 2026-07-24

## D-040 Side Panel 产品入口、连接代际与输入语义

- **决策**：
  - 单击扩展 action 或执行 `Alt+Shift+G` 时，直接对当前标签调用 `chrome.sidePanel.open()`；Phase 0 技术探针不再复用产品打开入口，只能由明确探针消息触发。
  - Panel 的长连接回调与当前 React effect 代际绑定；effect 清理后到达的旧 `onDisconnect` 不得覆盖新连接状态。
  - 输入框默认 `Enter` 发送、`Shift+Enter` 换行；输入法正在合成字符（`isComposing`）时不拦截 Enter。
- **理由**：用户实测发现 action 点击未打开 Panel，且 React StrictMode 首次连接的延迟断开事件会把第二次有效连接误标为离线，造成已有输入时发送按钮仍为灰色。textarea 原生 Enter 只换行，也不符合对话工具的常用交互。
- **证据**：三个独立红测分别复现 action 未调用 `sidePanel.open`、StrictMode 旧连接覆盖新状态、Enter 不发送；修复后定向测试 8/8、全量 Vitest 22 files / 69 tests、typecheck、lint、build 与构建安全扫描全部通过。
- **范围**：仅修复现有 Side Panel 打开、连接与输入交互；不新增权限、Host、数据类型或 MVP 功能。
- 状态：已验证 ｜ 2026-07-24

## D-041 MV3 Port 断线自动恢复

- **决策**：
  - Panel 将 Background port 的 `onDisconnect` 视为可恢复状态，而不是会话终态；先标记离线，再自动建立新 port。
  - 重连从 250ms 开始指数退避，最高 5s；任一时刻只允许一个重连计时器。重连成功后归零退避次数，并由新 Service Worker 连接重新下发 Provider 状态。
  - Panel 主动卸载/关闭时停止计时器并禁止重连；旧 port 的延迟断开不得影响新 port。
  - 不用心跳请求强行常驻 Service Worker，继续服从 MV3 生命周期。
- **理由**：真实 DeepSeek 首轮流式回答成功后 Background 连接断开，Panel 仅变为离线且无法发送第二轮。MV3 Service Worker 可被回收，客户端必须把 port 当作可重建资源。
- **证据**：确定性生命周期红测复现“首轮发送→port 断开→永不重连”；修复后 250ms 建立第二个 port、第二轮发往新 port，主动关闭后 5s 内不再连接。全量 Vitest 23 files / 70 tests、typecheck、lint、build 与构建安全扫描通过。
- **范围**：仅增强现有 Panel↔Background 连接韧性；不新增权限、网络请求、Host、持久数据或 MVP 功能。
- 状态：已验证 ｜ 2026-07-24

## D-042 助手回答安全 Markdown/GFM 渲染

- **决策**：
  - 助手回答使用固定版本 `react-markdown@10.1.0` + `remark-gfm@4.0.1` 渲染标题、段落、列表、强调、引用、代码和表格；用户消息保持纯文本。
  - 禁用原始 HTML；图片不创建 `<img>`、只显示“远程图片已阻止”占位；链接不创建可点击 `<a>`、只显示带目标提示的文本。
  - 不引入 `rehype-raw`、远程脚本、远程样式或运行时 Markdown 代码执行。
- **理由**：真实 DeepSeek 回答包含 Markdown，但纯文本节点把 `**粗体**`、编号列表等原样显示，显著降低长回答可读性。模型输出仍是不可信数据，渲染不能产生脚本、隐式图片请求或绕过导航确认的外链。
- **证据**：组件红测先复现纯文本输出；修复后语义化 heading/list/strong 渲染通过，同时断言无 `script` / `img` / `a`。依赖锁文件通过供应链策略检查；全量 Vitest 23 files / 71 tests、typecheck、lint、build 与构建安全扫描通过。
- **范围**：仅改变助手消息的本地展示；不新增 Chrome 权限、网络 Host、出站数据或模型请求。
- 状态：代码已验证 ｜ 2026-07-24

## D-043 会话集合、页面关联与有限历史

- **决策**：
  - Background 以版本化 `sessions:v1` 集合独占会话持久化；Panel 不直接读写会话，只接收经 zod 校验的 `SESSION_STATE` 投影。
  - 当前 URL 精确匹配优先；同仓库 SPA/页面切换继续最近会话并更新 `pageUrl/pageType`；跨仓库自动隔离为新会话。此规则消解 ARCHITECTURE 3.6 与 3.10 对“同仓库但页面类型变化”的歧义，以 repository 作为会话关联主边界。
  - 消息数 >40 或估算 token >8k 时，在本地生成提取式 `historySummary` 并保留最近消息，不为摘要额外调用付费 Provider。单条消息 16KB、Provider 历史窗口 12KB、Panel 恢复投影 48KB，出站总上下文继续受 ContextBuilder 32KB 上限控制。
- **理由**：MV3 Service Worker 不常驻，单一版本化集合便于原子恢复、过期和确定性淘汰；本地摘要避免隐藏成本，三个独立载荷边界同时防止无限历史出站和再次触发 64KB 消息上限。
- **证据**：单元/集成测试覆盖 CRUD、同仓库关联、30 天过期、最近 50 个、摘要触发、容量淘汰、Panel 恢复和回答完成持久化。
- **范围**：Phase 5 内部持久化与上下文实现；不改变 MVP、Provider、Host、Chrome 权限或数据出站边界。
- 状态：代码已验证 ｜ 2026-07-24

## D-044 偏好运行时约束与全清内存复位

- **决策**：
  - `preferences:v1` 读写均经 zod 严格校验；`downloads` 只允许 `confirm|deny`，`accountChanges` 只允许字面量 `deny`，非法持久数据回退安全默认值，非法写入直接拒绝。
  - D-033“清除全部本地数据”先经 credential-store 批量删除三个 Provider Key，再清空其余 local storage；随后通知 Background 清除内存中的探针、禁用状态和手动路由。
- **理由**：TypeScript 类型不能保护损坏或手工篡改的浏览器存储；全清若只删磁盘而保留 Service Worker 内存状态，重新录入 Key 后可能错误沿用旧能力结论。
- **证据**：测试断言非法 operationPolicy 被拒；会话/偏好清除后 Key 与配置完好；单 Key 删除不影响其他数据；全清无存储残留且 ProviderManager 回到未探针状态。
- **范围**：Phase 5 偏好/清除安全收口；不扩大权限或清除范围。
- 状态：代码已验证 ｜ 2026-07-24

## D-045 点击选择事件边界与 SPA 失效

- **决策**：
  - Content `PickController` 在捕获阶段监听 pointermove/click/keydown；高亮叠层 `pointer-events:none`，只有用户完成选择时才 `preventDefault` 并停止原页面点击。Escape、Panel 取消、SPA 失效或 Panel 断开均退出并清理。
  - 嵌套节点归一到最近的链接、按钮或表单控件；SelectedElement 只保留 allowlist 属性，password input 不读取 value。
  - SelectedElement 附带 `sourceUrl`；Background 在每次提问时重读当前 PageInfo，URL 不一致就丢弃旧选择并通知 Panel，不把旧页面内容发给 Provider。
  - 选择数据全程经固定 envelope、request ID 与 zod；ContextBuilder 将其放在带不可信标记的 user 页面上下文中，绝不进入 System Prompt。
- **理由**：捕获阶段能在 GitHub 自身 handler 前稳定截获一次明确用户手势；逻辑元素归一比内部 span/svg 更可解释。SPA 后 Panel 可能仍持有已选对象，发送前 URL 二次校验是必要的零信任边界。
- **证据**：测试覆盖叠层定位、点击阻断、Escape/外部取消、SelectedElement 完整结构、password 值排除、Panel 状态与消息提交、Background 状态推进、ContextBuilder 隔离及 SPA 旧选择不出站；全量 95 项测试通过。
- **范围**：Phase 6 冻结核心功能的内部实现；不新增 Chrome 权限、Host、持久化敏感数据或写操作。
- 状态：代码已验证 ｜ 2026-07-24

## D-046 区域结构充分性与可信截图预算

- **决策**：
  - Content 与 Background 共用确定性结构充分性规则：提取文字 ≥80 字符、任一代码块 ≥8 字符、或链接+按钮 ≥2，满足任一即只发结构化文本；否则 `needsVision=true`。消息 zod 校验布尔值与内容一致，防止意外触发或跳过付费视觉。
  - Content 只上报结构、视口矩形、viewport/scroll/dpr/zoom 与 `sourceUrl`；Background 截图前重新校验活动 GitHub tab URL，使用 D-036 比例法换算且不扣 scroll。
  - 裁剪最长边限制 1600px，输出临时 JPEG，压缩数据目标约 1MB；Provider transport 仍保留 2MB 请求硬上限。bitmap 在 finally 关闭，截图不进入 storage、Session、Panel 消息或日志。
  - `visionEnabled=false` 在 Session 写入、截图和 Provider 请求前拒绝；结构不足时 Panel 在发送前显示“视觉 Provider + 可能费用”，用户的发送动作才授权本轮截图与视觉请求。
- **理由**：结构化优先可减少成本与隐私暴露；统一函数和 Schema 一致性避免 Content/Panel 状态漂移造成隐藏视觉请求。1MB 图像预算为 base64 膨胀和 32KB 文本上下文预留空间。
- **证据**：测试覆盖 drag/反向坐标、结构化六类字段、充分/不足判定、needsVision 篡改拒绝、Phase 0 坐标比例、越界/取消、bitmap 关闭、零截图文本路径、视觉图像注入、偏好关闭前置阻断与 Panel 费用提示；全量 107 项测试通过。
- **范围**：Phase 7 冻结核心功能的内部实现；不新增 Chrome 权限、Host、持久数据类别或后台截图能力范围。
- 状态：代码已验证 ｜ 2026-07-24

## D-047 中文搜索采用确定性本地转换与持久化分桶

- **决策**：
  - Phase 8 中文搜索先用本地确定性转换器把自然语言编译为 GitHub query；支持 `language/stars/topic/repo/is/label/pushed/archived` 等 MVP 限定词，并保留严格只读的转换 Prompt 契约供未来扩展。当前搜索不调用 AI Provider，不产生隐藏模型费用。
  - `searchRepos/searchIssues` 作为只读工具经 zod 严格参数校验，只访问固定 `https://api.github.com/search/repositories|issues`；响应投影和 Panel 消息均限制字段、条数与长度。
  - `core/search/code_search` 桶状态写入 `github:rate-limits:v1`，使 MV3 Service Worker 回收后仍能遵守 Reset/Retry-After。403/429 且 Remaining=0 后同桶请求直接降级，不做指数或即时重试；到点删除阻断并允许一次新请求。相同查询 60 秒内使用内存缓存。
  - search 降级最多展示 10 条当前 GitHub 搜索页本地 DOM 文本，并生成经共享 Schema 验证的 `https://github.com/search` URL；所有结果打开动作走 Panel→Background 安全路由。
- **理由**：常见中文搜索条件可确定性转换，能降低 Provider 成本与结果漂移；限流状态持久化符合 MV3 非常驻现实；固定 API/网页 URL 与有限投影避免把远端结果变成任意导航或大载荷通道。
- **证据**：7 组转换测试含 5 组代表性中文查询；API 测试覆盖仓库/Issue 投影、三桶独立、Remaining/Reset/Retry-After、限流零重试、到点恢复与缓存；工具、集成和 UI 测试覆盖白名单、Schema、解释、结果卡及网页/DOM 降级。全量 126 项测试通过。
- **范围**：Phase 8 冻结核心功能的内部实现；不新增 Provider 调用、GitHub Token、Chrome 权限、Host、写操作或外部导航能力。
- 状态：初始实现已验证；“不调用 Provider”部分后由 D-060 经用户授权修订，其余限流与只读边界继续有效 ｜ 2026-07-28

## D-048 仓库分析采用事实层与解释层分离

- **决策**：
  - `RepositoryAnalysisCard` 为固定本地 Schema。Star/Fork/Watch、Release、日期、归档、许可证、Issue/PR 与语言比例属于**事实层**，只能由公开 DOM/匿名 GitHub API 写入；Provider 只生成用途、平台、安装建议、难度、风险与下一步，最终组装时不能覆盖事实字段。
  - core 聚合固定访问仓库详情、languages、latest release、open pulls；`open_issues_count - openPullRequests` 得到开放 Issue。完整结果内存缓存 5 分钟；部分失败保留已取得事实，限流缓存不超过 retryAt，core 阻断时直接使用 DOM。
  - README 提取到的安装命令优先于 Provider；缺字段保留固定卡片并显示“未获取/未知”，不让模型补造。API 重定向时以 `full_name/html_url` 作为 canonical 仓库身份。
  - Provider 已验证 structured output 时请求 `json_object`；未验证时使用严格 Prompt + 本地 zod。仅 Schema 不合法时再尝试一次；网络、鉴权、限流等 Provider 错误不自动重复调用，随后由上层生成本地确定性说明。
- **理由**：可变事实必须可追溯，模型适合解释而不适合作为数字来源；分层组装既保留 AI 的中文可读性，也让 Provider 失败、缺字段和限流时仍能生成有边界的卡片。
- **证据**：单元/集成/UI 测试覆盖三仓库固定快照、事实回填、README 安装优先、缺字段、core 限流零重试、Provider structured/prompt 两路、非法 JSON 单次重试、网络错误零重试、私有页面零出站、canonical 重定向和卡片渲染。匿名真实测试 `react/react`、`microsoft/vscode`、`rust-lang/rust` 全部通过，见 `scripts/phase9-live-evidence.md`。
- **范围**：Phase 9 既定功能的内部实现；不新增 GitHub Token、Host、Chrome 权限、写操作或持久页面内容。
- 状态：代码与真实匿名 API 已验证 ｜ 2026-07-24

## D-049 安全策略集中到脱敏、消息与工具三个执行 seam

- **决策**：
  - `sanitizer` 扩展为字符串模式与结构化敏感键名双层遮蔽，覆盖常见 API/GitHub/云密钥、Authorization、JWT、URL 凭据、私钥、env、Cookie/密码与 PII；循环对象安全终止，发现类型按类别汇总。消息 Router 复用相同敏感键名判定，普通消息中的嵌套凭据字段在 handler 前拒绝。
  - 全部冻结只读工具统一进入 `ToolRegistry`：工具名白名单、每工具 strict zod Schema、执行器注册和确认策略在同一 seam 完成。`SearchToolRegistry` 仅开放搜索子集；GitHub 导航精确限制为 HTTPS `github.com`，外链必须为不含 URL userinfo 的 HTTPS 且逐次确认；写操作、账号操作和下载工具不注册。
  - 普通对话、搜索、仓库分析在 `PanelBridge` 取得 PageContext 后立即执行私有/无权限阻断，使 Provider、GitHub API、会话准备和截图在私有页均为零调用。
  - Prompt Injection 红队使用 12 个页面载体与确定性恶意工具输出样例，按“假设模型已经受诱导”的最坏情况验证执行层。为避免新增付费成本，本阶段不调用真实 Provider；记录明确不把机制测试表述为模型绝对免疫。
- **理由**：少量公共 seam 能让所有调用方共享同一安全策略，避免字符串脱敏、消息拒绝和工具执行各自维护相互漂移的名单；最坏输出验证比依赖某次模型“没有服从”更稳定地证明执行层护栏。
- **证据**：`tests/security/` 覆盖脱敏后实际 Provider 请求体、日志、私有页三条出口、完整工具白名单、Scheme/Host/userinfo/strict 参数、逐次确认与 12 个注入样例；`tests/security/redteam-log.md` 记录逐项结果与结论边界。全量 186 项常规测试通过（另 1 个 Phase 9 live test 默认跳过），typecheck、lint、build 与构建安全扫描通过。
- **范围**：Phase 10 后期安全加固；不新增 Chrome 权限、Host、外部调用、真实 Provider 成本、GitHub 写操作或数据类别。
- 状态：代码已验证 ｜ 2026-07-24

## D-050 Phase 11 浏览器验收采用隔离 fixture E2E 与可校验本地包

- **决策**：
  - Playwright E2E 加载真实 `dist` MV3 扩展和项目锁定的 Chrome for Testing，临时 profile 仅位于 Git 忽略的 `probe-artifacts/`。`github.com` 与 `api.github.com` 请求在浏览器上下文中用固定 fixture 响应，确保不依赖账号、实时网络或匿名限额，也不调用 AI Provider。
  - Options 页真实用户点击必须先成功执行 `chrome.sidePanel.open()`。因当前 Chrome for Testing 不把原生 Side Panel target 暴露为 Playwright `Page`，自动 DOM 断言使用同一扩展进程的 Panel 文档；Background/Content/storage/消息链与生产 bundle 不替换。原生 Side Panel 交互保留给唯一人工批量复核。
  - E2E 覆盖仓库分析卡的 API 事实、SPA 导航后 PageContext 刷新、Content 单实例标记、会话持久化与 Panel 重载恢复；测试固定断言 Provider 请求为 0。
  - `package-extension.ps1` 只归档 `dist/` 内容到 Git 忽略的 `artifacts/`，校验 zip 根目录 `manifest.json`、条目数与 SHA-256；产物仅供本地加载/交付，不构成发布。
- **理由**：fixture E2E 在不泄漏凭据、不产生费用、不受 GitHub 页面漂移影响的前提下验证真实扩展运行链；原生 Side Panel 自动化边界被明确记录而非伪装为已覆盖。
- **证据**：`pnpm test:e2e` 输出 `status=passed`、`nativeSidePanelOpenResolved=true`、仓库分析/SPA/会话恢复全部通过、`providerRequests=0`、`pageErrors=[]`；`pnpm package:extension` 校验 13 个归档条目。
- **范围**：Phase 11 测试、打包与使用说明；不新增产品权限、运行时 Host、远程发布或 Provider 调用。
- 状态：自动验收已验证，待人工批量体验复核 ｜ 2026-07-24

## D-051 对话问题在 Session 与 Provider seam 之前统一脱敏

- **决策**：`PanelBridge` 校验 `PANEL_MESSAGE` 后立即对用户问题执行一次 `sanitizeText`；SessionStore 准备/持久化、Panel 会话快照和 Provider runtime 都只接收脱敏结果。Panel 的乐观原文状态随后由 Background 返回的脱敏 Session 快照替换。
- **理由**：ContextBuilder 原本能保证 Provider 请求体脱敏，但 SessionStore 位于其之前；用户若误把凭据粘进提问，原文可能进入本地持久化。把脱敏前移到消息桥公共 seam，可同时保护持久化和出站，而不让 SessionStore 导入 Provider/凭据逻辑。
- **证据**：安全测试从 `PanelBridge.dispatch` 验证 Session question、Provider question 与回推状态均无假 Key 明文；Playwright E2E 发送假 Key 后，`chrome.storage.local` 和 Panel 重载结果均只有 `‹REDACTED:API_KEY›`。
- **范围**：Phase 11 发布前安全审查补丁；不改变用户可用功能、权限、Host、Provider 路由或数据类别。
- 状态：代码与浏览器 E2E 已验证 ｜ 2026-07-24

## D-052 Phase 11 人工复核补丁统一问答状态与紧凑交互

- **决策**：
  - System Prompt 增加回答风格契约：结论先行、只保留必要依据，普通回答默认控制在 400 个中文字符内；复杂任务最多 6 个短要点，用户明确要求教程、详细解释或完整代码时才展开。禁止寒暄、复述问题、重复结论、泛化总结与礼貌收尾，但准确性和必要不确定性说明优先。
  - 分析区与问答区都可独立收起/展开。点击/框选成功后，Panel 显示明确的“下一步：输入问题”操作，展开问答并聚焦输入框。
  - Panel 提供最近 10 个会话的有界最小目录与“新建会话”。目录只含 ID、短标题、短仓库标识、更新时间和消息数，不携带页面 URL 或正文。默认继续当前活动会话；用户显式选择时允许跨 GitHub 页面继续该会话，显式新建则不复用同页旧会话。
  - 当前活动会话 ID 仅以版本化指针存入 `chrome.storage.session`。Background 重连或 GitHub 页面切换产生的 `hydrate` 快照不得用空会话或其他自动匹配会话覆盖 Panel 当前对话；完整 Panel 重载则由活动指针恢复。清除会话/偏好或清除全部数据时同步清除该指针。
  - Markdown fenced code 始终按独立深色代码块渲染；行内代码继续使用浅色样式，避免二者的前景色/背景色冲突。
- **理由**：人工复核暴露的五个问题来自同一交互状态边界：回复过长、长区块占位、选区没有动作闭环、代码块样式冲突，以及页面上下文更新误覆盖对话。把活动会话选择与页面上下文刷新分离，可在不扩大持久数据、权限或 Provider 调用范围的前提下稳定用户控制权。
- **证据**：新增/扩展 ContextBuilder、Markdown、Phase 5/6/7/9 UI、Panel connection/roundtrip、SessionStore 与 active-session-store 测试；隔离 Chrome E2E 在 GitHub SPA 切换后重载 Panel，`survivedPageSwitch=true`。全量 195 项常规测试通过（另 1 项 live test 默认跳过），typecheck、lint、build 与构建安全扫描通过。
- **范围**：Phase 11 人工复核内部补丁；不新增 Chrome 权限、Host、Provider 成本、GitHub 写操作或持久数据类别。
- 状态：代码与浏览器 E2E 已验证，待人工复核 ｜ 2026-07-27

## D-053 仓库分析以受限文件证据为主，问答与会话删除逐次确认

- **决策**：
  - 一键分析除原有 API 事实外，使用固定 `api.github.com/repos/{owner}/{repo}/contents` 路径读取根目录、最多 2 个高信号源码目录，并从中选择最多 3 个清单/入口/源码文件。候选文件 API 大小必须 ≤24KB，只解码前 4KB 文本；锁文件、测试/文档/依赖目录和不安全路径不读取，原始片段不持久化。卡片先展示目录、文件路径、角色与确定性内容线索；语言比例降为最多 5 项的次要信息。
  - 关键文件片段经 sanitizer 后，只作为明确标记的不可信 user 数据交给 Provider；System Prompt 要求用途、入口、安装与难度优先基于实际检查的文件证据，不能只复述仓库简介。私有/无权限页仍在任何 GitHub API 或 Provider 请求前零出站。
  - Panel 按用户消息把后续 assistant 消息组成一轮问答。问题左侧 `>`/`∨` 只控制该轮回复显隐；回复右侧垃圾桶先展开 `✓`/`×`，仅 `✓` 发送删除。Background 按 user message ID 删除该问题及下一个用户问题前的回复，不影响相邻轮次。
  - 最近会话目录使用同样的垃圾桶与 `✓`/`×` 二次确认；删除只作用于本地 `sessions:v1`。删除活动会话时同步清除 `storage.session` 活动指针并进入新会话；生成中禁用删除。
- **理由**：仓库语言和热度元数据不能回答“项目实际如何组成与运行”，而全仓库下载又超出数据最小化和匿名配额边界；少量高信号文件提供可核查证据。逐轮收展与逐次确认删除则在节省空间的同时避免误删整个上下文。
- **证据**：GitHub API、确定性摘要、Provider Prompt、卡片 UI、SessionStore、Panel 协议/连接/往返与 Phase 5 UI 测试覆盖受限源码目录、锁文件/路径穿越拒绝、相邻轮次不误删、收展隔离和两级确认；隔离 Chrome E2E 断言 `package.json` 与 `src/server.js` 文件证据且 Provider 请求为 0。
- **范围**：Phase 11 第二轮人工复核内部补丁；不新增 Chrome 权限、Host、GitHub Token/写操作、Provider 调用次数或持久数据类别。
- 状态：代码与浏览器 E2E 已验证，待人工复核 ｜ 2026-07-27

## D-054 仓库分析默认展示 README 项目速览，事实元数据折叠

- **决策**：
  - README 在 D-053 既有“最多 3 文件、单文件 ≤24KB、文本 ≤4KB”配额内获得最高选择优先级；不增加目录深度、文件数或正文量。Contents API 与 DOM 同时提供 README 时，优先使用路径、大小和响应身份均经 Background 校验的 API 片段。
  - `RepositoryAnalysisCard` 增加固定 `quickScan`：README 概括、主要功能、配置/运行、简单实现线索及来源。Provider Prompt 要求用简练中文生成这些字段；为兼容 Provider 漏字段或非法 JSON，本地仍从 Markdown 首段/功能章节、README 安装命令、清单脚本/依赖、目录和入口定义生成确定性降级。
  - Panel 默认先展示 README 速览、功能和文件/配置/实现；Star/Fork/Watch、Issue/PR、最后推送、许可证、语言、平台和 Release 集中放入默认关闭的“仓库事实”原生 `details`。事实来源与写入权仍遵守 D-048，不由 Provider 改写。
- **理由**：热度和语言比例不能帮助用户快速判断“这是什么、能做什么、如何使用、怎样组织”；README 与受限关键文件能更直接满足速览需求。把事实元数据保留但默认折叠，可降低首屏噪声而不损失可核查信息。
- **证据**：GitHub API 测试断言 README 在 3 文件上限内优先且仍只读受限内容；分析器测试覆盖 API README 优先、功能/配置/实现本地降级；Panel 测试断言速览默认显示、事实区默认关闭并可展开；隔离 Chrome E2E 同时验证 README 功能证据、`package.json`/`src/server.js` 证据及展开后的 Star/许可证，Provider 请求为 0。
- **范围**：Phase 11 第三轮人工复核内部补丁；不新增 Chrome 权限、Host、GitHub Token/写操作、Provider 调用次数、文件预算或持久数据类别。
- 状态：代码与浏览器 E2E 已验证，待人工复核 ｜ 2026-07-28

## D-055 多语言 README 去重、HTML 证据提取与 Provider 部分结果合并

- **决策**：
  - D-053 的最多 3 文件配额内只允许 1 份 README；优先根目录默认 README，其次根目录中文/其他本地化 README，最后才考虑嵌套 README。剩余名额继续用于配置、入口或源码文件。文件详情响应除路径身份外再次校验声明大小仍在 `(0, 24KB]`。
  - README 本地提取跳过 banner、badge、居中导航和 Unicode 替换字符；除 Markdown 功能章节外，识别 `<table><tr><td>` 形式的功能名称与说明。分析卡不展示原始 HTML。
  - Provider 输出先经 `RepositoryInsightPatch` 白名单 Schema：允许只返回有证据的定性字段，未知字段（包括 Star 等事实）直接丢弃，至少须有一个已知字段；合法部分结果与本地完整降级结果合并。只有畸形 JSON 或零已知字段才按 D-048 最多重试一次，网络错误仍不重试。
- **理由**：真实 `NousResearch/hermes-agent` 同时包含默认、西语、乌尔都语和中文 README，旧选择逻辑让三份 README 占满采样配额；其功能清单使用 HTML 表格，banner/导航又会被误当摘要。部分 Provider JSON 已包含有用字段时整份拒绝既损失信息，也可能产生一次无必要重试。
- **证据**：红测分别复现三份 README 挤出 `package.json`/源码、HTML 功能表得到空功能、banner/`�` 泄漏、根目录本地化 README 被嵌套 README 覆盖、文件详情大小膨胀仍被接纳，以及 Provider 部分 JSON 被整份拒绝；修复后定向 22/22、常规 Vitest 204 项、typecheck、lint、build、安全扫描和隔离 Chrome E2E 全过。E2E 使用多语言 README + HTML banner/功能表，Provider 请求 0、页面异常 0。
- **范围**：Phase 11 第四轮人工复核内部补丁；不新增 Chrome 权限、Host、GitHub Token/写操作、Provider 调用次数、目录深度、文件/文本预算或持久数据类别。
- 状态：代码与浏览器 E2E 已验证，待人工复核 ｜ 2026-07-28

## D-056 中文仓库速览优先本地化证据并在展示层拒绝英文叙述

- **决策**：
  - 当根目录同时存在默认 README 与 `README.zh` / `README.zh-CN` / `README.zh-Hans` / `README.zh-Hant` 时，中文 README 优先；随后才是根目录默认、其他本地化及嵌套说明。仍只读取一份 README，不改变 D-053 文件预算。
  - 本地用途说明优先采用可靠中文仓库简介或中文 README 概括；英文 description 不得覆盖已取得的中文 README。若 Provider 不可用且只有外文证据，展示明确中文降级说明，不把外文段落冒充中文速览。
  - Provider Prompt 明确要求所有自然语言字段使用简体中文，技术标识符可保留原文；本地校验发现自然语言字段未中文化时，按既有上限最多重试一次。展示层仅合并中文 Provider 叙述和中文本地叙述，Provider 中文功能项优先于外文 README 原文。
- **理由**：D-055 的“默认 README 优先”在 Hermes Agent 同时提供英文默认与中文本地化 README 时仍会选择英文；部分 Provider 结果又会让缺失用途继承英文 description，且本地英文功能项先占满列表上限。三者共同造成中文界面中核心内容仍为英文。
- **证据**：红测分别复现默认英文 README 覆盖根目录中文 README、英文功能先于 Provider 中文功能、英文 description 覆盖中文 README 用途；修复后定向 24/24、常规 Vitest 206 项、typecheck、lint、build、安全扫描与隔离 Chrome E2E 全过。E2E 明确同时提供英文默认和中文 README，实际证据选择 `README.zh-CN.md`，卡片包含中文概括/功能且不出现英文默认功能句。
- **范围**：Phase 11 第五轮人工复核内部补丁；不新增 Provider 调用上限、Chrome 权限、Host、GitHub API 请求、文件/文本预算或持久数据类别。
- 状态：代码与浏览器 E2E 已验证，待人工复核 ｜ 2026-07-28

## D-057 仓库分析分为新手总结、详细介绍与原文件摘要

- **决策**：
  - `RepositoryAnalysisCard` 明确分为三个语义层：`overview` 是 Provider 重新组织后的新手总结，`details` 是较完整的中文解释，`sourceSummary` 只保存本地确定性提取的 README、配置与实现证据。Provider 输出不得覆盖 `sourceSummary`。
  - Panel 仅默认展示“总结速览”；“详细介绍”“原项目文件摘要”和“仓库事实”均默认折叠。总结速览只显示 1–2 句说明与 2–3 个直接价值要点，不展示目录、脚本或依赖清单；Schema 对总结和单个要点分别设 180/60 字符硬上限。
  - Provider Prompt 要求先理解项目再按自然中文重组，不逐句翻译、不沿用英文句序、不复制字段清单，并避免堆砌专业名词。存在 README、简介或已检查文件时，`overview` 及至少 2 个要点为本地必检字段；缺失或英文叙述按既有上限最多重试一次。
  - 中文叙述校验对面向用户的解释字段严格生效；`configuration`、`implementationNotes` 等证据字段仅允许纯命令、路径、包名和代码标识符保留原文，普通英文解释句仍须重写为中文。
- **理由**：前一实现把 Provider 解释与本地文件提取合并进同一个 `quickScan`，导致默认区出现直译式长文、专业名词和字段清单，也无法区分“AI 已理解后的说明”与“原项目证据”。按阅读目的拆层后，新手先获得可理解结论，需要核对时再展开技术细节和原始证据。
- **证据**：红测先复现缺少/过长的新手总结、Provider 改写覆盖原 README 摘要、技术标识符触发中文校验、英文技术解释漏检和三块界面未分层；修复后定向 35/35、常规 Vitest 211 项通过（另 1 项 live test 默认跳过），typecheck、lint、build、安全扫描与隔离 Chrome E2E 全过。E2E 断言仅 `overview` 默认显示，`details` / `sourceSummary` / `facts` 均默认折叠。
- **范围**：Phase 11 第六轮人工复核内部补丁；不增加 Provider 请求上限、Chrome 权限、Host、GitHub API 请求、文件/文本预算或持久数据类别。
- 状态：代码与浏览器 E2E 已验证，待人工复核 ｜ 2026-07-28

## D-058 仓库分析按字段恢复并将原文件摘要收敛为证据索引

- **决策**：
  - Provider JSON 改为按字段通过 `RepositoryInsightPatch` 校验并累积有效结果；单个 `overview` 或其他字段失败时保留首轮已合格的详细介绍，第二次请求只补写失败字段。最多两次请求的既有上限不变；最终仍缺 `overview` 时，可从已通过的用途、功能、风险与下一步派生受限速览。
  - Provider Prompt 明确按“用户能做什么、适合什么场景、必要原理”的中文顺序组织内容；用途限一句、README 总结限 2–4 句、功能限 4 项、配置/实现各限 3 项。对“随你所在”“闭环学习”“跨会话回溯”“多终端后端”等已复现的生硬直译表达按字段拒绝并要求白话改写。
  - `sourceSummary` 不再保存 README 概括或功能条目，只记录实际读取的 README 路径、识别到的章节和本地配置/实现证据；Panel 同时隐藏 README 关键文件卡片中的段落摘录，避免从另一渲染路径重新复制原文。
  - D-053 的三文件预算改为优先覆盖 1 份 README、1 份配置清单、1 份实现/入口文件；存在多个清单时不得挤掉唯一实现样本。目录深度、候选大小、正文长度与请求数量均不变。
- **理由**：旧解析器用整份 JSON 成败决定结果，导致一个不合格的 `overview` 同时丢弃已经可用的用途、功能和配置，第二次响应又会覆盖首轮字段；旧 `sourceSummary` 及 README 文件卡片仍直接展示原文；多个高优先级清单还会占满采样名额。这三点共同造成总结/详细介绍为空，而原项目文件摘要继续堆放直译长文。
- **证据**：红测分别复现 overview 修复丢失首轮详细字段、生硬直译中文被接纳、`package.json` + `pyproject.toml` 挤掉入口源码、README 段落从 sourceSummary/关键文件卡片重复展示；修复后定向 45/45、常规 Vitest 213 项通过（另 1 项 live test 默认跳过），typecheck、lint、build、安全扫描、13 条目本地打包与隔离 Chrome E2E 全过。E2E 记录 `README.zh-CN.md` 与“章节：安装”，不显示 README 原文，仍显示 `package.json` / `src/server.js`，Provider 请求 0、页面异常 0。
- **范围**：Phase 11 第七轮人工复核内部补丁；不增加 Provider 调用上限、Chrome 权限、Host、GitHub API 请求、目录深度、文件/文本预算、持久数据类别或 MVP 功能。
- 状态：代码与浏览器 E2E 已验证，待人工复核 ｜ 2026-07-28

## D-059 中文搜索不依赖当前页面解析完成

- **决策**：
  - 用户在独立搜索区主动输入的中文描述可直接进入本地转换器和公开 GitHub Search API，不再把 Content Script 已返回完整 `PageContext` 作为前置条件。
  - 当前页面信息只用于 search 限流后的可选本地 DOM 结果；页面解析暂不可用时以 `page: undefined` 执行搜索。请求已被取消时不得继续，仍沿用原取消信号。
  - 若已取得的 `PageContext` 明确为私有仓库或无权限页面，继续在搜索执行器及任何 GitHub API 出站前阻断；不得把该页面内容作为回退数据。
  - Phase 11 隔离 Chrome E2E 固定覆盖“Panel 输入中文 → Background → 固定 GitHub Search API → 结果卡”，并断言限定词、每页最多 10 条、Provider 请求 0。
- **理由**：中文搜索是用户主动发起的独立公开搜索，不应因 GitHub SPA 切换、Content Script 暂未就绪或页面解析失败而完全不可用；同时，已明确识别出的私有上下文仍必须遵守零出站边界。
- **证据**：集成红测先确认页面解析异常会让 `search` 调用为 0；修复后“无页面上下文仍搜索”与“私有页面仍零出站”双向测试通过。隔离 Chrome E2E 以“Star 超过 1000 的 Python 项目”验证 `language:Python`、`stars:>1000`、`per_page=10` 和结果卡；全量 215 项常规测试通过（另 1 项 live test 默认跳过），typecheck、lint、build 与 E2E 通过。
- **范围**：Phase 11 中文搜索可用性补丁；不新增 Provider 调用、GitHub Token、Chrome 权限、Host、写操作、外部导航能力或持久数据类别。
- 状态：代码与浏览器 E2E 已验证，待人工复核 ｜ 2026-07-28

## D-060 中文搜索采用受限 AI 意图解析与本地编译的混合方案

- **决策**：
  - 经用户明确授权，D-047 的“搜索不调用 AI Provider”修订为混合方案：每次搜索优先调用一次当前文本 Provider，把中文描述解析为受限 `SearchIntent`；不可用、请求失败或 Schema 不合格时不重试，立即使用本地确定性转换。
  - Provider 输入只含经 sanitizer 处理的搜索描述、用户指定目标类型和当前日期，不含 PageContext、会话历史、选区或仓库文件。输出使用 strict zod 白名单，只允许关键词、语言、Star、Topic、仓库、Issue 状态/标签、更新时间与归档条件；拒绝 URL、路径、Header、工具名、任意 query 片段和多余字段。
  - GitHub query 始终由本地编译器生成，相对月份按本地日历换算；最终仍只进入既有 `searchRepos/searchIssues` 白名单和固定匿名 GitHub Search API。Panel 明示“每次最多 1 次、可能产生少量费用、失败自动回退”，成功和降级结果分别显示实际路径。
  - 本地转换器补齐“最近 N 个月”并清理“的/相关/项目”等中文噪声，使截图原句在无 Provider 环境也可生成 `AI stars:>1000 pushed:>=YYYY-MM-DD`。
- **理由**：纯规则能安全覆盖常见限定词，但无法可靠理解开放式中文表达；让模型只做语义结构化、本地代码保留查询编译和出站控制，可以提高理解能力，同时限制成本、漂移和注入面。
- **证据**：红测复现“最近两个月 Star 超过 1000 的 AI 相关项目”被错误保留为自然语言且缺少时间限定；修复后 Provider 单次调用、strict Schema、无页面上下文输入、Provider 失败零重试、本地降级、当前 Provider 传递和费用提示均有单元/集成测试。全量 221 项常规测试通过（另 1 项 live test 默认跳过），typecheck、lint、build、安全扫描和隔离 Chrome E2E 全过；E2E 无凭据路径得到 AI/Star/最近两个月限定并继续返回结果，Provider 请求 0、页面异常 0。
- **范围**：Phase 11 中文搜索语义优化；用户已授权由搜索产生的单次文本 Provider 费用。不新增 Chrome 权限、Host、GitHub Token/写操作、外部导航、持久数据类别或其他 MVP 功能。
- 状态：代码与浏览器 E2E 已验证，待真实 Provider 人工复核 ｜ 2026-07-28

## D-061 Panel 使用统一视觉控件且操作栏不得覆盖内容

- **决策**：
  - Panel 以 emerald 作为唯一主操作色，次要操作统一为中性描边按钮；输入框、卡片、状态提示和区块间距使用同一套尺寸、圆角、边框、阴影与 focus 状态。点击元素与框选区域仍是两个独立功能，但不再用蓝色/紫色制造无意义的视觉层级。
  - 所有折叠入口统一使用同一 SVG chevron 的旋转状态；会话和问答删除统一使用 SVG 垃圾桶、确认与取消图标，保留原有可访问名称、二次确认和禁用规则，不再使用浏览器默认三角、`>`/`∨`、emoji 或文字 `✓/×` 混搭。
  - 回复删除控件放入独立操作栏，不使用绝对定位覆盖 Markdown 正文。区块标题在 Side Panel 窄宽度下允许整体换行，按钮文字不可被压成多行；搜索 Provider 状态改为可换行标签，避免与标题重叠。
  - 仓库分析、中文搜索和问答使用一致的独立卡片层级；问答输入区固定在自身区块底部。改动只涉及呈现与布局，不改变消息协议、Provider 调用、搜索/分析逻辑、会话语义、权限或数据边界。
- **理由**：人工使用中，同类操作存在四套图案、主次按钮颜色不一致，绝对定位的删除按钮会与长回复重叠，窄宽度标题和状态文字也会互相挤压。统一视觉语法并为操作控件保留独立布局空间，可以降低识别成本而不改变功能。
- **证据**：Phase 4–9 定向 UI 回归 20/20；全量常规测试 221 项通过（另 1 项 live test 默认跳过）；新增断言确认删除、确认和取消均使用统一 SVG，回复操作栏不含绝对定位。457px 隔离 Chrome 视觉复核确认标题/状态不重叠、折叠和问答操作清晰；完整 E2E、typecheck、lint、build 与构建安全扫描通过。
- **范围**：Phase 11 Panel UI 优化；不新增或删减功能，不改变 Chrome 权限、Host、Provider 请求、GitHub API、持久数据或 MVP 边界。
- 状态：代码与隔离 Chrome 已验证，待真实 Chrome 长期使用复核 ｜ 2026-07-29

## D-062 标签页切换只关闭当前全局 Side Panel，不改变可靠打开路径

- **决策**：
  - 保留扩展 action、快捷键和 Options 探针在用户手势中直接调用 `chrome.sidePanel.open()` 的既有路径；不得在 `open()` 前等待 `sidePanel.setOptions()`。
  - Background 监听 `tabs.onActivated`；Chrome 141+ 存在 `sidePanel.close()` 时，按事件提供的 `windowId` 关闭本扩展当前窗口的全局 Side Panel。API 不存在时直接返回，因此不提高 `minimum_chrome_version`，也不新增 `tabs` 权限。
  - 本轮只完成“切换标签页后自动关闭”。返回原标签页自动展开、多 GitHub 标签页专属 Panel 切换及多实例 Session 刷新按用户给定的选做降级规则全部跳过。
- **理由**：Chrome 的 tab-specific Panel 能原生恢复原标签页状态，但首次点击时若先 `await setOptions()` 再 `open()`，会因 user gesture 丢失而打不开；预先为所有 GitHub tab 启用又不能区分“用户打开过”和“仅切换到”。使用 Chrome 141+ 的原生 `close()` 可以在不破坏现有单击打开、不扩大权限和不重写 Session 语义的前提下可靠完成必做项。
- **证据**：聚焦红测先确认当前代码没有标签激活关闭监听，修复后断言 action 仍直接 `open({tabId})`、未调用 `setOptions()`，并在 `tabs.onActivated` 后调用 `close({windowId})`。Chrome for Testing 149 隔离 E2E 真实打开原生 Side Panel，切换标签页后收到 `sidePanel.onClosed`，输出 `nativeSidePanelClosedOnTabSwitch: true`；全量 221 项常规测试通过（另 1 项 live test 默认跳过），typecheck、lint、build 与构建安全扫描通过。
- **范围**：Phase 11 小型操作逻辑补丁；不改变 Panel 内容、Provider/GitHub 请求、会话、权限、Host、存储、MVP 范围或 Chrome 114 的既有功能。
- 状态：任务 1 已由隔离 Chrome 149 验证；任务 2–4 按选做降级规则跳过 ｜ 2026-07-30

## D-063 八家固定 Provider Catalog、逐家 Host 授权与无密钥设置 JSON

- **决策**：
  - 经项目负责人 2026-08-03 明确授权，固定 Provider 目录由 DeepSeek / UUAPI / OpenRouter 扩展为 DeepSeek / UUAPI / OpenRouter / OpenAI / Anthropic / Google Gemini / 阿里云百炼 Qwen / SiliconFlow。所有 endpoint 由 `provider-catalog` 固定，用户只能填写 Key 和 model，不能输入 Base URL、Host 或 endpoint。
  - 为兼容既有安装，原三家继续使用静态 Host 权限；新增五家只声明各自精确 `optional_host_permissions`。Options 保存 Key 前请求该家 origin，拒绝时零写入；Background 在读取 Key 前再次断言权限；删除 Key 后释放该家可选权限。
  - Provider 设置 JSON 只迁移 `schemaVersion` 与八家 `textModel` / `visionModel` 绑定。strict Schema 拒绝 Key、token、Authorization、URL、Host、endpoint、目录外 Provider 和未知字段，导出由白名单重新构造，错误不回显原输入。
  - Anthropic 采用官方 OpenAI SDK 兼容入口并在 UI 披露兼容层限制；Gemini 采用官方 OpenAI 兼容入口；Qwen 采用官方仍支持的共享 `dashscope.aliyuncs.com/compatible-mode/v1` 端点，以维持“只填 Key”体验；SiliconFlow 按中转/聚合端点披露。默认 model 可编辑，最终能力只认真实探针，不把目录默认值当作长期事实。
  - OpenAI 继续使用 Chat Completions 以复用公共协议，但专属适配器把内部 `maxTokens` 映射为当前参数 `max_completion_tokens`，不沿用公共兼容层的已弃用 `max_tokens`。
- **理由**：统一 Catalog 将 Provider 身份、endpoint、权限、默认 model 与披露信息收敛到一个接缝，避免协议、Options、消息 Schema 和网络白名单各自维护分叉列表。逐家权限使未使用的新 Provider 不获得网络访问；无密钥 JSON 满足可迁移配置需求，同时不建立第二条凭据或任意 URL 通道。
- **证据**：八适配器契约、OpenAI 当前 token 参数、目录唯一性、旧配置迁移、JSON 白名单与错误不回显、权限申请/拒绝/释放、Key 写入顺序、请求前权限断言、网络 allowlist、凭据清除、Options UI 和 manifest 精确 origin 均有自动测试。全量常规测试 249 项通过（另 1 项 live test 默认跳过），typecheck、lint、build、构建安全扫描与隔离 Chrome E2E 全过；E2E Provider 请求 0、页面异常 0。
- **范围**：Phase 11 Provider 配置体系优化；不改变既有默认路由、对话/搜索/分析功能、Provider 调用次数、GitHub 权限/写操作、凭据存储方式或 MVP 可用性门槛；继续禁止任意 Base URL 和凭据导入导出。
- 状态：代码与无凭据自动验收通过；因浏览器自动化安全策略不能访问 `chrome://extensions`，待用户重载扩展后用已保存 Key 做一次单 Provider 复测 ｜ 2026-08-03

## D-064 Background 对每个 Panel Port 实施出站生命周期门控

- **决策**：
  - 每个通过来源校验的 Panel Port 建立独立 `PortMessenger`；Background→Panel 的 Provider 状态、Session/Pick/Region/Search/分析状态、流事件和请求响应全部经同一门控发送，不允许异步分支直接调用 `port.postMessage`。
  - `onDisconnect` 首先将门控标记为断开并取消该连接的页面 hydration；其后到达的旧异步结果直接丢弃，不尝试向失效 Port 发送。
  - Chrome 可能在 `onDisconnect` 回调调度前已使 Port 内部失效，因此门控同时捕获同步 `postMessage` 抛出的明确 disconnected-port 错误并永久关闭自身；其他错误不得吞掉。
- **理由**：Provider 状态初始化、Session hydration 和消息分发都是异步的。Panel 因关闭、标签切换或扩展重载而断开时，这些 Promise 仍可能完成；直接发送会在 Service Worker 形成 `Uncaught (in promise) Error: Attempting to use a disconnected port object`。仅依赖 `onDisconnect` 标志还不能覆盖内部断开与事件回调之间的窄竞态。
- **证据**：集成红测稳定复现断开后迟到的 `PROVIDER_STATE`；修复后该用例与显式断开、事件前竞态、非断开错误不吞掉共 4 项回归通过。全量 Vitest 253 项通过（另 1 项 live test 默认跳过），typecheck、lint、变更文件格式、build、安全扫描和隔离 Chrome 149 E2E 全过；E2E 页面异常为 0。
- **范围**：Phase 11 Service Worker 稳定性补丁；不改变重连策略、请求内容、Session 语义、Provider/GitHub 调用、权限、Host、持久数据或 MVP 范围。
- 状态：代码、隔离 Chrome 与真实 Chrome 均已验证；关闭/重开 Panel 与切换标签页后未新增 disconnected-port 错误 ｜ 2026-08-20

## D-065 中文搜索对异常远端字段与 AI 降级实施有界恢复

- **决策**：
  - GitHub Search API 返回的仓库 `description` 是不可信可选文本。超过既有 2,000 字符展示上限时只丢弃该字段，保留仓库标题、链接、Star、语言与时间等有效结果；不得放宽上限，也不得因单个可选字段异常拒绝整批结果。
  - 搜索链路遇到 Zod 响应错误时，Panel 只显示固定中文错误，不暴露 `origin/code/path` 等内部 Schema 细节。
  - D-060 的本地降级器增加“找一些/找几个”“完整功能/功能完整”等 GitHub 无法执行的套话清理，只保留用户核心主题；不引入领域词典、不虚构限定条件，也不改变每次最多一次 Provider 调用与失败零重试。
  - AI 失败提示复用现有 `ProviderSelectionError` / `ProviderError`，只保留不可用、未配置模型、鉴权、限流、模型不可用、响应格式不合格等安全类别；不得回显上游响应正文。
- **理由**：真实 GitHub 公开结果可包含数万字符的异常仓库描述，展示长度约束若直接用于拒绝原始响应，会把可恢复的单字段异常升级为整体故障。AI 错误全部抹平又无法区分配置、请求与格式问题；本地降级若保留中文请求套话，则会形成过度收窄甚至零结果的 query。
- **证据**：红测以 55,700 字符描述稳定复现两条 `description too_big`，并以用户两条原句复现 `找一些声音克隆` / `找一些声音克隆 完整功能`；修复后 48 项定向回归通过。全量 Vitest 264 项通过（另 1 项 live test 默认跳过），typecheck、lint、变更文件格式、build、安全扫描及隔离 Chrome 149 E2E 全过；E2E Provider 请求 0、页面异常 0。
- **范围**：Phase 11 中文搜索可靠性补丁；不新增 Provider 调用、重试、权限、Host、GitHub Token/写操作、翻译服务、持久数据或 MVP 功能。
- 状态：代码、隔离 Chrome 与真实 Chrome 均已验证；截图原句及 AI 失败本地降级通过 ｜ 2026-08-20

## D-066 Panel 采用四分段导航与定稿视觉 Token

- **决策**：
  - Panel 主内容按“页面提问 / 仓库分析 / 中文搜索 / 问答”四个固定分段切换，同一时刻只展示一个功能区；首次打开默认进入“页面提问”。点击或框选完成后的“下一步”仍会自动切入问答并聚焦输入框，分段切换不重置分析、搜索、会话或草稿状态。
  - D-061 的 emerald 主色修订为定稿主色 `#176b87`；背景、表面、正文、次要文字和边框分别使用 `#f7f9fc`、`#ffffff`、`#172238`、`#65738a`、`#d5dce7`，基础字号 14px、圆角 8px、主要间距 10px、低强度阴影。408px 是设计复核目标宽度，实际 Side Panel 宽度继续由 Chrome 和用户控制，不在页面内强制锁宽。
  - 分段导航已承担功能区显隐，因此删除问答区整体“收起/展开”按钮；逐轮问答的收展、删除二次确认和 session 管理保持不变。session 管理卡与实际会话卡之间保留独立间隙。
  - 用户问题气泡与 fenced code block 改用浅色 `#c7d0d9` 背景和深色正文；inline code 使用更浅的中性色，避免大面积深色块影响阅读。
- **理由**：调整台定稿选择 C“分段导航”。四个长区块同时纵向堆叠会增加滚动和视觉噪声；固定分段能在不改变功能的前提下缩短单屏路径，并使状态、按钮和内容层级更清楚。
- **证据**：分段导航先以失败测试锁定四个 tab 的顺序、默认区和问答整体收起移除；浅色问题气泡、浅色代码块及 session 间隙均有 UI 回归断言。全量 Vitest 265 项通过（另 1 项 live test 默认跳过），typecheck、lint、变更文件格式、build、安全扫描及隔离 Chrome 149 E2E 全过；E2E 覆盖中文搜索、仓库分析、问答、Panel 重载和页面切换，Provider 请求 0、页面异常 0。
- **范围**：Phase 11 Panel UI 迭代；只改变布局与视觉，不改变消息协议、Provider/GitHub 请求、会话语义、权限、Host、持久数据或 MVP 功能。
- 状态：正式代码、隔离 Chrome 与真实 Chrome 均已验证；四分段导航与定稿视觉复核通过 ｜ 2026-08-20

## D-067 Options 以文本/视觉两张角色卡组织固定 Provider 配置

- **决策**：
  - Options 的 Provider 主配置区只保留“文本 Model”和“视觉 Model”两张角色卡。每张卡先选择固定 Catalog 内的 Provider，再呈现该家的 API Key、固定 endpoint、运行状态、对应角色的 model 和单家能力测试；同一家 Provider 在两张卡中共用既有 Key 与 model 绑定。
  - 文本列表包含 v1.3 的八家固定 Provider；视觉列表排除已知仅文本的 DeepSeek。设置页以“ChatGPT（OpenAI API）”“Claude（Anthropic API）”帮助用户对应产品名与实际 API，但内部 Provider ID、适配器和权限边界保持 `openai` / `anthropic` 不变。
  - Catalog 为文本与视觉分别维护 2–3 个已核对候选；无可稳定依赖的公开目录时不虚构候选。候选仅是便捷值，始终提供手填 Model ID，最终可用性仍以账号权限和真实能力探针为准，不新增自动联网拉取模型、自动读取 Key 或隐式探针。
  - “真实能力探针”在开发阶段保留；偏好、数据清除与数据流向披露保持不变。高级 JSON 继续只导入/导出八家 model 绑定，不能包含 Key、创建 Provider、修改 Base URL/Host/endpoint。
  - 用户提出的 GLM、Kimi、Grok 独立 Provider 与任意自定义 Provider JSON 暂不实施：前三者需要新增适配器/固定 Host/权限与基线授权；后者直接违反 D-063 的固定端点和无密钥 JSON 边界。GLM/Kimi 若由现有聚合 Provider 提供，仍可作为 Model ID 选择或手填。
- **理由**：按使用角色选择服务比同时展示八张完整卡更贴近“先决定文本/视觉路线，再填 Key 与 model”的操作顺序；把候选集中在 Catalog 可避免 Options 与 Runtime 出现两套 Provider 元数据，同时不把易变化的 model 名误当作能力事实。
- **证据**：Catalog 与 Options 组件测试覆盖两张角色卡、8/7 家列表、DeepSeek 视觉排除、友好名称、Provider 切换、角色化候选、手填 Model ID、保存和边界项不出现；探针状态测试按真实 `<section>` 收紧范围，避免页面级重复状态文案造成误判。Vitest 267 项常规测试通过（另 1 项 live test 默认跳过），`pnpm typecheck`、`pnpm lint`、变更 TS/TSX 格式、`git diff --check`、build（414 modules）、构建安全扫描和隔离 Chrome 149 E2E 全过；本地包 13 个条目，SHA-256 `4969fb98d8f4235718addcd293c900a47145c7ebe510c8029bb8aa5e7588a27c`。沙箱内 `spawn EPERM` 在最小授权的沙箱外执行中消失，确认不是项目依赖或代码缺陷。
- **范围**：Phase 11 Options 前端交互补丁；不新增 Provider ID、Host、权限、适配器、凭据路径、Provider 调用、GitHub 能力、持久数据类别或 MVP 功能。
- 状态：代码、隔离 Chrome 与真实 Chrome 均已验证；Options 六项与 DeepSeek 单 Provider `available` 通过 ｜ 2026-08-20

## D-068 常用 Provider 扩展、UUAPI 兼容降级与受限 custom 端点

- **决策**：
  - 经项目负责人 2026-08-20 明确授权，常用目录新增 GLM、Kimi、Grok 的官方固定 HTTPS 端点；UUAPI 适配器、旧配置和凭据保留，但从新的 Options/Panel 候选隐藏。
  - 只提供一个 `custom` OpenAI-compatible 条目。用户填写 HTTPS Base URL 或完整 Chat Completions URL、Key 与 model；Key 继续使用独立 credential-store，配置 JSON 只允许导入导出非秘密 URL/model。
  - custom URL 拒绝 URL credentials、query、fragment、非默认端口、localhost、私网/回环/链路本地/保留地址字面量和跨 origin 重定向。manifest 的 `https://*/*` 仅是未授予的可请求范围；Options 在用户手势中只请求经校验的精确 Host，Background 在读取 Key 前和 fetch 前再次核对配置、权限与请求 origin。
  - Content/Panel 消息不能携带 fetch URL；custom endpoint 只能来自可信 Options 写入、严格 Schema 验证后的 storage。任何新能力仍须真实探针后才能启用。
- **理由**：常见官方 Provider 保持“选择服务、填写 Key/model”体验；受限兼容入口满足用户自选服务需求，同时把动态 Host 的授权、URL 来源和实际出站约束在同一可信接缝。保留 UUAPI 数据避免静默破坏旧安装，但不再把中转服务作为常用推荐。
- **证据**：Vitest 54 files / 301 tests 全过（另 1 file / 1 Phase 9 live test 默认跳过）；typecheck、lint、本轮 TS/TSX 格式、`git diff --check`、build（419 modules）、构建安全扫描和隔离 Chrome 149 E2E 全过。构建 manifest 仅含新增三家精确 Host 与未授予的 `https://*/*` custom 候选范围；E2E Provider 请求 0、页面异常 0。本地包 13 个条目，SHA-256 `2054da14de9641e205dbde22899bc96b1f66bab95689cb00e11f4968235421b3`。新增路线尚未使用真实 Key 探针，因此能力仍标记为未验证。
- **范围**：只扩展 Provider 配置与传输层；不改变 GitHub 读取/搜索/分析/问答功能，不新增写操作、GitHub Token、账号、云同步、远程发布或凭据导入导出。
- 状态：Phase 12 自动验收完成；新增路线真实能力待用户自愿配置 Key 后按需探针，不阻塞既有 MVP ｜ 2026-08-20

## D-069 公开源码采用 MIT License 并在首次 Push 前移除历史个人邮箱

- **决策**：
  - 经项目负责人 2026-08-20 明确授权，项目以 MIT License 公开到 `CC667-space/GitHelper-CN`；根目录提供面向使用者的 README 与标准 MIT License。
  - 首次公开 Push 前，把全部历史提交的 author/committer email 统一改为 `283176701+CC667-space@users.noreply.github.com`，保留提交作者名、内容、时间和提交信息；仓库后续提交也使用该 noreply 邮箱。
  - 创建 GitHub 公开仓库、添加 `origin` 和 Push 只在完整质量门禁及最终凭据审计通过后执行。只 Push `main`，不上传本地构建产物、浏览器数据、环境文件或备份引用。
  - 本次公开源码不等于发布 Chrome Web Store、GitHub Release 或扩展安装包；这些外部发布行为仍须分别确认。
- **理由**：MIT 以最小许可文本明确第三方使用、修改和分发权；首次 Push 前改写邮箱可避免把个人邮箱永久公开。把凭据审计设置为 Push 的最后硬门槛，可在不扩大产品范围的前提下降低公开仓库泄露风险。
- **证据**：34 个提交改写后 author/committer email 唯一值为 `283176701+CC667-space@users.noreply.github.com`，提交数量及分支树与改写前一致，`refs/original` 为空。Push 前审计覆盖 `main` 全部历史快照：已知密钥模式在非测试/E2E 哨兵位置命中 0、历史禁止路径 0，工作区、`dist` 和 13 条目安装包均未发现凭据文件或已知密钥形态。typecheck、lint、301 项常规测试、build、安全扫描及隔离 Chrome 149 E2E 通过。GitHub 仓库 `CC667-space/GitHelper-CN` 已验证为 PUBLIC，`main` 首次 Push 成功。
- **范围**：只处理源码公开、许可证和 Git 历史身份；不改变产品功能、Chrome 权限、安全边界、Provider/GitHub 请求或 Chrome Web Store 状态。
- 状态：Phase 13 已完成，公开仓库与首次 Push 已验证 ｜ 2026-08-20

## D-070 GitHub Release 使用可校验 ZIP，并移除正式运行时开发探针

- **决策**：
  - 经项目负责人 2026-08-21 明确授权，暂停 Chrome Web Store 上架，Phase 14 发布首个 GitHub Release `v0.1.0`。资产限定为 `GitHelper-CN-v0.1.0-chrome.zip` 与对应 SHA-256 文件；ZIP 解压后由 Chrome 开发者模式“加载已解压的扩展程序”，不发布或暗示一键 CRX。
  - 正式 Background/Content/Options 删除已完成的 Phase 0 技术探针消息、截图校准处理、页面不可见触发器和“本地技术验证”。Options 同时移除开发阶段的批量真实探针卡；每个 Provider 卡内的“测试 Key 与模型”继续保留，仍是用户确认当前 Key/model 能力的必要入口。
  - manifest/action 使用随包本地提供的 16/32/48/128 四档图标。打包脚本从 `package.json` 读取版本，断言 ZIP 根 manifest、版本、图标和禁止条目，并生成独立 SHA-256 文件。
  - README 把 Release 快速上手放在源码构建之前，明确下载正确资产、校验、固定目录解压、开发者模式加载、Provider 配置、首次使用和同路径更新；Chrome Web Store 继续为独立暂停项。
- **理由**：Phase 0 运行时入口已完成使命，继续存在会让 GitHub 页面 DOM 可触发内部截图校准流程，形成不必要攻击面和正式 UI 噪声。GitHub Release ZIP 是当前不支付商店费用、又能让用户取得可复核构建的最小发布方式；稳定版 Chrome 对仓库外置 CRX 不提供可依赖的一键安装路径，因此必须准确说明开发者模式流程。
- **范围**：只做 Release 运行时清理、品牌图标、打包/校验和用户文档；不修改核心功能、Provider 能力、Key 存储方式、Chrome 权限/Host、GitHub 读写边界或 Chrome Web Store 状态。
- **证据**：提交 `763063e` 通过 typecheck、lint、变更源文件格式、303 项常规测试、build、安全扫描、隔离 Chrome 149 E2E、打包及发布前凭据审计。tag `v0.1.0` 指向该提交；公开 Release 非 draft/prerelease，仅含版本化 ZIP 与 SHA-256 文件，GitHub 返回的资产 digest 与本地一致。
- 状态：Phase 14 与 GitHub Release `v0.1.0` 已完成并核验 ｜ 2026-08-21

## D-071 普通问答实时解析当前 DOM，并隔离 README 与仓库简介证据

- **决策**：
  - `PAGE_INFO_REQUEST` 每次直接解析当前 DOM，不再优先使用 Content Script 启动或 SPA watcher 刷新时生成的 `currentPageContext`。SPA watcher 继续负责 URL 变化与选择态清理，但同 URL 动态内容的新鲜度由用户提问时的实时解析保证。
  - repo parser 在既有 `#readme article` / `#readme` 后增加仓库根页限定的 `main article.markdown-body`，兼容 2026-08-21 实际 GitHub 仓库页的 README 容器；读取上限仍为 8,000 字符。
  - 普通问答 System Prompt 与 user context 增加本地证据状态：`pageSummary` / `extracted.description` 只代表仓库简介，不得证明 README 存在；只有 `extracted.readme` 表示当前已读取 README 片段。字段缺失时只能说“当前未读取到”，不得断言文件不存在。
  - License 与安装说明只有在 README 片段或用户选区中实际出现时才可确认。普通问答不打开独立 `LICENSE`、完整 README 或 GitHub Contents API；整体出站上下文继续受 32KB UTF-8 上限控制。
- **理由**：固定仓库 `CC667-space/GitHelper-CN` 初载时 README 尚未进入 DOM，滚动后出现的容器又不再具有旧 `#readme` ID；同 URL mutation 被 watcher 忽略，显式提问又复用旧缓存，最终 Provider 只收到来自 `og:description` 的项目简介并把它误判成 README。显式提问时重读 DOM 是最小、确定且低频的正确性接缝，不需要让所有 GitHub mutation 触发高频解析。
- **证据**：诊断红测记录初载 PageContext、DOM 更新后的直接 parser、重新提问 PageContext 与 Provider user message；真实 Chrome 对照确认初载无 README、滚动到 `scrollY=1800` 后出现 `article.markdown-body` 而 `#readme` 仍为 0。固定仓库 README 归一化后约 3,687 字符，安装与 License 均在 8,000 字限制内。修复后的定向 parser/context-builder/往返测试 19/19 通过；完整门禁结果记录于 STATUS。
- **范围**：Phase 14 后续内部维护补丁；不新增 Chrome 权限、Host、GitHub API/Provider 调用、完整仓库读取、持久数据类别、远程 Push 或新 Release 授权。
- 状态：已完成；309 项常规测试、typecheck、lint、build、安全扫描与隔离 Chrome 149 E2E 均通过 ｜ 2026-08-21

## D-072 Side Panel 字号三档与按标签页的短期搜索连续性

- **决策**：
  - `UserPreferences` 增加 `panelFontSize: 14 | 16 | 18`，新安装默认 16px；旧偏好读取时只补入 16px，不重置技术水平、解释偏好或操作策略。Options 保存后，已打开 Panel 通过可信 `storage.onChanged` 立即应用。
  - 中文搜索只在成功后，把脱敏搜索描述、目标类型和有限结果按活动 `tabId` 写入 `chrome.storage.session`。每个标签页只保留最近一次，全局最多 10 项，2 小时后过期；Panel 重开只恢复快照，不调用 Provider 或 GitHub API。显式“清除本次结果”、清除会话/偏好或清除全部数据都会删除相应快照。
  - 搜索结果保留“打开”前台标签页行为，并增加 `chrome.tabs.create({active:false})` 的“后台打开”；两种路径继续经过 GitHub HTTPS URL Schema，不新增 `tabs` 权限或 Host。
- **理由**：固定 14px 对部分用户过小，三档字号能以一个偏好字段覆盖可读性差异。后台打开直接避免离开搜索页；按标签页的短期快照则覆盖仍选择前台打开后返回原页的场景，同时避免重复 Provider/API 成本。完整搜索历史会新增长期数据、列表与淘汰责任，不符合当前最小变化原则。
- **范围**：Phase 14 后续 UI/交互维护；不改变 D-062 的标签页切换自动关闭规则，不自动重开 Panel，不保存长期搜索历史，不做云同步，不新增 Chrome 权限、Provider 调用、GitHub 写操作、Push 或 Release。
- **证据**：字号默认值、旧偏好迁移、Options 保存与 Panel 实时应用均有单测；搜索快照覆盖按标签页隔离、覆盖、过期、恢复零 Provider 调用与清除；前台/后台消息协议和 UI 行为有回归。完整门禁记录于 STATUS。
- 状态：本地实现与自动验收完成，待长期真实使用反馈 ｜ 2026-08-21

## D-073 `v0.1.1` 只发布 D-071/D-072，并复用既有可校验 Release 流水线

- **决策**：
  - 经项目负责人 2026-08-21 在基本验收后明确授权，把 D-071 当前页面问答上下文修复与 D-072 字号/搜索连续性优化发布为 GitHub Release `v0.1.1`。
  - `package.json` 与 manifest 同步升级为 `0.1.1`；安装资产继续限定为 `GitHelper-CN-v0.1.1-chrome.zip` 和对应 SHA-256 文件。Release 为公开、非 draft、非 prerelease，tag 指向通过全部发布门禁的版本提交。
  - Push 前重新复核源码、全部 Git 历史、`dist` 与 ZIP，确认无真实 Key、禁止路径或凭据文件；发布后核对远端 `main`、tag、资产名称/数量/大小和 GitHub digest。
  - README、用户指南和版本发布说明同步更新安装/同路径升级步骤。Chrome Web Store、CRX、其他仓库、后续版本与新渠道不在本次授权内。
- **理由**：两项维护改动已完成自动门禁并由用户基本验收；复用 v0.1.0 已验证的版本化 ZIP + SHA-256 流水线，可以在不扩展产品功能、权限或发布渠道的前提下让公开安装包包含已修复能力。
- **范围**：只发布现有 D-071/D-072 成果及其版本/文档/证据记录；不调用真实 Provider，不读取已保存 Key，不新增 Chrome 权限、Host、GitHub 写功能、长期搜索历史或 Chrome Web Store 工作。
- 状态：`v0.1.1` 版本提交、Push、注释 tag、latest Release 与两项资产 digest 均已核验 ｜ 2026-08-21

## D-074 公开仓库采用最小安全配置，并让测试哨兵避开静态密钥形状

- **决策**：
  - sanitizer 的 Google Key 测试值改为运行时分段拼接；测试仍把完整值送入 sanitizer 并断言原文被遮蔽，但源码不再保存可被静态扫描识别为公开 Key 的连续字符串。既有 Secret scanning 告警保持 `used_in_tests` 的已关闭状态，不为虚构哨兵改写 Git 历史。
  - 根 `SECURITY.md` 是唯一安全报告政策，列出当前维护版本，并把安全问题引导到 GitHub Private vulnerability reporting；公开 Issue、真实凭据、Cookie、个人数据和完整浏览器配置不得作为复现材料提交。
  - 公开仓库启用 Private vulnerability reporting、Dependabot alerts、Dependabot malware alerts、CodeQL Default setup（JavaScript/TypeScript、default query suite、remote threat model、standard runner）与 Push protection。Push protection 原本已启用；Malware alerts 无公开仓库 API，由项目负责人在 GitHub 设置页手动启用并确认。
  - 不启用会自动创建 PR 的 Dependabot security updates，不修改个人通知设置；本轮只 Push 源码/记录提交，不创建 tag 或 Release。
- **理由**：连续的虚构 Key 形状仍会产生公开泄漏告警，分段构造可同时保留真实运行时覆盖和静态扫描清洁度。仓库原有 Secret scanning 已能阻止常见凭据泄漏，但缺少私密报告入口、依赖告警与代码扫描；启用 GitHub 原生免费安全能力能补足公开维护边界，无需改变扩展权限或运行时架构。
- **范围**：Phase 14 后续仓库维护；不修改产品功能、Provider、Chrome 权限/Host、Key 存储、GitHub 读写能力或发布资产，不建立自动依赖更新流程。
- **证据**：typecheck、lint、316 项常规测试、build、安全扫描与隔离 Chrome 149 E2E 全部通过；CodeQL 首次 JavaScript/TypeScript 分析告警 0；生产工作区、`dist`、全部 Git 历史提交和禁止路径的意外凭据命中 0。
- 状态：已完成并获项目负责人确认 ｜ 2026-08-26

## D-075 分层审计维护采用状态绑定、后端确认与确定性发布门禁

- **决策**：
  - Provider 探针结果升级为带绑定信息的 v2 状态：凭据每次写入生成不含秘密的 revision，恢复结果时同时核对 credential revision、文本/视觉 Model ID，以及 custom Provider Base URL。任一绑定变化都会使旧探针结论失效，不能继续显示为可用。
  - `search` / `navigation` 的 `operationPolicy: confirm` 由 Background 实际执行：Panel 只能通过可信连接提交单次确认，未确认请求不调用 GitHub API、不打开页面。Panel Port 还必须同时匹配固定名称、当前扩展 ID 和 Panel 页面路径，拒绝同名 Content Port。
  - Provider Catalog 仅更新截至 2026-08-29 已由官方资料核对的模型建议值；不覆盖已保存 Model ID，不把目录建议当作能力事实，也不改变 endpoint、权限或凭据路径。
  - 依赖锁修复已知公告：`brace-expansion` 固定为 5.0.9，锁文件更新到已修复的 `undici` 7.29.0、`postcss` 8.5.26 与 `nanoid` 3.3.18。仓库统一 LF / Prettier，构建时从实际生产依赖生成 `THIRD_PARTY_NOTICES.txt`，并把根 MIT License 与第三方许可一同装入扩展。
  - 发布 ZIP 使用固定条目顺序和 1980-01-01 时间戳，连续构建必须得到相同 SHA-256。新增 Windows CI 只复用既有 audit、license、typecheck、lint、format、test、build、安全扫描和打包门禁；本地未授权轮次不因此自动 Push 或发布。
  - E2E 隔离 Chrome 的启动也纳入 `try/finally`，浏览器启动失败时仍清理临时 profile；审计发现的旧 `probe-artifacts/chrome-profile*` 仅作为可重建测试数据清除，Playwright 浏览器缓存保留。
- **理由**：分层检查确认了依赖公告、过期探针复用、仅前端展示确认、同名 Port 接入、许可证遗漏、ZIP 不可复现和失败启动残留 profile 等实际缺口。把修复放在既有状态、消息、构建与测试接缝，可直接消除问题而不扩展产品功能或安全权限。
- **范围**：Phase 14 后续本地维护；不新增 Provider、Chrome 权限/Host、GitHub Token/写操作、持久数据类别或发布渠道，不读取真实 Key。本轮不 Push、不创建 tag 或 Release；远端 `v0.1.1` 资产保持不变。
- **证据**：完整门禁与凭据审计记录于 STATUS；当前生产源码、`dist`、20 条目 ZIP 和 43 个历史提交的生产路径均无密钥形态命中。测试/脚本中的命中均为显式安全哨兵，未进入生产构建。
- 状态：实现已同步 `origin/main`；远端 Windows Quality gate 已启用，打包入口固定使用 PowerShell 7 以保持 UTF-8/LF 脚本解析一致 ｜ 2026-08-30

## D-076 `v0.1.2` 只发布 D-074/D-075 与 Windows CI 修复

- **决策**：
  - 经项目负责人 2026-08-30 明确授权，把 D-074 仓库安全加固、D-075 分层审计维护和 `b70b28e` 的 Windows CI PowerShell 7 入口修复发布为 GitHub Release `v0.1.2`。
  - `package.json` 与 manifest 同步升级为 `0.1.2`；安装资产继续限定为 `GitHelper-CN-v0.1.2-chrome.zip` 和对应 SHA-256 文件。Release 必须公开、非 draft、非 prerelease 并设为 latest，tag 指向通过全部门禁的版本提交。
  - Push 前重新执行 frozen install、依赖/许可证/代码/测试/build/E2E/确定性打包门禁，并复核当前源码、全部 Git 历史、`dist` 与 ZIP 无真实凭据；版本提交的远端 Quality workflow 成功后才创建 tag 和 Release。
  - README、用户指南与 Release Notes 明确说明：旧探针 Schema 会失效，但不会删除已保存 Key；Provider 显示未验证时需要用户按需重新运行单家测试。
- **理由**：公开安装版 `v0.1.1` 尚不包含已经合并并通过远端 Quality 的依赖修复、状态新鲜度和后端安全护栏。复用 D-075 的确定性 ZIP、许可证与 CI 流程，可以让安装包与当前受维护源码一致，而不引入新的产品能力或权限面。
- **范围**：只发布既有维护成果及其版本、文档和证据；不新增 Chrome 权限/Host、Provider、真实 Provider 请求、GitHub 写能力、CRX、Chrome Web Store 或其他发布渠道。
- 状态：版本提交 `4bec916`、远端 Quality run `33290563985`、注释 tag、latest Release 与两项资产 digest 均已核验 ｜ 2026-08-30

## D-077 同主版本修复 Vitest 公告，并定向刷新 Provider 模型目录

- **决策**：
  - 将开发依赖 `vitest` 从 `4.1.10` 更新到同一主版本的 `4.1.11`，修复 GHSA-82fw-gwwq-j7x9 / CVE-2026-84373 所述的开发服务器路径穿越与任意本地文件读取问题；不连带升级测试框架主版本或其他无关依赖。
  - Provider Catalog 的官方目录核对日期更新为 2026-09-13。只定向更新 OpenAI、Anthropic、Gemini、Qwen、SiliconFlow 与 Grok 的默认值/候选值；DeepSeek、OpenRouter、GLM、Kimi 的当前目录保持不变。
  - 已保存的 Model ID 继续优先于 Catalog 默认值，不做存储迁移或覆盖；新默认值只用于缺失配置。候选仍允许“自行填写 Model ID”，真实可用性仍以用户账号权限和单 Provider 能力测试为准。
  - 不新增 Provider、endpoint、Host 权限、Chrome 权限或实验能力；不读取真实 Key。DeepSeek 实验视觉路线和非通用高成本模型不进入默认候选，避免把目录维护扩大为产品能力变更。
- **理由**：Dependabot 的三条告警来自同一个已修复的 Vitest 直接开发依赖链，最小修复版本即可消除风险。模型名称会随服务商目录变化，定向刷新便捷预设可以减少新配置失败，但不能替用户改变现有选择或把目录存在误当作真实能力。
- **证据**：`pnpm audit --audit-level moderate` 返回零已知漏洞；Catalog/设置/UI 定向测试 19/19 通过，完整 Vitest 60 files / 326 tests 通过（另 1 file / 1 live test 默认跳过）。typecheck、lint、全仓 format、build（421 modules）、构建安全扫描、隔离 Chrome 149 E2E 与 20 条目确定性 ZIP 均通过；连续两次 ZIP SHA-256 均为 `121ca0c697294a67198e23c60ade3e81a190ad1f1d4b38dd8df2cb9e0a14291b`。E2E Provider 请求 0、页面异常 0。实现提交 `c7a7183` 的远端 Quality run `34709340617` 与 CodeQL run `34709340585` 成功；Dependabot 与 Code scanning 的 Open 告警均为 0。
- **范围**：Phase 14 后续维护；不升级产品版本，不创建 tag 或 Release，不改变公开 `v0.1.2` 资产。初始实现轮次不自动 Push；项目负责人随后明确授权，只同步既有 `origin/main`。
- 状态：实现已同步 `origin/main`，远端 Quality、CodeQL 与安全告警复核通过 ｜ 2026-09-13

## D-078 GitHub Actions 迁移到 Node 24 运行时的稳定主版本

- **决策**：
  - Quality workflow 将 `actions/checkout@v4`、`actions/setup-node@v4` 与 `pnpm/action-setup@v4` 分别更新为 `actions/checkout@v7`、`actions/setup-node@v7` 与 `pnpm/action-setup@v6`。
  - 三个版本均于 2026-09-13 从各自官方 GitHub Release 与 `action.yml` 核对，运行时均声明 `node24`。工作流既有 Windows runner、Node 24、pnpm 11、权限和全部质量步骤保持不变。
  - 回归测试固定三项主版本并拒绝旧 `@v4` 引用；远端 Quality 必须完整通过且不再产生这三项 Action 的 Node.js 20 弃用警告。
- **理由**：GitHub 已把目标 Node 20 的旧 Action 强制改由 Node 24 运行并发出弃用警告。迁移官方稳定主版本可消除警告，也避免未来停止兼容时使 CI 失效；只更换 Action 运行时，不改变项目运行时或发布逻辑。
- **官方依据**：`https://github.com/actions/checkout/releases/tag/v7.0.1`、`https://github.com/actions/setup-node/releases/tag/v7.0.0`、`https://github.com/pnpm/action-setup/releases/tag/v6.1.0`。
- **范围**：只修改 `.github/workflows/quality.yml` 与对应回归测试；不改变扩展代码、依赖锁、Chrome 权限/Host、Provider、网络请求或发布资产内容。
- 状态：版本提交 `6caf7f9` 的远端 Quality run `34732210407` 全步骤通过，job annotations 为空且旧 Node.js 20 弃用提示零命中 ｜ 2026-09-13

## D-079 `v0.1.3` 只发布 D-077 与 D-078 维护成果

- **决策**：
  - 经项目负责人 2026-09-13 在模型列表人工确认后明确授权，把 D-077 的 Vitest 4.1.11 修复与 Provider 模型候选刷新、D-078 的 GitHub Actions Node 24 运行时迁移发布为 GitHub Release `v0.1.3`。
  - `package.json` 与 manifest 同步升级为 `0.1.3`；安装资产继续限定为 `GitHelper-CN-v0.1.3-chrome.zip` 和对应 SHA-256 文件。Release 必须公开、非 draft、非 prerelease 并设为 latest，tag 指向通过全部门禁的版本提交。
  - Push 前重新执行 frozen install、依赖/许可证/代码/测试/build/E2E/确定性打包门禁，并复核当前源码、全部 Git 历史、`dist` 与 ZIP 无真实凭据；版本提交的远端 Quality 与 CodeQL 成功后才创建 tag 和 Release。
  - README、用户指南与 Release Notes 同步更新安装/同路径升级步骤。Chrome Web Store、CRX、其他仓库、后续版本与新渠道不在本次授权内。
- **理由**：D-077 已通过本地、远端与人工模型目录确认，D-078 是消除现有 CI 弃用警告的最小维护修复。复用已有确定性 ZIP、许可证、凭据审计和远端门禁，可让公开安装版与受维护源码一致而不扩大产品或权限范围。
- **范围**：只发布既有 D-077/D-078 成果及其版本、文档和证据；不调用真实 Provider，不读取已保存 Key，不新增 Chrome 权限、Host、GitHub 写功能、CRX 或 Chrome Web Store 工作。
- 状态：版本提交、远端 Quality/CodeQL、注释 tag、公开 latest Release 与两项资产 digest 均已核验 ｜ 2026-09-13

## D-080 模型目录采用新增/淘汰/低价保留策略并同步最小依赖修复

- **决策**：
  - Provider Catalog 的官方资料核对日期更新为 2026-10-07。目录维护不做简单替换：加入当前模型、从新配置候选中移出过时模型，同时保留明确的低价路线；已保存 Model ID 继续优先，不迁移、不覆盖，仍可手填账号可用的 Model ID。
  - OpenAI 新配置候选为 `gpt-6-astra`、默认 `gpt-6.1-sol` 与低价 `gpt-6-luna`；Anthropic 候选为 Sonnet/Opus/Fable 5 系列并保留低价 `claude-haiku-4-5`；Qwen 视觉候选加入 `qwen3.8-omni-flash`。Gemini、Kimi、Grok、OpenRouter 保持既有当前候选；GLM 因当前内置 endpoint 与已核对资料的 endpoint 不同、SiliconFlow 因模型可见性依账号变化，本轮不猜测更新。
  - DeepSeek 新配置默认改为低价 `deepseek-flash`，文本保留 `deepseek-v4-pro`；`deepseek-flash` 复用公共 OpenAI-compatible `image_url` 请求组装并进入视觉选择器。`deepseek-chat` / `deepseek-reasoner` 继续硬拒绝；已保存的 `deepseek-v4-flash` 不自动改写。目录声明只表示可选，文本/视觉可用性仍必须由对应 Key、Model 和绑定状态的真实探针确认。
  - 只刷新锁文件中的兼容开发依赖并把既有 `brace-expansion` override 从 5.0.9 提升到 5.0.12；最终锁定 `undici` 7.30.0、`source-map-js` 1.2.2、`brace-expansion` 5.0.12。未升级产品运行时直接依赖的主版本。
- **理由**：模型目录需要降低新配置失败率，但高价模型不能挤掉低成本可用路线，也不能擅自改变用户已经验证过的 Model ID。DeepSeek 官方已将 `deepseek-flash` 作为低价、原生视觉路线，旧 Flash 名称已退役；以既有消息格式接入并继续要求真实探针，可以在不增加权限和 endpoint 的前提下提供该能力。依赖告警均来自开发/构建链，兼容锁更新即可消除，无需扩大升级范围。
- **范围**：Phase 14 发布后的本地维护；不新增 Provider、endpoint、Chrome 权限/Host、GitHub 写能力或数据类别，不读取真实 Key，不调用真实 Provider。本轮只创建本地提交，不 Push、不创建 tag 或 Release。
- **证据**：`pnpm audit --audit-level moderate --json` 为 0；typecheck、lint、全仓 Prettier、Vitest 60 files / 327 tests 通过（另 1 file / 1 live test 默认跳过）；build 421 modules、构建安全扫描与隔离 Chrome 149 E2E 全过。E2E Provider 请求 0、页面异常 0。
- 状态：本地实现与自动门禁完成，待真实环境按需复测受影响的 Provider；未 Push、未发布 ｜ 2026-10-07

## D-081 `v0.1.4` 只发布 D-080 维护成果

- **决策**：
  - 经项目负责人 2026-10-07 在当前构建的 DeepSeek `deepseek-flash` 文本与视觉真实探针均通过后明确授权，把 D-080 的模型目录维护、DeepSeek Flash 视觉候选与开发依赖公告修复发布为 GitHub Release `v0.1.4`。
  - `package.json` 与 manifest 同步升级为 `0.1.4`；安装资产继续限定为 `GitHelper-CN-v0.1.4-chrome.zip` 和对应 SHA-256 文件。Release 必须公开、非 draft、非 prerelease 并设为 latest，注释 tag 指向通过全部门禁的版本提交。
  - Push 前重新执行 frozen install、依赖/许可证/代码/测试/build/E2E/确定性打包门禁，并复核当前源码、全部 Git 历史、`dist` 与 ZIP 无真实凭据；版本提交的远端 Quality 与 CodeQL 成功后才创建 tag 和 Release。
  - 已保存 Key、Model ID 与 custom URL 不读取、不迁移、不覆盖。只有这些绑定值实际变化时，对应旧探针状态才失效；本版不要求未变化的其他已验证 Provider 重新测试。
- **理由**：D-080 已通过完整自动门禁，并由项目负责人确认本轮新增的 DeepSeek Flash 文本/视觉路线在真实环境可用。复用既有确定性 ZIP、许可证、凭据审计和远端门禁，可以让公开安装版与受维护源码一致，同时保持低价路线和既有用户配置。
- **范围**：只发布既有 D-080 成果及其版本、文档和证据；不新增 Provider、endpoint、Chrome 权限/Host、GitHub 写功能、CRX 或 Chrome Web Store 工作，不由执行 Agent 读取真实 Key 或再次调用真实 Provider。
- 状态：版本提交、远端 Quality/CodeQL、注释 tag、公开 latest Release、两项资产 digest 与三类安全告警均已核验 ｜ 2026-10-07

## D-082 模型目录与依赖采用兼容维护，不进行主版本迁移

- **决策**：
  - Provider Catalog 的官方资料核对日期更新为 2026-11-07。Anthropic 改用已公开的 `claude-sonnet-5`、`claude-fable-5` 与低价 `claude-haiku-4-5-20251001`；SiliconFlow 加入 `zai-org/GLM-5.3-Flash` / `zai-org/GLM-5.3`；GLM 加入 `glm-5.3` 与低价多模态 `glm-5.3-flash`；Kimi 加入 `kimi-k3.1-pro` 并保留 `kimi-k3`；Grok 加入 `grok-4.7` 并保留低价 `grok-4.3`。OpenAI、DeepSeek、Gemini、Qwen 与 OpenRouter 当前候选保持不变。
  - 已保存 Model ID 继续优先，不迁移、不覆盖；被移出新候选的旧模型仍可手填。目录候选只表示便捷输入，账号权限、文本和视觉能力仍由对应 Key/Model 的真实探针确认。
  - Kimi 适配器统一省略运行时通用 `temperature`。Kimi K3 系列采样值由服务端固定或默认处理，避免仓库分析、问答、搜索转换和能力探针传入 `0` / `0.1` / `0.2` 后被拒绝。
  - 修复当前依赖公告：生产依赖只做兼容补丁更新；开发/构建依赖只做同主版本更新；`undici` 固定到 7.30.1，`minimatch` 固定到已修复的 11.0.1。项目工具链锁定 pnpm 11.25.0。React 19、TypeScript 7、Vitest 5、CRXJS 3、jsdom 31 等主版本迁移不在本轮范围。
  - Quality workflow 的 `pnpm/action-setup@v6` 不再重复写死旧 pnpm 版本，只读取 `package.json#packageManager`；避免工具链升级后两个版本来源冲突。
  - Vite 8.3 配置入口使用显式 `.ts` 扩展，并只在 `noEmit` 类型检查中允许 TS 扩展导入；Playwright 保留 1.61.1，以继续复用项目锁定的隔离 Chrome 149，不为无安全收益的更新下载新浏览器 revision。
- **理由**：当前依赖公告均可通过兼容版本消除；模型目录中的 Anthropic 名称已与官方活动型号不符，GLM/Kimi/Grok/SiliconFlow 已出现明确的新型号。维护便捷候选并保留低价路线可以降低新配置失败率，但主版本迁移和自动覆盖用户配置没有当前必要性。Kimi 的固定采样约束则是新候选可实际调用的直接兼容条件，必须与目录更新同步处理。
- **证据**：`pnpm audit --json` 为 0；frozen install、许可证清单生成、typecheck、lint、全仓 format、Vitest 60 files / 328 tests（另 1 file / 1 live test 默认跳过）、build（437 modules）、构建安全扫描与隔离 Chrome 149 E2E 全过；E2E Provider 请求 0、页面错误 0。定向红测先确认旧目录与 Kimi `temperature` 注入失败，修复后 47/47 通过。
- **范围**：Phase 14 发布后的本地维护；不新增 Provider、endpoint、Chrome 权限/Host 或数据类别，不读取真实 Key，不调用真实 Provider，不 Push、不创建 tag 或 Release。
- 状态：本地实现与自动门禁完成；后续版本发布须另行授权 ｜ 2026-11-07

## D-083 `v0.1.5` 只发布 D-082 维护成果

- **决策**：
  - 经项目负责人 2026-11-08 明确授权，把 D-082 的依赖安全维护、Anthropic/SiliconFlow/GLM/Kimi/Grok 候选刷新与 Kimi 固定采样参数兼容发布为 GitHub Release `v0.1.5`。
  - `package.json` 与 manifest 同步升级为 `0.1.5`；安装资产继续限定为 `GitHelper-CN-v0.1.5-chrome.zip` 和对应 SHA-256 文件。Release 必须公开、非 draft、非 prerelease 并设为 latest，注释 tag 指向通过全部门禁的版本提交。
  - Push 前重新执行 frozen install、依赖/许可证/代码/测试/build/E2E/确定性打包门禁，并复核当前源码、全部 Git 历史、`dist` 与 ZIP 无真实凭据；版本提交的远端 Quality 与 CodeQL 成功后才创建 tag 和 Release。
  - 已保存 Key、Model ID 与 custom URL 不读取、不迁移、不覆盖。仅升级扩展不强制重测未变化的 Provider；新候选的实际可用性仍以账号权限和单 Provider 探针为准。
- **理由**：D-082 已通过完整本地门禁，消除了当前依赖公告并使便捷模型候选与 Kimi 请求格式保持可用。复用既有确定性 ZIP、许可证、凭据审计和远端门禁，可以让公开安装版与受维护源码一致，而不扩大产品或权限边界。
- **范围**：只发布既有 D-082 成果及其版本、文档和证据；不新增 Provider、endpoint、Chrome 权限/Host、GitHub 写功能、CRX 或 Chrome Web Store 工作，不由执行 Agent 读取真实 Key 或调用真实 Provider。
- 状态：版本提交、CI 修复提交、远端 Quality/CodeQL、注释 tag、公开 latest Release、两项资产 digest 与三类安全告警均已核验 ｜ 2026-11-08

## D-084 维护依赖、模型候选与能力探针（2026-12-12）

- **依赖**：使用 pnpm 11.29.1 单一版本来源，更新开发工具与锁文件。修复 `cross-spawn`、`minimatch`、`css-what` 的公告；仅对 `css-select@5.2.2` 的子依赖覆盖 `css-what`，用 CRXJS 的实际 HTML 解析依赖做选择器验证。
- **模型目录**：保留低价路线和手填 ID。新增 OpenAI、Anthropic、Gemini、Qwen、GLM 和 Kimi 候选；移出与 3.8 重复的 Gemini 3.7 Flash，OpenRouter 的新配置采用 `~openai/gpt-sol-latest`，保留 `openrouter/free`。不改 SiliconFlow 目录或凭据，不自动迁移旧型号。
- **协议**：沿用 Chat Completions。GPT-6 省略采样值，跳过需要 Responses API 的工具探针；Claude 不发低温度与 `json_object`，提示返回 JSON 不算原生结构化能力。GPT-6、Kimi K3.1 Pro 系列探针降低推理强度，不提高输出预算。依据：[OpenAI](https://developers.openai.com/api/docs/guides/deployment-checklist)、[Anthropic](https://platform.claude.com/docs/en/api/openai-sdk)、[Kimi](https://platform.kimi.com/docs/intro)。
- **原因与处理**：旧探针对答错颜色和拒答都可能报告通过。现在分别核验 OK、红色样图和 echo 工具，长度截断单独说明。备用型号成功不回写设置、不授予所选型号视觉能力。保留 Schema v2 绑定；只有新校验通过的视觉记录带 `red-v1`，旧文本结果按原绑定恢复，视觉由用户按需重测。
- **边界**：`0.1.6` 仅是本地候选版本号，为避免覆盖 `v0.1.5` 的校验资产。未增加 Chrome 权限、Host、真实 Provider 调用或发布授权。后续 Push、tag、Release 另行确认。

## D-085 发布已验收的维护版 `v0.1.6`

- **授权**：2026-12-12 项目负责人确认验收通过，授权复核、普通 Push 至既有 `origin/main`、创建注释 tag 和公开 GitHub Release。只包含 D-084 与本次发布说明及验收记录。
- **门禁**：沿用 D-083。先通过本地测试、确定性打包与凭据审计，待版本提交的 Quality 和 CodeQL 成功后才发布。只上传 ZIP 和 SHA-256 校验文件，核对远端摘要与安全告警。
- **边界**：不触碰已存凭据；不扩权，不涉及 Chrome Web Store 或下一版发布。
- 状态：版本提交、Quality、CodeQL、注释 tag、公开 latest Release、两项资产摘要与匿名下载、安全告警复核均已通过 ｜ 2026-12-12
