import { createContext } from 'react';

/** The game home receives a navigation action, never Club credentials or a transport. */
export const OnlinePlayContext = createContext<{ open: () => void; active: boolean } | null>(null);
