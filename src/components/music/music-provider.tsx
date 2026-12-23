"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { ChevronDown, ChevronUp, Headphones, Music2, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { privateChannelName } from "@/lib/private-channel";
import { useDraggable } from "@/hooks/use-draggable";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { createPlayer, ENDED, PLAYING, type YTPlayer } from "@/components/music/youtube";
import type { Profile } from "@/lib/database.types";

export type Track = { id: string; title: string };
type Now = Track & { playing: boolean };
type Message = Now & { position: number; action: boolean };

type MusicContext = {
  tracks: Track[];
  loaded: boolean;
  now: Now | null;
  play: (track: Track) => void;
  toggle: () => void;
  step: (by: number) => void;
  saveTracks: (change: (tracks: Track[]) => Track[]) => Promise<void>;
};

const Context = createContext<MusicContext | null>(null);
export const useMusic = () => useContext(Context)!;

// The shared playlist is a small JSON file in the private storage bucket.
const FILE = "music/playlist.json";

async function readPlaylist(): Promise<Track[]> {
  const { data } = await createClient().storage.from("memories").createSignedUrl(FILE, 60);
  if (!data) return [];
  const response = await fetch(data.signedUrl, { cache: "no-store" });
  return response.ok ? response.json() : [];
}

export function MusicProvider({ profile, partner, children }: { profile: Profile; partner: Profile; children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const { push } = useToast();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState<Now | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [folded, setFolded] = useState(false);
  const { ref: dragRef, style: dragStyle, handle: dragHandle } = useDraggable<HTMLElement>();

  const host = useRef<HTMLDivElement>(null);
  const player = useRef<Promise<YTPlayer> | null>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  // Live values for callbacks that outside events fire.
  const nowRef = useRef<Now | null>(null);
  const tracksRef = useRef<Track[]>([]);
  const loadedId = useRef<string | null>(null);
  const leader = useRef(false); // whoever pressed last keeps the other in time
  const closed = useRef(false);
  const stepRef = useRef<(by: number) => void>(() => {});

  const refresh = useCallback(async () => {
    const list = await readPlaylist().catch(() => null);
    if (list) {
      tracksRef.current = list;
      setTracks(list);
    }
    setLoaded(true);
  }, []);

  const position = useCallback(async () => (await player.current)?.getCurrentTime() ?? 0, []);

  const send = useCallback(
    async (action: boolean) => {
      const current = nowRef.current;
      if (!current) return;
      const payload: Message = { ...current, position: await position(), action };
      channel.current?.send({ type: "broadcast", event: "state", payload });
    },
    [position]
  );

  /** Makes this device's player match `next`, starting at `at` seconds. */
  const apply = useCallback(async (next: Now, at: number | null) => {
    nowRef.current = next;
    setNow(next);
    player.current ??= createPlayer(host.current!, {
      onStateChange: (state) => {
        if (state === PLAYING) setBlocked(false);
        if (state === ENDED) stepRef.current(1);
      },
      onError: () => stepRef.current(1), // removed or not allowed to embed
    });
    const yt = await player.current;
    if (nowRef.current !== next) return;

    if (loadedId.current !== next.id) {
      loadedId.current = next.id;
      yt.loadVideoById(next.id, at ?? 0);
      if (!next.playing) window.setTimeout(() => yt.pauseVideo(), 400);
    } else {
      if (at !== null && Math.abs(yt.getCurrentTime() - at) > 2) yt.seekTo(at, true);
      if (next.playing) yt.playVideo();
      else yt.pauseVideo();
    }
    // Browsers may refuse to start sound until the person taps something.
    if (next.playing) {
      window.setTimeout(() => {
        const state = yt.getPlayerState();
        if (nowRef.current?.playing && state !== PLAYING && state !== 3) setBlocked(true);
      }, 2500);
    } else setBlocked(false);
  }, []);

  const act = useCallback(
    async (next: Now, at: number | null) => {
      closed.current = false;
      leader.current = true;
      await apply(next, at);
      send(true);
    },
    [apply, send]
  );

  const play = useCallback((track: Track) => act({ ...track, playing: true }, 0), [act]);

  const toggle = useCallback(async () => {
    const current = nowRef.current;
    if (current) await act({ ...current, playing: !current.playing }, await position());
    else if (tracksRef.current[0]) play(tracksRef.current[0]);
  }, [act, play, position]);

  const step = useCallback(
    (by: number) => {
      const list = tracksRef.current;
      if (!list.length) return;
      const at = list.findIndex((t) => t.id === nowRef.current?.id);
      play(list[(at + by + list.length) % list.length]);
    },
    [play]
  );
  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  useEffect(() => {
    let cancelled = false;
    refresh();
    privateChannelName("music", profile, partner).then((name) => {
      if (cancelled) return;
      const next = supabase.channel(name);
      channel.current = next;
      next
        .on("broadcast", { event: "state" }, ({ payload }: { payload: Message }) => {
          const { position: at, action, ...state } = payload;
          if (action) {
            closed.current = false;
            leader.current = false;
          } else if (closed.current || leader.current) return;
          apply(state, state.playing ? at + 0.4 : at);
        })
        // Someone just opened the site: tell them what's on.
        .on("broadcast", { event: "hello" }, () => {
          if (nowRef.current?.playing && !closed.current) send(true);
        })
        .on("broadcast", { event: "playlist" }, () => refresh())
        .subscribe((status) => {
          if (status === "SUBSCRIBED") next.send({ type: "broadcast", event: "hello", payload: {} });
        });
    });
    const beat = window.setInterval(() => {
      if (leader.current && nowRef.current?.playing) send(false);
    }, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(beat);
      if (channel.current) supabase.removeChannel(channel.current);
      channel.current = null;
    };
  }, [supabase, profile, partner, apply, send, refresh]);

  const saveTracks = useCallback(
    async (change: (tracks: Track[]) => Track[]) => {
      // Re-read first so the other person's recent additions aren't lost.
      const latest = await readPlaylist().catch(() => tracksRef.current);
      const next = change(latest);
      const { error } = await supabase.storage
        .from("memories")
        .upload(FILE, new Blob([JSON.stringify(next)], { type: "application/json" }), { upsert: true, cacheControl: "0" });
      if (error) {
        push("Couldn't save the playlist. Try again.", "error");
        return;
      }
      tracksRef.current = next;
      setTracks(next);
      channel.current?.send({ type: "broadcast", event: "playlist", payload: {} });
    },
    [supabase, push]
  );

  async function close() {
    closed.current = true;
    leader.current = false;
    (await player.current)?.pauseVideo();
    nowRef.current = null;
    setNow(null);
    setBlocked(false);
  }

  const value = useMemo(() => ({ tracks, loaded, now, play, toggle, step, saveTracks }), [tracks, loaded, now, play, toggle, step, saveTracks]);
  const button = "flex h-9 w-9 items-center justify-center rounded-full text-accent hover:bg-accent/10";

  return (
    <Context.Provider value={value}>
      {children}
      {/* Kept mounted so the YouTube player survives page changes. */}
      <section
        ref={dragRef}
        style={dragStyle}
        aria-label="Now playing"
        className={cn("fixed bottom-24 left-3 z-[3400] w-64 overflow-hidden rounded-3xl border-2 border-accent-soft bg-card shadow-2xl lg:bottom-4", !now && "hidden")}
      >
        <div {...dragHandle} className="flex cursor-grab touch-none items-center gap-2 bg-gradient-to-r from-accent to-rose px-3 py-2 text-white active:cursor-grabbing">
          <Music2 className="h-4 w-4 shrink-0" />
          <p className="min-w-0 flex-1 truncate text-xs font-medium">{now?.title}</p>
          <button type="button" onClick={() => setFolded(!folded)} aria-label={folded ? "Show video" : "Hide video"}>
            {folded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          <button type="button" onClick={close} aria-label="Close player (only for you)">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div ref={host} className={cn("w-full bg-black", folded ? "h-0 overflow-hidden" : "aspect-video")} />
        {blocked && (
          <button
            type="button"
            onClick={async () => {
              setBlocked(false);
              (await player.current)?.playVideo();
              // Ask the other side where the song is now.
              channel.current?.send({ type: "broadcast", event: "hello", payload: {} });
            }}
            className="flex w-full items-center justify-center gap-2 bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground"
          >
            <Headphones className="h-4 w-4" /> Tap to listen together
          </button>
        )}
        <div className="flex items-center justify-center gap-3 py-1.5">
          <button type="button" className={button} onClick={() => step(-1)} aria-label="Previous song">
            <SkipBack className="h-4 w-4" />
          </button>
          <button type="button" className={cn(button, "bg-accent/10")} onClick={toggle} aria-label={now?.playing ? "Pause" : "Play"}>
            {now?.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button type="button" className={button} onClick={() => step(1)} aria-label="Next song">
            <SkipForward className="h-4 w-4" />
          </button>
        </div>
      </section>
    </Context.Provider>
  );
}
