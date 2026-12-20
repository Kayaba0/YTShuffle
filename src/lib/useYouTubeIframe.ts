import { useEffect, useMemo, useRef, useState } from "react";

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

type Options = {
  onEnded?: () => void;
  onError?: () => void;
};

type PlayerApi = {
  isReady: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  mountRef: React.RefObject<HTMLDivElement>;
};

let apiLoading: Promise<void> | undefined;

function loadYouTubeIframeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  apiLoading ??= new Promise((resolve) => {
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    tag.async = true;
    window.onYouTubeIframeAPIReady = () => resolve();
    document.head.appendChild(tag);
  });
  return apiLoading;
}

export function useYouTubeIframe(videoId: string, options?: Options): PlayerApi {
  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const pendingVideoIdRef = useRef<string | null>(null);
  const onEndedRef = useRef(options?.onEnded);
  const onErrorRef = useRef(options?.onError);

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState({ videoId: "", seconds: 0 });
  const duration = mediaDuration.videoId === videoId ? mediaDuration.seconds : 0;

  useEffect(() => {
    onEndedRef.current = options?.onEnded;
    onErrorRef.current = options?.onError;
  }, [options?.onEnded, options?.onError]);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!videoId) return;
      await loadYouTubeIframeApi();
      if (!active || !mountRef.current) return;
      if (playerRef.current) return;

      const mount = document.createElement("div");
      mountRef.current.appendChild(mount);
      playerRef.current = new window.YT.Player(mount, {
        videoId,
        width: "100%",
        height: "100%",
        playerVars: {
          autoplay: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onReady: () => {
            setIsReady(true);
            const pending = pendingVideoIdRef.current;
            if (pending) {
              pendingVideoIdRef.current = null;
              try {
                playerRef.current?.loadVideoById(pending);
              } catch {}
            }
          },
          onStateChange: (e: any) => {
            try {
              const t = Number(playerRef.current?.getCurrentTime?.() ?? 0);
              if (Number.isFinite(t)) setCurrentTime(t);
            } catch {}

            if (e.data === 1) setIsPlaying(true);
            if (e.data === 2) setIsPlaying(false);
            if (e.data === 0) {
              setIsPlaying(false);
              setCurrentTime(0);
              onEndedRef.current?.();
            }
          },
          onError: () => {
            onErrorRef.current?.();
          },
        },
      });
    }

    init();
    return () => { active = false; };
  }, [videoId]);

  useEffect(() => {
    return () => {
      try {
        playerRef.current?.destroy();
      } catch {}
      playerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!videoId) return;
    if (!playerRef.current) return;

    if (!isReady) {
      pendingVideoIdRef.current = videoId;
      return;
    }

    setCurrentTime(0);

    try {
      const current = playerRef.current?.getVideoData?.()?.video_id as string | undefined;
      if (current !== videoId) {
        playerRef.current.loadVideoById(videoId);
      }
    } catch {
      try {
        playerRef.current.loadVideoById(videoId);
      } catch {}
    }
  }, [videoId, isReady]);

  useEffect(() => {
    if (!isReady || !playerRef.current) return;

    let rafId = 0;
    let intervalId = 0;

    const updateTime = () => {
      try {
        const player = playerRef.current;
        const t = Number(player?.getCurrentTime?.() ?? 0);
        if (Number.isFinite(t)) setCurrentTime(t);
      } catch {}
    };

    const updateDuration = () => {
      updateTime();
      const player = playerRef.current;
      if (player?.getVideoData?.()?.video_id !== videoId) return;
      const seconds = Number(player.getDuration?.());
      if (!Number.isFinite(seconds) || seconds <= 0) return;
      setMediaDuration((previous) =>
        previous.videoId === videoId && previous.seconds === seconds ? previous : { videoId, seconds });
    };

    const startRafLoop = () => {
      const tick = () => {
        updateTime();
        try {
          const state = Number(playerRef.current?.getPlayerState?.() ?? -1);
          if (state === 1) {
            rafId = window.requestAnimationFrame(tick);
            return;
          }
        } catch {}
      };

      rafId = window.requestAnimationFrame(tick);
    };

    updateDuration();
    startRafLoop();
    intervalId = window.setInterval(updateDuration, 400);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [isReady, isPlaying, videoId]);

  const api = useMemo<PlayerApi>(() => {
    return {
      isReady,
      isPlaying,
      currentTime,
      duration,
      play: () => playerRef.current?.playVideo(),
      pause: () => playerRef.current?.pauseVideo(),
      toggle: () => (isPlaying ? playerRef.current?.pauseVideo() : playerRef.current?.playVideo()),
      mountRef,
    };
  }, [isReady, isPlaying, currentTime, duration]);

  return api;
}
