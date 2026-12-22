import { useCallback, useSyncExternalStore } from "react";

const owners = new Map();
const listeners = new Map();

const notify = (userId) => {
  listeners.get(userId)?.forEach((listener) => listener());
};

export const getSearchOwner = (userId) => owners.get(userId) ?? null;

// The claim is synchronous so two screens cannot submit in the same render turn.
export const claimSearch = (userId, owner) => {
  if (!userId || !owner) return false;
  const current = getSearchOwner(userId);
  if (current) return current === owner;
  owners.set(userId, owner);
  notify(userId);
  return true;
};

export const releaseSearch = (userId, owner) => {
  if (getSearchOwner(userId) !== owner || !userId) return;
  owners.delete(userId);
  notify(userId);
};

export const useSearchOwner = (userId) => {
  const subscribe = useCallback((listener) => {
    if (!userId) return () => {};
    let subscribers = listeners.get(userId);
    if (!subscribers) {
      subscribers = new Set();
      listeners.set(userId, subscribers);
    }
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
      if (subscribers.size === 0) listeners.delete(userId);
    };
  }, [userId]);
  const snapshot = useCallback(() => getSearchOwner(userId), [userId]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
};
