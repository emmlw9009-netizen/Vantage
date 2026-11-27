/**
 * Which blocking dialogs are open right now. Dialog registers itself here while it is mounted; anything outside the
 * dialog that would otherwise sit inert on top of it (the cookie banner) subscribes and steps aside until it closes.
 * Tiny on purpose: the root layout imports it on every page.
 */
import { useSyncExternalStore } from "react";

const open = new Set<symbol>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function registerDialog(): () => void {
  const id = Symbol("dialog");
  open.add(id);
  emit();
  return () => {
    open.delete(id);
    emit();
  };
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** True while any Dialog is mounted. False during server rendering. */
export function useAnyDialogOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => open.size > 0,
    () => false,
  );
}
