"use client";

import { useEffect, useRef, useState } from "react";
import { Save, Loader2, Check, Shuffle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useSimultaneousRound, type Verdict } from "@/hooks/use-simultaneous-round";
import { logActivity } from "@/lib/activity";
import { getSignedUrl, buildStoragePath } from "@/lib/storage";
import { DRAW_SAME, DRAW_WORDS } from "@/lib/content/prompts";
import { GameShell } from "@/components/play/game-shell";
import { Chips, Countdown, RevealCountdown, parseMeta, shuffled } from "@/components/play/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { DrawingCanvas, type DrawingCanvasHandle } from "@/components/play/draw-together/drawing-canvas";
import type { Game, GameAnswer, GameSession, Profile } from "@/lib/database.types";

// "same": you both draw the prompt. "guess": one draws a secret word, the other names it.
type Mode = "same" | "guess";
type Meta = { mode: Mode; prompts: string[]; n: number; seconds: number; drawer: string };

const ROUNDS = [3, 5, 8, 12] as const;
const TIMES = [60, 90, 180, 0] as const;

const clean = (text: string) => text.toLowerCase().replace(/[^a-z]/g, "").replace(/s$/, "");

function judge(a: GameAnswer, b: GameAnswer, session: GameSession): Verdict {
  const meta = parseMeta<Meta>(session.custom_question);
  if (meta?.mode !== "guess") return { isMatch: null };
  const guess = a.user_id === meta.drawer ? b : a;
  const right = clean(guess.answer) === clean(meta.prompts[meta.n]);
  return { isMatch: right, winnerId: right ? guess.user_id : null, summary: { word: meta.prompts[meta.n] } };
}

export function DrawTogether({ game, profile, partner }: { game: Game; profile: Profile; partner: Profile }) {
  const supabase = createClient();
  const { push } = useToast();
  const round = useSimultaneousRound({ gameId: game.id, profile, partner, judge });
  const meta = parseMeta<Meta>(round.session?.custom_question);

  async function startRound(next: Meta) {
    try {
      await round.createRound(JSON.stringify({ v: 2, ...next }), next.mode);
    } catch {
      push("Couldn't start the round. Try again.", "error");
    }
  }

  async function begin(mode: Mode, rounds: number, seconds: number, own: string) {
    const bank = mode === "same" ? DRAW_SAME : DRAW_WORDS;
    const prompts = [...(own ? [own] : []), ...shuffled(bank)].slice(0, rounds);
    await startRound({ mode, prompts, n: 0, seconds, drawer: profile.id });
    await logActivity(supabase, {
      actionType: "game_started",
      description: `${profile.display_name} started a ${rounds}-round Draw Together.`,
      targetType: "game_session",
    });
  }

  async function playNext(current: Meta) {
    const newer = round.nextReady;
    round.reset();
    // In guessing games the two of you take turns holding the pen.
    if (!newer && current.n + 1 < current.prompts.length) {
      await startRound({ ...current, n: current.n + 1, drawer: current.drawer === profile.id ? partner.id : profile.id });
    }
  }

  let body: React.ReactNode;
  if (round.loading) body = <Skeleton className="h-72 w-full" />;
  else if (!meta || !round.session) body = <Setup onStart={begin} />;
  else if (round.phase === "revealing") body = <RevealCountdown value={round.revealCountdown} />;
  else if (round.myAnswer && round.partnerAnswer) {
    body = <Reveal key={round.session.id} meta={meta} session={round.session} mine={round.myAnswer} theirs={round.partnerAnswer} profile={profile} partner={partner} nextReady={round.nextReady} onNext={() => playNext(meta)} onFinish={round.reset} />;
  } else {
    body = <Turn key={round.session.id} meta={meta} session={round.session} profile={profile} partner={partner} mine={round.myAnswer} theirs={round.partnerAnswer} onSubmit={round.submitAnswer} onCancel={round.abandonRound} />;
  }

  return <GameShell game={game}>{body}</GameShell>;
}

