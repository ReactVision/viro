// Imported by the shared plane selector too, so it must not import the web renderer.
const listeners = new Set<() => void>();

/** Called by the web AR scene after it reports planes to its onAnchor* props. */
export function noteSceneAnchorReport(): void {
  for (const listener of [...listeners]) listener();
}

/** Calls `listener` once, the next time the web AR scene reports planes. Returns an unsubscribe. */
export function onNextSceneAnchorReport(listener: () => void): () => void {
  const once = () => {
    listeners.delete(once);
    listener();
  };
  listeners.add(once);
  return () => {
    listeners.delete(once);
  };
}
