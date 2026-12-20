const videoLabel = /^(?:(?:the\s+)?official\s+)?(?:(?:music|lyric)\s+)?(?:video|audio|visuali[sz]er|lyrics?|mv|m\/v|hd|4k)(?:\s+(?:hd|4k))?$/i;

export function normalizeTrackText(value: string) {
  return value.normalize("NFKD").toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function getTrackInfo(title: string, channel: string) {
  const cleaned = title
    .replace(/\(([^()]*)\)|\[([^\[\]]*)\]/g, (label, parentheses, brackets) =>
      videoLabel.test((parentheses ?? brackets).trim()) ? " " : label)
    .replace(/\s+[-–—|]\s+([^-–—|]+)$/, (suffix, label) => videoLabel.test(label.trim()) ? "" : suffix)
    .replace(/\s+(?:[-–—|]\s*)?official\s+(?:music\s+)?(?:video|audio|visuali[sz]er)\s*$/i, "")
    .replace(/^\s*♪+\s*|\s*♪+\s*$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  const channelArtist = channel.replace(/\s*[-–—]?\s*(?:topic|vevo|official(?:\s+(?:artist|channel))?)$/i, "").trim();
  const parts = cleaned.match(/^(.+?)\s+[-–—|]\s+(.+)$/);
  const reversed = parts && channelArtist && normalizeTrackText(parts[2]) === normalizeTrackText(channelArtist);
  const artist = parts ? parts[reversed ? 2 : 1].trim() : channelArtist;
  const track = parts ? parts[reversed ? 1 : 2].trim() : cleaned;
  const search = [artist, track].filter(Boolean).join(" ");

  return { artist, track, search, explicitArtist: Boolean(parts) };
}
