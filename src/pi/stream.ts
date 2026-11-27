import { lazyStream, type Api, type Model, type SimpleStreamOptions, type TranscriptContext } from "@earendil-works/pi-ai";
import { streamSimple } from "@earendil-works/pi-ai/api/openai-completions";
import type { OfmRuntime } from "./runtime.js";

export function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason ?? new Error("请求已取消"));
    signal.addEventListener("abort", abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

export function createStreamSimple(runtime: OfmRuntime) {
  return (model: Model<Api>, context: TranscriptContext, options?: SimpleStreamOptions) => {
    const signal = options?.signal ? AbortSignal.any([options.signal, runtime.signal]) : runtime.signal;
    return lazyStream(model, async () => {
      signal.throwIfAborted();
      const service = await abortable(runtime.ensureStarted(), signal);
      signal.throwIfAborted();
      // The Pi registration key is only a configured-provider marker. Read the real
      // key for each call so rotating it in the dashboard takes effect immediately.
      const localModel: Model<"openai-completions"> = {
        ...model, api: "openai-completions", baseUrl: `${service.url}/v1`,
        headers: Object.fromEntries(Object.entries(model.headers ?? {}).filter(([name]) => !["authorization", "x-api-key"].includes(name.toLowerCase()))),
        compat: {
          supportsStore: false, supportsDeveloperRole: false, supportsReasoningEffort: true,
          supportsUsageInStreaming: true, maxTokensField: "max_tokens",
        },
      };
      const key = runtime.readKey();
      const headers = Object.fromEntries(Object.entries(options?.headers ?? {}).filter(([name]) => !["authorization", "x-api-key"].includes(name.toLowerCase())));
      return streamSimple(localModel, context, {
        ...options, signal, apiKey: key,
        async onPayload(payload, requestModel) {
          // The upstream forwards `user` into its conversation affinity key.
          const request = options?.sessionId && payload !== null && typeof payload === "object" && !Array.isArray(payload)
            ? { ...payload, user: options.sessionId } : payload;
          const replacement = await options?.onPayload?.(request, requestModel);
          return replacement === undefined ? request : replacement;
        },
        // Prevent old model/provider auth headers from overriding the rotated key.
        headers: { ...headers, authorization: `Bearer ${key}` },
      });
    }, undefined, signal);
  };
}
