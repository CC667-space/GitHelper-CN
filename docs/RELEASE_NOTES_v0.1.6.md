# GitHelper-CN v0.1.6

这次更新修复了视觉测试误判：即使模型回复“看不到图片”，旧版也可能显示“已验证”。新版会核对样图颜色，备用模型通过也不会改变你选择的型号。

## 从 v0.1.5 升级

- **只用文本问答**：如果 Key、模型和自定 URL 没变，不需要重填 Key 或重新测试文本。
- **需要识别截图**：打开扩展设置，在「视觉 Model」卡片确认服务和型号，点击一次「测试 Key 与模型」。旧版没有核对样图颜色，因此需要重新验证。测试可能产生少量费用，不会在升级时自动运行。

## 其他更新

- 更新 OpenRouter、OpenAI、Claude、Gemini、Qwen、GLM 和 Kimi 的模型候选，保留低价选项和手填 Model ID。已保存的型号不会被替换；实际可用性取决于账号权限与测试结果。
- 调整 GPT-6、Claude 和 Kimi 的请求参数。探针能区分截断、拒答和正常回答；提示输出被截断时，不代表 Key 无效。
- 修复开发依赖的已知安全问题。未增加 Chrome 权限或网站访问范围。

## 安装与更新

1. 下载下方的 `GitHelper-CN-v0.1.6-chrome.zip`，不要下载 GitHub 自动生成的 Source code。可用同页的 `GitHelper-CN-v0.1.6-SHA256SUMS.txt` 校验 ZIP。
2. 首次安装：解压到固定目录，在 `chrome://extensions/` 开启开发者模式，点击「加载已解压的扩展程序」，选择直接包含 `manifest.json` 的目录。
3. 更新旧版：关闭侧栏，把原扩展目录改名备份，再将新版解压到原路径，点击扩展卡片的「重新加载」。不要先移除扩展，以免丢失本地设置和会话。

详见 [快速上手](https://github.com/CC667-space/GitHelper-CN/blob/v0.1.6/README.md) 和 [用户指南](https://github.com/CC667-space/GitHelper-CN/blob/v0.1.6/docs/USER_GUIDE.md)。仅支持公开 GitHub 页面；本版不通过 Chrome Web Store 分发。
