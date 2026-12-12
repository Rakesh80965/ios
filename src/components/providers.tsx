"use client";
import * as React from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useLibrary } from "@/store/library";
import { usePlayer } from "@/store/player";

const HydratedContext = React.createContext(false);

/**
 * True once the persisted stores have been read from localStorage. Before
 * that, store values are defaults — render skeletons rather than "empty"
 * states, or a returning listener sees a flash of the new-user screen.
 */
export function useHydrated() {
  return React.useContext(HydratedContext);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    // Both stores use `skipHydration`, so the server render and the first
    // client render agree; localStorage is applied here, after mount.
    Promise.all([useLibrary.persist.rehydrate(), usePlayer.persist.rehydrate()]).finally(() =>
      setHydrated(true),
    );
  }, []);

  return (
    <HydratedContext.Provider value={hydrated}>
      <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
    </HydratedContext.Provider>
  );
}
