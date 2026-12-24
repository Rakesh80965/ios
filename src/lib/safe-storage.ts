import type { PersistStorage, StorageValue } from "zustand/middleware";

/**
 * localStorage for the persisted stores, with two differences from zustand's
 * createJSONStorage:
 *  - nothing is written when no persisted field changed. The player store
 *    updates several times a second while a song plays (currentTime), and
 *    re-serialising the whole queue each time makes phones stutter.
 *  - a full or blocked localStorage is not fatal. The write would otherwise
 *    throw out of the store's `set` and take the player down with it.
 */
export function safeStorage<S extends object>(): PersistStorage<S> {
  let last: S | null = null;
  const unchanged = (next: S) => {
    if (!last) return false;
    const keys = Object.keys(next) as (keyof S)[];
    return keys.length === Object.keys(last).length && keys.every((k) => Object.is(next[k], last![k]));
  };
  return {
    getItem: (name) => {
      try {
        const raw = localStorage.getItem(name);
        return raw ? (JSON.parse(raw) as StorageValue<S>) : null;
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      if (unchanged(value.state)) return;
      try {
        localStorage.setItem(name, JSON.stringify(value));
        last = value.state;
      } catch (e) {
        console.warn("[storage] could not save", name, e);
      }
    },
    removeItem: (name) => {
      last = null;
      try {
        localStorage.removeItem(name);
      } catch {}
    },
  };
}
