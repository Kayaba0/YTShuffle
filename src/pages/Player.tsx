import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  FiArrowLeft,
  FiExternalLink,
  FiSkipBack,
  FiSkipForward,
  FiPlay,
  FiPause,
  FiShuffle,
  FiX,
} from "react-icons/fi";
import type { PlaylistItem } from "../types/youtube";
import { useYouTubeIframe } from "../lib/useYouTubeIframe";
import { bestLyrics, fetchLyrics, type LyricsMatches } from "../lib/lyrics";
import { getSimplifiedTrackSearch, getTrackInfo } from "../lib/track";

type Props = {
  items: PlaylistItem[];
  shuffledIds: string[];
  currentIndex: number;
  onPrev: () => void;
  onNext: () => void;
  onReshuffle: () => void;
  onSelectVideo: (videoId: string) => void;
  onBackHome: () => void;
};

type LyricsResult = {
  videoId: string;
  matches: LyricsMatches | null;
};

const NO_MATCHES: LyricsMatches = { records: [], inferred: false };

export default function Player(props: Props) {
  const { items, shuffledIds, currentIndex } = props;

  const currentVideoId = shuffledIds[currentIndex];
  const currentItem = items.find((x) => x.videoId === currentVideoId) ?? items[0];

  const [showLyrics, setShowLyrics] = useState(false);
  const [showMonochrome, setShowMonochrome] = useState(false);
  const [lyricsResult, setLyricsResult] = useState<LyricsResult | null>(null);
  const title = currentItem.title;
  const channelTitle = currentItem.channelTitle;
  const track = useMemo(() => getTrackInfo(title, channelTitle), [title, channelTitle]);
  const monochromeUrl = track.search
    ? `https://monochrome.st/search/${encodeURIComponent(track.search)}`
    : "https://monochrome.st/";
  const simplifiedSearch = useMemo(() => getSimplifiedTrackSearch(track), [track]);

  const yt = useYouTubeIframe(currentVideoId, {
    autoplay: !showMonochrome,
    onEnded: showMonochrome ? undefined : props.onNext,
    onError: showMonochrome ? undefined : props.onNext,
  });

  useLayoutEffect(() => {
    const mount = yt.mountRef.current;
    if (mount) mount.inert = showMonochrome;
  }, [yt.mountRef, showMonochrome]);

  const orderedList = useMemo(() => {
    const map = new Map(items.map((x) => [x.videoId, x]));
    return shuffledIds
      .map((id, idx) => ({ idx, item: map.get(id) }))
      .filter((x) => Boolean(x.item));
  }, [items, shuffledIds]);

  const listRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const el = list.querySelector('[data-active="true"]') as HTMLElement | null;
    if (!el) return;

    const id = requestAnimationFrame(() => {
      const target = el.offsetTop - list.clientHeight * 0.35;
      const max = Math.max(0, list.scrollHeight - list.clientHeight);
      const clamped = Math.max(0, Math.min(max, target));
      list.scrollTo({ top: clamped, behavior: "smooth" });
    });

    return () => cancelAnimationFrame(id);
  }, [currentIndex, shuffledIds]);

  const lyricsCacheRef = useRef(new Map<string, LyricsMatches>());

  useEffect(() => {
    if (!showLyrics) return;

    const cached = lyricsCacheRef.current.get(currentVideoId);
    if (cached) {
      setLyricsResult({ videoId: currentVideoId, matches: cached });
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    let active = true;
    setLyricsResult(null);

    fetchLyrics(track, controller.signal).then((matches) => {
      if (!active) return;
      if (matches.records.length) lyricsCacheRef.current.set(currentVideoId, matches);
      setLyricsResult({ videoId: currentVideoId, matches });
    }).catch(() => {
      if (active) setLyricsResult({ videoId: currentVideoId, matches: null });
    }).finally(() => window.clearTimeout(timeout));

    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [showLyrics, currentVideoId, track]);

  const result = lyricsResult?.videoId === currentVideoId ? lyricsResult : null;
  const { syncedLines, plainLyrics } = useMemo(
    () => bestLyrics(result?.matches ?? NO_MATCHES, yt.duration),
    [result, yt.duration],
  );
  const activeLyricIndex = useMemo(() => {
    if (!syncedLines.length) return -1;

    const compensatedTime = Math.max(0, yt.currentTime + 0.18);
    let low = 0;
    let high = syncedLines.length - 1;
    let idx = -1;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (syncedLines[mid].time <= compensatedTime) {
        idx = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    return idx;
  }, [syncedLines, yt.currentTime]);

  const lyricsScrollRef = useRef<HTMLDivElement>(null);
  const activeLineRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    lyricsScrollRef.current?.scrollTo({ top: 0 });
  }, [currentVideoId, showLyrics, result]);

  useEffect(() => {
    const container = lyricsScrollRef.current;
    const line = activeLineRef.current;
    if (!showLyrics || !container || !line) return;

    const upperBand = container.scrollTop + container.clientHeight * 0.2;
    const lowerBand = container.scrollTop + container.clientHeight * 0.8;
    if (line.offsetTop < upperBand || line.offsetTop + line.offsetHeight > lowerBand) {
      container.scrollTo({ top: Math.max(0, line.offsetTop - container.clientHeight * 0.24), behavior: "smooth" });
    }
  }, [activeLyricIndex, showLyrics, syncedLines]);

  function toggleLyrics() {
    if (!showLyrics && !result?.matches) setLyricsResult(null);
    setShowLyrics(!showLyrics);
  }

  function toggleYouTube() {
    if (showMonochrome) {
      setShowMonochrome(false);
      yt.play();
    } else {
      yt.toggle();
    }
  }

  const hasSidebar = showLyrics || showMonochrome;

  return (
    <div className={[
      "mx-auto flex w-full flex-col gap-4 pb-6",
      hasSidebar ? "lg:grid" : "max-w-5xl",
      showMonochrome
        ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,45%)]"
        : "max-w-6xl lg:grid-cols-[minmax(0,1fr)_minmax(17rem,30%)]",
    ].filter(Boolean).join(" ")}>
      <button
        type="button"
        onClick={props.onBackHome}
        className="inline-flex items-center justify-center self-start rounded-2xl border border-white/10 bg-black/35 backdrop-blur-glass h-11 w-11 lg:col-span-2 hover:bg-white/10 transition"
        aria-label="Torna alla home"
        title="Torna alla home"
      >
        <FiArrowLeft className="text-[20px] text-white/80" />
      </button>

      <div className="rounded-[28px] border border-white/10 bg-white/5 shadow-glass backdrop-blur-glass p-4 md:p-6 lg:col-start-1 lg:row-start-2">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="mt-1 font-semibold tracking-tight truncate">
              {currentItem?.title ?? "—"}
            </div>
            <div className="mt-1 text-xs text-white/55 truncate">
              {currentItem?.channelTitle ?? ""}
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLyrics}
            aria-pressed={showLyrics}
            className={[
              "shrink-0 rounded-2xl px-4 py-2 text-xs font-semibold tracking-[0.18em] backdrop-blur-glass transition",
              showLyrics
                ? "border-white/20 bg-white/14 text-white hover:bg-white/18"
                : "border-white/10 bg-black/35 text-white/85 hover:bg-white/10",
              "border",
            ].join(" ")}
          >
            LYRICS
          </button>
        </div>

        <div className="mt-5 rounded-2xl overflow-hidden border border-white/10 bg-black/45">
          <div className="relative w-full" style={{ paddingTop: "56.25%" }}>
            <div ref={yt.mountRef} className="absolute inset-0 h-full w-full" />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-[1fr_auto] items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
          <div className="inline-flex w-fit items-center gap-1 rounded-2xl border border-white/10 bg-black/20 p-1.5 sm:col-start-2 sm:gap-2 sm:p-2">
            <GlassIconButton onClick={props.onPrev} label="Prev" icon={<FiSkipBack />} tone="cool" />
            <GlassIconButton
              onClick={toggleYouTube}
              label={showMonochrome ? "Riproduci su YouTube" : yt.isPlaying ? "Pause" : "Play"}
              icon={yt.isPlaying && !showMonochrome ? <FiPause /> : <FiPlay />}
              tone="hot"
              big
            />
            <GlassIconButton onClick={props.onNext} label="Next" icon={<FiSkipForward />} tone="cool" />
            <div className="h-7 w-px bg-white/10 sm:mx-1" />
            <GlassIconButton onClick={props.onReshuffle} label="Reshuffle" icon={<FiShuffle />} tone="purple" />
          </div>
          <button
            type="button"
            onClick={() => setShowMonochrome((visible) => !visible)}
            aria-label="Pannello Monochrome"
            aria-expanded={showMonochrome}
            aria-controls={showMonochrome ? "monochrome-panel" : undefined}
            title={showMonochrome ? "Chiudi Monochrome" : "Apri Monochrome"}
            className="inline-flex h-10 w-10 items-center justify-center justify-self-end rounded-2xl border border-white/10 bg-black/35 transition hover:bg-white/10 aria-expanded:border-white/30 aria-expanded:bg-white/10"
          >
            <img src="/monochrome.svg" alt="" className="h-[21px] w-[21px]" />
          </button>
        </div>
      </div>

      {showMonochrome && (
        <aside
          id="monochrome-panel"
          aria-label="Monochrome"
          className={[
            "min-w-0 overflow-hidden rounded-[28px] border border-white/10 bg-white/5 shadow-glass",
            "lg:sticky lg:top-4 lg:col-start-2 lg:row-start-2 lg:grid lg:h-full lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:grid-rows-[auto_minmax(0,1fr)]",
            showLyrics ? "lg:row-span-3" : "lg:row-span-2",
          ].filter(Boolean).join(" ")}
        >
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-2">
            <h2 className="text-sm font-semibold">Monochrome</h2>
            <div className="flex items-center gap-1">
              <a
                href={monochromeUrl}
                data-monochrome-fallback={simplifiedSearch ? `https://monochrome.st/search/${encodeURIComponent(simplifiedSearch)}` : undefined}
                target="_blank"
                rel="noopener noreferrer"
                title="Apri Monochrome nel browser con il tuo account"
                className="inline-flex min-h-9 items-center gap-2 rounded-xl px-2 text-xs text-white/75 hover:bg-white/10 hover:text-white"
              >
                <FiExternalLink aria-hidden="true" />
                Apri con il tuo account
              </a>
              <button
                type="button"
                onClick={() => setShowMonochrome(false)}
                title="Chiudi Monochrome"
                aria-label="Chiudi Monochrome"
                className="grid h-9 w-9 place-items-center rounded-xl text-white/75 hover:bg-white/10 hover:text-white"
              >
                <FiX />
              </button>
            </div>
          </div>
          <div className="relative h-[min(74dvh,720px)] lg:h-auto lg:min-h-0">
            <iframe
              title="Ricerca e riproduzione su Monochrome"
              src={monochromeUrl}
              allow="autoplay; encrypted-media"
              className="absolute inset-0 h-full w-full border-0 bg-neutral-950"
            />
          </div>
        </aside>
      )}

      {showLyrics && (
        <aside aria-label="Testo del brano" className={[
          "relative min-w-0",
          showMonochrome ? "lg:col-start-1 lg:row-start-3" : "lg:col-start-2 lg:row-start-2 lg:row-span-2",
        ].join(" ")}>
          <div className={[
            "rounded-[28px] border border-white/10 bg-white/5 shadow-glass backdrop-blur-glass p-4 md:p-5",
            !showMonochrome && "lg:absolute lg:inset-0",
          ].filter(Boolean).join(" ")}>
            <div
              ref={lyricsScrollRef}
              className={[
                "relative max-h-[60vh] overflow-y-auto overscroll-contain pr-2",
                !showMonochrome && "lg:h-full lg:max-h-none",
              ].filter(Boolean).join(" ")}
            >
              {!result ? (
                <p role="status" className="text-sm text-white/60">Caricamento del testo…</p>
              ) : !result.matches ? (
                <p role="status" className="text-sm text-white/78">Testo temporaneamente non disponibile. Riapri il pannello per riprovare.</p>
              ) : syncedLines.length ? (
                <div className="space-y-2 pb-2">
                  {syncedLines.map((line, index) => {
                    const active = index === activeLyricIndex;
                    return (
                      <div
                        key={`${line.time}-${index}`}
                        ref={active ? activeLineRef : undefined}
                        aria-current={active ? "true" : undefined}
                        className={[
                          "rounded-2xl border px-3 py-2 text-sm leading-[1.35] transition-colors duration-75",
                          active
                            ? "border-white/30 bg-white/5 text-white"
                            : index < activeLyricIndex
                              ? "border-transparent text-white/70"
                              : "border-transparent text-white/50",
                        ].join(" ")}
                      >
                        {line.text}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="whitespace-pre-wrap break-words text-sm leading-[1.35] text-white/80">{plainLyrics}</p>
              )}
            </div>
          </div>
        </aside>
      )}

      <div className={[
        "rounded-[28px] border border-white/10 bg-white/5 shadow-glass backdrop-blur-glass p-4 md:p-6 lg:col-start-1",
        showMonochrome && showLyrics ? "lg:row-start-4" : "lg:row-start-3",
      ].join(" ")}>
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-sm font-semibold tracking-tight">Video list</div>
          </div>

          <div className="text-xs text-white/60">
            <span className="font-semibold text-white/85">{currentIndex + 1}</span> / {shuffledIds.length}
          </div>
        </div>

        <div ref={listRef} className="relative mt-4 h-[560px] overflow-y-auto overflow-x-hidden pr-1">
          <div className="space-y-4">
            {orderedList.map(({ idx, item }) => {
              const it = item!;
              const active = idx === currentIndex;

              return (
                <motion.button
                  key={`${it.videoId}-${idx}`}
                  type="button"
                  data-active={active}
                  onClick={() => props.onSelectVideo(it.videoId)}
                  className={
                    active
                      ? "w-full min-w-0 rounded-2xl bg-gradient-to-r from-pink-500/35 via-orange-400/22 to-violet-500/35 p-[1px] text-left"
                      : "flex w-full min-w-0 gap-3 rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-left transition hover:bg-white/8"
                  }
                  initial={false}
                  animate={{ scale: active ? 1.01 : 1 }}
                  transition={{ duration: 0.15 }}
                >
                  {active ? (
                    <div className="flex w-full gap-3 rounded-2xl border border-white/15 bg-black/35 px-3 py-2 backdrop-blur-glass transition">
                      <img
                        src={it.thumbnailUrl}
                        alt=""
                        className="h-14 w-24 shrink-0 rounded-xl border border-white/10 bg-black/40 object-cover"
                        loading="lazy"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs text-white/50">
                          #{idx + 1} • {it.channelTitle}
                        </div>
                        <div className="mt-1 truncate text-sm font-semibold">{it.title}</div>
                      </div>

                      <div className="shrink-0 self-center rounded-full border border-white/15 bg-white/10 px-2 py-1 text-xs text-white/75">
                        Playing
                      </div>
                    </div>
                  ) : (
                    <>
                      <img
                        src={it.thumbnailUrl}
                        alt=""
                        className="h-14 w-24 shrink-0 rounded-xl border border-white/10 bg-black/40 object-cover"
                        loading="lazy"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs text-white/50">
                          #{idx + 1} • {it.channelTitle}
                        </div>
                        <div className="mt-1 truncate text-sm font-semibold">{it.title}</div>
                      </div>
                    </>
                  )}
                </motion.button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function GlassIconButton({
  onClick,
  icon,
  label,
  tone,
  big,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  tone: "cool" | "hot" | "purple";
  big?: boolean;
}) {
  const ring =
    tone === "hot"
      ? "from-pink-500/35 via-orange-400/28 to-violet-500/32"
      : tone === "purple"
      ? "from-violet-500/32 via-fuchsia-500/26 to-pink-500/28"
      : "from-cyan-400/26 via-indigo-500/24 to-fuchsia-500/22";

  const size = big ? "h-11 w-11 text-[18px]" : "h-10 w-10 text-[16px]";

  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "rounded-2xl bg-gradient-to-br p-[1px]",
        ring,
        "shadow-glass",
        "transition hover:brightness-110 active:brightness-95",
      ].join(" ")}
      aria-label={label}
      title={label}
    >
      <span
        className={[
          "inline-flex items-center justify-center rounded-2xl",
          "border border-white/10 bg-black/35 backdrop-blur-glass",
          "transition hover:bg-white/10",
          size,
        ].join(" ")}
      >
        <span className="text-white/90">{icon}</span>
      </span>
    </button>
  );
}
