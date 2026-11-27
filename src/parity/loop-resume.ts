/** Pi equivalent of upstream channel-pack/src/loop-recovery.ts. */
export const LOOP_RESUME_PROMPT = '继续未完成的任务。上一轮你的思考陷入了重复（同一段推理反复出现）'
  + '而被中止 —— 请换一种思路，不要重复刚才那段推理，直接推进任务。';

export function resolveLoopResumePolicy(env: NodeJS.ProcessEnv = process.env) {
  const flag = env.PI_OFM_LOOP_AUTO_RESUME ?? env.DSH_REASONING_LOOP_AUTO_RESUME;
  const raw = env.PI_OFM_LOOP_AUTO_RESUME_MAX ?? env.DSH_REASONING_LOOP_AUTO_RESUME_MAX;
  const number = raw?.trim() ? Number(raw) : 2;
  return {
    enabled: !['0', 'false', 'off', 'no'].includes(String(flag ?? '').trim().toLowerCase()),
    maxResumes: Number.isInteger(number) && number >= 0 ? Math.min(number, 10) : 2,
  };
}

export function isReasoningLoopFailure(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as { code?: unknown; errorMessage?: unknown; message?: unknown };
  if (value.code === 'REASONING_LOOP') return true;
  const message = typeof value.errorMessage === 'string' ? value.errorMessage : value.message;
  if (typeof message !== 'string') return false;
  if (/\bREASONING_LOOP\b/.test(message)) return true;

  // The standalone channel Worker serializes only error.message/statusCode;
  // forwardFailure then classifies that as a generic upstream error. Its
  // original REASONING_LOOP code cannot survive that path. Recognize ONLY the
  // diagnostic emitted by vendor/channel-pack/src/sse.ts reasoningLoopFailure,
  // including both fixed boundaries and the invariant budget explanation.
  const canonicalDiagnostic = (text: string) => /^模型(?:思考|正文)陷入病态重复，已中止本轮（\*\*不是\*\*输出 token 上限）。/.test(text)
    && text.includes('额度没有占满，可以直接继续任务。')
    && text.endsWith('若继续后再次陷入同一循环，建议降低思考档位或更换模型。');
  const text = message.trim();
  if (canonicalDiagnostic(text)) return true;
  // OpenAI SDK's message is either "502 <message>" or pi-ai's normalized
  // "502: <JSON body>". Inspect the actual message field, never a generic
  // substring in unrelated explanatory text.
  const withoutStatus = text.replace(/^\d{3}(?::)?\s+/, '');
  if (canonicalDiagnostic(withoutStatus)) return true;
  try {
    const payload = JSON.parse(withoutStatus) as { message?: unknown; error?: { message?: unknown } };
    const detail = payload?.error?.message ?? payload?.message;
    return typeof detail === 'string' && canonicalDiagnostic(detail.trim());
  } catch { return false; }
}

export function createLoopResumeController(policy = resolveLoopResumePolicy()) {
  const states = new Map<string, { attempts: number; pending: boolean }>();
  return {
    observeFailure(sessionId: string, error: unknown, hasVisibleOutput = false) {
      const state = states.get(sessionId) ?? { attempts: 0, pending: false };
      if (!policy.enabled || hasVisibleOutput || !isReasoningLoopFailure(error)) {
        state.attempts = 0;
        state.pending = false;
      } else {
        state.attempts++;
        state.pending = true;
      }
      states.set(sessionId, state);
    },
    async resumeIfIdle(sessionId: string, host: {
      isIdle(): boolean;
      hasPendingMessages(): boolean;
      deliver(prompt: string): void | Promise<void>;
    }): Promise<boolean> {
      const state = states.get(sessionId);
      if (!state?.pending) return false;
      state.pending = false;
      if (state.attempts > policy.maxResumes || !host.isIdle() || host.hasPendingMessages()) return false;
      await host.deliver(LOOP_RESUME_PROMPT);
      return true;
    },
    observeInput(sessionId: string) { states.delete(sessionId); },
    cancelPending(sessionId: string) { const state = states.get(sessionId); if (state) state.pending = false; },
    forget(sessionId: string) { states.delete(sessionId); },
    attemptsOf(sessionId: string) { return states.get(sessionId)?.attempts ?? 0; },
    clear() { states.clear(); },
  };
}
