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
  /**
   * Redirect mode (for in-app browsers where the pop-up callback does not work): an absolute https URL on this site that Telegram
   * sends the person back to with the signed fields. Unset (the default) = the pop-up callback; nothing here chooses redirect mode yet.
   */
  readonly authUrl?: string;
}

const BOT_NAME = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;

/** `null` when the bot name is not a valid Telegram bot name (5 to 32 letters, digits and underscores). */
export function widgetAttributes(o: WidgetOptions): Record<string, string> | null {
  if (!BOT_NAME.test(o.botName)) return null;
  if (o.authUrl !== undefined && !/^https:\/\/[^\s"'<>]+$/.test(o.authUrl)) return null;
  return {
    'data-telegram-login': o.botName,
    'data-size': o.size ?? 'large',
    'data-radius': '10',
    'data-request-access': 'write',
    'data-userpic': 'false',
    ...(o.authUrl !== undefined ? { 'data-auth-url': o.authUrl } : { 'data-onauth': `${WIDGET_CALLBACK}(user)` }),
  };
}

export { parseAuthRedirect, widgetFields, withoutAuthParams } from '@/features/shell/authRedirect';
export type { AuthRedirect } from '@/features/shell/authRedirect';
