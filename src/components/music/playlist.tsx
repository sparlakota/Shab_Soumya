"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Disc3, Pause, Play, Plus, Trash2 } from "lucide-react";
import { useMusic, type Track } from "@/components/music/music-provider";
import { createPlayer, CUED, parseYouTubeLink, type YTPlayer } from "@/components/music/youtube";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

export const PLAYLIST_NAME = "Madam B's Playlist";

/** Reads the song ids of a YouTube playlist with a hidden player (no API key). */
async function playlistIds(list: string) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-9999px;width:200px;height:200px";
  document.body.appendChild(host);
  let player: YTPlayer | undefined;
  try {
    let done: (ids: string[]) => void;
    const ids = new Promise<string[]>((resolve) => (done = resolve));
    player = await createPlayer(host, {
      onStateChange: (state) => {
        if (state === CUED) done(player?.getPlaylist() ?? []);
      },
    });
    player.cuePlaylist({ listType: "playlist", list });
    return await Promise.race([ids, new Promise<string[]>((resolve) => window.setTimeout(() => resolve(player?.getPlaylist() ?? []), 8000))]);
  } finally {
    player?.destroy();
    host.remove();
  }
}

async function titleFor(id: string) {
  const response = await fetch(`/api/youtube-title?id=${id}`).catch(() => null);
  const data = response?.ok ? await response.json().catch(() => null) : null;
  return (data?.title as string | undefined) ?? "Untitled song";
}

function AddSongs() {
  const { saveTracks } = useMusic();
  const { push } = useToast();
  const [link, setLink] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  const busy = useRef(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseYouTubeLink(link);
    if (!parsed) return push("Paste a YouTube video or playlist link.", "info");
    if (busy.current) return;
    busy.current = true;
    setWorking("Looking it up…");
    try {
      const ids = parsed.video ? [parsed.video] : await playlistIds(parsed.list!);
      if (!ids.length) return push("Couldn't read that playlist. Set it to Public or Unlisted on YouTube.", "error");
      const found: Track[] = [];
      for (let i = 0; i < ids.length; i += 8) {
        setWorking(`Adding ${Math.min(i + 8, ids.length)} of ${ids.length}…`);
        found.push(...(await Promise.all(ids.slice(i, i + 8).map(async (id) => ({ id, title: await titleFor(id) })))));
      }
      await saveTracks((tracks) => [...tracks, ...found.filter((f) => !tracks.some((t) => t.id === f.id))]);
      setLink("");
      push(found.length === 1 ? "Song added." : `${found.length} songs added.`, "success");
    } catch {
      push("Couldn't reach YouTube. Try again.", "error");
    } finally {
      busy.current = false;
      setWorking(null);
    }
  }

  return (
    <Card className="rounded-2xl p-4">
      <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
        <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste a YouTube song or playlist link" />
        <Button type="submit" disabled={!link.trim() || !!working}>
          <Plus className="h-4 w-4" /> {working ?? "Add"}
        </Button>
      </form>
    </Card>
  );
}

export function Playlist({ compact = false }: { compact?: boolean }) {
  const { tracks, loaded, now, play, toggle, saveTracks } = useMusic();
  const playing = !!now?.playing;
  const shown = compact ? tracks.slice(0, 5) : tracks;

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden rounded-3xl">
        <div className="flex items-center gap-4 bg-gradient-to-r from-accent to-rose p-5 text-white">
          <Disc3 className={cn("h-14 w-14 shrink-0", playing && "animate-spin [animation-duration:4s]")} strokeWidth={1.25} />
          <div className="min-w-0 flex-1">
            <p className="font-serif-display text-2xl">{PLAYLIST_NAME}</p>
            <p className="truncate text-xs opacity-80">
              {now ? now.title : loaded ? `${tracks.length} songs · plays on both your screens` : "Loading…"}
            </p>
          </div>
          {tracks.length > 0 && (
            <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-accent">
              {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
            </button>
          )}
        </div>
        {loaded && !tracks.length && <p className="p-5 text-center text-sm text-muted-foreground">No songs yet. Paste a link to start the playlist.</p>}
        <ol className="divide-y divide-border">
          {shown.map((t, i) => (
            <li key={t.id} className={cn("flex items-center gap-3 px-4 py-2.5", now?.id === t.id && "bg-accent/10")}>
              <span className="w-5 text-right text-xs text-muted-foreground">{i + 1}</span>
              <button type="button" onClick={() => play(t)} className="min-w-0 flex-1 truncate text-left text-sm hover:text-accent">
                {t.title}
              </button>
              {!compact && (
                <button type="button" onClick={() => saveTracks((all) => all.filter((x) => x.id !== t.id))} aria-label={`Remove ${t.title}`} className="text-muted-foreground hover:text-danger">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ol>
        {compact && (
          <Link href="/music" className="block border-t border-border p-3 text-center text-xs font-medium text-accent">
            {tracks.length ? "See the whole playlist" : "Add songs"}
          </Link>
        )}
      </Card>
      {!compact && <AddSongs />}
    </div>
  );
}
