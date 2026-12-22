/** Small inline icons of the account pages: decorative (aria-hidden), drawn with the text colour, no emoji and no image request. */
const PATHS = {
  lock: 'M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h1zm2 0h6V7a3 3 0 0 0-6 0v3z',
  team: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm7 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-1c0-2.8 3.1-5 7-5s7 2.2 7 5v1H2zm15.5 0v-1c0-1.6-.7-3-1.8-4 .4-.1.8-.1 1.3-.1 3 0 5 1.6 5 3.6V20h-4.5z',
  compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.5 5.5-2.2 6.8-6.8 2.2 2.2-6.8 6.8-2.2zM12 10.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z',
  shared: 'M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-6l-4 3.5V16H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  draft: 'M5 3h9l5 5v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm8 1.5V9h4.5L13 4.5z',
  warn: 'M12 3 2 20h20L12 3zm-1 6h2v5h-2V9zm0 6.5h2v2h-2v-2z',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, className }: { readonly name: IconName; readonly size?: number; readonly className?: string }) {
  return (
    <svg className={className ? `p2-icon ${className}` : 'p2-icon'} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
