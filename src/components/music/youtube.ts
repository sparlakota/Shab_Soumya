// The few parts of YouTube's IFrame player that we use.
export type YTPlayer = {
  loadVideoById(id: string, startSeconds?: number): void;
  cuePlaylist(options: { listType: "playlist"; list: string }): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getPlaylist(): string[] | null;
  destroy(): void;
};

export const PLAYING = 1;
export const ENDED = 0;
export const CUED = 5;

type YTNamespace = {
  Player: new (
    element: HTMLElement,
    options: {
      width: string;
      height: string;
      playerVars: Record<string, number>;
      events: { onReady: () => void; onStateChange?: (e: { data: number }) => void; onError?: () => void };
    }
  ) => YTPlayer;
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let api: Promise<YTNamespace> | null = null;

function loadApi() {
  api ??= new Promise<YTNamespace>((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      api = null;
      reject(new Error("YouTube is unreachable"));
    };
    document.head.appendChild(script);
  });
  return api;
}

/** Puts a player inside `host`. YouTube replaces the element it's given, so it
 * gets a child React doesn't know about. */
export async function createPlayer(
  host: HTMLElement,
  handlers: { onStateChange?: (state: number) => void; onError?: () => void } = {}
) {
  const YT = await loadApi();
  const slot = document.createElement("div");
  host.appendChild(slot);
  return new Promise<YTPlayer>((resolve) => {
    const player = new YT.Player(slot, {
      width: "100%",
      height: "100%",
      playerVars: { playsinline: 1, rel: 0 },
      events: {
        onReady: () => resolve(player),
        onStateChange: (e) => handlers.onStateChange?.(e.data),
        onError: () => handlers.onError?.(),
      },
    });
  });
}

export function parseYouTubeLink(link: string) {
  try {
    const url = new URL(link.trim());
    if (!/(^|\.)(youtube\.com|youtu\.be)$/.test(url.hostname)) return null;
    const list = url.searchParams.get("list");
    const short = url.hostname.endsWith("youtu.be") ? url.pathname.slice(1) : null;
    const video = url.searchParams.get("v") ?? short ?? /\/(shorts|embed|live)\/([\w-]{11})/.exec(url.pathname)?.[2] ?? null;
    // "RD…" lists are YouTube's endless auto-mixes; take just the song.
    if (list && !(list.startsWith("RD") && video)) return { list, video: null };
    return video && /^[\w-]{11}$/.test(video) ? { list: null, video } : null;
  } catch {
    return null;
  }
}