function Setup({ onStart }: { onStart: (mode: Mode, rounds: number, seconds: number, own: string) => Promise<void> }) {
  const [mode, setMode] = useState<Mode>("guess");
  const [rounds, setRounds] = useState<(typeof ROUNDS)[number]>(5);
  const [seconds, setSeconds] = useState<(typeof TIMES)[number]>(90);
  const [own, setOwn] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <Card className="space-y-5 rounded-2xl p-6">
      <div>
        <p className="label-eyebrow mb-3">How to play</p>
        <Chips options={["guess", "same"] as const} value={mode} onChange={setMode} label={(m) => (m === "guess" ? "Draw & guess" : "Both draw the same")} />
        <p className="mt-2 text-xs text-muted-foreground">
          {mode === "guess" ? "One draws a secret word, the other guesses it. You swap every round." : "You both draw the same easy prompt, then compare."}
        </p>
      </div>
      <div>
        <p className="label-eyebrow mb-3">Rounds</p>
        <Chips options={ROUNDS} value={rounds} onChange={setRounds} />
      </div>
      <div>
        <p className="label-eyebrow mb-3">Time to draw</p>
        <Chips options={TIMES} value={seconds} onChange={setSeconds} label={(s) => (s ? `${s} seconds` : "No limit")} />
      </div>
      <Input value={own} onChange={(e) => setOwn(e.target.value)} placeholder={mode === "guess" ? "Optional: your own secret word for round one" : "Optional: your own first prompt"} />
      <Button
        className="w-full"
        size="lg"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await onStart(mode, rounds, seconds, own.trim());
          setBusy(false);
        }}
      >
        {busy ? "Starting…" : "Start"}
      </Button>
    </Card>
  );
}

function useDrawingUrl(path: string | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (path) getSignedUrl(createClient(), "memories", path).then(setUrl);
  }, [path]);
  return url;
}

function Drawing({ url, label }: { url: string | null; label: string }) {
  return (
    <div>
      <p className="mb-1.5 text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={label} className="w-full rounded-2xl border border-border" />
      ) : (
        <div className="flex h-48 items-center justify-center rounded-2xl border border-border bg-card">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      )}
    </div>
  );
}

function Turn({
  meta,
  session,
  profile,
  partner,
  mine,
  theirs,
  onSubmit,
  onCancel,
}: {
  meta: Meta;
  session: GameSession;
  profile: Profile;
  partner: Profile;
  mine?: GameAnswer;
  theirs?: GameAnswer;
  onSubmit: (answer: string) => Promise<void>;
  onCancel: () => void;
}) {
  const supabase = createClient();
  const { push } = useToast();
  const canvasRef = useRef<DrawingCanvasHandle>(null);
  const [busy, setBusy] = useState(false);
  const [guess, setGuess] = useState("");
  const prompt = meta.prompts[meta.n];
  const guessing = meta.mode === "guess" && meta.drawer !== profile.id;
  const sketch = useDrawingUrl(guessing ? theirs?.answer : undefined);

  async function submitDrawing(timedOut = false) {
    if (busy || !canvasRef.current) return;
    if (canvasRef.current.isEmpty() && !timedOut) return push("Draw something first.", "info");
    setBusy(true);
    try {
      const blob = await canvasRef.current.exportPng();
      if (!blob) throw new Error("export failed");
      const file = new File([blob], "drawing.png", { type: "image/png" });
      const path = buildStoragePath(profile.id, file);
      const { error } = await supabase.storage.from("memories").upload(path, file, { cacheControl: "3600" });
      if (error) throw error;
      await onSubmit(path);
      await supabase.from("drawings").insert({ session_id: session.id, user_id: profile.id, storage_path: path });
    } catch {
      push("Couldn't save that drawing. Try again.", "error");
      setBusy(false);
    }
  }

  const header = (
    <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
      <span>
        Round {meta.n + 1} of {meta.prompts.length}
      </span>
      <button onClick={onCancel} className="font-medium">
        End game
      </button>
    </div>
  );
  const waiting = (text: string) => (
    <>
      {header}
      <Card className="flex flex-col items-center gap-3 rounded-2xl p-10 text-center">
        <Check className="h-8 w-8 text-success" strokeWidth={1.5} />
        <p className="font-serif-display text-lg">{text}</p>
      </Card>
    </>
  );

  if (mine) return waiting(meta.mode === "guess" && !guessing ? `Sent. ${partner.display_name} is guessing…` : `Waiting for ${partner.display_name}…`);

  if (guessing) {
    if (!theirs) return waiting(`${partner.display_name} is drawing something for you…`);
    return (
      <>
        {header}
        <Drawing url={sketch} label={`${partner.display_name} drew this`} />
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (guess.trim()) onSubmit(guess.trim()).catch(() => push("Couldn't send your guess. Try again.", "error"));
          }}
        >
          <Input value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="What is it? One or two words" autoFocus />
          <Button type="submit" disabled={!guess.trim()}>
            Guess
          </Button>
        </form>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {prompt.length} characters. Starts with &ldquo;{prompt[0].toUpperCase()}&rdquo;.
        </p>
      </>
    );
  }

  return (
    <>
      {header}
      <p className="mb-1 text-center font-serif-display text-2xl">{meta.mode === "guess" ? `Draw: ${prompt}` : prompt}</p>
      {meta.mode === "guess" && <p className="mb-3 text-center text-xs text-muted-foreground">Only you can see the word. No writing it!</p>}
      {meta.seconds > 0 && (
        <div className="mb-3 flex justify-center">
          <Countdown seconds={meta.seconds} autoStart onDone={() => submitDrawing(true)} />
        </div>
      )}
      <DrawingCanvas ref={canvasRef} disabled={busy} />
      <Button className="mt-4 w-full" size="lg" onClick={() => submitDrawing()} disabled={busy}>
        {busy ? "Saving…" : meta.mode === "guess" ? `Send to ${partner.display_name}` : "Submit drawing"}
      </Button>
    </>
  );
}

