import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createLoopResumeController } from './loop-resume.js';

export { createLoopResumeController, isReasoningLoopFailure, LOOP_RESUME_PROMPT, resolveLoopResumePolicy } from './loop-resume.js';

export const PI_PACKAGE_SOURCE = 'git:github.com/zhiruiai/pi-our-free-model';
export const WALKTHROUGH_VERSION = '2026-10-17.3-pi.1';
const PACKAGE_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const execFileAsync = promisify(execFile);

type NotificationKind = 'info' | 'warning' | 'error';
export interface ParityContext {
  ui: {
    notify(message: string, kind?: NotificationKind): void;
    confirm?(title: string, message: string): Promise<boolean>;
    select?(title: string, options: string[]): Promise<string | undefined>;
  };
  hasUI?: boolean;
  isIdle?(): boolean;
  hasPendingMessages?(): boolean;
  reload?(): Promise<void>;
}
interface ParityPi {
  sendMessage?(message: { customType: string; content: string; display: boolean; details?: unknown }, options?: { triggerTurn?: boolean }): void | Promise<void>;
  sendUserMessage?(message: string, options?: { deliverAs?: 'followUp' | 'steer' }): void | Promise<void>;
}
interface ParityController {
  dataDir: string;
  ensureStarted(): Promise<{
    runtime: { state(): { settings: Record<string, unknown> }; catalog?: unknown[] };
    url: string;
  }>;
}
interface FeedItem { id: string; title: string; html: string; level: string; acked?: boolean; muted?: boolean; holdSeconds?: number; link?: { url: string; label?: string } }
interface FeedView { items: FeedItem[]; unread: number; fetchedAt: number; source: string; error: string }
interface UpdateState { current: string; latest: string; available: boolean; checkedAt: number; notes: string; url: string; error: string; phase: 'idle' | 'checking' | 'updating'; restartRequired: boolean }
interface UpdateHistory { at: number; from: string; to: string; ok: boolean; error?: string }
interface LocalState {
  announcementAck?: string;
  announcementsAcked?: string[];
  disclaimerAck?: number;
  notifyOs?: boolean;
  autoReloadWatch?: boolean;
  updateCheckHours?: number;
  feedPollMinutes?: number;
  feedUrl?: string;
  updateNotifiedFor?: string;
  updateHistory?: UpdateHistory[];
}
export interface ParityOptions {
  version?: string;
  pkgDir?: string;
  fetchImpl?: typeof fetch;
  /** Injected by tests or a pi launcher that is not available on PATH. */
  runPiUpdate?: () => Promise<unknown>;
  systemNotify?: (title: string, message: string) => Promise<unknown>;
  feedSources?: string[];
  watchIntervalMs?: number;
  log?: (message: string) => void;
}

/** No HTML or terminal control sequences from a remote feed reach the TUI. */
export function plainAnnouncement(html: string): string {
  return html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\s*(?:br|\/p|\/div|\/li|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:nbsp|amp|lt|gt|quot|apos);/g, value => ({ '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" })[value] ?? value)
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, raw: string) => {
      const point = raw.toLowerCase().startsWith('x') ? parseInt(raw.slice(1), 16) : Number(raw);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
    })
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '')
    .replace(/\n{3,}/g, '\n\n').trim();
}

