import type { PluginCategory, SettingsSchema } from '../../shared/settings.ts';

export const id = 'CookieFileLogin';
export const pluginName = 'Cookie File Login';
export const description =
  'Sign in to Slack with cookies from a file when Slick starts signed out, or when the file has a new cookie.';
export const category: PluginCategory = 'app';
export const defaultEnabled = false;

export const settings = {
  cookieFile: {
    type: 'file',
    label: 'Cookie file',
    description: 'A JSON cookie export, a Cookie header, or a bare xoxd- token',
    default: '',
    accept: '.json,.txt,application/json,text/plain',
  },
} as const satisfies SettingsSchema;
