const videoLabel = /^(?:(?:the\s+)?official\s+)?(?:(?:music|lyric)\s+)?(?:video|audio|visuali[sz]er|lyrics?|mv|m\/v|hd|4k)(?:\s+(?:hd|4k))?$/i;
const videoCredit = /^(?:prod\.?|produced\s+by|production\s+by|beat\s+by|(?:directed|shot|edited|mixed|mastered)\s+by)(?=\s|:|$)/i;

export function normalizeTrackText(value: string) {
  return value.normalize("NFKD").toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function omitBracketedText(value: string) {
  const withoutGroups = value.replace(/\([^()[\]]*\)|\[[^()[\]]*\]/g, " ");
  if (withoutGroups !== value) return omitBracketedText(withoutGroups);
  return value.replace(/\s+/g, " ").trim();
}

export function getSimplifiedTrackSearch({ artist, track, search }: ReturnType<typeof getTrackInfo>) {
  const title = omitBracketedText(track);
  if (!normalizeTrackText(title)) return "";
  const simplified = [omitBracketedText(artist), title].filter(Boolean).join(" - ");
  return simplified === search ? "" : simplified;
}

export function getTrackInfo(title: string, channel: string) {
  const cleaned = title
    .replace(/\(([^()]*)\)|\[([^\[\]]*)\]/g, (group, parentheses, brackets) => {
      const label = (parentheses ?? brackets).trim();
      return videoLabel.test(label) || videoCredit.test(label) ? " " : group;
    })
    .replace(/\s+(?:[-–—|]\s*)?(?:prod\.|produced\s+by|beat\s+by)\s*:?\s+.*$/i, "")
    .replace(/\s+[-–—|]\s+([^-–—|]+)$/, (suffix, label) => videoLabel.test(label.trim()) ? "" : suffix)
    .replace(/\s+(?:[-–—|]\s*)?official\s+(?:music\s+)?(?:video|audio|visuali[sz]er)\s*$/i, "")
    .replace(/^\s*♪+\s*|\s*♪+\s*$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  const channelArtist = channel.replace(/\s*[-–—]?\s*(?:topic|vevo|official(?:\s+(?:artist|channel))?)$/i, "").trim();
  const parts = cleaned.match(/^(.+?)\s+[-–—|]\s+(.+)$/);
  const channelKey = normalizeTrackText(channelArtist);
  let artist = channelArtist;
  let track = cleaned;
  let explicitArtist = false;

  if (parts) {
    const reversed = channelKey && normalizeTrackText(parts[2]) === channelKey;
    artist = parts[reversed ? 2 : 1].trim();
    track = parts[reversed ? 1 : 2].trim();
    explicitArtist = true;
  } else if (channelKey) {
    // Some uploads start with the artist name without using a separator.
    const titleWords = cleaned.split(/\s+/);
    const artistWordCount = channelArtist.split(/\s+/).length;
    const prefix = titleWords.slice(0, artistWordCount).join(" ");
    const remainder = titleWords.slice(artistWordCount).join(" ");
    if (remainder && normalizeTrackText(prefix) === channelKey) {
      artist = prefix;
      track = remainder;
      explicitArtist = true;
    }
  }

  const search = [artist, track].filter(Boolean).join(" - ");
  return { artist, track, search, explicitArtist };
}