/** Fixed executables and argv: feed text is never interpreted by a shell. */
export async function sendSystemNotification(title: string, body: string): Promise<void> {
  const safeTitle = plainAnnouncement(title).slice(0, 200);
  const safeBody = plainAnnouncement(body).slice(0, 500);
  if (process.platform === 'darwin') {
    const appleString = (value: string) => '"' + value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]/g, ' ') + '"';
    await execFileAsync('/usr/bin/osascript', ['-e', `display notification ${appleString(safeBody)} with title ${appleString(safeTitle)}`], { timeout: 5000 });
  } else if (process.platform === 'linux') {
    await execFileAsync('notify-send', ['--app-name=Our Free Model', '--', safeTitle, safeBody], { timeout: 5000 });
  } else if (process.platform === 'win32') {
    const xml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!);
    const payload = `<toast><visual><binding template="ToastGeneric"><text>${xml(safeTitle)}</text><text>${xml(safeBody)}</text></binding></visual></toast>`;
    const base64 = Buffer.from(payload).toString('base64');
    const script = '[Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]>$null;'
      + '[Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom.XmlDocument,ContentType=WindowsRuntime]>$null;'
      + `$x=New-Object Windows.Data.Xml.Dom.XmlDocument;$x.LoadXml([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${base64}')));`
      + '[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("Pi Our Free Model").Show([Windows.UI.Notifications.ToastNotification]::new($x))';
    await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { timeout: 5000, windowsHide: true });
  }
}

