# AGENTS.md — InkCard Workbench 开发规范

本仓库为 InkCard 电子墨水屏的 Web 蓝牙工作台（React 19 + Chakra UI v3 + Vite 8 + TypeScript + PWA）。所有协作开发者与 AI Agent 均需遵循以下规范。

---

## 1. 协作、版本号与部署规范

- **包管理器**：统一使用 `pnpm`（请勿混用 `npm` / `yarn`）。
- **严禁每次小改动或单个功能提交就递增 `package.json` 的 `version`**。
- **功能提交与发版提交严格分离**：日常改动先做普通业务 commit（不混改 `package.json` 的 `version`）；需要发版时再单独使用 `pnpm version patch`（或 `minor` / `major`）自动更新版本号、生成独立发版 commit 并打 `v*` Tag，最后推送分支与 Tag。
- 版本号仅在**阶段性发版、准备打 `v*` Tag 触发 GitHub Pages 部署**，或**用户明确要求升级版本**时统一调整；**未经用户明确指令禁止主动执行 `pnpm version`**。
- GitHub Pages 部署由推送 `v*` Tag 或手动 `workflow_dispatch` 触发（参见 [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)）。

---

## 2. 架构、UI 与 Chakra UI v3 规范

- **路径别名**：使用 `~/*` 指向 `./src/*`（见 `tsconfig.json`）。
- **路由与组件归属**：某个路由专用的组件，直接放到该路由文件夹下面，不要放到公共文件夹，除非已经明确公用才放 `src/components/`。
- **优先使用 Chakra UI v3 原生组件**（`Dialog`、`DatePicker`、`Select`、`Popover` 等），优先复用 `src/components/ui/` 中的封装（如 `Provider`、`ColorModeProvider`、`toaster`、`tooltip`、`confirm-dialog`），不要重复手写原生组件已提供的交互能力（例如 `DatePicker.Root` 直接使用 `openOnClick`）。
- **Dialog 与确认弹窗**：
  - 弹窗优先使用 Chakra UI v3 的 `createOverlay` 管理（如 `openConfirmDialog`），不在父页面维护零散的开关状态。
  - 所有破坏性操作（清空应用槽、擦除 Flash、删除存档/方案/备注、清空画布/恢复默认等）必须调用 `openConfirmDialog` 进行二次确认；高危不可逆操作（如整片擦除 Flash）启用 `requireConfirmCheck` 强力勾选确认。
  - **`openConfirmDialog` 写在对应的 `handle*` 函数内部**，不要把大段 `openConfirmDialog({...})` 内联堆在 JSX 的 `onClick` 里，保持 JSX 简洁。
  - 配置项/备注名称等编辑交互优先采用统一 `Dialog` 弹窗，保持页面整洁；Dialog 内表单提交按钮可用 `form={formId}` 关联 `<form id={formId}>`，保持 `Header / Body / Footer` 结构完整，不使用已弃用的 `FormEvent`。
- **Chakra UI v3 避坑约定**：
  - **避免 `asChild` 触发器直接嵌套**：禁止用 `<Tooltip>`（内部为 `Trigger asChild`）直接包裹 `<Popover.Trigger asChild>` 等带 `asChild` 的触发器，中间必须插入 `<Box as="span" display="inline-flex">` 隔离。`Popover.Arrow` 内需放 `<Popover.ArrowTip />`，`Popover.Positioner` 显式设置 `zIndex="popover"`。
  - **`ButtonGroup attached` 内嵌 `Tooltip`**：不要在外层套 `<Tooltip>`（会阻断 `data-first`/`data-last` 导致内侧圆角失效），应给按钮加 `pos="relative"`，在按钮内部放 `<Tooltip content={...}><Box as="span" pos="absolute" inset="0" /></Tooltip>`。
  - `Select.Root` / `Popover.Root` / `Menu.Root` 等弹层优先配置 `lazyMount unmountOnExit`，避免列表或面板切换时挂载大量不可见节点。
- **端差异适配**：日期选择在移动端（触屏 / 窄屏）使用原生 `<Input type="date" />` 保留系统原生体验，PC 端使用 Chakra `DatePicker`。
- **开发模式隔离**：仅供调试的功能（虚拟设备测试、预览低电提示页等）必须受 `import.meta.env.DEV` 控制，生产构建不对外展示。
- **全局样式**：全局滚动条统一保持 `thin`（已在 `src/theme.ts` 配置）；日志类区域默认不换行（`whiteSpace="pre"`）并支持横向滚动。

---

## 3. React、编码与测试规范

- **React 组件参数**：统一写成 `props: FooProps`，再在函数体内 `const { ... } = props;` 解构，不在参数位直接解构。
- **事件回调命名**：组件内部的事件/回调处理函数统一使用 `handleXxx` 命名（不使用 `onXxx`），确认弹窗与异步状态控制收敛在 `handleXxx` 内部。
- **React 19 / React Compiler 与 `oxlint` 约定**：
  - 严禁在 render 阶段直接读写 `ref.current`（统一放到 `useEffect` 或事件回调中）；
  - 避免在 `useEffect` 内同步调用 `setState`（优先派生状态、事件处理或重置逻辑）；
  - `useEffect` 依赖中不保留未使用的变量；
  - 使用 `<Fragment>` 而非 `<>...</>` 简写。
- **错误处理**：禁止静默吞噬任何错误（如 `.catch(() => {})`、`catch {}`）；即便是非阻断兜底逻辑，也必须通过 `console.error(...)` 或 `console.warn(...)` 输出错误详情。
- **注释原则**：只编写必要的注释，不要用注释重复代码的行为，优先使用变量名称、函数名称表示代码的作用。
- **测试原则**：
  - **主动补充单元测试**：修改或新增底层基础设施与核心纯逻辑（如 `src/infra/ble`、`src/infra/inkapp`、`src/infra/tools`、`src/infra/canvas`、协议序列化/解析、复杂状态机或容易静默回归的边界条件）时，主动编写聚焦关键行为与边界条件的 Vitest 单元测试。
  - **避免无意义测试**：简单 UI 展示组件、薄封装透传、样式与文案微调等不需要写测试。
- **提交或交付改动前必须验证通过**：

  ```bash
  pnpm lint && pnpm typecheck && pnpm test && pnpm build
  ```
