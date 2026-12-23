"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, X, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logActivity } from "@/lib/activity";
import { TRUTH_IDEAS } from "@/lib/content/prompts";
import { GameShell } from "@/components/play/game-shell";
import { Chips, Versus, parseMeta, shuffled } from "@/components/play/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { Game, GameSession, Profile, TtalStatement, TtalGuess } from "@/lib/database.types";

// A match is a run of rounds; the running score travels on each session.
type Match = { target: number; scores: Record<string, number> };
const TARGETS = [5, 8, 12] as const;

export function TwoTruths({ game, profile, partner }: { game: Game; profile: Profile; partner: Profile }) {
  const supabase = createClient();
  const [session, setSession] = useState<GameSession | null>(null);
  const [statements, setStatements] = useState<TtalStatement[]>([]);
  const [guess, setGuess] = useState<TtalGuess | null>(null);
  const [lastCreator, setLastCreator] = useState<string | null>(null);
  const [lastMatch, setLastMatch] = useState<Match | null>(null);
  const [target, setTarget] = useState<(typeof TARGETS)[number]>(8);
  const [ideas, setIdeas] = useState(() => TRUTH_IDEAS.slice(0, 3));
  const [allIn, setAllIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState(["", "", ""]);
  const [lieIndex, setLieIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  // The reveal needs to stay visible once the round completes. Filtering the
  // query to status=active only meant the moment submitGuess() marked a round
  // "completed", it vanished from both players' next load() — neither the
  // guesser nor the creator ever actually saw who was right. Broadening the
  // filter keeps it visible; dismissedSessionId (set by "Continue") is what
  // moves past it instead of the status filter doing so implicitly.
  const dismissedSessionId = useRef<string | null>(null);

  const load = useCallback(async () => {
    const { data: found } = await supabase
      .from("game_sessions")
      .select("*")
      .eq("game_id", game.id)
      .in("status", ["active", "completed"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const openSession = found && found.id !== dismissedSessionId.current ? found : null;

    if (openSession) {
      const [{ data: st }, { data: gs }] = await Promise.all([
        supabase.from("ttal_statements").select("*").eq("session_id", openSession.id).order("statement_order"),
        supabase.from("ttal_guesses").select("*").eq("session_id", openSession.id),
      ]);
      setSession(openSession);
      setStatements(st ?? []);
      setGuess(gs?.[0] ?? null);
    } else {
      setSession(null);
      setStatements([]);
      setGuess(null);
      const { data: lastCompleted } = await supabase
        .from("game_sessions")
        .select("*")
        .eq("game_id", game.id)
        .eq("status", "completed")
        .order("completed_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      setLastCreator(lastCompleted?.created_by ?? null);
      setLastMatch(parseMeta<Match>(lastCompleted?.category));
    }
    setLoading(false);
  }, [supabase, game.id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const channel = supabase
      .channel(`ttal-${game.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_sessions", filter: `game_id=eq.${game.id}` }, load)
      .subscribe();
    // Safety net — realtime UPDATE events have proven unreliable in practice, so
    // poll alongside the subscription rather than depend on it alone.
    const poll = setInterval(load, 4000);
    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [supabase, game.id, load]);

  const sessionId = session?.id;
  useEffect(() => {
    if (!sessionId) return;
    const channel = supabase
      .channel(`ttal-session-${sessionId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ttal_guesses", filter: `session_id=eq.${sessionId}` },
        load
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [sessionId, supabase, load]);

  async function submitRound() {
    if (drafts.some((d) => !d.trim())) return;
    setSubmitting(true);
    try {
      const { data: newSession } = await supabase
        .from("game_sessions")
        .insert({ game_id: game.id, status: "active", created_by: profile.id, category: JSON.stringify(ongoing ?? { v: 2, target, scores: { [profile.id]: 0, [partner.id]: 0 } }) })
        .select()
        .single();
      if (!newSession) return;
      await supabase.from("ttal_statements").insert(
        drafts.map((text, i) => ({
          session_id: newSession.id,
          statement_order: i,
          statement: text.trim(),
          is_lie: i === lieIndex,
          created_by: profile.id,
        }))
      );
      await logActivity(supabase, {
        actionType: "game_started",
        description: `${profile.display_name} started a round of Two Truths & a Lie.`,
        targetType: "game_session",
      });
      setDrafts(["", "", ""]);
      setLieIndex(0);
      load();
      setIdeas(shuffled(TRUTH_IDEAS).slice(0, 3));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitGuess(statementId: string) {
    if (!session) return;
    const statement = statements.find((s) => s.id === statementId);
    if (!statement) return;
    await supabase.from("ttal_guesses").insert({
      session_id: session.id,
      guesser_id: profile.id,
      guessed_statement_id: statementId,
      is_correct: statement.is_lie,
    });
    // "All in" is worth two points to whoever wins the round.
    const match = parseMeta<Match>(session.category);
    const winner = statement.is_lie ? profile.id : session.created_by;
    const scores = { ...(match?.scores ?? {}) };
    scores[winner] = (scores[winner] ?? 0) + (allIn ? 2 : 1);
    const over = !!match && scores[winner] >= match.target;
    await supabase.from("game_results").upsert(
      {
        session_id: session.id,
        is_match: statement.is_lie,
        winner_id: winner,
        summary: { allIn, over },
      },
      { onConflict: "session_id" }
    );
    await supabase
      .from("game_sessions")
      .update({ status: "completed", completed_at: new Date().toISOString(), category: match ? JSON.stringify({ ...match, scores }) : null })
      .eq("id", session.id);
    setAllIn(false);
    load();
  }

  const finished = (m: Match | null) => !!m && Math.max(...Object.values(m.scores)) >= m.target;
  const ongoing = lastMatch && !finished(lastMatch) ? lastMatch : null;
  const scoreboard = (m: Match | null) =>
    m && (
      <Versus
        a={{ name: profile.display_name, score: m.scores[profile.id] ?? 0 }}
        b={{ name: partner.display_name, score: m.scores[partner.id] ?? 0 }}
        note={`first to ${m.target}`}
      />
    );

  if (loading) {
    return (
      <GameShell game={game}>
        <Skeleton className="h-56 w-full" />
      </GameShell>
    );
  }

  // No active round.
  if (!session) {
    const myTurn = !lastCreator || lastCreator === partner.id;
    if (!myTurn) {
      return (
        <GameShell game={game}>
          <div className="mb-4">{scoreboard(ongoing)}</div>
          <Card className="flex flex-col items-center gap-3 rounded-2xl p-8 text-center">
            <p className="font-serif-display text-lg">It&apos;s {partner.display_name}&apos;s turn to write the statements.</p>
            <p className="text-sm text-muted-foreground">Check back once they&apos;ve started a round.</p>
          </Card>
        </GameShell>
      );
    }
    return (
      <GameShell game={game}>
        <div className="mb-4">{scoreboard(ongoing)}</div>
        <Card className="rounded-2xl p-6">
          {!ongoing && (
            <div className="mb-5">
              <p className="label-eyebrow mb-3">New match, first to</p>
              <Chips options={TARGETS} value={target} onChange={setTarget} label={(n) => `${n} points`} />
            </div>
          )}
          <p className="mb-1 font-serif-display text-lg">Your turn</p>
          <p className="mb-5 text-sm text-muted-foreground">
            Write three statements. Mark which one is the lie — {partner.display_name} will try to catch it.
          </p>
          <div className="space-y-3">
            {drafts.map((d, i) => (
              <div key={i} className="flex items-center gap-3">
                <button
                  onClick={() => setLieIndex(i)}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-medium transition-colors ${
                    lieIndex === i ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted-foreground"
                  }`}
                  title="Mark as the lie"
                >
                  {i + 1}
                </button>
                <Input
                  value={d}
                  onChange={(e) => {
                    const next = [...drafts];
                    next[i] = e.target.value;
                    setDrafts(next);
                  }}
                  placeholder={`Statement ${i + 1}${lieIndex === i ? " (the lie)" : ""}`}
                />
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Tap a number to mark that statement as the lie.</p>
          <div className="mt-4 rounded-xl bg-accent/5 p-3 text-xs text-muted-foreground">
            <p className="mb-1 font-medium text-accent">Stuck? Try one about:</p>
            <p>{ideas.join(" · ")}</p>
            <button type="button" onClick={() => setIdeas(shuffled(TRUTH_IDEAS).slice(0, 3))} className="mt-1 font-medium text-accent">
              More ideas
            </button>
          </div>
          <Button className="mt-5 w-full" size="lg" onClick={submitRound} disabled={submitting || drafts.some((d) => !d.trim())}>
            {submitting ? "Starting…" : "Submit"}
          </Button>
        </Card>
      </GameShell>
    );
  }

  const iAmCreator = session.created_by === profile.id;

  // Active round, no guess yet.
  if (!guess) {
    if (iAmCreator) {
      return (
        <GameShell game={game}>
          <Card className="flex flex-col items-center gap-3 p-8 text-center">
            <p className="font-serif-display text-lg">Waiting for {partner.display_name} to guess…</p>
            <div className="w-full space-y-2 pt-2 text-left">
              {statements.map((s) => (
                <div key={s.id} className="rounded-xl border border-border bg-background p-3 text-sm">
                  {s.statement}
                </div>
              ))}
            </div>
          </Card>
        </GameShell>
      );
    }
    return (
      <GameShell game={game}>
        <div className="mb-4">{scoreboard(parseMeta<Match>(session.category))}</div>
        <p className="mb-3 text-center text-sm text-muted-foreground">Which one is the lie?</p>
        <label className="mb-4 flex items-center justify-center gap-2 text-sm">
          <input type="checkbox" checked={allIn} onChange={(e) => setAllIn(e.target.checked)} className="accent-[var(--accent)]" />
          All in: 2 points if you&apos;re right, 2 to {partner.display_name} if you&apos;re wrong
        </label>
        <div className="space-y-3">
          {statements.map((s) => (
            <button
              key={s.id}
              onClick={() => submitGuess(s.id)}
              className="w-full rounded-2xl border border-border bg-card p-5 text-left transition-all hover:-translate-y-0.5 hover:border-accent hover:bg-accent/5"
            >
              {s.statement}
            </button>
          ))}
        </div>
      </GameShell>
    );
  }

  // Revealed.
  return (
    <GameShell game={game}>
      <div className="animate-fade-slide-up space-y-3">
        {scoreboard(parseMeta<Match>(session.category))}
        {finished(parseMeta<Match>(session.category)) && (
          <p className="text-center font-serif-display text-2xl text-accent">
            {(parseMeta<Match>(session.category)!.scores[profile.id] ?? 0) > (parseMeta<Match>(session.category)!.scores[partner.id] ?? 0)
              ? profile.display_name
              : partner.display_name}{" "}
            wins the match! 🏆
          </p>
        )}
        {statements.map((s) => {
          const wasGuessed = guess.guessed_statement_id === s.id;
          return (
            <div
              key={s.id}
              className={`flex items-center justify-between gap-3 rounded-2xl border p-4 ${
                s.is_lie ? "border-accent bg-accent/5" : "border-border bg-card"
              }`}
            >
              <span className="text-sm">{s.statement}</span>
              <div className="flex shrink-0 items-center gap-2">
                {s.is_lie && <Badge>The lie</Badge>}
                {wasGuessed && (guess.is_correct ? <Check className="h-4 w-4 text-success" /> : <X className="h-4 w-4 text-danger" />)}
              </div>
            </div>
          );
        })}
        <p className="flex items-center justify-center gap-2 pt-2 text-center font-serif-display text-xl text-accent">
          {guess.is_correct ? (
            <>
              <Sparkles className="h-5 w-5" /> Caught it.
            </>
          ) : (
            "Fooled you."
          )}
        </p>
        <Button
          className="w-full"
          size="lg"
          onClick={() => {
            if (session) dismissedSessionId.current = session.id;
            load();
          }}
        >
          {finished(parseMeta<Match>(session.category)) ? "New match" : "Next round"}
        </Button>
      </div>
    </GameShell>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-accent-foreground">
      {children}
    </span>
  );
}
