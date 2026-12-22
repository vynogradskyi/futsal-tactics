import { describe, expect, it } from 'vitest';
import { WIDGET_CALLBACK, WIDGET_SCRIPT_URL, widgetAttributes, widgetFields } from '@/phase2/widgetParams';

describe('AC-S040-10 the Telegram widget parameters (PP-6 is open: built, never switched on)', () => {
  it('the script is the official one over https', () => {
    expect(WIDGET_SCRIPT_URL).toBe('https://telegram.org/js/telegram-widget.js?22');
  });

  it('builds the attributes for a valid bot name and asks for the callback, never an auth URL redirect', () => {
    const a = widgetAttributes({ botName: 'Example_Bot' })!;
    expect(a['data-telegram-login']).toBe('Example_Bot');
    expect(a['data-size']).toBe('large');
    expect(a['data-onauth']).toBe(`${WIDGET_CALLBACK}(user)`);
    expect(Object.keys(a).some((k) => k === 'data-auth-url')).toBe(false);
    expect(widgetAttributes({ botName: 'Example_Bot', size: 'small' })!['data-size']).toBe('small');
  });

  it('refuses a bad bot name (empty, too short, spaces, a leading digit, injection)', () => {
    for (const bad of ['', 'abc', '1abcdef', 'has space', 'a"><script>', 'x'.repeat(40)]) expect(widgetAttributes({ botName: bad })).toBeNull();
  });

  it('takes only strings and numbers from what the widget calls back with, and needs an id and a hash', () => {
    expect(widgetFields({ id: 1, first_name: 'A', auth_date: 5, hash: 'ab', nested: { x: 1 }, list: [1] })).toEqual({ id: '1', first_name: 'A', auth_date: '5', hash: 'ab' });
    expect(widgetFields({ first_name: 'A' })).toBeNull();
    expect(widgetFields(null)).toBeNull();
    expect(widgetFields('x')).toBeNull();
  });
});
