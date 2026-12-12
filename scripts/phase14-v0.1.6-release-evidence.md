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
- 待版本提交的 Quality、CodeQL、告警复核及 Release 资产核验。
