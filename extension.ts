import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import { createParityFeatures, createLoopResumeController, LOOP_RESUME_PROMPT } from "./src/parity/index.js";
import { loadOfflineModels, PROVIDER_ID, PROVIDER_NAME, type ProviderChatModelConfig } from "./src/pi/catalog.js";
import { OfmRuntime, type RuntimeOptions } from "./src/pi/runtime.js";
import { abortable, createStreamSimple } from "./src/pi/stream.js";

export interface ParityFeatures {
  start(ctx: ExtensionContext): Promise<void> | void;
  stop(): Promise<void> | void;
  command(args: string, ctx: ExtensionCommandContext): Promise<boolean>;
  beforeCommand?(ctx: ExtensionCommandContext): Promise<boolean>;
  loopResume?: ReturnType<typeof createLoopResumeController>;
  menuEntries?: string[];
}

export interface ExtensionOptions extends RuntimeOptions {
  initialModels?: ProviderChatModelConfig[];
  loadModels?: (dataDir: string) => Promise<ProviderChatModelConfig[]>;
  openExternal?: (url: string) => Promise<boolean>;
  createParity?: (pi: ExtensionAPI, controller: OfmRuntime) => Promise<ParityFeatures> | ParityFeatures;
  pollIntervalMs?: number;
}

export const HELP = [
  "/ofm — 打开完整管理界面（渠道登录、账号池、模型工作台、统计、路由、局域网转发、插件市场）",
  "/ofm dashboard — 无界面模式下显示一次性登录链接",
  "/ofm menu — 终端管理菜单",
  "/ofm status | models | refresh | select [模型ID] | start | stop",
  "/ofm news | tour | disclaimer | picks | updates [check|apply|history] | reload | watch [on|off]",
].join("\n");

async function openExternal(url: string): Promise<boolean> {
  const moduleUrl = new URL("./vendor/our-free-model/packages/standalone/open-external.mjs", import.meta.url).href;
  const module = await import(moduleUrl) as { openExternal(url: string): Promise<boolean> };
  return module.openExternal(url);
}

