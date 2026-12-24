/**
 * The Telegram pop-up login (PP-6: pop-up callback). Our own button calls `Telegram.Login.auth` from the official script; the script is
 * loaded by a plain script tag, with no `data-onauth` attribute (the script `eval`s that attribute, which the CSP forbids). The
 * component is imported only behind `VITE_TELEGRAM_REAL=1` plus a numeric bot id (`TelegramWidget.tsx`); the tests check that no fake or
 * off build contains the script URL.
 */
export const WIDGET_SCRIPT_URL = 'https://telegram.org/js/telegram-widget.js?22';

export interface PopupOptions {
  /** The bot's numeric id (the public part of the token before the colon); from the environment (`VITE_TELEGRAM_BOT_ID`), never in Git. */
  readonly bot_id: number;
  /** Interface language of the Telegram window. */
  readonly lang: string;
}

const BOT_ID = /^[1-9]\d{4,14}$/;

/**
 * The options for `Telegram.Login.auth`, or `null` when the id is not a plain number. No `request_access`: the server verifies only
 * `id`, `first_name`, `auth_date` and `hash`, so the bot is never granted permission to write to the person.
 */
export function popupOptions(botId: string, lang = 'en'): PopupOptions | null {
  if (!BOT_ID.test(botId) || !/^[a-z]{2}$/.test(lang)) return null;
  return { bot_id: Number(botId), lang };
}

export { parseAuthRedirect, widgetFields, withoutAuthParams } from '@/features/shell/authRedirect';
export type { AuthRedirect } from '@/features/shell/authRedirect';
