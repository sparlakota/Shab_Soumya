"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, X, Trophy, RefreshCw, Forward, Zap } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useSharedMatch } from "@/hooks/use-shared-match";
import { logActivity } from "@/lib/activity";
import { CHALLENGES, type Challenge } from "@/lib/content/prompts";
import { GameShell } from "@/components/play/game-shell";
import { Chips, Countdown, Versus, shuffled } from "@/components/play/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { Challenge as SavedChallenge, Game, Profile } from "@/lib/database.types";

type Current = Challenge & { category: string; by: string; doubled: boolean; passed: boolean };
type Powers = { swap: number; pass: number; double: number };
type State = {
  target: number;
  category: string;
  turn: string;
  round: number;
  current: Current | null;
  scores: Record<string, number>;
  powers: Record<string, Powers>;
  used: string[];
};

const TARGETS = [10, 20, 35] as const;
const CATEGORIES = ["all", ...Object.keys(CHALLENGES)];
const POWERS: Powers = { swap: 3, pass: 2, double: 2 };

export function RandomChallenge({ game, profile, partner }: { game: Game; profile: Profile; partner: Profile }) {
  const supabase = useMemo(() => createClient(), []);
  const { loading, busy, match, start, save, close, abandon } = useSharedMatch<State>(game.id, profile);
  const [saved, setSaved] = useState<SavedChallenge[]>([]);
  const [target, setTarget] = useState<(typeof TARGETS)[number]>(20);
  const [category, setCategory] = useState("all");
  const other = (id: string) => (id === profile.id ? partner.id : profile.id);
  const name = (id: string) => (id === profile.id ? profile.display_name : partner.display_name);

  useEffect(() => {
    supabase
      .from("challenges")
      .select("*")
      .then(({ data }) => setSaved(data ?? []));
  }, [supabase]);

  function pick(state: State, points: number) {
    const categories = state.category === "all" ? Object.keys(CHALLENGES) : [state.category];
    const pool = categories.flatMap((c) => CHALLENGES[c].filter((ch) => ch.points === points).map((ch) => ({ ...ch, category: c })));
    const fresh = pool.filter((c) => !state.used.includes(c.prompt));
    return shuffled(fresh.length ? fresh : pool)[0];
  }

  function deal(state: State, points: number, by: string, extra: Partial<Current> = {}) {
    const next = pick(state, points);
    save({ ...state, current: { ...next, by, doubled: false, passed: false, ...extra }, used: [...state.used, next.prompt] });
  }

  async function judge(state: State, success: boolean) {
    const card = state.current!;
    const value = card.points * (card.doubled ? 2 : 1);
    const scores = { ...state.scores };
    if (success) scores[card.by] += value;
    else if (card.doubled) scores[card.by] = Math.max(0, scores[card.by] - card.points);
    const won = scores[card.by] >= state.target;
    const written = await save(
      { ...state, scores, current: null, round: state.round + 1, turn: other(state.turn) },
      won ? { winnerId: card.by, summary: { scores } } : undefined
    );
    if (!written) return;

    // Keeps the scoreboard's "challenges completed" count working.
    let id = saved.find((c) => c.prompt === card.prompt)?.id;
    if (!id) {
      const { data } = await supabase
        .from("challenges")
        .insert({ category: card.category, prompt: card.prompt, is_custom: false, created_by: profile.id })
        .select()
        .single();
      if (data) {
        id = data.id;
        setSaved((s) => [...s, data]);
      }
    }
    if (id) await supabase.from("challenge_completions").insert({ challenge_id: id, user_id: card.by, status: success ? "completed" : "skipped" });
    if (won) {
      await logActivity(supabase, {
        actionType: "challenge_completed",
        description: `${name(card.by)} won a Challenge Battle.`,
        targetType: "game_session",
      });
    }
  }

  let body: React.ReactNode;
  if (loading) body = <Skeleton className="h-56 w-full" />;
  else if (!match) {
    body = (
      <Card className="space-y-5 rounded-2xl p-6">
        <p className="text-sm text-muted-foreground">
          A battle of small challenges. Pick 1, 2 or 3 points worth; the other person judges. Each of you has {POWERS.swap} swaps, {POWERS.pass}{" "}
          passes and {POWERS.double} double-or-nothings.
        </p>
        <div>
          <p className="label-eyebrow mb-3">First to</p>
          <Chips options={TARGETS} value={target} onChange={setTarget} label={(n) => `${n} points`} />
        </div>
        <div>
          <p className="label-eyebrow mb-3">Flavour</p>
          <Chips options={CATEGORIES} value={category} onChange={setCategory} />
        </div>
        <Button
          className="w-full"
          size="lg"
          disabled={busy}
          onClick={() =>
            start(
              {
                target,
                category,
                turn: profile.id,
                round: 0,
                current: null,
                scores: { [profile.id]: 0, [partner.id]: 0 },
                powers: { [profile.id]: POWERS, [partner.id]: POWERS },
                used: [],
              },
              category
            )
          }
        >
          Start the battle
        </Button>
      </Card>
    );
  } else {
    const state = match.state;
    const scoreboard = (
      <Versus
        a={{ name: profile.display_name, score: state.scores[profile.id] }}
        b={{ name: partner.display_name, score: state.scores[partner.id] }}
        note={`first to ${state.target}`}
      />
    );

    if (match.status === "completed") {
      const winner = state.scores[profile.id] > state.scores[partner.id] ? profile.id : partner.id;
      body = (
        <div className="space-y-4">
          {scoreboard}
          <Card className="flex flex-col items-center gap-3 rounded-3xl p-8 text-center">
            <Trophy className="h-8 w-8 text-accent" />
            <p className="font-serif-display text-2xl">{name(winner)} is the champion!</p>
            <p className="text-sm text-muted-foreground">{state.round} challenges. Winner picks the next date.</p>
            <Button onClick={close}>Rematch</Button>
          </Card>
        </div>
      );
    } else {
      const card = state.current;
      const performing = card?.by === profile.id;
      const powers = state.powers[profile.id];
      const spend = (key: keyof Powers) => ({ ...state.powers, [profile.id]: { ...powers, [key]: powers[key] - 1 } });

      body = (
        <div className="space-y-4">
          {scoreboard}
          <p className="text-center text-xs text-muted-foreground">Challenge {state.round + 1}</p>
          {card ? (
            <>
              <Card className="flex min-h-56 flex-col items-center justify-center gap-4 rounded-3xl p-8 text-center">
                <span className="rounded-full bg-accent/10 px-3 py-1 text-[11px] font-medium uppercase tracking-wide text-accent">
                  {performing ? "Your" : `${name(card.by)}'s`} challenge · {card.category} · {card.points * (card.doubled ? 2 : 1)} pts
                  {card.doubled && " · double or nothing"}
                </span>
                <p className="font-serif-display text-2xl leading-snug">{card.prompt}</p>
                {card.seconds && <Countdown key={card.prompt} seconds={card.seconds} />}
              </Card>
              {performing ? (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy || !powers.swap || card.doubled}
                      onClick={() => deal({ ...state, powers: spend("swap") }, card.points, card.by, { passed: card.passed })}
                    >
                      <RefreshCw className="h-4 w-4" /> Swap {powers.swap}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy || !powers.pass || card.passed || card.doubled}
                      onClick={() => save({ ...state, powers: spend("pass"), current: { ...card, by: other(card.by), passed: true } })}
                    >
                      <Forward className="h-4 w-4" /> Pass {powers.pass}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy || !powers.double || card.doubled}
                      onClick={() => save({ ...state, powers: spend("double"), current: { ...card, doubled: true } })}
                    >
                      <Zap className="h-4 w-4" /> Double {powers.double}
                    </Button>
                  </div>
                  <p className="text-center text-xs text-muted-foreground">Do it, then {partner.display_name} judges.</p>
                </>
              ) : (
                <div className="flex gap-3">
                  <Button variant="outline" className="flex-1" disabled={busy} onClick={() => judge(state, false)}>
                    <X className="h-4 w-4" /> Nope
                  </Button>
                  <Button className="flex-1" disabled={busy} onClick={() => judge(state, true)}>
                    <Check className="h-4 w-4" /> Nailed it
                  </Button>
                </div>
              )}
            </>
          ) : state.turn === profile.id ? (
            <Card className="space-y-4 rounded-2xl p-6 text-center">
              <p className="font-serif-display text-lg">Your turn. How much are you going for?</p>
              <div className="grid grid-cols-3 gap-3">
                {([1, 2, 3] as const).map((n) => (
                  <Button key={n} variant={n === 3 ? "primary" : "outline"} className="h-20 flex-col" disabled={busy} onClick={() => deal(state, n, profile.id)}>
                    <span className="font-serif-display text-2xl">{n}</span>
                    <span className="text-xs">{["easy", "medium", "bring it"][n - 1]}</span>
                  </Button>
                ))}
              </div>
            </Card>
          ) : (
            <Card className="rounded-2xl p-10 text-center font-serif-display text-lg">{name(state.turn)} is choosing…</Card>
          )}
          <button onClick={abandon} className="block w-full text-center text-xs font-medium text-muted-foreground">
            End this game
          </button>
        </div>
      );
    }
  }

  return <GameShell game={game}>{body}</GameShell>;
}
