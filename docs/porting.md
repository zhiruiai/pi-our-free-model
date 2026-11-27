# 功能移植与验证

## 固定基线

- 源仓库：<https://github.com/Ebony-Vinyl/dsh-our-free-model>
- 版本：2.9.1
- 提交：`b1142bd4cb46dadfb6f5729f5e21025eca19f094`
- 本次保留所有 903 个 tracked 文件，180,255,429 字节，包括源码、全部原测试、文档、UI、WASM、引擎及许可证。
- pi：1.6.1（`@earendil-works/pi-coding-agent` / `@earendil-works/pi-ai`）。现行官方扩展规范：[extensions](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/extensions.md)、[packages](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/packages.md)、[custom providers](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/custom-provider.md)。

## 实现边界

直接调用上游 `packages/standalone/service.mjs` 的 `startStandalone()`。该入口组合原模型核心、账号渠道 Worker、EAC、聚合订阅、Magpie 模型工作台、插件市场、管理 API、预构建网页和本机网关，不需要安装 DSH 或模拟 Cordis。

pi 的模型提供商委托官方 OpenAI Completions 适配器连接这个本机网关。原网关继续负责上游请求、工具形状、渠道协议、路由、重试、断流恢复与用量落盘。pi 适配器负责 pi 消息、工具、图片和思考档位的转换、流事件、仪表钩子、取消与错误传播。

| 原版能力 | 移植方式 | 宿主适配 |
| --- | --- | --- |
| 匿名 / Kilo / EAC / 所有账号渠道 | 完整原服务和渠道实现 | 授权在本机控制台中完成 |
| 模型清单、能力、地区与显示筛选 | 原服务公开模型投影 | 注册为 pi `our-free-model` 提供商 |
| 思考档位与预算阶梯 | 保留模型声明菜单与 light/balanced/deep 预算 | 映射 pi 支持的思考等级 |
| 图片与工具、多轮消息、流式响应 | pi 官方 wire 适配器 + 原网关 | pi 工具执行归 pi 宿主管理 |
| 账号池、轮换、积分、签到、备份 | 原网页、管理 API 与账号 Worker | 数据目录独立于 DSH |
| 聚合订阅、路由、Token 优化、恢复 | 原核心不修改 | 无 |
| 模型工作台、资源库、客户端启动器、插件中心 | 原 standalone 管理界面及完整引擎 | 外部 CLI 和账号依赖仍需用户配置 |
| 用量和性能统计、本地网关、LAN | 原服务不修改 | 随 pi 会话启动与释放，保留已保存端口，可用环境变量指定 |
| 公告与项目推荐 | 复用原 AnnouncementFeed / picks 模块 | pi 命令展示纯文本、保留已读与系统通知 |
| 首次使用向导、免责声明 | 原免责声明 + pi 功能引导 | 在 pi 中展示并记录本机确认版本 |
| 更新检查、进度、历史 | 本 pi 仓库版本检查 + pi 包管理器 | 更新目标是 pi 包；不安装 DSH 发行制品 |
| 热重载与文件监听 | pi `ctx.reload()` | 使用 pi 安全生命周期；忙碌时保留重载提示 |
| 宿主推理循环续跑 | 移植原 reasoning-loop 恢复策略 | 使用 pi 消息/Agent 事件，不在普通错误或取消后续跑 |

DSH 专有的 Cordis 注册和 DSH 桌面壳不属于 pi 扩展运行环境。原桌面壳源码仍完整保留，但本项目不声称提供新的桌面安装包。网页使用上游 standalone 界面；公告与包升级等宿主功能通过 pi 命令补齐，因此页面布局与 DSH 原宿主界面不同。

模型工作台引擎遵循上游自带的平台清单；本次快照仅列出 Windows x64 引擎，macOS/Linux 上界面仍可访问，但不能据此声称引擎可在当地运行。文件监听在变更后提示，等下一次空闲的 `/ofm` 命令使用该命令的安全上下文重载。

更新包内上游版本须先审阅上游变动，再重建快照并重新验证。不能把版本号相同视为上游行为永久不变；上游服务模型、免费额度和访问限制随服务端变化。

## 验证

`npm run verify:upstream` 检查逐文件 SHA-256、文件集合、大小和来源提交记录；生成快照时另外核对原 Git blob，vendor 原始字节由 `.gitattributes` 保护。完整源码通过 GitHub 分发；npm 默认会省略 `.gitignore` 和 `*.orig`，因此不作为本项目发布渠道。

`npm test` 验证 pi 包声明、模型转换、离线加载、生命周期、流式文字与工具、usage、仪表钩子、密钥轮换、错误与取消，以及公告、更新、首次引导和续跑策略。

其中真实 pi CLI 集成测试会加载本扩展，经过未修改的 OFM 服务连接本机模拟上游，验证响应、用量以及进程退出时释放服务锁。`--list-models` 也已通过真实 CLI 验证，没有创建服务目录。

`npm run test:upstream` 执行 24 组原版套件，涵盖 standalone、管理、账号渠道、LAN、模型筛选与操作、网关协议和鉴权、断开取消、思考预算、恢复、订阅、扩展、公告、信任围栏及省 Token。测试使用本机 fixtures，不代替真实渠道的端到端授权验收。

真实账号登录、EAC GitHub 授权及所有模型的在线调用需要对应用户的账号和可用网络。本次没有借用用户凭据逐渠道登录，也不把离线通过表述为所有第三方渠道在线可用。
