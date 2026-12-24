/** Phase 2 build flag, set from VITE_PHASE2 by `vite.config.ts` (`define`). `off` is the production default. */
declare const __PHASE2__: 'off' | 'fake' | 'real';
/** The real Telegram widget is built in only when `VITE_TELEGRAM_REAL=1` (and a numeric bot id is set); PP-6 is open, so never today. */
declare const __TG_REAL__: boolean;
declare const __TG_BOT_ID__: string;
