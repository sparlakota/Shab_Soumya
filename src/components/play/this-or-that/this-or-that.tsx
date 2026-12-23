"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Heart, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useSimultaneousRound, type Verdict } from "@/hooks/use-simultaneous-round";
import { logActivity } from "@/lib/activity";
import { TOT_CATEGORIES, totQuestions } from "@/lib/content/this-or-that";
import { GameShell } from "@/components/play/game-shell";
import { Chips, Progress, RevealCountdown, parseMeta, shuffled } from "@/components/play/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import type { Game, GameAnswer, GameSession, Profile } from "@/lib/database.types";

type Meta = { qs: string[] };

const LENGTHS = [10, 20, 30, 50] as const;
const CHOICES = ["mixed", ...TOT_CATEGORIES] as const;

const options = (question: string) => question.replace(/\?$/, "").split(/ or /);
const picksOf = (answer?: GameAnswer) => (answer ? (JSON.parse(answer.answer) as number[]) : []);
const matches = (a: number[], b: number[]) => a.filter((pick, i) => pick === b[i]).length;

// A round counts as a match when you agree on at least seven in ten.
function judge(a: GameAnswer, b: GameAnswer): Verdict {
  const mine = picksOf(a);
  const same = matches(mine, picksOf(b));
  return { isMatch: same / mine.length >= 0.7, summary: { same, total: mine.length } };
}

export function ThisOrThat({ game, profile, partner }: { game: Game; profile: Profile; partner: Profile }) {
  const round = useSimultaneousRound({ gameId: game.id, profile, partner, judge });
  const meta = parseMeta<Meta>(round.session?.custom_question);

  if (round.loading) {
    return (
      <GameShell game={game}>
        <Skeleton className="h-56 w-full" />
      </GameShell>
    );
  }

  return (
    <GameShell game={game}>
      {!meta || !round.session ? (
        <Setup round={round} profile={profile} />
      ) : !round.myAnswer ? (
        <Quiz key={round.session.id} session={round.session} questions={meta.qs} partner={partner} onSubmit={round.submitAnswer} onCancel={round.abandonRound} />
      ) : !round.partnerAnswer ? (
        <Card className="flex flex-col items-center gap-3 rounded-2xl p-10 text-center">
          <Check className="h-8 w-8 text-success" strokeWidth={1.5} />
          <p className="font-serif-display text-xl">All {meta.qs.length} answered.</p>
          <p className="text-sm text-muted-foreground">
            Waiting for {partner.display_name}. {partner.display_name} can answer any time and the results will be here.
          </p>
          <Button variant="outline" onClick={round.abandonRound}>
            Cancel round
          </Button>
        </Card>
      ) : round.phase === "revealing" ? (
        <RevealCountdown value={round.revealCountdown} />
      ) : (
        <Results questions={meta.qs} mine={picksOf(round.myAnswer)} theirs={picksOf(round.partnerAnswer)} profile={profile} partner={partner} nextReady={round.nextReady} onNext={round.reset} />
      )}
    </GameShell>
  );
}

function Setup({ round, profile }: { round: ReturnType<typeof useSimultaneousRound>; profile: Profile }) {
  const { push } = useToast();
  const [category, setCategory] = useState<(typeof CHOICES)[number]>("mixed");
  const [length, setLength] = useState<(typeof LENGTHS)[number]>(20);
  const [custom, setCustom] = useState("");
  const [starting, setStarting] = useState(false);
  const extra = custom.split("\n").map((q) => q.trim()).filter((q) => / or /i.test(q));
  const pool = useMemo(() => (category === "mixed" ? TOT_CATEGORIES.flatMap(totQuestions) : totQuestions(category)), [category]);

  async function start() {
    setStarting(true);
    try {
      const qs = [...extra.map((q) => q.replace(/ or /i, " or ")), ...shuffled(pool)].slice(0, Math.max(length, extra.length));
      await round.createRound(JSON.stringify({ v: 2, qs: shuffled(qs) }), category);
      await logActivity(createClient(), {
        actionType: "game_started",
        description: `${profile.display_name} started a ${qs.length}-question This or That.`,
        targetType: "game_session",
      });
    } catch {
      push("Couldn't start the round. Try again.", "error");
    } finally {
      setStarting(false);
    }
  }

  return (
    <Card className="space-y-5 rounded-2xl p-6">
      <div>
        <p className="label-eyebrow mb-3">Category</p>
        <Chips options={CHOICES} value={category} onChange={setCategory} />
      </div>
      <div>
        <p className="label-eyebrow mb-3">How many</p>
        <Chips options={LENGTHS} value={length} onChange={setLength} label={(n) => `${n} questions`} />
      </div>
      <details>
        <summary className="cursor-pointer text-sm font-medium text-accent">Slip in your own questions</summary>
        <textarea
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          rows={3}
          placeholder={"One per line, like: Goa or Pondicherry?"}
          className="mt-3 w-full rounded-xl border border-border bg-background p-3 text-sm outline-none focus:border-accent"
        />
      </details>
      <Button className="w-full" size="lg" onClick={start} disabled={starting}>
        {starting ? "Starting…" : "Start"}
      </Button>
    </Card>
  );
}

