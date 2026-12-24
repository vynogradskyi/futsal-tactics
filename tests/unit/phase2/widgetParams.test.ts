import { describe, expect, it } from 'vitest';
import { popupOptions, WIDGET_SCRIPT_URL, widgetFields } from '@/phase2/widgetParams';

describe('AC-S040-10 the Telegram pop-up parameters (synthetic ids only)', () => {
  it('the script is the official one over https', () => {
    expect(WIDGET_SCRIPT_URL).toBe('https://telegram.org/js/telegram-widget.js?22');
  });

  it('builds numeric options with no write access and no widget attributes', () => {
    expect(popupOptions('1234567890')).toEqual({ bot_id: 1234567890, lang: 'en' });
    expect(popupOptions('1234567890', 'ru')).toEqual({ bot_id: 1234567890, lang: 'ru' });
    expect(Object.keys(popupOptions('1234567890')!)).not.toContain('request_access');
  });

  it('refuses a bad id or language (empty, text, a token, a leading zero, too short, injection)', () => {
    for (const bad of ['', 'abc', '123456:SECRET', '0123456', '1234', '12 34 56', '1234567"><x>', 'x'.repeat(40)]) expect(popupOptions(bad)).toBeNull();
    expect(popupOptions('1234567890', 'EN')).toBeNull();
  });

  it('takes only strings and numbers from what the script calls back with, and needs an id and a hash', () => {
    expect(widgetFields({ id: 1, first_name: 'A', auth_date: 5, hash: 'ab', nested: { x: 1 }, list: [1] })).toEqual({ id: '1', first_name: 'A', auth_date: '5', hash: 'ab' });
    expect(widgetFields({ first_name: 'A' })).toBeNull();
    expect(widgetFields(null)).toBeNull();
    expect(widgetFields('x')).toBeNull();
  });
});
