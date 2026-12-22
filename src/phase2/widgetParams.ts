/**
 * The Telegram Login Widget (PP-6 is OPEN: nothing here is switched on). This file only BUILDS the script URL and the attributes of
 * the script tag, so the rules are unit-tested; the component that inserts the script (`TelegramWidget.tsx`) is imported only behind
 * `VITE_TELEGRAM_REAL=1` plus a bot name, and the tests check that no fake or off build contains the script URL.
 */
export const WIDGET_SCRIPT_URL = 'https://telegram.org/js/telegram-widget.js?22';
export const WIDGET_CALLBACK = 'futsalTelegramAuth';

export interface WidgetOptions {
  /** The bot name without `@`; from the environment (`VITE_TELEGRAM_BOT_NAME`), never in Git. */
  readonly botName: string;
  readonly size?: 'large' | 'medium' | 'small';
}

const BOT_NAME = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;

/** `null` when the bot name is not a valid Telegram bot name (5 to 32 letters, digits and underscores). */
export function widgetAttributes(o: WidgetOptions): Record<string, string> | null {
  if (!BOT_NAME.test(o.botName)) return null;
  return {
    'data-telegram-login': o.botName,
    'data-size': o.size ?? 'large',
    'data-radius': '10',
    'data-request-access': 'write',
    'data-userpic': 'false',
    'data-onauth': `${WIDGET_CALLBACK}(user)`,
  };
}

/** The fields the widget calls back with, as the flat string record the server verifies (values are strings; nothing else is passed on). */
export function widgetFields(user: unknown): Record<string, string> | null {
  if (typeof user !== 'object' || user === null) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(user)) {
    if (typeof v === 'string' || typeof v === 'number') out[k] = String(v);
  }
  return out['hash'] && out['id'] ? out : null;
}
