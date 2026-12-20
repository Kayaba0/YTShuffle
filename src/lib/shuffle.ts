import type { PlaylistItem } from "../types/youtube";

export function playableVideoIds(items: PlaylistItem[]) {
  return [...new Set(items
    .filter((item) => !/^(?:private|deleted) video$/i.test(item.title.trim()))
    .map((item) => item.videoId))];
}

export function shuffleQueue(ids: string[], playedIds: string[], lastVideoId?: string) {
  const played = new Set(playedIds);
  const remaining = ids.filter((id) => !played.has(id));
  const history = remaining.length ? playedIds.filter((id) => ids.includes(id)) : [];
  const next = remaining.length ? remaining : [...ids];

  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }

  if (next.length > 1 && next[0] === lastVideoId) {
    const j = 1 + Math.floor(Math.random() * (next.length - 1));
    [next[0], next[j]] = [next[j], next[0]];
  }

  return {
    shuffledIds: [...history, ...next],
    currentIndex: history.length,
    playedIds: [...history, next[0]],
  };
}
