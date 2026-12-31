import { useSyncExternalStore } from 'react';
import { sharedSettings } from '@/adapters/settingsStore';
import type { Settings } from '@/adapters/settingsStore';

/** The viewer's settings, read from the one live copy (`sharedSettings`): a change anywhere re-renders every reader, and nobody keeps a copy of their own. */
export const useSettings = (): Settings => useSyncExternalStore(sharedSettings.subscribe, sharedSettings.get, sharedSettings.get);
