/** Queue transitions are independent of metadata updates or row reordering. */
export type RepeatMode = 'off' | 'all' | 'one';
export type QueueAdvance = { kind: 'play'; id: string } | { kind: 'restart' } | { kind: 'stop' };

export function nextQueueTrack(ids: readonly string[], activeId: string | null, options: {
  automatic: boolean; repeat: RepeatMode; shuffle: boolean; random?: () => number;
}): QueueAdvance {
  if (!ids.length) return { kind: 'stop' };
  const index = ids.indexOf(activeId ?? '');
  if (index < 0) return { kind: 'play', id: ids[0] };
  if (options.automatic && options.repeat === 'one') return { kind: 'restart' };
  if (options.shuffle && ids.length > 1) {
    // Uniformly sample one of the other positions in O(1), with no retry loop.
    const n = Math.floor(Math.max(0, Math.min(0.9999999, (options.random ?? Math.random)())) * (ids.length - 1));
    return { kind: 'play', id: ids[n >= index ? n + 1 : n] };
  }
  if (index + 1 < ids.length) return { kind: 'play', id: ids[index + 1] };
  if (options.repeat === 'off' && options.automatic) return { kind: 'stop' };
  if (ids.length === 1) return { kind: 'restart' };
  return { kind: 'play', id: ids[0] };
}

export function removeQueueTrack(ids: readonly string[], activeId: string | null, removedId: string): string | null {
  if (activeId !== removedId) return activeId;
  const index = ids.indexOf(removedId);
  return ids[index + 1] ?? ids[index - 1] ?? null;
}

export function moveQueueTrack<T extends {id: string}>(tracks: readonly T[], id: string, direction: -1 | 1): T[] {
  const index = tracks.findIndex(t => t.id === id);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= tracks.length) return [...tracks];
  const copy = [...tracks];
  [copy[index], copy[next]] = [copy[next], copy[index]];
  return copy;
}
