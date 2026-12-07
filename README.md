# pi-our-free-model

把 [dsh-our-free-model](https://github.com/Ebony-Vinyl/dsh-our-free-model) 的完整模型服务移植为 [pi](https://github.com/earendil-works/pi) 扩展。

本项目保留上游 **2.9.1** 的全部源码、渠道、预构建管理界面和模型工作台引擎，在此基础上实现 pi 原生模型提供商、命令及生命周期。上游代码不作裁剪或修改；固定来源为 `b1142bd4cb46dadfb6f5729f5e21025eca19f094`，逐文件哈希可校验。

[安装](#安装) · [本轮更新](#本轮目录更新2026-12-08) · [免费语音模型](#免费语音模型2026-12-08) · [已接入模型实测](#已接入免费模型的公网实测2026-11-28) · [全球免费模型与额度目录](#全球免费模型与额度目录) · [功能与命令](#功能与命令)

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

## 本轮目录更新（2026-12-08）

重新读取官方公开模型接口后，内置免费清单为 **25 条渠道 ID：OpenCode 12 条、Kilo 13 条**。这包含自动路由和跨渠道同族，不是 25 套不同权重，也不是 25 条本轮推理通过。执行 `/ofm refresh` 获取上游当前目录；下方 11 月 28 日的文本测试仍保留原日期和原 ID。

- OpenCode 相比上次新增 `subq-savant-1.4-free`、`tinsel-alpha-free`，移出 `beam-free`。
- Kilo 新增 `stealth/tinsel-alpha`、`recursive/flint-v1.1:free`、`scaledown/toolcall:free`、`reflection/beam-contributor`；移出 `baidu/ernie-5.5-flash-preview:free`、`recursive/flint-v1.0:free`、`reflection/beam-free`。旧 Flint 1.0 的测试结论不自动适用于 1.1。
- OpenRouter 当前有 10 个具体 `:free` 型号，另有 `~recursive/flint-latest:free` 别名和 `openrouter/free` 路由。

完整 ID、目录来源和计数见 [12 月 8 日目录快照](docs/model-catalog-2026-12-08.json)。本轮重点增加下方语音目录，未重新测试全部聊天模型。

## 免费语音模型（2026-12-08）

**核验日期：2026-12-08，北京时间。** ASR/STT 是语音转文字，TTS 是文字转语音；实时识别、流式合成与双向语音对话是不同能力。中文识别可先看 Groq Whisper、百炼 Paraformer；中文合成可看 Fish `s3-pro-free`、百炼 Sambert；本地可选 Whisper、Qwen3-ASR、Kokoro、Qwen3-TTS 等。

**接入与验证边界：** 本插件目前通过 pi 提供文本/图片聊天，尚未提供录音、音频上传、播放或语音专用工具。以下为外部 API 和本地模型目录，不能直接将其全部填进 `/model`。账号 API 只核对官方政策，未领取额度、使用用户密钥或发起账号调用；实际音频试验单列在后面。

### 有周期额度或当前免费入口的语音 API

所有“免费”均有额度、限流或用途条件。表内云服务需要对应账号及凭据；无需预充值不代表无需 Key。

| 来源 / 具体模型或服务 | 能力与中文 | 当前免费条件 | 凭据、接口与官方依据 |
| --- | --- | --- | --- |
| **Groq** `whisper-large-v3`、`whisper-large-v3-turbo` | 多语言 ASR，含中文；v3 另支持翻译成英文，turbo 不支持翻译接口 | Free Plan 两型号当前各 **20 RPM、2,000 RPD、7,200 音频秒/小时、28,800 音频秒/日**；组织级限流，以账号为准。免费上传上限 25 MB | Groq Key；`/openai/v1/audio/transcriptions`；[免费限额](https://console.groq.com/docs/rate-limits)、[STT 文档](https://console.groq.com/docs/speech-to-text) |
| **阿里百炼 Paraformer** `paraformer-v2`、`paraformer-8k-v2`；`paraformer-realtime-v2`、`paraformer-realtime-8k-v2` | 前两项文件 ASR，后两项实时 ASR；支持中文 | 北京区，各模型、各主账号 **10 小时/月**，月初发放、月底失效；不是整个 Paraformer 家族都免费 | 实名、开通模型、北京 DashScope Key；[价格与月额度](https://help.aliyun.com/zh/model-studio/model-pricing)、[免费规则](https://help.aliyun.com/zh/model-studio/new-free-quota) |
| **阿里百炼 Sambert**，如 `sambert-zhinan-v1`、`sambert-zhiqi-v1`、`sambert-zhichu-v1` | 中文/英文 TTS；一次提交全文，可流式返回音频，非双向文本流 | 北京区，每主账号、每模型 **30,000 计费字符/月**；**1 汉字按 2 字符**，不能理解成 3 万汉字 | DashScope Key；[计费](https://help.aliyun.com/zh/model-studio/model-pricing)、[音色 ID 与调用](https://help.aliyun.com/zh/model-studio/sambert-java-sdk) |
| **讯飞传统语音听写 / 在线合成**，普通话 `iat`；基础音色 `xiaoyan` | 中文流式 ASR、中文 TTS | 创建应用默认 **ASR 500 次/日、TTS 500 次/日**；听写每次最长 60 秒。限对应传统产品和基础音色，不涵盖所有大模型语音产品 | AppID、APIKey、APISecret 签名；`iat-api.xfyun.cn/v2/iat` / `tts-api.xfyun.cn/v2/tts` WebSocket；[听写](https://www.xfyun.cn/doc/asr/voicedictation/API.html)、[合成](https://www.xfyun.cn/doc/tts/online_tts/API.html) |
| **Fish Audio** `s3-pro-free` | TTS；S3 Pro 明确支持普通话等 68 种语言 | 官方提供 **零余额**免费开发/测试型号，受 fair-use 限制；未公布固定日额度，不保证延迟/可用性，不支持 `latency: low`。网页 Free 计划 credits 不能当此 API 的额度 | Bearer Key；`POST /v1/tts`，型号放在 **HTTP 头 `model: s3-pro-free`**；[免费入口和调用](https://docs.fish.audio/developer-guide/getting-started/quickstart)、[中文模型卡](https://docs.fish.audio/developer-guide/models-pricing/models/s3-pro) |
| **Google Gemini** `gemini-3.8-flash-tts`、`gemini-3.8-flash-lite-tts` | TTS，语言表含简中、繁中、粤语 | 当前价格表列有 Standard 免费输入/输出档；具体额度按项目/型号，不承诺固定免费小时 | 支持地区的 Google 项目/Key；原生 `generateContent` 音频输出；[定价](https://aistudio.google.com/docs/pricing)、[语音生成和语言](https://aistudio.google.com/docs/speech-generation)。受地区及免费数据使用条款限制 |
| **Google Gemini** `gemini-4-live`、`gemini-4-live-translate` | 实时语音对话 / 实时语音翻译，多语言 | 当前价格表有免费列；语言组合、会话和项目限额另查。不是普通聊天接口打开 `stream` 就得到语音通话 | Google Key，原生 Live WebSocket；[价格](https://aistudio.google.com/docs/pricing)、[Live 模型](https://aistudio.google.com/docs/models/gemini-4-live) |
| **Cloudflare Workers AI** `@cf/openai/whisper`、`@cf/openai/whisper-large-v3-turbo`；`@cf/deepgram/nova-3`、`@cf/deepgram/flux` | ASR；Whisper 可中文，后两者语言/实时能力按具体端点核对 | Workers AI **共享 10,000 Neurons/日**，UTC 0 点重置，不是各模型各赠一份。Free 用完停止，Paid 超出可能计费 | Account ID、Workers AI Token 或 binding；原生 `/ai/run/{MODEL_ID}`；[价格](https://developers.cloudflare.com/workers-ai/platform/pricing/)、[Whisper](https://developers.cloudflare.com/workers-ai/models/whisper-large-v3-turbo/)、[Nova-3](https://developers.cloudflare.com/workers-ai/models/nova-3/)、[Flux](https://developers.cloudflare.com/workers-ai/models/flux/) |
| **ElevenLabs** `eleven_v4`、`eleven_v4_turbo`、`eleven_multilingual_v2`、`eleven_flash_v2_5`；`scribe_v3`、`scribe_v3_live` | 中文 TTS，后两项为文件/实时 ASR；v4 支持普通话、粤语 | Free 有月度 credits，API 扣共享余额，产品折算不同。**免费计划限个人非商用、需署名**；免费 Voice Library 音色不可直接用于 API。官方 STT 小时折算表/FAQ 不一致，不写死小时 | `xi-api-key`；原生 TTS/STT/实时接口；[API 免费计划](https://elevenlabs.io/pricing/api)、[型号](https://elevenlabs.io/docs/overview/models)、[用途条件](https://elevenlabs.io/text-to-speech) |
| **AMD Token Factory** `OmniVoice` | 中文 TTS，`language: zh`；非流式，完整音频返回 | 每日 pts 配额，北京时间 0 点刷新，具体余量按账号；**非生产、模型 CC-BY-NC 非商用**，实际部署状态需登录目录核对 | 具备资格的开发者账号/Key；`/radeon/api/v1/audio/speech`；[模型/接口/许可](https://amd-aim.github.io/radeon-cloud-docs/models/omnivoice/)、[免费 pts](https://amd-aim.github.io/radeon-cloud-docs/guides/token-factory/) |
| **硅基流动** `FunAudioLLM/SenseVoiceSmall` | 中文等多语言文件 ASR | **当前价格页列免费**，但历史退役记录与当前价格/API 枚举存在冲突；未调用，实际能否选用以控制台为准，暂不记为连通性通过 | 实名、SiliconFlow Key；`/v1/audio/transcriptions`；[价格](https://www.siliconflow.cn/pricing)、[接口](https://docs.siliconflow.cn/docs/api/audio-transcriptions-post)、[历史记录](https://docs.siliconflow.cn/docs/release-notes/overview) |

百炼按量服务免费额度用完后默认可能收费，可在控制台启用 **“免费额度用完即停”**；该开关不能假定已经开启。Google 可用地区和数据条款见 [地区](https://aistudio.google.com/docs/available-regions)、[条款](https://aistudio.google.com/docs/terms)。

### 一次性语音赠额与开发试用

| 来源 / 具体型号 | 能力 | 赠额与边界 | 官方依据 |
| --- | --- | --- | --- |
| **百炼** `qwen3-tts-flash`、`qwen3-tts-flash-realtime` | 中文 TTS、实时 TTS | 北京区，各 **10,000 计费字符 / 90 天**，不是月赠。realtime 赠额限 2025-11-13 后开通百炼者；日期快照不自动继承赠额 | [当前逐型号额度](https://help.aliyun.com/zh/model-studio/model-pricing) |
| **百炼** `qwen3-asr-flash-realtime`；`fun-asr`、`fun-asr-flash-2026-06-15`、`fun-asr-realtime`、`fun-asr-flash-8k-realtime` | 文件/实时 ASR，按 ID 选择 | 北京区，所列型号各 **10 小时 / 90 天**；其他快照可能无额度 | [当前价格](https://help.aliyun.com/zh/model-studio/model-pricing) |
| **百炼 Qwen Audio 3.1**，`qwen-audio-3.1-asr-flash`、`qwen-audio-3.1-asr-flash-streaming`、`qwen-audio-3.1-asr-flash-filetrans`；`qwen-audio-3.1-tts-flash` / `qwen-audio-3.1-tts-next`；`qwen-audio-3.1-realtime-plus`、`qwen-audio-3.1-realtime-flash` | ASR、TTS、双向实时对话，各用各的接口 | 北京区，所列各 **100 万 Token / 90 天**。`qwen-audio-3.1-tts-plus` 为 10,000 字符 / 90 天。**`qwen-audio-3.1-live` 的连接赠时不包含后台推理费**；3.0 家族不能套用 3.1 政策 | [逐行价格与单位](https://help.aliyun.com/zh/model-studio/model-pricing) |
| **火山豆包语音** `Doubao-Seed-TTS-3.0` / 语音合成 2.0；流式/文件识别 2.0；`Doubao-Seed-Realtime-1.0` / `Doubao-Seed-Audio-1.0` | TTS、ASR、实时音视频通话、音频生成 | 手动开通试用，**半年**有效：TTS 各 20,000 字符；ASR 各 20 小时；Realtime/Audio 各 60 分钟。端到端实时语音大模型另为输入输出合计 100 万 Token。转正式版、到期、用尽均结束试用；服务显示名不等于 OpenAI 模型 ID | [当前计费与试用](https://docs.volcengine.com/docs/doubao-voice/billing-overview?lang=zh) |
| **Deepgram** `nova-3`；TTS 如 `aura-2-thalia-en` | Nova-3 支持普通话/粤语 ASR；当前 Aura-2 语言表不含中文 | 新用户 **一次性 $200**，当前写明不过期、入门无需信用卡；不是每月赠送。账号/Key 调原生 `/v1/listen`、`/v1/speak` | [赠额](https://deepgram.com/pricing)、[ASR 语言](https://developers.deepgram.com/docs/models-languages-overview)、[TTS 语言](https://developers.deepgram.com/docs/tts-models) |
| **AssemblyAI** `assemblyai-stt-3-7`、`assemblyai-stt-3-7-realtime`、`assemblyai-stt-3-7-realtime-agent`、`universal-2` | 文件/实时 ASR；中文按具体模型语言表 | 一次性 **$50 音频试用**，覆盖 STT / Speech Understanding，不含 LLM Gateway。新 `assemblyai-tts-1-1` 虽支持普通话/粤语，**尚未确认免费试用覆盖 TTS** | [试用边界](https://support.assemblyai.com/articles/5370767329-can-i-sign-up-for-free)、[当前型号](https://www.assemblyai.com/docs/getting-started/models)、[TTS 语言](https://www.assemblyai.com/docs/tts/getting-started/select-the-model) |
| **NVIDIA API Catalog** `nvidia/magpie-tts-multilingual` | 多语言 TTS，含普通话音色 HouZhen、Siwei | 当前卡提供免费**开发试用** API，需账号/Key、接受试用条款及限流；未确认长期生产免费额度。使用 Riva/NIM 语音接口，与本项目内部工作台引擎不是一项功能 | [模型卡](https://build.nvidia.com/nvidia/magpie-tts-multilingual/modelcard)、[语音与音色](https://docs.nvidia.com/nim/speech/latest/tts/voices.html) |

### 本地开放权重：自备算力，不收托管调用费

本地模型需要下载权重和部署运行环境。下表许可针对明确链接的版本；模型、代码、音色及依赖可能采用不同协议。此次未批量安装这些大型模型。

| 项目 / 权重 | 能力与中文 | 部署与许可 | 官方资料 |
| --- | --- | --- | --- |
| **Whisper**，`tiny/base/small/...` 多语言版；**whisper.cpp / faster-whisper** | 中文 ASR、翻译；`.en` 权重仅英语。分块识别不等于原生双向对话 | 代码/权重 MIT；whisper.cpp 可 CPU/Apple Metal，tiny 约 75 MiB；faster-whisper 可 CPU INT8 | [Whisper](https://github.com/openai/whisper)、[whisper.cpp](https://github.com/ggml-org/whisper.cpp)、[faster-whisper](https://github.com/SYSTRAN/faster-whisper) |
| **Qwen3-ASR-0.6B / 1.7B** | 30 种语言、22 种中文方言；识别/语言判断，另有 ForcedAligner | 代码及所核 0.6B 权重 Apache-2.0；Transformers/vLLM，原生流式当前仅 vLLM 后端提供 | [仓库](https://github.com/QwenLM/Qwen3-ASR)、[0.6B 模型卡](https://huggingface.co/Qwen/Qwen3-ASR-0.6B) |
| **SenseVoiceSmall / FunASR** | 中、粤、英、日、韩 ASR，声音事件和情绪；FunASR 还有其他独立组件 | 代码 MIT，**权重为 FunASR Model License**；按条款保留名称/出处，不把权重写成 MIT。可走 CPU/ONNX 等部署路径 | [仓库](https://github.com/QwenAudio/SenseVoice)、[模型卡](https://huggingface.co/FunAudioLLM/SenseVoiceSmall)、[权重许可](https://github.com/modelscope/FunASR/blob/main/MODEL_LICENSE) |
| **Qwen3-TTS-12Hz-0.6B / 1.7B** | 中文等 10 种语言、流式 TTS；CustomVoice 预设声线，Base 参考音频克隆，1.7B VoiceDesign 描述音色 | 代码及所核 0.6B Base 权重 Apache-2.0；PyTorch/tokenizer 等依赖，GPU 为主要示例，FlashAttention 可选 | [仓库](https://github.com/QwenLM/Qwen3-TTS)、[0.6B Base](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-Base) |
| **Fun-CosyVoice3-0.5B-2512** | 中文等 9 种语言、18+ 中文方言/口音；克隆、指令控制、文本/音频双流式 | 代码及此权重 Apache-2.0；Torch/语音组件，低延迟以实际硬件为准 | [仓库](https://github.com/QwenAudio/CosyVoice)、[模型卡](https://huggingface.co/FunAudioLLM/Fun-CosyVoice3-0.5B-2512) |
| **Kokoro-82M** | 轻量中文/多语 TTS，普通朗读，非音色克隆 | Apache-2.0，CPU 可用，支持 Apple MPS；中文 `lang_code='z'`、`misaki[zh]`，另查依赖许可 | [模型卡](https://huggingface.co/hexgrad/Kokoro-82M)、[用法](https://github.com/hexgrad/kokoro) |
| **VoxCPM2（2B）** | 中文等 30 语种、方言、48kHz TTS，声音设计/参考音频克隆/流式 | 代码/权重 Apache-2.0；官方参考约 8GB VRAM，也列 CPU/MPS、llama.cpp-omni 路线 | [仓库](https://github.com/OpenBMB/VoxCPM)、[权重](https://huggingface.co/openbmb/VoxCPM2) |
| **Piper / piper1-gpl** | 轻量 CPU TTS，按音色选择语言 | 现行引擎 GPL-3.0，音色另核。中文 `zh_CN-huayan-medium` 数据许可为 **Unknown**，官方商用清单将其排除，不能承诺该声线可商用 | [项目](https://github.com/OHF-Voice/piper1-gpl)、[商用说明](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/COMMERCIAL_USE.md)、[中文音色卡](https://huggingface.co/rhasspy/piper-voices/blob/main/zh/zh_CN/huayan/medium/MODEL_CARD) |

补充选项：[MeloTTS 中文](https://huggingface.co/myshell-ai/MeloTTS-Chinese)代码/所查权重为 MIT，可本地部署；与已弃用的 Cloudflare 托管端点分开。[Moshi](https://github.com/kyutai-labs/moshi)可原生全双工语音对话，但所查模型主要英语，非中文优先。[Chatterbox](https://github.com/resemble-ai/chatterbox)有 MIT 中文模型，但官方已于 2026 年 8 月退役维护，按归档项目看待。[Fish Speech](https://github.com/fishaudio/fish-speech)不能整族当成无条件免费商用：S2-Pro 权重为研究非商用许可；当前代码 Community License 对营收及托管服务有限制，Drama3 模型卡许可又未完全一致，应逐版核权。这些与 Fish 云端 `s3-pro-free` 是不同的使用条件。

### 网页体验入口与本轮音频实测

官方公开 Demo 可先体验：[Qwen3-ASR](https://huggingface.co/spaces/Qwen/Qwen3-ASR)、[Qwen3-TTS](https://huggingface.co/spaces/Qwen/Qwen3-TTS)、[SenseVoice](https://huggingface.co/spaces/FunAudioLLM/SenseVoice)、[Kokoro](https://huggingface.co/spaces/hexgrad/Kokoro-TTS)、[VoxCPM](https://huggingface.co/spaces/OpenBMB/VoxCPM-Demo)。本轮只确认其公开运行状态，未提交推理；可能需要排队、登录或受 ZeroGPU 限额约束，**公开网页不等于匿名免费 API**。

对 Kilo 目录中两个标记音频输入的免费 ID，直接提交了同一段 **5.74 秒、16kHz 单声道 WAV**，无账号/Key。音频由 macOS 内置 Meijia 声线合成，原文为“你好，这是一段语音识别测试。测试数字是一二三四。”，未使用用户录音或音色克隆。这是网关音频请求试验，未经过 pi 适配器。

| 模型 | 实际结果 | 能否计为中文语音可用 |
| --- | --- | --- |
| `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` | 约 60 秒，HTTP 200；返回罗马化文本，转写和数字均有错误 | **未通过中文转写**。官方模型卡仅声明英语音频，输出为文本，不是 TTS；不能因为聊天文本支持中文就扩展承诺中文音频 |
| `stealth/tinsel-alpha` | 约 0.92 秒，HTTP 400，`messages.0.content` / `Invalid input` | **该 `input_audio` 请求被拒绝**，目录的 audio 标签不足以证明网关支持这套请求格式 |

请求方式、音频哈希、原始回答、状态和用量见 [本轮音频试验 JSON](docs/speech-check-2026-12-08.json)；Nano 的语言边界见 [NVIDIA 官方模型卡](https://build.nvidia.com/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning/modelcard)。**HTTP 成功不等于识别准确，目录标签不等于调用成功。**

另外实际构建并运行了 **whisper.cpp 1.9.6-dev + 多语言 tiny**（源码提交 `140136efff9100c7888b276182073c138c4e4fde`），权重 SHA-256 与官方页面一致。Apple M1 / 16GB，CPU + Accelerate、4 线程、关闭 Metal；同一段 5.74 秒音频转写耗时 **0.82 秒**，原始输出：

> 您好,这是一段语音是别测试,测试数字是1234

本地引擎运行成功、数字正确；相对原文有“你→您”“识→是”两处字差，忽略标点并规范数字后，该句 CER 为 **2/21 ≈ 9.52%**，未达到逐字正确。它只是单条合成短句，不能推导一般准确率或其他硬件速度；此次没有测试其他本地权重。源码/权重/音频哈希、运行命令与结果见 [本地识别试验 JSON](docs/local-speech-check-2026-12-08.json)。

### 本轮发现的收费、弃用与未确认项

- **硅基 XingChen 四项即将收费：** `XingChenAGI/XingChenASR-V3.2-Ultra`、`XingChenAGI/XingChenGSR-V1.0`、`XingChenAGI/XingChenASR-Diarize-V3.0`、`XingChenAGI/XingChenASR-V3.2` 截至本次仍列免费，**2026-12-14 00:00 北京时间起变为 0.000168 元/秒**，不作为长期免费推荐。[12 月 7 日公告](https://docs.siliconflow.cn/docs/release-notes/overview)
- **Cloudflare `@cf/myshell-ai/melotts` 已于 2026-11-20 标记弃用**；Aura-1 / Aura-2 的现有英/西语端点不能当中文 TTS。[MeloTTS 状态](https://developers.cloudflare.com/workers-ai/models/melotts/)、[Aura-2 英语](https://developers.cloudflare.com/workers-ai/models/aura-2-en/)
- **Groq Orpheus** 的 `canopylabs/orpheus-v1-english`、`canopylabs/orpheus-arabic-saudi` 有免费层，但分别是英语/沙特阿拉伯语预览，不能写成中文合成。[官方 TTS](https://console.groq.com/docs/text-to-speech/orpheus)
- **硅基 `FunAudioLLM/CosyVoice2-0.5B` 当前收费**；开源权重不等于免费云 API。**BigModel 的 GLM-TTS、GLM-ASR-2512、GLM-Realtime-Flash/Air 当前也收费**，不能套用文本 Flash 的免费政策。[硅基价格](https://www.siliconflow.cn/pricing)、[智谱价格](https://docs.bigmodel.cn/cn/guide/start/pricing)
- **MiMo / MiniMax / Step：** MiMo 旧 TTS 限时免费公告仍在，但未确认 12 月 8 日普通零余额账号是否仍可用；MiniMax 和 `stepaudio-3-tts` 未核到持续免费 API 承诺。免费网页或付费套餐内权益单独看待。[MiMo 历史公告](https://platform.xiaomimimo.com/docs/en-US/news/previous-news/v2.5-tts-release)、[当前套餐](https://platform.xiaomimimo.com/token-plan/)、[MiniMax](https://platform.minimax.cn/docs/pricing/overview)、[Step TTS](https://platform.stepfun.com/cookbook/stepaudio-3-tts)

## 已接入免费模型的公网实测（2026-11-28）

当日匿名清单为 **23 条渠道 ID：OpenCode 11 条、Kilo 12 条**。有 3 组跨渠道同族；Kilo 中 `kilo-auto/free`、`openrouter/free` 是自动路由，不能把条目数等同于不同底层权重数量。插件另外生成的 `combo:recommended-free` 降级组合不计入模型数量。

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

**基础核验日期：2026-11-28，北京时间。** 本节覆盖公开零价模型、周期免费层、试用赠额、申请制开发额度、本地开放权重及多模态工具。**OpenCode / Kilo / OpenRouter 目录及语音相关条目补核于 2026-12-08**，其余政策未在本轮全部重查。全球目录持续变化，无法保证穷尽；每项提供官方来源，政策冲突或已失效的旧优惠单独列出。跨平台可能是同一底层模型，数量不能直接相加。

**接入状态：** 前一节的 OpenCode / Kilo 是本插件已接入并实测的渠道。以下其他平台是扩展来源目录；“已核官方政策”不等于已经接入、已经领取额度或已完成账号调用。需要账号的来源由用户申请和配置自己的 Key，本文未代注册、未使用已有用户密钥。

### 有周期免费层或当前零价型号的聊天 API

| 来源 | 免费模型或能力示例 | 免费条件与主要限制 | 获取凭据 / 官方依据 |
| --- | --- | --- | --- |
| **Kilo Gateway** | 12 月 8 日目录 **13 条**免费渠道 ID，含两种自动路由；历史推理结果见上表 | 匿名及登录用户均按 IP 限制，上次政策核验为 **200 请求/小时**；部分上游还有独立限流。免费池会变化 | 匿名免费 ID 无需 Key；[当前目录](https://ai-gateway.kilo.ai/api/v1/models)、[模型和免费规则](https://kilo.ai/docs/gateway/models-and-providers)、[鉴权](https://kilo.ai/docs/gateway/authentication) |
| **OpenCode 匿名通道 / Zen 免费型号** | 12 月 8 日插件匿名目录 **12 条**；Zen 另有自己的免费推广型号 | 11 月 28 日匿名通道实测额度 429；Zen 是独立的账号/Key 产品，不能把其付费目录也算免费。推广期和出口条件会变化 | [当前目录](https://opencode.ai/inference/v1/models)、[Zen 官方说明](https://opencode.ai/docs/zen)、[Go 与免费模型区别](https://opencode.ai/go) |
| **OpenRouter** | 12 月 8 日目录 **10 个具体 `:free` 型号**，另有 1 个 latest 别名及 `openrouter/free` 路由 | `:free` 不要求先买 credits；上次政策核验为 20 RPM、50 RPD，提升日额度须满足充值条件。失败尝试也占每日额度 | 注册及 API Key；[免费目录](https://openrouter.ai/collections/free-models/)、[限额](https://openrouter.ai/docs/api_reference/limits) |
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

OpenRouter 12 月 8 日的 10 个具体免费型号为：`recursive/flint-v1.1:free`、`scaledown/toolcall:free`、`liquid/lfm-3-1.7b:free`、`particle-ai/particle-1:free`、`nvidia/nemotron-3.5-super-vl:free`、`nvidia/nemotron-3.5-lightning:free`、`nvidia/nemotron-3-ultra-550b-a55b:free`、`nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`、`google/gemma-4-26b-a4b-it:free`、`google/gemma-4-31b-it:free`；另有 `~recursive/flint-latest:free` 别名。[动态 API 目录](https://openrouter.ai/api/v1/models)还包含路由器和其他零价条目；不能仅看价格为 0 就断言无需充值或可用于聊天。本轮只核验目录，未用 OpenRouter 账号执行推理。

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
| **ElevenLabs** | TTS、STT、音效等 | 12 月 8 日补核：月度 Free credits，API 扣共享额度，限个人非商用且需署名；STT 小时折算官方内部不一致，详见上方语音专项 | [API 计划](https://elevenlabs.io/pricing/api)、[用途条件](https://elevenlabs.io/text-to-speech) |
| **Deepgram** | STT、TTS、实时 Voice Agent | 12 月 8 日补核：一次性 $200 赠额，当前不过期、入门无需信用卡；不是每月 $200 | [官方价格](https://deepgram.com/pricing) |
| **AssemblyAI** | 预录与流式 STT、音频理解 | 12 月 8 日补核：一次性 $50 音频试用；不含 LLM Gateway，未确认 TTS 覆盖 | [官方试用说明](https://support.assemblyai.com/articles/5370767329-can-i-sign-up-for-free) |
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