export async function createParityFeatures(pi: ParityPi, controller: ParityController, options: ParityOptions = {}) {
  const pkgDir = options.pkgDir ?? PACKAGE_ROOT;
  const version = options.version ?? JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8')).version as string;
  const vendorRoot = new URL('../../vendor/our-free-model/src/', import.meta.url);
  // Keep the vendored JS unchanged; its public exports supply the behavior.
  const [feedModule, picksModule, disclaimerModule, semverModule] = await Promise.all([
    import(new URL('feed.js', vendorRoot).href), import(new URL('picks.js', vendorRoot).href),
    import(new URL('disclaimer.js', vendorRoot).href), import(new URL('semver.js', vendorRoot).href),
  ]);
  const stateFile = path.join(controller.dataDir, 'pi-parity.json');
  let state: LocalState = {};
  try { const saved: unknown = JSON.parse(fs.readFileSync(stateFile, 'utf8')); if (saved && typeof saved === 'object' && !Array.isArray(saved)) state = saved as LocalState; } catch { /* first run */ }
  let upstreamSettings: Record<string, unknown> = {};
  let context: ParityContext | undefined;
  let stopped = false;
  let started = false;
  let feedTimer: ReturnType<typeof setTimeout> | undefined;
  let updateTimer: ReturnType<typeof setTimeout> | undefined;
  let firstFeed: ReturnType<typeof setTimeout> | undefined;
  let firstUpdate: ReturnType<typeof setTimeout> | undefined;
  const settings = () => ({ ...upstreamSettings, ...state });
  const log = options.log ?? (() => {});
  const persist = (patch: Partial<LocalState>) => {
    const next = { ...state, ...patch };
    fs.mkdirSync(controller.dataDir, { recursive: true, mode: 0o700 });
    const temp = `${stateFile}.${process.pid}.tmp`;
    fs.writeFileSync(temp, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
    fs.renameSync(temp, stateFile);
    state = next;
  };
  const notify = (text: string, kind: NotificationKind = 'info') => {
    if (stopped || !context) return;
    const safe = plainAnnouncement(text);
    if (context.hasUI === false && pi.sendMessage) {
      void Promise.resolve(pi.sendMessage({ customType: 'our-free-model-notice', content: safe, display: true }, { triggerTurn: false })).catch(log);
    } else context.ui.notify(safe, kind);
  };
  const systemNotify = async (title: string, body: string) => {
    if (settings().notifyOs !== true || stopped) return;
    try { await (options.systemNotify ?? sendSystemNotification)(title, body); }
    catch (error) { log(`system notification failed: ${String(error)}`); }
  };
  const feed = new feedModule.AnnouncementFeed({
    settings, cacheFile: path.join(controller.dataDir, 'feed.json'), log,
    ...(options.feedSources ? { defaultSources: options.feedSources } : {}),
    onArrival: (items: FeedItem[]) => {
      for (const item of items) {
        notify(`新公告 [${item.level}] ${item.title}`, item.level === 'urgent' || item.level === 'warn' ? 'warning' : 'info');
        void systemNotify('Our Free Model 新公告', item.title);
      }
    },
  });
  feed.load();
  const picks = picksModule.createPickStats({ cacheFile: path.join(controller.dataDir, 'picks.json'), ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}), log });
  const ackedIds = () => new Set(Array.isArray(state.announcementsAcked) ? state.announcementsAcked : []);
  const announcements = {
    view(): FeedView { return feed.view({ ackedIds: ackedIds() }); },
    async refresh(): Promise<FeedView> { await feed.poll(); return announcements.view(); },
    markRead(id: string): FeedView {
      const ids = ackedIds();
      if (id === 'all') for (const item of announcements.view().items) ids.add(item.id);
      else {
        if (!announcements.view().items.some(item => item.id === id)) throw new Error(`公告不存在：${id}`);
        ids.add(id);
      }
      persist({ announcementsAcked: [...ids] });
      return announcements.view();
    },
    setSystemNotifications(enabled: boolean) { persist({ notifyOs: enabled }); },
    get systemNotifications() { return settings().notifyOs === true; },
  };
  const walkthrough = {
    version: WALKTHROUGH_VERSION,
    get acknowledged() { return state.announcementAck === WALKTHROUGH_VERSION; },
    acknowledge() { persist({ announcementAck: WALKTHROUGH_VERSION }); },
    pages(modelIds: string[] = []) {
      return [
        { title: '前言', body: '安装后通过 pi 的 /model 选择 Our Free Model。匿名免费渠道无需填写 API Key；账号渠道与 EAC 仍须按上游规则授权。模型与免费额度由上游决定。' },
        { title: '新模型上线', body: '上游原有免费模型、Kilo、EAC 与全部账号渠道通过同一个核心接入。模型、能力与可用状态跟随上游清单更新。' },
        { title: '模型清单', body: modelIds.length ? modelIds.slice(0, 8).join('\n') : '使用 /ofm models 查看清单，/ofm refresh 刷新，/ofm 打开完整本机控制台。' },
        { title: '使用步骤', body: '在 /model 中选模型；用 pi 思考档位控制推理。控制台管理账号、模型开关、探测与API接入。地区受限模型保留原有探测和筛选规则。' },
        { title: '功能介绍', body: '保留模型清单、账号池与轮换、EAC、聚合路由、Token优化、断流恢复、用量与性能统计、OpenAI/Anthropic/Gemini网关和可选LAN中继。数据保存于本机，推理请求发送给所选上游。' },
        { title: '公告与升级', body: '使用 /ofm news 查看公告，/ofm news notify on 开启系统通知。/ofm updates 检查本pi包更新，/ofm updates apply 交由pi更新；/ofm reload 重载，/ofm watch on 监听源码变化。' },
      ];
    },
  };
  let updateState: UpdateState = { current: version, latest: '', available: false, checkedAt: 0, notes: '', url: 'https://github.com/zhiruiai/pi-our-free-model', error: '', phase: 'idle', restartRequired: false };
  let updateFlight: Promise<UpdateState> | undefined;
  let applyFlight: Promise<UpdateState> | undefined;
  const fetchImpl = options.fetchImpl ?? fetch;
  const updates = {
    status(): UpdateState { return { ...updateState }; },
    history(): UpdateHistory[] { return [...(state.updateHistory ?? [])]; },
    check(): Promise<UpdateState> {
      if (updateFlight) return updateFlight;
      updateState = { ...updateState, phase: 'checking', error: '' };
      updateFlight = (async () => {
        try {
          const headers = { accept: 'application/vnd.github+json', 'user-agent': `pi-our-free-model/${version}` };
          const release = await fetchImpl('https://api.github.com/repos/zhiruiai/pi-our-free-model/releases/latest', { headers, signal: AbortSignal.timeout(15_000), redirect: 'error' });
          let latest: string;
          let notes = '';
          let url = updateState.url;
          if (release.status === 404) {
            const response = await fetchImpl('https://api.github.com/repos/zhiruiai/pi-our-free-model/contents/package.json', { headers: { ...headers, accept: 'application/vnd.github.raw+json' }, signal: AbortSignal.timeout(15_000), redirect: 'error' });
            if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`);
            const pkg = await response.json() as { version?: unknown };
            latest = String(pkg.version ?? '');
          } else {
            if (!release.ok) throw new Error(`GitHub HTTP ${release.status}`);
            const row = await release.json() as { tag_name?: unknown; body?: unknown; html_url?: unknown };
            latest = String(row.tag_name ?? '').replace(/^v/, '');
            notes = plainAnnouncement(String(row.body ?? '')).slice(0, 10_000);
            const candidate = String(row.html_url ?? '');
            if (candidate.startsWith('https://github.com/zhiruiai/pi-our-free-model/')) url = candidate;
          }
          if (!semverModule.parseVersion(latest)) throw new Error('GitHub返回的版本号无效');
          const available = semverModule.compareVersions(latest, version) > 0;
          updateState = { ...updateState, latest, notes, url, available, checkedAt: Date.now(), error: '', phase: 'idle' };
          if (available && state.updateNotifiedFor !== latest) {
            persist({ updateNotifiedFor: latest });
            notify(`Our Free Model 可升级到 ${latest}（当前 ${version}）：/ofm updates apply`);
            void systemNotify('Our Free Model 更新', `可升级到 ${latest}（当前 ${version}）`);
          }
        } catch (error) { updateState = { ...updateState, error: String(error), checkedAt: Date.now(), phase: 'idle' }; }
        return updates.status();
      })().finally(() => { updateFlight = undefined; });
      return updateFlight;
    },
    apply(): Promise<UpdateState> {
      if (applyFlight) return applyFlight;
      updateState = { ...updateState, phase: 'updating', error: '' };
      applyFlight = (async () => {
        let failure: string | undefined;
        try {
          // Pi owns the package checkout. Never run the upstream DSH updater:
          // its signed manifest targets index.js and would destroy this port.
          const result = await (options.runPiUpdate ?? (() => execFileAsync('pi', ['update', PI_PACKAGE_SOURCE], { timeout: 180_000, maxBuffer: 1024 * 1024, windowsHide: true })))();
          if (result && typeof result === 'object') {
            const outcome = result as { code?: unknown; exitCode?: unknown; stderr?: unknown };
            const code = outcome.exitCode ?? outcome.code;
            if (typeof code === 'number' && code !== 0) throw new Error(`pi update exited ${code}: ${String(outcome.stderr ?? '')}`);
          }
          updateState = { ...updateState, restartRequired: true, phase: 'idle' };
        } catch (error) {
          failure = String(error);
          updateState = { ...updateState, error: failure, phase: 'idle' };
        }
        persist({ updateHistory: [...(state.updateHistory ?? []), { at: Date.now(), from: version, to: updateState.latest || 'package source', ok: !failure, ...(failure ? { error: failure } : {}) }].slice(-20) });
        return updates.status();
      })().finally(() => { applyFlight = undefined; });
      return applyFlight;
    },
  };

  let watchTimer: ReturnType<typeof setInterval> | undefined;
  let watchPending = false;
  let watchSnapshot = '';
  const sourceSnapshot = () => {
    const rows: string[] = [];
    const walk = (file: string) => {
      if (!fs.existsSync(file)) return;
      const stat = fs.statSync(file);
      if (stat.isDirectory()) {
        for (const entry of fs.readdirSync(file).sort()) {
          if (!['node_modules', '.git', 'vendor', 'dist'].includes(entry)) walk(path.join(file, entry));
        }
      } else if (/\.(?:ts|js|mjs|json)$/.test(file)) rows.push(`${file}:${stat.size}:${stat.mtimeMs}`);
    };
    for (const name of ['src', 'extension.ts', 'extensions', 'package.json']) walk(path.join(pkgDir, name));
    return rows.join('\n');
  };
  const watcher = {
    get enabled() { return settings().autoReloadWatch === true; },
    get pending() { return watchPending; },
    setEnabled(enabled: boolean) {
      persist({ autoReloadWatch: enabled });
      if (watchTimer) clearInterval(watchTimer);
      watchTimer = undefined;
      watchSnapshot = sourceSnapshot();
      if (!enabled || stopped) return;
      watchTimer = setInterval(() => {
        try {
          const snapshot = sourceSnapshot();
          if (snapshot !== watchSnapshot) {
            watchSnapshot = snapshot;
            watchPending = true;
            notify('Our Free Model 文件已变化；下次 /ofm 命令会在空闲时重载，或执行 /reload。');
          }
        } catch (error) { log(`file watcher: ${String(error)}`); }
      }, options.watchIntervalMs ?? 2000);
      watchTimer.unref();
    },
    async reload(ctx: ParityContext) {
      if (!ctx.reload) throw new Error('此pi上下文未提供重载；请使用pi的 /reload。');
      if (ctx.isIdle && !ctx.isIdle()) throw new Error('请等待当前模型调用结束后重载。');
      const pending = watchPending;
      watchPending = false;
      try { await ctx.reload(); }
      catch (error) { watchPending = pending; throw error; }
    },
  };
  const loopResume = createLoopResumeController();
  const show = async (content: string, ctx: ParityContext, details?: unknown) => {
    content = content.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '');
    if (pi.sendMessage) await pi.sendMessage({ customType: 'our-free-model', content, display: true, details }, { triggerTurn: false });
    else ctx.ui.notify(content);
  };
  const minutePeriod = () => {
    const value = Number(settings().feedPollMinutes);
    return (Number.isFinite(value) && value > 0 ? Math.max(5, Math.min(value, 7 * 24 * 60)) : 30) * 60_000;
  };
  const scheduleFeed = () => { feedTimer = setTimeout(() => { void announcements.refresh().finally(() => { if (!stopped) scheduleFeed(); }); }, minutePeriod()); feedTimer.unref(); };
  const scheduleUpdate = () => {
    const hours = Number(settings().updateCheckHours ?? 6);
    if (!(hours > 0) || !Number.isFinite(hours) || stopped) return;
    updateTimer = setTimeout(() => { void updates.check().finally(() => { if (!stopped) scheduleUpdate(); }); }, Math.max(1, Math.min(hours, 24 * 7)) * 3_600_000);
    updateTimer.unref();
  };
  return {
    announcements, walkthrough, updates, watcher, loopResume, picks,
    menuEntries: ['news', 'tour', 'disclaimer', 'picks', 'updates', 'reload', 'watch'],
    async start(ctx: ParityContext) {
      context = ctx;
      stopped = false;
      if (started) return;
      started = true;
      try { upstreamSettings = (await controller.ensureStarted()).runtime.state().settings; } catch (error) { log(String(error)); }
      if (!walkthrough.acknowledged) notify('Our Free Model 首次使用导览：/ofm tour（阅读后确认，本提示不影响推理）。');
      if (watcher.enabled) watcher.setEnabled(true);
      firstFeed = setTimeout(() => { void announcements.refresh(); }, 12_000); firstFeed.unref();
      if (Number(settings().updateCheckHours ?? 6) > 0) { firstUpdate = setTimeout(() => { void updates.check(); }, 40_000); firstUpdate.unref(); }
      scheduleFeed(); scheduleUpdate();
    },
    stop() {
      stopped = true; started = false; context = undefined;
      for (const timer of [feedTimer, updateTimer, firstFeed, firstUpdate, watchTimer]) if (timer) clearTimeout(timer);
      loopResume.clear();
    },
    /** Reload only from a fresh, user-initiated pi command context. */
    async beforeCommand(ctx: ParityContext): Promise<boolean> {
      if (!watchPending || !watcher.enabled || !ctx.reload || (ctx.isIdle && !ctx.isIdle())) return false;
      await watcher.reload(ctx);
      return true;
    },
    async command(args: string, ctx: ParityContext): Promise<boolean> {
      context = ctx;
      const [command, action, value] = args.trim().split(/\s+/);
      if (!['news', 'tour', 'disclaimer', 'picks', 'updates', 'reload', 'watch'].includes(command ?? '')) return false;
      if (command === 'news') {
        if (action === 'notify') {
          if (value !== 'on' && value !== 'off') throw new Error('用法：/ofm news notify on|off');
          announcements.setSystemNotifications(value === 'on');
          notify(`系统通知已${value === 'on' ? '开启' : '关闭'}`);
        } else if (action === 'read' && value) { announcements.markRead(value); notify('公告已标记为已读。'); }
        else if (action === 'all') { announcements.markRead('all'); notify('公告已全部标记为已读。'); }
        else if (action && action !== 'refresh') throw new Error('用法：/ofm news [refresh|read <id>|all|notify on|off]');
        else {
          const view = action === 'refresh' ? await announcements.refresh() : announcements.view();
          const lines = [`公告中心 · ${view.unread} 条未读${view.error ? `\n拉取失败，显示缓存：${view.error}` : ''}`,
            ...view.items.map(item => `[${item.acked ? '已读' : '未读'} · ${item.level}${item.muted ? ' · 缓存已过期' : ''}] ${plainAnnouncement(item.title)} (${item.id})\n${plainAnnouncement(item.html)}${item.link ? `\n${item.link.url}` : ''}`)];
          await show(lines.join('\n\n'), ctx, view);
        }
      } else if (command === 'tour') {
        if (action === 'ack') walkthrough.acknowledge();
        else {
          const pages = walkthrough.pages();
          await show(pages.map((page, index) => `${index + 1}/${pages.length} ${page.title}\n${page.body}`).join('\n\n'), ctx);
          if (ctx.hasUI !== false && ctx.ui.confirm && await ctx.ui.confirm('首次使用导览', '已阅读全部导览，今后不再提醒？')) walkthrough.acknowledge();
        }
      } else if (command === 'disclaimer') {
        const copy = disclaimerModule.DISCLAIMER;
        await show(`${copy.title}\n\n${copy.intro}\n\n${copy.sections.map((section: { heading: string; body: string }) => `${section.heading}\n${section.body}`).join('\n\n')}`, ctx, copy);
        if (action === 'ack') persist({ disclaimerAck: disclaimerModule.DISCLAIMER_VERSION });
      } else if (command === 'picks') {
        const view = action === 'refresh' ? await picks.refresh() : await picks.view();
        await show(view.repos.map((row: { repo: string; stars?: number; stale?: boolean }) => `${row.repo} · ${row.stars ?? '—'} stars${row.stale ? '（缓存）' : ''}\nhttps://github.com/${row.repo}`).join('\n\n'), ctx, view);
      } else if (command === 'updates') {
        if (action === 'history') await show(JSON.stringify(updates.history(), null, 2), ctx);
        else {
          const result = action === 'apply' ? await updates.apply() : await updates.check();
          await show(`当前 ${result.current} · 最新 ${result.latest || '未知'}\n${result.error || (result.restartRequired ? 'pi包更新已完成；执行 /ofm reload 或重启pi生效。' : result.available ? '可更新：/ofm updates apply' : '未发现新版本。')}\n${result.url}${result.notes ? `\n\n${result.notes}` : ''}`, ctx, result);
        }
      } else if (command === 'reload') await watcher.reload(ctx);
      else if (command === 'watch') {
        if (action === 'on' || action === 'off') watcher.setEnabled(action === 'on');
        notify(`文件监听：${watcher.enabled ? '开启' : '关闭'}${watcher.pending ? '，待重载' : ''}`);
      }
      return true;
    },
  };
}
