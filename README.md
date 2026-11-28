# InkCard Workbench

面向多尺寸黑白红三色墨水屏电子价签（ESL）的离线 Web 蓝牙工作台。无需安装 App，在浏览器中即可完成卡片排版、实时像素预览、蓝牙高速刷图，以及固件无线 OTA、SWS 串口烧录与 BLE-UART 调试。

- **在线使用**：[https://inkcard-studio.github.io/inkcard-workbench/](https://inkcard-studio.github.io/inkcard-workbench/)
- **纯本地离线**：支持 PWA 安装与全量点阵字库离线缓存，所有数据仅保存在本机浏览器中。

---

## 支持的价签规格

连接蓝牙后自动读取硬件固件信息并识别屏幕分辨率，界面仅展示适配当前屏幕的卡片与布局：

| 规格      | 可视分辨率  | 色彩         | 典型主控 | 通信协议               |
| :-------- | :---------- | :----------- | :------- | :--------------------- |
| **2.13"** | `122 × 250` | 黑 / 白 / 红 | TLSR8250 | InkCard BLE (`0xFE01`) |
| **2.9"**  | `128 × 296` | 黑 / 白 / 红 | TLSR8359 | InkCard BLE (`0xFE01`) |

---

## 核心特性

- **插件化卡片架构（14 套实用与创意卡片）**
  - **生活实用**：挪车电话、Wi-Fi 分享、门口提示牌、收纳标签、个人名片、防丢 / 宠物牌
  - **桌面效率**：三色撕历、倒数日、工位桌牌、习惯打卡
  - **创意与工具**：竖排诗词、万能二维码（支持相册截图识别并矢量重绘）、图片刷图（Floyd-Steinberg 三色抖动）、三色自由涂鸦
  - 支持按屏幕尺寸定制独立布局与专属字段，同一块屏幕可切换多种预设版式并保存「我的方案」。
- **1-bit 锐利点阵渲染引擎**
  - 内置离线 `10px / 12px / 16px` 中文点阵字库（`.bfnt.z`）与 **Barlow Condensed Bold** 价签大号数字字体，全链路精确二值化无灰边。
  - 编辑器采用 `1:1` 离屏逻辑渲染 + `4×` 像素块预览画布，兼顾满宽大图预览与真实点阵锐度。
- **内置硬件工具箱**
  - **Telink BLE OTA 升级**：无线推送 `.bin` 固件（支持逐块硬件 ACK 稳定模式与快速模式）。
  - **SWS 串口单线烧录器**：桌面端 Chrome / Edge 通过 Web Serial + USB-TTL 一键烧录 / 擦除 Flash。
  - **BLE-UART 双通道上位机**：蓝牙透传与硬件串口 AT 可视化配置同屏联调。

---

## 本地开发

环境要求：Node.js `>= 22`、`pnpm >= 10`。

```bash
pnpm install
pnpm dev
```

常用命令：

```bash
pnpm format     # Prettier 格式化
pnpm lint       # oxlint 静态检查（179 条规则）
pnpm typecheck  # TypeScript 类型检查
pnpm test       # Vitest 单元测试
pnpm build      # 生产构建 + PWA Service Worker
```

> 本地 `pnpm dev` 模式下首页会自动提供 **「虚拟 2.13" / 虚拟 2.9"」** 测试设备入口（仅本地预览，不支持真实蓝牙推送），方便无硬件时调试多尺寸卡片排版；正式 `pnpm build` 默认隐藏该入口（可通过 `VITE_ENABLE_VIRTUAL_DEVICE=true` 显式开启）。

---

## 卡片插件开发

卡片插件位于 `src/features/cards/`：

- `src/features/cards/registry.ts`：插件注册表、屏幕能力匹配与布局解析引擎
- `src/features/cards/plugins/`：各分类卡片插件（参考 `parking.ts` 为不同屏幕声明独立 `layouts` 与 `extraFields`）

通过 `defineCardPlugin` 即可声明一张新卡片及其适配的屏幕规格与预设版式，注册后首页自动过滤展示、编辑器自动提供版式切换。

---

## 浏览器兼容性

- **桌面端 / Android**：推荐使用 **Chrome** 或 **Edge**（完整支持 Web Bluetooth 与 Web Serial）。
- **iOS**：请在 **Safari** 中安装并启用蓝牙插件（如 `beacio`），或使用支持 Web Bluetooth 的第三方浏览器（如 `SHX Browser`）。注意 iOS 主屏幕 PWA 模式下 Safari 扩展无法生效，需直接在 Safari 中打开使用。
