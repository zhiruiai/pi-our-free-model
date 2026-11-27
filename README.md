# pi-our-free-model

把 [dsh-our-free-model](https://github.com/Ebony-Vinyl/dsh-our-free-model) 的完整模型服务移植为 [pi](https://github.com/earendil-works/pi) 扩展。

本项目保留上游 **2.9.1** 的全部源码、渠道、预构建管理界面和模型工作台引擎，在此基础上实现 pi 原生模型提供商、命令及生命周期。上游代码不作裁剪或修改；固定来源为 `b1142bd4cb46dadfb6f5729f5e21025eca19f094`，逐文件哈希可校验。

## 安装

需要 Node.js **22.19+（22 LTS）或 24+**，以及 **pi 1.6.1+**（现行 `@earendil-works/pi-coding-agent` 包，1.x）。

```sh
npm install -g @earendil-works/pi-coding-agent
pi install git:github.com/zhiruiai/pi-our-free-model
```

发布渠道为 GitHub。请使用以上 Git 安装命令；本项目不发布 npm 包。npm 的默认打包规则会省略上游少量开发文件，完整快照校验以 Git 检出为准。

重新启动 pi，或在已有会话执行 `/reload`。用 `/model` 选择 `Our Free Model` 提供商的模型；`/ofm` 打开完整本机管理界面。

本地开发也可以直接加载：

```sh
npm ci
pi -e ./extension.ts
```

匿名免费渠道不需要填写 API Key。EAC、账号渠道和自带 Key 的提供商沿用原版授权与使用规则；没有有效账号的渠道不能凭安装获得访问权限。可用模型和免费额度由各上游决定。

## 功能与命令

| 功能 | pi 中的入口 |
| --- | --- |
| 原生聊天、思考、图片输入、工具调用、流式响应与取消 | `/model` → `Our Free Model` |
| 完整管理控制台 | `/ofm` |
| 终端功能菜单 | `/ofm menu` |
| 查看服务、模型数量和数据目录 | `/ofm status` |
| 模型列表 / 刷新 / 选择 | `/ofm models`、`/ofm refresh`、`/ofm select [模型ID]` |
| 启动 / 停止本会话的本机服务 | `/ofm start`、`/ofm stop` |
| 公告、已读状态、系统通知 | `/ofm news [refresh\|read <id>\|all\|notify on\|notify off]` |
| 首次使用引导 / 免责声明 / 项目推荐 | `/ofm tour`、`/ofm disclaimer`、`/ofm picks` |
| 检查更新 / 更新 / 历史 | `/ofm updates check`、`/ofm updates apply`、`/ofm updates history` |
| 重载 / 文件变化监听 | `/ofm reload`、`/ofm watch on`、`/ofm watch off` |
| 无界面客户端获取管理登录链接 | 显式执行 `/ofm dashboard` |
| 完整帮助 | `/ofm help` |

管理界面保留原版以下功能：

- 匿名免费渠道、Kilo、EAC 授权与资源池。
- LobsterAI、Qoder、Qoder 中国版、TRAE、Cline、Loomy、Raccoon、MiniMax Code、ZCode、Gemini 账号渠道；登录、账号池、轮换、续期、签到、积分、账本和备份。
- 模型能力、地区限制、显示开关、手动探测、单模型测试、思考档位与输出预算。
- 聚合提供商、自带 Key 的订阅、命名降级链、路由、省 Token 与本地应答优化。
- 用量统计、性能数据、请求日志、模型工作台、客户端接入、资源库与 OFM 插件中心。
- OpenAI Chat Completions / Responses、Anthropic Messages、Gemini 接口，以及独立密钥的可选 LAN 推理中继。
- 原版断流、思考空停、输出截断恢复；pi 侧补充受次数约束的 `REASONING_LOOP` 自动续跑。

功能对应、宿主差异与验证边界见 [移植说明](docs/porting.md)。这里的 1:1 指业务功能保留；pi 的模型菜单和终端命令使用 pi 原生交互，网页使用上游完整 standalone 管理界面。

## 数据和服务生命周期

默认数据目录为 `~/.pi/agent/our-free-model`。可用 `PI_OFM_HOME` 覆盖，也兼容 `OFM_HOME`：

```sh
PI_OFM_HOME="$HOME/.pi-ofm-work" pi
```

扩展加载、`pi --list-models` 只读取本地模型清单，不启动服务。会话启动或第一次使用时才监听 `127.0.0.1`，沿用原服务保存的端口（首次 18900，冲突自动选择可用端口）。`PI_OFM_PORT=18901` 可指定端口，`PI_OFM_PORT=0` 使用随机端口。退出或重载扩展会停止服务并释放账号 Worker、监听器、后台任务和文件锁。默认不启用 LAN。不同 pi 进程需要不同数据目录，同一目录沿用上游单实例锁。

API Key、账号及统计只保存在数据目录，不提交到仓库。pi 注册时的标记值不是实际 API Key；每次请求读取本机当前密钥，因此控制台轮换密钥后无需重启 pi。`/ofm status` 不显示密钥。管理登录链接含临时凭证，请勿分享；链接单次有效、10 分钟过期，已登录浏览器使用自己的管理会话。过期后可通过原版登录页的本机终端取令牌功能重新登录。

模型清单启动后异步刷新，管理界面的启停、隐藏和账号变动同步到 pi。启动时仅刷新清单，不自动发送可用性探测请求；主动探测和单模型测试会产生推理请求。

## 更新与校验

```sh
pi update git:github.com/zhiruiai/pi-our-free-model
```

更新后在 pi 中执行 `/reload`。本移植包的更新由 pi 管理，不把 DSH 更新制品写入 pi 扩展。OFM 插件中心内部扩展仍沿用上游自己的更新机制。上游版本固定在 `UPSTREAM.json`，不会在启动时自动替换。

```sh
npm ci
npm run check
npm test
npm run verify:upstream
npm run test:upstream
```

`test:upstream` 在完整快照上运行 24 组原版回归套件，使用本地测试替身；不会通过真实账号发送推理请求。原版所有测试与构建源码都保存在 `vendor/our-free-model/`。

若要复现快照，先检出 `UPSTREAM.json` 记载的干净上游提交，再执行：

```sh
node scripts/vendor-upstream.mjs --source /absolute/path/to/dsh-our-free-model
npm run verify:upstream
```

## 许可和归属

pi 适配层采用 [MIT](LICENSE)。上游版权、全部许可证和第三方声明保留在 vendor 中，详见 [第三方声明](THIRD_PARTY_NOTICES.md)。上游明确记录 Qoder auth WASM 的再分发依据尚未解决，本项目保留该记录。模型调用仍受对应服务的条款约束；请求内容会发送给所选第三方上游。
