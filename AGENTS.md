# AGENTS.md — InkCard Workbench 开发规范

本仓库为 InkCard 电子墨水屏的 Web 蓝牙工作台（React 19 + Chakra UI v3 + Vite + PWA）。所有协作开发者与 AI Agent 均需遵循以下规范。

---

## 1. 版本号与部署规范

- **严禁每次小改动或单个功能提交就递增 `package.json` 的 `version`**。
- **功能提交与发版提交严格分离**：日常改动先做普通业务 commit（不混改 `package.json` 的 `version`）；需要发版时再单独使用 `pnpm version patch`（或 `minor` / `major`）自动更新版本号、生成独立发版 commit 并打 `v*` Tag，最后推送分支与 Tag。
- 版本号仅在**阶段性发版、准备打 `v*` Tag 触发 GitHub Pages 部署**，或**用户明确要求升级版本**时统一调整。
- GitHub Pages 部署由推送 `v*` Tag 或手动 `workflow_dispatch` 触发（参见 [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)）。

---

## 2. UI 与交互规范

- **优先使用 Chakra UI v3 原生组件**（`Dialog`、`DatePicker`、`Select`、`Popover` 等），不要重复手写原生组件已提供的交互能力（例如 `DatePicker.Root` 直接使用 `openOnClick`）。
- **弹窗优先于原地编辑**：配置项/备注名称等编辑交互优先采用统一 `Dialog` 弹窗，保持页面整洁。
- **端差异适配**：日期选择在移动端（触屏 / 窄屏）使用原生 `<Input type="date" />` 保留系统原生体验，PC 端使用 Chakra `DatePicker`。
- **开发模式隔离**：仅供调试的功能（虚拟设备测试、预览低电提示页等）必须受 `import.meta.env.DEV` 控制，生产构建不对外展示。
- **全局样式**：全局滚动条统一保持 `thin`（已在 `src/theme.ts` 配置）；日志类区域默认不换行（`whiteSpace="pre"`）并支持横向滚动。

---

## 3. 代码质量与验证

- 遵循 React 19 / React Compiler 最佳实践与 `oxlint` 规则：
  - 避免在 `useEffect` 内同步调用 `setState`（优先派生状态、事件处理或用 `key` 重置子表单）；
  - 使用 `<Fragment>` 而非 `<>...</>` 简写。
- 提交或交付改动前必须验证通过：

  ```bash
  pnpm lint && pnpm typecheck && pnpm test && pnpm build
  ```
