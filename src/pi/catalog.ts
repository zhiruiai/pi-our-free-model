import fs from "node:fs";
import path from "node:path";
import type { Model } from "@earendil-works/pi-ai";
import type { ProviderModelConfig } from "@earendil-works/pi-coding-agent";

export type ProviderChatModelConfig = Extract<ProviderModelConfig, { reasoning: boolean }>;

export const PROVIDER_ID = "our-free-model";
export const PROVIDER_NAME = "Our Free Model";
export const CACHE_FILE = "pi-models.json";
export const FALLBACK_IDS = [
  "deepseek-v4.1-flash-free", "glm-5.3-flash-free", "mimo-v2.6-flash-free",
  "nemotron-3.5-lightning-free", "nemotron-3.5-super-vl-free", "flint-40b-free",
];

export interface CatalogEntry {
  id: string;
  channel?: string;
  name?: string;
  vision?: boolean;
  input?: string[];
  reasoning?: boolean | {
    efforts?: { id: string }[];
    openai_efforts?: { requested: string; outcome: string; applied?: string }[];
    default?: string;
  };
  contextWindow?: number;
  context_window?: number;
  maxOutput?: number;
  max_tokens?: number;
  maxTokens?: number;
  efforts?: string[];
  x_ofm_efforts?: string[];
  canDisableThinking?: boolean;
}

const positive = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.trunc(value) : fallback;

// Cached Pi models do not carry the upstream channel field.
const requiresThinking = (entry: CatalogEntry) => entry.id === "recursive/flint-v1.0:free"
  && (entry.channel === "kilo" || entry.channel === undefined);

export function toPiModel(entry: CatalogEntry): ProviderChatModelConfig {
  const channelReasoning = entry.reasoning && typeof entry.reasoning === "object" ? entry.reasoning : undefined;
  const declared = entry.efforts ?? entry.x_ofm_efforts ?? channelReasoning?.efforts?.map(row => row.id);
  // The public Kilo catalog advertises a generic reasoning toggle for Flint,
  // but the live endpoint requires thinking (verified 2026-11-28). Keep its
  // supported levels while preventing Pi from offering the rejected off value.
  const mandatoryThinking = requiresThinking(entry);
  const efforts = Array.isArray(declared) ? declared.filter(value => typeof value === "string"
    && !(mandatoryThinking && ["disabled", "none", "off"].includes(value))) : undefined;
  const reasoning = typeof entry.reasoning === "boolean" ? entry.reasoning : Boolean(efforts?.length);
  const budgetLadder = efforts?.some(effort => ["light", "balanced", "deep"].includes(effort));
  let thinkingLevelMap: Model<"openai-completions">["thinkingLevelMap"];
  if (reasoning) {
    if (efforts?.length && !budgetLadder) {
      thinkingLevelMap = Object.fromEntries(
        (["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const).map(level => {
          let value = level === "off"
            ? ["disabled", "none", "off"].find(candidate => efforts.includes(candidate))
            : efforts.includes(level) ? level : undefined;
          if (value === undefined && Array.isArray(channelReasoning?.openai_efforts)) {
            const resolution = channelReasoning.openai_efforts.find(row => row.requested === (level === "off" ? "none" : level));
            if (resolution && ["exact", "mapped"].includes(resolution.outcome) && typeof resolution.applied === "string") value = resolution.applied;
          }
          return [level, value ?? null];
        }),
      );
    } else {
      // The upstream's original token-budget ladder: these are real effort IDs.
      thinkingLevelMap = { off: null, minimal: "light", low: "light", medium: "balanced", high: "deep", xhigh: "deep", max: "deep" };
    }
  }
  return {
    id: entry.id,
    name: typeof entry.name === "string" && entry.name ? entry.name : entry.id,
    api: "openai-completions",
    input: entry.vision === true || (Array.isArray(entry.input) && entry.input.includes("image")) ? ["text", "image"] : ["text"],
    reasoning,
    ...(thinkingLevelMap ? { thinkingLevelMap } : {}),
    contextWindow: positive(entry.contextWindow ?? entry.context_window, 131072),
    maxTokens: positive(entry.maxOutput ?? entry.max_tokens ?? entry.maxTokens, 32768),
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    compat: {
      supportsStore: false, supportsDeveloperRole: false, supportsReasoningEffort: true,
      supportsUsageInStreaming: true, maxTokensField: "max_tokens",
    },
  };
}

export function readJson(file: string): unknown {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return undefined; }
}

export async function loadOfflineModels(dataDir: string): Promise<ProviderChatModelConfig[]> {
  const cache = readJson(path.join(dataDir, CACHE_FILE)) as { version?: number; models?: CatalogEntry[] } | undefined;
  if (cache?.version === 1 && Array.isArray(cache.models)) {
    // Rebuild every field: cached metadata must never inject headers or endpoints.
    return cache.models.filter(validEntry).map(entry => {
      const model = toPiModel({ ...entry, maxOutput: entry.maxTokens, vision: Array.isArray(entry.input) && entry.input.includes("image") });
      const savedMap = (entry as ProviderChatModelConfig).thinkingLevelMap;
      if (savedMap && typeof savedMap === "object") {
        model.thinkingLevelMap = Object.fromEntries(Object.entries(savedMap)
          .filter(([key, value]) => ["off", "minimal", "low", "medium", "high", "xhigh", "max"].includes(key)
            && (value === null || typeof value === "string")));
      }
      if (requiresThinking(entry)) model.thinkingLevelMap = { ...model.thinkingLevelMap, off: null };
      return model;
    });
  }
  const moduleUrl = new URL("../../vendor/our-free-model/src/catalog.js", import.meta.url).href;
  const catalog = await import(moduleUrl) as {
    buildCatalog(ids: unknown[]): CatalogEntry[];
    buildEacCatalog(ids: unknown[]): CatalogEntry[];
    reviveKiloCatalog(rows: unknown): CatalogEntry[];
  };
  const stored = readJson(path.join(dataDir, "catalog.json")) as { entries?: unknown[]; sealIds?: unknown[]; kiloRows?: unknown } | undefined;
  return [
    ...catalog.buildCatalog(Array.isArray(stored?.entries) ? stored.entries : FALLBACK_IDS),
    ...catalog.buildEacCatalog(Array.isArray(stored?.sealIds) ? stored.sealIds : []),
    ...catalog.reviveKiloCatalog(stored?.kiloRows),
  ].map(toPiModel);
}

export function validEntry(value: unknown): value is CatalogEntry {
  return typeof value === "object" && value !== null && typeof (value as CatalogEntry).id === "string"
    && (value as CatalogEntry).id.length > 0;
}

export function saveModels(dataDir: string, models: ProviderChatModelConfig[]): void {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const destination = path.join(dataDir, CACHE_FILE);
  const temporary = `${destination}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, JSON.stringify({ version: 1, models }), { mode: 0o600 });
    fs.renameSync(temporary, destination);
  } finally {
    try { fs.unlinkSync(temporary); } catch { /* absent after successful rename */ }
  }
}
