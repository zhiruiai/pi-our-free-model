# pi-our-free-model

把 [dsh-our-free-model](https://github.com/Ebony-Vinyl/dsh-our-free-model) 的完整模型服务移植为 [pi](https://github.com/earendil-works/pi) 扩展。

本项目保留上游 **2.9.1** 的全部源码、渠道、预构建管理界面和模型工作台引擎，在此基础上实现 pi 原生模型提供商、命令及生命周期。上游代码不作裁剪或修改；固定来源为 `b1142bd4cb46dadfb6f5729f5e21025eca19f094`，逐文件哈希可校验。

[安装](#安装) · [已接入模型实测](#已接入免费模型的公网实测2026-11-28) · [全球免费模型与额度目录](#全球免费模型与额度目录) · [功能与命令](#功能与命令)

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

## 已接入免费模型的公网实测（2026-11-28）

当前匿名清单为 **23 条渠道 ID：OpenCode 11 条、Kilo 12 条**。有 3 组跨渠道同族；Kilo 中 `kilo-auto/free`、`openrouter/free` 是自动路由，不能把条目数等同于不同底层权重数量。插件另外生成的 `combo:recommended-free` 降级组合不计入模型数量。

以真实 pi 提供商、原版本机网关和公网服务发送短文本请求，只有正常结束且正文非空才算成功。结果为 **11 条成功、1 条超时、1 条收到上游额度限制、10 条因整渠道冷却未能实发**。这是单次、单一网络出口的连通性测试，未验证全部模型的工具、视觉和长上下文能力。Kilo Lightning 另已通过真实 `read` 工具测试。

| 渠道 | 模型 ID | 结果 | 首字 / 说明 |
| --- | --- | --- | --- |
| OpenCode | `big-pickle` | 上游 429，额度限制 | — |
| OpenCode | `mimo-v2.6-flash-free` | 整渠道冷却，未实发至该模型 | — |
| OpenCode | `deepseek-v4.1-flash-free` | 整渠道冷却，未实发至该模型 | — |
| OpenCode | `iceman-free` | 整渠道冷却，未实发至该模型 | — |
| OpenCode | `beam-free` | 整渠道冷却，未实发至该模型 | — |
| OpenCode | `flint-40b-free` | 整渠道冷却，未实发至该模型 | — |
| OpenCode | `nemotron-3.5-super-vl-free` | 整渠道冷却，未实发至该模型 | — |
| OpenCode | `jev-1.13-free` | 整渠道冷却，未实发至该模型 | — |
| OpenCode | `nemotron-3.5-lightning-free` | 整渠道冷却，未实发至该模型 | — |
| OpenCode | `hy4-flash-free` | 整渠道冷却，未实发至该模型 | — |
| OpenCode | `seaglass-alpha-free` | 整渠道冷却，未实发至该模型 | — |
| Kilo | `kilo-auto/free` | 成功返回正文 | 1.22 秒 |
| Kilo | `baidu/ernie-5.5-flash-preview:free` | 成功返回正文 | 1.82 秒 |
| Kilo | `liquid/lfm-3-1.7b:free` | 成功返回正文 | 2.25 秒；首次 429，稍后复测成功 |
| Kilo | `particle-ai/particle-1:free` | 成功返回正文 | 0.71 秒 |
| Kilo | `recursive/flint-v1.0:free` | 成功返回正文 | 3.19 秒；必须开启思考，`low` 成功；`off` 为 400 |
| Kilo | `nvidia/nemotron-3.5-super-vl:free` | 成功返回正文 | 0.71 秒 |
| Kilo | `nvidia/nemotron-3.5-lightning:free` | 成功返回正文 | 12.85 秒 |
| Kilo | `nvidia/nemotron-3-ultra-550b-a55b:free` | 90 秒超时 | — |
| Kilo | `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` | 成功返回正文 | 0.73 秒 |
| Kilo | `openrouter/free` | 成功返回正文 | 11.63 秒 |
| Kilo | `reflection/beam-free` | 成功返回正文 | 2.26 秒 |
| Kilo | `stealth/glyph-cluster` | 成功返回正文 | 1.52 秒 |

OpenCode 首次请求返回额度 429 后，原内核对整条车道启用冷却；后续 10 项记录的是插件拦截，并非这 10 个模型各自的上游失败。测试没有解除该锁、换出口或反复重试。账号渠道与 EAC 需要用户授权，本轮未测试。

原 Kilo 能力清单将 Flint 误标为可关闭思考。pi 适配层已修正这一具体模型的档位（包括旧缓存），上游 vendor 保持原样；原网页可能仍显示该旧能力。逐模型首次结果、复测与用量见 [实测 JSON](docs/live-models-2026-11-28.json)。

## 全球免费模型与额度目录

**核验日期：2026-11-28，北京时间。** 本节覆盖公开零价模型、周期免费层、试用赠额、申请制开发额度、本地开放权重及多模态工具。全球目录持续变化，无法保证穷尽；每项提供官方来源，政策冲突或已失效的旧优惠单独列出。跨平台可能是同一底层模型，数量不能直接相加。

**接入状态：** 前一节的 OpenCode / Kilo 是本插件已接入并实测的渠道。以下其他平台是扩展来源目录；“已核官方政策”不等于已经接入、已经领取额度或已完成账号调用。需要账号的来源由用户申请和配置自己的 Key，本文未代注册、未使用已有用户密钥。

### 有周期免费层或当前零价型号的聊天 API

| 来源 | 免费模型或能力示例 | 免费条件与主要限制 | 获取凭据 / 官方依据 |
| --- | --- | --- | --- |
| **Kilo Gateway** | 当前 12 条免费渠道 ID，含两种自动路由；详见实测表 | 匿名及登录用户均按 IP 限制，当前 **200 请求/小时**；部分上游还有独立限流。免费池会变化 | 匿名免费 ID 无需 Key；[模型和免费规则](https://kilo.ai/docs/gateway/models-and-providers)、[鉴权](https://kilo.ai/docs/gateway/authentication) |
| **OpenCode 匿名通道 / Zen 免费型号** | 插件匿名目录当前 11 条；Zen 另有自己的免费推广型号 | 本机匿名通道实测额度 429；Zen 是独立的账号/Key 产品，不能把其付费目录也算免费。推广期和出口条件会变化 | [Zen 官方说明](https://opencode.ai/docs/zen)、[Go 与免费模型区别](https://opencode.ai/go)；实际通道以实测表为准 |
| **OpenRouter** | 当前公开目录有 **10 个具体 `:free` 型号**，另有 `openrouter/free` 路由 | `:free` 不要求先买 credits；当前 20 RPM、50 RPD，提升日额度须满足充值条件。失败尝试也占每日额度 | 注册及 API Key；[免费目录](https://openrouter.ai/collections/free-models/)、[限额](https://openrouter.ai/docs/api_reference/limits) |
| **Google Gemini Developer API / AI Studio** | 当前有 `gemini-4-hydrogen`、`gemini-3.8-flash`、`gemini-3.5-flash-lite` 等免费层；部分音频/Embedding 也有免费档 | 按项目和型号限制 RPM/TPM/RPD；并非所有 Gemini 都免费。仅限支持地区，当前官方列表未列中国大陆、香港；免费请求数据可用于改进产品 | Google 账号、项目、API Key；[当前定价](https://aistudio.google.com/docs/pricing)、[额度](https://aistudio.google.com/docs/rate-limits)、[地区](https://aistudio.google.com/docs/available-regions)、[条款](https://aistudio.google.com/docs/terms) |
| **GroqCloud** | `openai/gpt-oss-120b`、`openai/gpt-oss-20b`、`qwen/qwen3.8-27b` 等，另有音频/审核型号 | Free Plan 的这三个例子当前各为 30 RPM、1000 RPD、8K TPM、200K TPD；实际组织额度看控制台，不能把整个付费模型表当免费清单 | 注册及 API Key；[Free Plan 限额表](https://console.groq.com/docs/rate-limits)、[模型](https://console.groq.com/docs/models)、[账单规则](https://console.groq.com/docs/billing-faqs) |
| **Cloudflare Workers AI** | Llama 等目录内型号；也有 Embedding、图像和语音能力 | Free/Paid 均有每日 **10,000 Neurons** 算力额度，UTC 0 点刷新；不等于固定 Token 数。部分新旗舰模型要求付费计划或预付 AI Gateway credits | Cloudflare 账号、Account ID、API Token；[定价与例外](https://developers.cloudflare.com/workers-ai/platform/pricing/)、[模型目录](https://developers.cloudflare.com/workers-ai/models/) |
| **Cohere** | Command 系列评估、Embed、Rerank；`north-small-translate-1.0` 是专用翻译型号 | Trial Key 免费但通常每月 1000 次，不用于生产/商业。翻译型号另有在限流内对 Trial/Production Key 都免费的政策 | 注册及 Trial API Key；[限额](https://docs.cohere.com/docs/rate-limits)、[Trial 与生产区别](https://cohere.com/pricing)、[免费翻译模型](https://docs.cohere.com/docs/north-small-translate-1.0) |
| **硅基流动 SiliconFlow 中国站** | 当前零价型号包括 `THUDM/GLM-Z1-9B-0414`、`tencent/Hunyuan-MT-7B`、Xing 系列指定型号；另有部分 BGE / OCR | 按具体型号当前价格、账号限流判断；不能泛称所有小于 9B 模型都免费。中国站当前要求实名认证后使用平台功能 | 注册、实名、API Key；[实时价格](https://siliconflow.cn/pricing)、[免费模型与限流](https://docs.siliconflow.cn/docs/userguide/faqs/rate-limit-and-upgradation) |
| **智谱 BigModel 标准 API** | `glm-4.7-flash`、`glm-4-flash-250414`、`glm-z1-flash`；部分视觉型号和 CogView-3-Flash / CogVideoX-Flash | 只认输入、输出列的免费标记，并发受权益限制。**GLM-5.3-Flash 推理收费**，缓存存储“限时免费”不是推理免费 | 注册及标准 API Key，Coding Plan Key 不通用；[实时价格](https://docs.bigmodel.cn/cn/guide/start/pricing)、[入门](https://docs.bigmodel.cn/cn/guide/start/quick-start) |
| **讯飞星火 HTTP Lite** | `model: lite` | 现行 HTTP 文档明确支持免费使用；额度、服务领取和并发以控制台为准，不承诺无限 | 应用及该版本 APIPassword；[HTTP 文档](https://www.xfyun.cn/doc/spark/HTTP%E8%B0%83%E7%94%A8%E6%96%87%E6%A1%A3.html) |
| **讯飞星辰 MaaS 小模型** | Spark-X2.5-1.7B 标注免费；Spark-X2.6-4B 标注限时免费 | 小模型免费、限时免费与精调服务免费应分别查看；不能沿用 Lite 的 model / 凭据配置 | 对应 MaaS 应用/凭据；[当前产品页](https://xinghuo.xfyun.cn/sparkapi?ch=gjh)、[模型广场](https://maas.xfyun.cn/modelSquare) |
| **魔搭 ModelScope API-Inference** | 模型广场有 API-Inference 标识的型号；名单动态 | 当前使用“魔粒”积分：官方公告每日登录基础 200，绑定阿里云另加 50，不同模型消耗不同；旧的“每日 2000 次”不能当当前保证 | 账号、Access Token、开通资格；[平台公告](https://modelscope.cn/posts/435591)、[积分](https://modelscope.cn/docs/magicube/intro)、[API 文档](https://modelscope.cn/docs/model-service/API-Inference/intro) |
| **AMD Radeon Cloud Token Factory 中国站** | 当前目录含 DeepSeek、Qwen、GLM、MiMo、Gemma 等指定型号，以及部分多模态/语音模型 | 开发/试用日额度按 pts 计，**北京时间 0 点重置**，具体余量看响应头/控制台；非生产服务。此功能不消耗 GPU 实例 credits，但开 GPU 实例会消耗 | 中国站开发者账号，部分需审核，取 `rc-` Key；[指南](https://amd-aim.github.io/radeon-cloud-docs/guides/token-factory/)、[目录](https://amd-aim.github.io/radeon-cloud-docs/models/overview/)、[限流](https://amd-aim.github.io/radeon-cloud-docs/api/rate-limits/) |
| **Vercel AI Gateway** | 当前标记 Free Tier eligible 的模型子集 | 每月 $5，但当前官方教程要求有效支付方式；仅限合资格子集和模型限流。购买 credits 后不再获每月免费额度 | Vercel 团队、Gateway Key/OIDC；[定价](https://vercel.com/docs/ai-gateway/pricing)、[当前开通条件](https://vercel.com/academy/ai-summary-app-with-nextjs/ai-gateway-setup)、[免费筛选](https://vercel.com/ai-gateway/models?freeTier=true&sortField=releaseDate) |

OpenRouter 当前 10 个具体免费型号为：`baidu/ernie-5.5-flash-preview:free`、`liquid/lfm-3-1.7b:free`、`particle-ai/particle-1:free`、`recursive/flint-v1.0:free`、`nvidia/nemotron-3.5-super-vl:free`、`nvidia/nemotron-3.5-lightning:free`、`nvidia/nemotron-3-ultra-550b-a55b:free`、`nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`、`google/gemma-4-26b-a4b-it:free`、`google/gemma-4-31b-it:free`。[动态 API 目录](https://openrouter.ai/api/v1/models)还包含路由器和其他零价条目；不能仅看价格为 0 就断言无需充值或可用于聊天。本次只核验目录，未用 OpenRouter 账号执行推理。

### 一次性赠额、原型试用与申请制资源

| 来源 | 能力 / 免费方式 | 领取条件与边界 | 官方依据 |
| --- | --- | --- | --- |
| **阿里云百炼 Model Studio** | 北京区指定型号新客额度，常见每模型 100 万 Token、90 天 | 注册/实名/对应区 Key；仅当前仍提供赠额的型号，旧型号可能已撤下。可设置“免费额度用完即停”，开关默认关闭 | [新人额度与撤下记录](https://help.aliyun.com/zh/model-studio/new-free-quota)、[价格](https://help.aliyun.com/zh/model-studio/model-pricing) |
| **腾讯云 TokenHub** | 当前活动为语言/多模态理解型号 100 万 Token 体验包，1 年有效 | 实名及 TokenHub Key；本期领取截至 **2026-12-31**，账号/型号限领。控制台有主账号共享规则，不把各型号数字相加承诺总额 | [免费包](https://cloud.tencent.com/document/product/1823/130053)、[开通](https://cloud.tencent.com/document/product/1823/130058) |
| **火山方舟 Ark** | 指定模型新客免费推理额度，安心体验模式说明为 50 万 Token | 账号、对应模型开通资格和 Key；额度按模型/资源包，主账号共享。安心模式免费额用完停止，非每日无限 | [免费额度](https://docs.volcengine.com/docs/ark/free-inference-quota?lang=zh)、[安心体验模式](https://docs.volcengine.com/docs/ark/free-tokens-only-mode?lang=zh) |
| **NVIDIA API Catalog / 托管 NIM** | 标有 Free Endpoint 的型号供开发者原型测试；有聊天、视觉、检索等类型 | Developer Program 账号及 Key；按模型限流、需接受 Trial Terms。原型免费不等于生产 SLA 或无限 QPS | [官方 NIM 说明](https://developer.nvidia.com/nim)、[模型目录](https://build.nvidia.com/explore/discover) |
| **Cerebras Inference** | 当前一次性 $5 试用，激活后 30 天到期 | 必须添加有效支付方式；额度用完/到期暂停，不是旧版长期 Free Tier | [当前定价](https://www.cerebras.ai/pricing)、[试用限额](https://inference-docs.cerebras.ai/support/rate-limits) |
| **Fireworks AI** | 一次性 $1 starter credit | 注册及 Key；用完需要支付方式及另加 credits，未核实统一到期日 | [官方额度 FAQ](https://docs.fireworks.ai/faq-new/billing-pricing/what-happens-when-i-finish-my-1-dollar-credit) |
| **Public AI Inference Utility** | 新账号 $2 starter credit；Apertus、SEA-LION、OLMo 等公共机构模型 | 账号、API Key、User-Agent；按模型价格扣赠额，不是永久免计费 | [官方开发文档](https://platform.publicai.co/docs) |
| **DeepInfra DeepStart / NVIDIA Inception** | 合资格创业项目申请模型推理赠额 | 需要申请并获批，不是个人注册即赠；批准额度、有效期以项目条款为准 | [DeepStart](https://deepinfra.com/deepstart)、[Inception 计划](https://deepinfra.com/blog/nvidia-inception-deepstart) |
| **Modal 自部署算力** | Starter 每月 $30 GPU/CPU 等算力额度，可自己部署开放模型 | 要自行部署；**这不是 Modal Model APIs 的免费额度**，后者自 2026-09-01 从首次请求收费 | [官方定价](https://modal.com/pricing)、[vLLM 部署](https://modal.com/blog/how-to-deploy-vllm) |
| **OpenAI 条件性权益** | 部分组织共享 API 数据可获日 Token 额度；合资格付费 Pro/Business 订阅另可领取 API credits | 共享计划须组织符合资格、正余额并主动启用数据共享；订阅权益需满足付费资格、绑定组织且会到期。均不是所有新账号免费 API | [共享数据额度条件](https://help.openai.com/en/articles/10306912-sharing-feedback-evaluation-and-fine-tuning-data-and-api-inputs-and-outputs-with-openai)、[订阅 API credits](https://developers.openai.com/api/docs/guides/chatgpt-api-credits) |

### 图像、视频、语音、Embedding、Rerank 与搜索

这些来源具有不同接口，不能把音频/Embedding 模型当作 pi 聊天模型选择。除前述 Cloudflare、Gemini、BigModel、SiliconFlow 的指定免费型号，还可核查：

| 来源 | 类型 | 免费入口与条件 | 官方依据 |
| --- | --- | --- | --- |
| **AI Horde** | 志愿者提供的文本与图像生成 | 可匿名免费请求；低优先级、排队、设置及额度限制依志愿节点和 kudos，模型会随节点上线变化 | [官方入口](https://aihorde.net/)、[匿名图像说明](https://www.aihorde.net/docs/image/)、[运行机制](https://www.aihorde.net/docs/image/learn/concepts_horde/) |
| **Pollinations** | 文本、图像、音频、视频、3D、Embedding | 现行通用 API 需 Key；社区作者可把模型设为零价，另可能有活动/贡献积分。不能沿用“全站无 Key 无限免费”旧说；零价、paid-only 与 Key 权限须逐模型核对 | [当前 API 索引](https://gen.pollinations.ai/llms.txt)、[模型目录](https://gen.pollinations.ai/models)、[零价社区模型规则](https://github.com/pollinations/pollinations/blob/main/BRING_YOUR_OWN_MODEL.md) |
| **ElevenLabs** | TTS、STT、音效等 | Free 当前 10K credits/月，API 请求扣账户额度；不同产品折算不同，免费计划商业许可等权益有限 | [Free 计划](https://elevenlabs.io/pricing)、[免费计划 API](https://elevenlabs.io/docs/help-center/technical/how-much-does-it-cost-to-use-the-api) |
| **Deepgram** | STT、TTS、实时 Voice Agent | 当前新用户 $200 赠额，之后按量；不是每月 $200 | [官方价格](https://deepgram.com/pricing) |
| **AssemblyAI** | 预录与流式 STT、音频理解 | 当前一次性 $50 试用；免费层不含 LLM Gateway | [官方试用说明](https://support.assemblyai.com/articles/5370767329-can-i-sign-up-for-free) |
| **Voyage AI** | 文本/多模态 Embedding、代码向量、Rerank | 指定型号首批 Token 免费，例如 Voyage 4 系列常见首 200M；部分型号 50M，旧型号可能没有赠额。不是每月重置，Batch 不扣免费余额而是收费 | [当前逐型号价格](https://docs.voyageai.com/docs/pricing) |
| **Jina Reader** | URL/PDF 转可供模型读取的文本 | `r.jina.ai` 基础用法无需 Key、当前 20 RPM；Key 提升限速后按 Token 用量规则。Reader 免费不代表 Embedding / Rerank / Search 无限免费 | [官方 Reader 与限流表](https://jina.ai/reader/) |
| **百度 Agentic Search** | 搜索工具 API | 当前官方文档有每日 50 次免费搜索额度；这是搜索工具，不是任意 ERNIE 聊天推理免费 | [官方工具 API](https://cloud.baidu.com/doc/qianfan-api/s/8mwbk70rn) |

### 本地开放权重：模型不收托管 API 调用费，算力自备

本地运行无需云端 Token 额度，但需要自己的内存、显存、硬盘和电力；开放权重也各有许可，不统一等同于可无条件商用。以下仅列可选软件与模型目录，本次未替用户安装或下载大型权重。

| 运行方式 | 覆盖能力 / 模型 | 接入与官方资料 |
| --- | --- | --- |
| **Ollama 本地** | Qwen、DeepSeek、Llama、Gemma、gpt-oss、Mistral、Phi、BGE、Nomic 等目录型号 | [模型库](https://ollama.com/library)、[OpenAI 兼容](https://docs.ollama.com/api/openai-compatibility)；本地默认 `http://localhost:11434/v1`，云端型号另计费 |
| **LM Studio** | GGUF / MLX 模型，本地聊天、文档和 API | [免费本地使用](https://lmstudio.ai/developers)、[离线运行](https://lmstudio.ai/docs/app/offline) |
| **llama.cpp** | CPU/GPU 上的 GGUF、量化、多模态、工具与 Embedding/Rerank | [原生服务文档](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)；使用 `/v1` 兼容接口，端口按启动参数 |
| **MLX LM** | Apple Silicon 上的 MLX 语言模型 | [官方模型服务](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/SERVER.md)；本机 `localhost:8080/v1` |
| **vLLM** | GPU 服务，文本、多模态、向量、重排、部分语音 | [官方兼容接口](https://docs.vllm.ai/en/stable/serving/openai_compatible_server/)；适合自行部署，服务器资源另算 |
| **LocalAI** | 本地聊天、图像、视频、音乐、STT/TTS、Embedding/Rerank | [官方项目与模型目录](https://localai.io/)；OpenAI/Anthropic 兼容，本地 `localhost:8080/v1` |

开放权重的多模态例子还包括 [Whisper 语音识别](https://github.com/openai/whisper)、[Qwen-Image](https://huggingface.co/Qwen/Qwen-Image)、[FLUX.1-schnell](https://huggingface.co/black-forest-labs/FLUX.1-schnell)、[Wan 视频生成](https://github.com/Wan-Video/Wan2.2)。下载、硬件和模型卡许可与免费云 API 是两件事。

### 仅网页免费、旧优惠或尚未确认的来源

| 来源 / 常见旧说法 | 当前核验结论 | 官方依据 |
| --- | --- | --- |
| **GitHub Models 免费推理** | 已于 **2026-07-30** 全面退役；与 GitHub Copilot 是不同服务 | [官方退役通知](https://github.blog/changelog/2026-07-01-github-models-is-being-fully-retired-on-July-30-2026/) |
| **Hugging Face Inference Providers 每月免费赠额** | 当前 Free Users 月 credits 为 **None**；开放模型下载、Spaces 网页与托管推理 API 不可混为一谈 | [当前 API 定价](https://huggingface.co/docs/inference-providers/pricing) |
| **Mistral 长期免费 API** | 当前 Free mode 仅含 Vibe/Studio 网页体验，不含 API；API 需激活 billing | [现行用量与限制](https://docs.mistral.ai/admin/billing-usage/usage-limits) |
| **Together AI 注册送免费 API** | 当前文档明确无 free trial，需先购买至少 $15 credits | [当前 Credits 规则](https://docs.together.ai/docs/billing-credits) |
| **SambaNova Free** | Plans 页要求加支付方式并购买 credits，限流文档仍留有 Free Tier，官方互相冲突；不承诺新账号免费可调用 | [Plans](https://cloud.sambanova.ai/plans)、[限流文档](https://docs.sambanova.ai/docs/en/models/rate-limits) |
| **Ollama Cloud 永久免费** | 当前官网是按 Token 计费的 Pay as you go；本地模型可自备算力运行，不能据旧缓存承诺云免费 | [当前定价](https://ollama.com/pricing) |
| **Chutes / Featherless 免费池** | 当前 Chutes 明确无免费层；Featherless 当前 PAYG 从 $5 起。搜索缓存里的旧免费说明不作保证 | [Chutes](https://www.chutes.ai/pricing)、[Featherless](https://featherless.ai/pricing) |
| **腾讯 hunyuan-lite 永久免费** | 旧型号已下线迁移，改查 TokenHub 当前体验包 | [迁移公告](https://cloud.tencent.com/document/product/1729/131925) |
| **百度 ERNIE-Speed/Lite/Tiny 旧免费公告** | 找到历史免费公告，但未从当前表确认新账号可用；2026 年 3 月大额赠送活动也已结束，不写成当前无条件免费 | [历史公告](https://cloud.baidu.com/news/notice_c7a145b9-5c99-4870-939f-e09ba506aab3)、[当前定价](https://cloud.baidu.com/doc/qianfan-docs/s/Jm8r1826a) |
| **MiniMax / 小米 MiMo / Step Plan 旧体验** | 未核实当前普适、持续免费通用 API；网页试用/付费套餐附赠不算匿名免费 API，Step Plan 已关闭新免费体验领取 | [MiniMax 定价](https://platform.minimax.cn/docs/pricing/overview)、[MiMo](https://platform.xiaomimimo.com/)、[Step 通知](https://platform.stepfun.com/step-plan?from=codingplan) |
| **ChatGPT / Claude / DeepSeek / Perplexity 免费网页** | 可使用各自免费网页/应用，但不表示获得任意外部客户端免费 API；订阅权益、试用额度及 API 计费单独核对 | [ChatGPT/API 分账](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform)、[Claude](https://claude.com/pricing)、[DeepSeek App](https://api-docs.deepseek.com/news/news250115/)、[Perplexity/API](https://www.perplexity.ai/help-center/en/articles/11187416-which-perplexity-subscription-plan-is-right-for-you) |

### 在 pi 中使用这些来源

1. 已内置的匿名/Kilo 模型：启动 pi，执行 `/ofm refresh`，再用 `/ofm models` 或 `/model` 选择具体 ID。
2. 需要账户的兼容服务：先按该平台官方流程申请自己的 Key，再配置管理界面的聚合提供商/订阅，或按 [pi 自定义模型规范](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/models.md)配置 pi。选择各平台明确标记免费的具体型号；本机网关 Key 与远端提供商 Key 分别使用。
3. 非聊天 API（图像生成、语音、向量、重排、搜索）：使用其原生 API 或相应工具；列在目录中不表示已经变成 pi 原生聊天能力。
4. 定价、RPM/TPM/RPD、活动期限、可用地区及数据用途均以实际账号与官方当前文档为准。未核实的实名/信用卡门槛不反推为“不需要”。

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