/** Exported factory and dependency seams are also used by integration tests. */
export async function createOfmExtension(pi: ExtensionAPI, options: ExtensionOptions = {}) {
  const controller = new OfmRuntime(options);
  controller.models = options.initialModels ?? await (options.loadModels ?? loadOfflineModels)(controller.dataDir);
  const streamSimple = createStreamSimple(controller);
  let lastCatalog = "";
  let poller: ReturnType<typeof setInterval> | undefined;
  let closed = false;
  const dashboardOffered = new WeakSet<object>();
  let lastRunMessage: AssistantMessage | undefined;
  let resumeTimer: ReturnType<typeof setTimeout> | undefined;

  function publish() {
    const signature = JSON.stringify(controller.models);
    if (signature === lastCatalog) return;
    lastCatalog = signature;
    pi.registerProvider(PROVIDER_ID, {
      name: PROVIDER_NAME,
      // Requests always replace this with the current in-process service address.
      baseUrl: "http://127.0.0.1:1/v1",
      api: "openai-completions",
      apiKey: "pi-our-free-model-local",
      authHeader: true,
      models: controller.models,
      streamSimple,
      async refreshModels({ signal }) {
        if (controller.current) {
          await abortable(controller.current.runtime.refreshCatalog({ probe: false, signal }), signal);
          controller.syncModels();
        }
        return controller.models;
      },
    });
  }
  publish();

  const parity: ParityFeatures = await (options.createParity ?? createParityFeatures)(pi, controller);

  function report(ctx: ExtensionContext, text: string, error = false) {
    const safe = controller.sanitize(text);
    if (ctx.hasUI) ctx.ui.notify(safe, error ? "error" : "info");
    else pi.sendMessage({ customType: "our-free-model", content: safe, display: true });
  }

  async function refreshModels(force = false) {
    const service = await controller.ensureStarted();
    if (force) await service.runtime.refreshCatalog({ probe: false, force: true });
    controller.syncModels();
    publish();
    return controller.models;
  }

  async function dashboard(ctx: ExtensionContext, reveal = false) {
    const service = await controller.ensureStarted();
    const freshBootstrap = !dashboardOffered.has(service)
      && Date.now() - controller.startedAt < 10 * 60_000;
    // The upstream bootstrap is single-use. Replaying it would make even an
    // already authenticated browser enter the expired-link login path.
    const url = freshBootstrap ? service.managementUrl : service.url;
    if (reveal) {
      // Only an explicit /ofm dashboard request may print this credential.
      const message = freshBootstrap
        ? `一次性管理登录链接（请勿分享）：\n${url}`
        : `管理页面：${url}\n已有浏览器会话可直接使用；需重新登录时，点击登录页的本机取令牌入口。`;
      if (ctx.hasUI) ctx.ui.notify(message, "info");
      else pi.sendMessage({ customType: "our-free-model-dashboard", content: message, display: true });
      dashboardOffered.add(service);
      return;
    }
    if (!ctx.hasUI) {
      report(ctx, "完整管理界面已就绪。运行 /ofm dashboard 获取一次性登录链接；/ofm help 查看终端命令。");
      return;
    }
    const opened = await (options.openExternal ?? openExternal)(url);
    if (opened) dashboardOffered.add(service);
    report(ctx, opened ? "已在浏览器打开 Our Free Model 管理界面" : "无法自动打开浏览器。运行 /ofm dashboard 获取一次性登录链接。", !opened);
  }

  async function selectModel(ctx: ExtensionCommandContext, id: string) {
    const models = await refreshModels();
    let selected = id;
    if (!selected && ctx.hasUI) {
      const rows = models.map(model => `${model.name} · ${model.id}`);
      const choice = await ctx.ui.select("Our Free Model — 选择模型", rows);
      if (choice === undefined) return;
      selected = models[rows.indexOf(choice)]?.id ?? "";
    }
    if (!selected) { report(ctx, "用法：/ofm select <模型ID>；/ofm models 查看模型。 "); return; }
    const model = ctx.modelRegistry.find(PROVIDER_ID, selected);
    if (!model || !models.some(candidate => candidate.id === selected)) throw new Error(`未找到模型：${selected}`);
    if (!await pi.setModel(model)) throw new Error("pi 未能切换模型");
    report(ctx, `当前模型：${model.name}`);
  }

  async function command(args: string, ctx: ExtensionCommandContext): Promise<void> {
    try {
      if (await parity.beforeCommand?.(ctx)) return;
      const [action = "", ...rest] = args.trim().split(/\s+/);
      if (action === "" || action === "dashboard") { await dashboard(ctx, action === "dashboard"); return; }
      if (action === "help") { report(ctx, HELP); return; }
      if (action === "status") { report(ctx, controller.status()); return; }
      if (action === "models") {
        const models = await refreshModels();
        report(ctx, models.length ? models.map(model => `${model.id} — ${model.name}`).join("\n") : "当前没有可用模型。运行 /ofm 打开管理界面查看渠道状态。");
        return;
      }
      if (action === "refresh") { const models = await refreshModels(true); report(ctx, `模型目录已刷新：${models.length} 个模型`); return; }
      if (action === "select") { await selectModel(ctx, rest.join(" ")); return; }
      if (action === "start") { await controller.start(); await refreshModels(); report(ctx, controller.status()); return; }
      if (action === "stop") { await controller.stop(); report(ctx, "Our Free Model 已停止"); return; }
      if (action === "menu") {
        if (!ctx.hasUI) { report(ctx, HELP); return; }
        const actions: Record<string, string> = {
          "打开完整管理界面": "", "查看状态": "status", "模型列表": "models",
          "选择模型": "select", "刷新模型目录": "refresh", "公告中心": "news",
          "首次使用向导": "tour", "免责声明": "disclaimer", "插件更新": "updates",
          "重新加载扩展": "reload", "启动服务": "start", "停止服务": "stop", "帮助": "help",
        };
        const choice = await ctx.ui.select("Our Free Model", Object.keys(actions));
        if (choice) await command(actions[choice]!, ctx);
        return;
      }
      if (await parity.command(args, ctx)) return;
      report(ctx, `未知命令：${action}\n${HELP}`, true);
    } catch (error) { report(ctx, `Our Free Model：${controller.sanitize(error)}`, true); }
  }

  pi.registerCommand("ofm", {
    description: "Our Free Model — 免费模型、完整管理界面和插件设置",
    handler: command,
    getArgumentCompletions(prefix) {
      return ["dashboard", "menu", "status", "models", "refresh", "select", "start", "stop", "help", "news", "tour", "disclaimer", "picks", "updates", "reload", "watch"]
        .filter(value => value.startsWith(prefix)).map(value => ({ value, label: value }));
    },
  });

  pi.on("session_start", async (_event, ctx) => {
    try {
      await controller.start();
      if (closed) return;
      await refreshModels();
      clearInterval(poller);
      poller = setInterval(() => {
        try { controller.syncModels(); publish(); } catch { /* retain last known catalogue */ }
      }, options.pollIntervalMs ?? 3000);
      poller.unref();
    } catch (error) { report(ctx, `Our Free Model 启动失败：${controller.sanitize(error)}。可运行 /ofm start 重试。`, true); }
    try { await parity.start(ctx); }
    catch (error) { report(ctx, `Our Free Model 附加功能：${controller.sanitize(error)}`, true); }
  });

  pi.on("input", (event, ctx) => {
    if (event.source !== "extension" || event.text !== LOOP_RESUME_PROMPT) {
      parity.loopResume?.observeInput(ctx.sessionManager.getSessionId());
    }
  });

  pi.on("agent_end", (event) => {
    lastRunMessage = event.messages.findLast((message): message is AssistantMessage => message.role === "assistant");
  });

  pi.on("agent_settled", (event, ctx) => {
    const loop = parity.loopResume;
    if (!loop || closed) return;
    const sessionId = ctx.sessionManager.getSessionId();
    clearTimeout(resumeTimer);
    if (event.aborted || lastRunMessage?.provider !== PROVIDER_ID) { loop.cancelPending(sessionId); return; }
    const message = lastRunMessage;
    const visible = message.content.some(block => block.type === "toolCall" || (block.type === "text" && block.text.length > 0));
    loop.observeFailure(sessionId, message, visible);
    // Settlement happens after Pi has exhausted its own retry and compaction paths.
    // Yield once so the host can finish clearing its active-run state.
    resumeTimer = setTimeout(() => {
      if (closed || controller.signal.aborted) return;
      void loop.resumeIfIdle(sessionId, {
        isIdle: () => ctx.isIdle(), hasPendingMessages: () => ctx.hasPendingMessages(),
        deliver: prompt => pi.sendUserMessage(prompt, { deliverAs: "followUp" }),
      }).catch(error => report(ctx, `Our Free Model 自动续跑：${controller.sanitize(error)}`, true));
    }, 0);
    resumeTimer.unref();
  });

  pi.on("session_shutdown", async () => {
    if (closed) return;
    closed = true;
    clearInterval(poller);
    clearTimeout(resumeTimer);
    try { await parity.stop(); }
    finally { await controller.shutdown(); }
  });

  return { controller, refreshModels, command, parity };
}

export default async function (pi: ExtensionAPI): Promise<void> {
  await createOfmExtension(pi);
}