function Quiz({
  session,
  questions,
  partner,
  onSubmit,
  onCancel,
}: {
  session: GameSession;
  questions: string[];
  partner: Profile;
  onSubmit: (answer: string) => Promise<void>;
  onCancel: () => void;
}) {
  const { push } = useToast();
  const storageKey = `tot-${session.id}`;
  // Kept across refreshes, so a long round isn't lost halfway.
  const [picks, setPicks] = useState<number[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    } catch {
      return [];
    }
  });
  const [sending, setSending] = useState(false);
  const index = picks.length;

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(picks));
  }, [picks, storageKey]);

  async function send(all: number[]) {
    setSending(true);
    try {
      await onSubmit(JSON.stringify(all));
      localStorage.removeItem(storageKey);
    } catch {
      push("Couldn't send your answers. Tap to try again.", "error");
      setSending(false);
    }
  }

  function pick(choice: number) {
    const next = [...picks, choice];
    setPicks(next);
    if (next.length === questions.length) send(next);
  }

  if (index >= questions.length) {
    return (
      <Button className="w-full" size="lg" disabled={sending} onClick={() => send(picks)}>
        {sending ? "Sending…" : "Send my answers"}
      </Button>
    );
  }

  const question = questions[index];
  return (
    <div className="space-y-5">
      <Progress done={index} total={questions.length} />
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {index + 1} of {questions.length}
        </span>
        <span>{partner.display_name} gets the same questions</span>
      </div>
      <p key={question} className="animate-fade-slide-up text-center font-serif-display text-2xl">
        {question}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {options(question).map((option, i) => (
          <button
            key={`${index}-${option}`}
            onClick={() => pick(i)}
            className="rounded-3xl border-2 border-border bg-card p-8 text-center font-serif-display text-xl transition-all hover:-translate-y-0.5 hover:border-accent hover:bg-accent/5"
          >
            {option}
          </button>
        ))}
      </div>
      <div className="flex justify-between text-xs font-medium">
        <button onClick={() => setPicks(picks.slice(0, -1))} disabled={!index} className="text-accent disabled:opacity-30">
          ← Back one
        </button>
        <button onClick={onCancel} className="text-muted-foreground">
          Cancel round
        </button>
      </div>
    </div>
  );
}

function Results({
  questions,
  mine,
  theirs,
  profile,
  partner,
  nextReady,
  onNext,
}: {
  questions: string[];
  mine: number[];
  theirs: number[];
  profile: Profile;
  partner: Profile;
  nextReady: boolean;
  onNext: () => void;
}) {
  const same = matches(mine, theirs);
  const percent = Math.round((same / questions.length) * 100);
  const headline =
    percent >= 80 ? "Same brain, two bodies." : percent >= 60 ? "Very much in sync." : percent >= 40 ? "Opposites with potential." : "We need to talk. Over chai.";

  return (
    <div className="animate-fade-slide-up space-y-4">
      <Card className="rounded-3xl p-6 text-center">
        <Heart className="mx-auto mb-2 h-6 w-6 fill-accent text-accent" />
        <p className="font-serif-display text-5xl text-accent">{percent}%</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {same} of {questions.length} the same
        </p>
        <p className="mt-2 font-serif-display text-lg">{headline}</p>
      </Card>
      <Button className="w-full" size="lg" onClick={onNext}>
        {nextReady ? `${partner.display_name} started another round →` : "Play another"}
      </Button>
      {questions.map((q, i) => {
        const [a, b] = [options(q)[mine[i]], options(q)[theirs[i]]];
        const agree = mine[i] === theirs[i];
        return (
          <Card key={q} className="flex items-start gap-3 rounded-2xl p-4">
            {agree ? <Check className="h-4 w-4 shrink-0 text-success" /> : <X className="h-4 w-4 shrink-0 text-accent-soft" />}
            <div className="text-sm">
              <p className="font-medium">{q}</p>
              <p className="text-muted-foreground">
                {agree ? `Both: ${a}` : `${profile.display_name}: ${a} · ${partner.display_name}: ${b}`}
              </p>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
