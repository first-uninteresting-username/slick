import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import type { MainCtx, SlickMainPlugin } from '$slick';
import { BrowserWindow, session } from 'electron';
import { loginWithCookies, parseLoginCookies } from '../../desktop/cookieLogin.ts';
import { id } from './meta.ts';

const IMPORTED_KEY = 'imported';

const watched = new Map<Electron.WebContents, () => void>();
const tried = new Set<string>();
let busy = false;

const fingerprint = (value: string) => createHash('sha256').update(value).digest('hex');

function isSlack(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && (hostname === 'slack.com' || hostname.endsWith('.slack.com'));
  } catch {
    return false;
  }
}

async function apply(ctx: MainCtx, contents: Electron.WebContents) {
  const file = typeof ctx.settings.cookieFile === 'string' ? ctx.settings.cookieFile : '';
  if (!file || busy) return;
  if (contents.isDestroyed() || contents.session !== session.defaultSession || !isSlack(contents.getURL())) return;
  busy = true;
  try {
    const text = await fs.readFile(file, 'utf8');
    const wanted = fingerprint(parseLoginCookies(text).find((cookie) => cookie.name === 'd')?.value ?? '');
    const current = await ctx.cookies.get({ url: 'https://app.slack.com', name: 'd' });
    if (current && fingerprint(current.value) === wanted) {
      await ctx.storage.write(IMPORTED_KEY, wanted);
      return;
    }
    if (current && (await ctx.storage.read(IMPORTED_KEY)) === wanted) return;
    if (tried.has(wanted)) return;
    tried.add(wanted);
    await loginWithCookies(contents, text, ctx.sessions.navigate);
    await ctx.storage.write(IMPORTED_KEY, wanted);
    ctx.log('signed in from the cookie file');
  } catch (error) {
    ctx.log('could not sign in from the cookie file:', error instanceof Error ? error.message : String(error));
  } finally {
    busy = false;
  }
}

function watch(ctx: MainCtx, window: Electron.BrowserWindow) {
  const contents = window.webContents;
  if (watched.has(contents)) return;
  const run = () => void apply(ctx, contents);
  contents.on('did-finish-load', run);
  contents.once('destroyed', () => watched.delete(contents));
  watched.set(contents, () => contents.removeListener('did-finish-load', run));
  if (!contents.isLoading()) run();
}

export default {
  id,
  capabilities: ['cookies'],

  ready(ctx) {
    tried.clear();
    for (const window of BrowserWindow.getAllWindows()) watch(ctx, window);
    const stopSettings = ctx.onSettingsChange(() => {
      tried.clear();
      for (const contents of watched.keys()) void apply(ctx, contents);
    });
    return () => {
      stopSettings();
      for (const stop of watched.values()) stop();
      watched.clear();
    };
  },

  window(ctx, window) {
    watch(ctx, window);
  },
} satisfies SlickMainPlugin;
