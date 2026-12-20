import { getTrackInfo, normalizeTrackText } from "./track";

type TrackInfo = ReturnType<typeof getTrackInfo>;

export type LyricsRecord = {
  trackName: string;
  artistName: string;
  duration: number | null;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
};

export type LyricsMatches = { records: LyricsRecord[]; inferred: boolean };

function withoutFeaturedArtists(track: string) {
  return track.replace(/\s*[(\[]?\b(?:feat|ft)\.?\s+.*$/i, "").trim();
}

function artistMatches(candidate: string, artist: string) {
  const expected = normalizeTrackText(artist);
  if (!expected) return false;
  return normalizeTrackText(candidate) === expected ||
    candidate.split(/\s+(?:feat\.?|ft\.?|&|and|x)\s+|[,;]/i)
      .some((name) => normalizeTrackText(name) === expected);
}

export async function fetchLyrics(track: TrackInfo, signal: AbortSignal): Promise<LyricsMatches> {
  const searchTitle = withoutFeaturedArtists(track.track);
  const title = normalizeTrackText(searchTitle);
  if (!title) return { records: [], inferred: false };

  const queries = [];
  if (track.artist) {
    queries.push(new URLSearchParams({ track_name: searchTitle, artist_name: track.artist }));
  }
  queries.push(new URLSearchParams(track.explicitArtist
    ? { q: `${track.artist} ${searchTitle}` }
    : { track_name: searchTitle }));

  for (const query of queries) {
    const response = await fetch(`https://lrclib.net/api/search?${query}`, {
      headers: { "Lrclib-Client": "YTShuffle (https://github.com/Kayaba0/YTShuffle)" },
      signal,
    });
    if (!response.ok) throw new Error(`LRCLIB HTTP ${response.status}`);

    const records: LyricsRecord[] = await response.json();
    const matches = records.filter((record) =>
      normalizeTrackText(withoutFeaturedArtists(record.trackName)) === title &&
      (record.instrumental || record.plainLyrics?.trim() || record.syncedLyrics?.trim())
    );
    const byArtist = matches.filter((record) => artistMatches(record.artistName, track.artist));
    if (byArtist.length) return { records: byArtist, inferred: false };

    if (!query.has("artist_name") && !track.explicitArtist) {
      return { records: matches, inferred: true };
    }
  }

  return { records: [], inferred: false };
}

export function bestLyrics({ records, inferred }: LyricsMatches, duration: number) {
  const closeInDuration = (record: LyricsRecord) =>
    Boolean(duration && record.duration && Math.abs(record.duration - duration) <= 8);

  if (inferred) {
    records = records.filter(closeInDuration);
    if (new Set(records.map((record) => normalizeTrackText(record.artistName))).size > 1) records = [];
  }

  function score(record: LyricsRecord) {
    const difference = duration ? Math.abs(duration - (record.duration ?? duration + 15)) : 0;
    const timedLyricsBonus = record.syncedLyrics && closeInDuration(record) ? 9 : 0;
    return difference - timedLyricsBonus;
  }
  const best = records.reduce<LyricsRecord | undefined>((current, record) =>
    !current || score(record) < score(current) ? record : current, undefined);
  const lines = parseSyncedLyrics(best?.syncedLyrics ?? "");
  return {
    syncedLines: best && closeInDuration(best) ? lines : [],
    plainLyrics: best?.instrumental
      ? "Brano strumentale."
      : best?.plainLyrics?.trim() || lines.map((line) => line.text).join("\n") || "Testo non trovato.",
  };
}

export function parseSyncedLyrics(input: string) {
  return input.split(/\r?\n/).flatMap((line) => {
    const text = line.replace(/^(?:\s*\[\d+:\d{2}(?:\.\d{1,3})?\])+/, "").trim();
    const timestamps = line.match(/^\s*(?:\[\d+:\d{2}(?:\.\d{1,3})?\])+/)?.[0] ?? "";
    if (!text) return [];
    return [...timestamps.matchAll(/\[(\d+):(\d{2}(?:\.\d{1,3})?)\]/g)].map((match) => ({
      time: Number(match[1]) * 60 + Number(match[2]),
      text,
    }));
  }).sort((a, b) => a.time - b.time);
}
