import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { readJson, saveModels, toPiModel, validEntry, type CatalogEntry, type ProviderChatModelConfig } from "./catalog.js";

export interface StandaloneService {
  url: string;
  managementUrl: string;
  port: number;
  ready: Promise<unknown>;
  runtime: {
    catalog: CatalogEntry[];
    publicModelRows(): CatalogEntry[];
    state(): { settings: Record<string, unknown> & { enabled?: boolean }; catalog?: CatalogEntry[] };
    refreshCatalog(options?: { probe?: boolean; force?: boolean; report?: boolean; signal?: AbortSignal }): Promise<unknown>;
    [key: string]: unknown;
  };
  close(): Promise<void>;
  [key: string]: unknown;
}

export interface StartOptions {
  dataDir: string;
  host: string;
  port?: number;
  logger: { warn(...messages: unknown[]): void; error(...messages: unknown[]): void; info(...messages: unknown[]): void; log(...messages: unknown[]): void };
}

export interface RuntimeOptions {
  dataDir?: string;
  port?: number;
  startService?: (options: StartOptions) => Promise<StandaloneService>;
  persistModels?: (dataDir: string, models: ProviderChatModelConfig[]) => void;
}

export function resolvePort(value: string | number | undefined = process.env.PI_OFM_PORT): number | undefined {
  if (value === undefined || (typeof value === "string" && value.trim() === "")) return undefined;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("PI_OFM_PORT 必须是 0 到 65535 的整数");
  return port;
}

export function resolveDataDir(env = process.env): string {
  const configured = env.PI_OFM_HOME?.trim() || env.OFM_HOME?.trim();
  return canonicalPath(configured ? path.resolve(configured) : path.join(os.homedir(), ".pi", "agent", "our-free-model"));
}

/** Resolve existing ancestors too, including macOS /var and /tmp aliases. */
export function canonicalPath(value: string): string {
  const absolute = path.resolve(value);
  let ancestor = absolute;
  const tail: string[] = [];
  while (!fs.existsSync(ancestor) && path.dirname(ancestor) !== ancestor) {
    tail.unshift(path.basename(ancestor));
    ancestor = path.dirname(ancestor);
  }
  try { return path.join(fs.realpathSync.native(ancestor), ...tail); }
  catch { return absolute; }
}

async function defaultStart(options: StartOptions): Promise<StandaloneService> {
  const moduleUrl = new URL("../../vendor/our-free-model/packages/standalone/service.mjs", import.meta.url).href;
  const module = await import(moduleUrl) as { startStandalone(options: StartOptions): Promise<StandaloneService> };
  return module.startStandalone(options);
}

/** A session owns its service. No process, timer or socket is created by construction. */
export class OfmRuntime {
  readonly dataDir: string;
  models: ProviderChatModelConfig[] = [];
  private service?: StandaloneService;
  private serviceStartedAt = 0;
  private starting?: Promise<StandaloneService>;
  private closing?: Promise<void>;
  private disposed = false;
  private manuallyStopped = false;
  private lifetime = new AbortController();
  private lastWarning = "";
  private lastSavedModels = "";

  constructor(private readonly options: RuntimeOptions = {}) {
    this.dataDir = options.dataDir ? canonicalPath(options.dataDir) : resolveDataDir();
  }

  get signal(): AbortSignal { return this.lifetime.signal; }
  get current(): StandaloneService | undefined { return this.service; }
  get startedAt(): number { return this.serviceStartedAt; }

  sanitize(value: unknown): string {
    let message = value instanceof Error ? value.message : String(value);
    const key = this.readKey(false);
    if (key) message = message.replaceAll(key, "[redacted]");
    return message.replace(/#login=[^\s)]+/g, "#login=[redacted]")
      .replace(/(Bearer\s+)[^\s]+/gi, "$1[redacted]");
  }

  readKey(required = true): string {
    const settings = readJson(path.join(this.dataDir, "settings.json")) as { forwardKey?: unknown } | undefined;
    const key = typeof settings?.forwardKey === "string" ? settings.forwardKey : "";
    if (!key && required) throw new Error("Our Free Model 的本地服务尚未生成 API Key");
    return key;
  }

  async ensureStarted(): Promise<StandaloneService> {
    if (this.closing) await this.closing;
    if (this.disposed) throw new Error("Our Free Model 会话已经关闭");
    if (this.manuallyStopped) throw new Error("Our Free Model 已停止；运行 /ofm start 启动");
    if (this.service) return this.service;
    if (this.starting) return this.starting;
    const warn = (...values: unknown[]) => { this.lastWarning = this.sanitize(values.join(" ")); };
    const pending = (async () => {
      const port = resolvePort(this.options.port ?? process.env.PI_OFM_PORT);
      const service = await (this.options.startService ?? defaultStart)({
        dataDir: this.dataDir, host: "127.0.0.1", ...(port === undefined ? {} : { port }),
        logger: { warn, error: warn, info() {}, log() {} },
      });
      if (this.disposed || this.manuallyStopped) {
        await service.close();
        throw new Error("Our Free Model 启动已取消");
      }
      this.service = service;
      this.serviceStartedAt = Date.now();
      // Model listing failures retain the upstream cache and do not break Pi startup.
      void service.ready.then(() => this.syncModels()).catch(warn);
      this.syncModels();
      return service;
    })();
    this.starting = pending;
    try { return await pending; }
    finally { if (this.starting === pending) this.starting = undefined; }
  }

  async start(): Promise<StandaloneService> {
    if (this.closing) await this.closing;
    if (this.disposed) throw new Error("Our Free Model 会话已经关闭");
    this.manuallyStopped = false;
    if (this.lifetime.signal.aborted) this.lifetime = new AbortController();
    return this.ensureStarted();
  }

  stop(): Promise<void> {
    this.manuallyStopped = true;
    this.lifetime.abort(new Error("Our Free Model 已停止"));
    if (this.closing) return this.closing;
    const closing = (async () => {
      try { await this.starting; } catch { /* startup cancellation owns its cleanup */ }
      const service = this.service;
      this.service = undefined;
      this.serviceStartedAt = 0;
      await service?.close();
    })();
    this.closing = closing;
    void closing.finally(() => { if (this.closing === closing) this.closing = undefined; }).catch(() => {});
    return closing;
  }

  shutdown(): Promise<void> { this.disposed = true; return this.stop(); }

  syncModels(): ProviderChatModelConfig[] {
    const service = this.service;
    if (!service) return this.models;
    const advertised = new Map(service.runtime.publicModelRows().filter(validEntry).map(row => [row.id, row]));
    const seen = new Set<string>();
    this.models = service.runtime.catalog.filter(validEntry).filter(entry => {
      if (!advertised.has(entry.id) || seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    })
      .map(entry => toPiModel({ ...advertised.get(entry.id), ...entry }));
    const signature = JSON.stringify(this.models);
    try {
      if (signature !== this.lastSavedModels) {
        (this.options.persistModels ?? saveModels)(this.dataDir, this.models);
        this.lastSavedModels = signature;
      }
    }
    catch { this.lastWarning = "无法保存 pi 模型目录缓存"; }
    return this.models;
  }

  status(): string {
    return [
      `Our Free Model：${this.service ? "运行中" : this.starting ? "启动中" : "已停止"}`,
      `模型：${this.models.length}`,
      ...(this.service ? [`本地网关：${this.service.url}/v1`] : []),
      `数据目录：${this.dataDir}`,
      ...(this.lastWarning ? [`最近提示：${this.lastWarning}`] : []),
    ].join("\n");
  }
}
