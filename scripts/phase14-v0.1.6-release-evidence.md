# Phase 14 — GitHub Release `v0.1.6` 验收证据

日期：2026-12-12

## 发布范围与本地门禁

- D-085：只封装负责人已确认验收的 D-084（`f655510`），未新增权限、Host 或 Provider。未读取浏览器凭据，未调用真实 Provider，Chrome Web Store 继续暂停。
- 本机 Node 24.24.0、pnpm 11.29.1；CI 模式冻结安装成功。完整审计 387 项、生产审计 110 项均无已知漏洞。110 个生产依赖、31 组许可证，重新生成无差异。
- typecheck、lint、格式检查、Git 差异检查、Vitest 60 个文件 350 项通过。默认跳过的匿名 GitHub live 另行运行 1/1 通过。
- build 437 modules；构建扫描通过。隔离 Chrome 149 E2E 覆盖原生打开与切换标签、面板文档交互、README 延迟加载、分析、搜索、SPA、会话恢复与敏感信息遮蔽。Provider 请求 0，页面错误 0。
- 扫描工作区、Git 历史、新增行、构建目录和 ZIP。扩大到命名凭据、URL 用户信息和 JWT 形态的扫描只在 15 个测试或 E2E 文件中匹配合成数据；无意外命中或禁止跟踪路径。
- 与 `v0.1.5` 对比，Chrome 权限、可选权限、Host 和最低 Chrome 版本不变。已保存型号与 Key 不覆盖，旧视觉记录按需重测。

## 确定性资产

两次构建的 ZIP 与候选版哈希相同。20 项均与 dist 一致，时间固定为 1980-01-01 00:00:00，包含四档图标、许可证和第三方声明。

- `GitHelper-CN-v0.1.6-chrome.zip`：208,926 bytes；SHA-256 `9d06c10b376e153bc99f6ee223d1e76581105e5bf85eff3459a261259a4bb1ce`。
- `GitHelper-CN-v0.1.6-SHA256SUMS.txt`：97 bytes；SHA-256 `13d63a20ecacbd8b7b3a355ec3969a4e0dd7fe6cab495a942d53dc17210a6016`。

## 远端验收

- Push 前：`origin/main` 为 `d99e88b`；Dependabot #45、#46、#47 尚未关闭，均涉及本次修复的 minimatch 或 cross-spawn。Code scanning 和 Secret scanning 各 0 条开放告警。
- 已普通 fast-forward Push 到 `origin/main`。版本提交 `b57bf4b1f40164fcb00e67c4229ff556f9226da7`；[Quality](https://github.com/CC667-space/GitHelper-CN/actions/runs/48978812975) 的 verify 和 [CodeQL](https://github.com/CC667-space/GitHelper-CN/actions/runs/48978812777) 的 actions、javascript-typescript 均为 success，三个检查任务均无 annotations。两项 CodeQL 分析结果数均为 0。
- Dependabot #45、#46、#47 在推送后均由 GitHub 自动标记为 fixed；发布前后复核 Dependabot、Code scanning、Secret scanning 均为 0 条开放告警。
- 注释 tag `v0.1.6` 对象 `f34505e75802611db32f85f31af95619d1327ca4` 解引用到上述版本提交。GitHub Release [v0.1.6](https://github.com/CC667-space/GitHelper-CN/releases/tag/v0.1.6)（ID `479491507`）于 2026-12-12 21:20:33（UTC+8）正式发布，为 latest，非草稿、非预发布。
- 草稿与发布后两次核验：仅有上述两项上传资产，大小及远端 digest 与本地一致。另从公开下载链接匿名回读，两项均为 HTTP 200，重新计算 SHA-256 均匹配。