function Reveal({
  meta,
  session,
  mine,
  theirs,
  profile,
  partner,
  nextReady,
  onNext,
  onFinish,
}: {
  meta: Meta;
  session: GameSession;
  mine: GameAnswer;
  theirs: GameAnswer;
  profile: Profile;
  partner: Profile;
  nextReady: boolean;
  onNext: () => void;
  onFinish: () => void;
}) {
  const supabase = createClient();
  const { push } = useToast();
  const [saved, setSaved] = useState(false);
  const guessMode = meta.mode === "guess";
  const drawerIsMe = meta.drawer === profile.id;
  const drawingPaths = guessMode ? [drawerIsMe ? mine.answer : theirs.answer] : [mine.answer, theirs.answer];
  const myUrl = useDrawingUrl(!guessMode || drawerIsMe ? mine.answer : undefined);
  const theirUrl = useDrawingUrl(!guessMode || !drawerIsMe ? theirs.answer : undefined);
  const guess = drawerIsMe ? theirs.answer : mine.answer;
  const right = guessMode && clean(guess) === clean(meta.prompts[meta.n]);
  const last = meta.n + 1 >= meta.prompts.length;

  async function save() {
    const { data: memory } = await supabase
      .from("memories")
      .insert({ caption: meta.prompts[meta.n], added_by: profile.id, tags: ["draw-together"] })
      .select()
      .single();
    if (!memory) return push("Couldn't save that. Try again.", "error");
    const { error } = await supabase.from("memory_media").insert(drawingPaths.map((storage_path) => ({ memory_id: memory.id, storage_path, media_type: "image" as const })));
    if (error) return push("Couldn't save that. Try again.", "error");
    await supabase.from("drawings").update({ saved_to_memories: true }).eq("session_id", session.id);
    setSaved(true);
    push("Saved to Memories.", "success");
  }

  return (
    <div className="animate-fade-slide-up space-y-4">
      <p className="text-center text-xs text-muted-foreground">
        Round {meta.n + 1} of {meta.prompts.length}
      </p>
      {guessMode ? (
        <>
          <Card className="rounded-2xl p-5 text-center">
            <p className="font-serif-display text-2xl text-accent">{right ? "Got it! 🎉" : "Not quite 🙈"}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              The word was <b>{meta.prompts[meta.n]}</b> · {drawerIsMe ? partner.display_name : "You"} guessed &ldquo;{guess}&rdquo;
            </p>
          </Card>
          <Drawing url={drawerIsMe ? myUrl : theirUrl} label={`${drawerIsMe ? "Your" : `${partner.display_name}'s`} drawing`} />
        </>
      ) : (
        <>
          <p className="text-center font-serif-display text-xl">{meta.prompts[meta.n]}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Drawing url={myUrl} label={profile.display_name} />
            <Drawing url={theirUrl} label={partner.display_name} />
          </div>
        </>
      )}
      <div className="flex gap-3">
        <Button variant="outline" className="flex-1" onClick={save} disabled={saved}>
          <Save className="h-4 w-4" /> {saved ? "Saved" : "Save to Memories"}
        </Button>
        <Button className="flex-1" onClick={last && !nextReady ? onFinish : onNext}>
          <Shuffle className="h-4 w-4" /> {nextReady ? "Join next round" : last ? "New game" : "Next round"}
        </Button>
      </div>
    </div>
  );
}
