"use client";

import { useEffect, useMemo, useState } from "react";
import { MessageCircleQuestion, Flame, Shuffle, Plus, Check, X, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useSharedMatch } from "@/hooks/use-shared-match";
import { logActivity } from "@/lib/activity";
import { DARES, TRUTHS, LEVELS, type Level } from "@/lib/content/prompts";
import { GameShell } from "@/components/play/game-shell";
import { Chips, Countdown, Versus, shuffled } from "@/components/play/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import type { Game, Profile, TruthDarePrompt, TruthDareType } from "@/lib/database.types";

type State = {
  target: number;
  turn: string;
  round: number;
  current: { type: TruthDareType; level: Level; text: string; promptId: string | null } | null;
  scores: Record<string, number>;
  skips: Record<string, number>;
  used: string[];
};

const TARGETS = [15, 30, 50] as const;
const POINTS: Record<Level, number> = { cute: 1, funny: 1, deep: 2, flirty: 2, bold: 3 };
const SKIPS = 3;
const isBonus = (round: number) => round % 5 === 4;
const worth = (card: NonNullable<State["current"]>, round: number) =>
  (POINTS[card.level] + (card.type === "dare" ? 1 : 0)) * (isBonus(round) ? 2 : 1);

export function TruthOrDare({ game, profile, partner }: { game: Game; profile: Profile; partner: Profile }) {
  const supabase = useMemo(() => createClient(), []);
  const { push } = useToast();
  const { loading, busy, match, start, save, close, abandon } = useSharedMatch<State>(game.id, profile);
  const [custom, setCustom] = useState<TruthDarePrompt[]>([]);
  const [target, setTarget] = useState<(typeof TARGETS)[number]>(30);
  const [level, setLevel] = useState<Level>("cute");
  const [addOpen, setAddOpen] = useState(false);
  const [newType, setNewType] = useState<TruthDareType>("truth");
  const [newLevel, setNewLevel] = useState<Level>("cute");
  const [newText, setNewText] = useState("");
  const name = (id: string) => (id === profile.id ? profile.display_name : partner.display_name);

  useEffect(() => {
    supabase
      .from("truth_dare_prompts")
      .select("*")
      .then(({ data }) => setCustom(data ?? []));
  }, [supabase]);

  function draw(state: State, type: TruthDareType) {
    const bank = type === "truth" ? TRUTHS : DARES;
    const pool = [
      ...bank[level].map((text) => ({ text, promptId: null as string | null })),
      ...custom.filter((p) => p.type === type && p.level === level).map((p) => ({ text: p.prompt, promptId: p.id as string | null })),
    ].filter((p, i, all) => all.findIndex((q) => q.text === p.text) === i);
    const fresh = pool.filter((p) => !state.used.includes(p.text));
    const pick = shuffled(fresh.length ? fresh : pool)[0];
    save({ ...state, current: { type, level, ...pick }, used: [...state.used, pick.text] });
  }

  async function resolve(state: State, done: boolean) {
    const card = state.current!;
    const scores = { ...state.scores };
    const skips = { ...state.skips };
    if (done) scores[state.turn] += worth(card, state.round);
    else if (skips[state.turn] > 0) skips[state.turn] -= 1;
    else scores[state.turn] = Math.max(0, scores[state.turn] - 2);

    const won = scores[state.turn] >= state.target;
    const next = {
      ...state,
      scores,
      skips,
      current: null,
      round: state.round + 1,
      turn: state.turn === profile.id ? partner.id : profile.id,
    };
    if (!(await save(next, won ? { winnerId: state.turn, summary: { scores } } : undefined))) return;
    await supabase.from("truth_dare_rounds").insert({
      session_id: match!.id,
      player_turn: state.turn,
      prompt_id: card.promptId,
      custom_text: card.text,
      type: card.type,
      status: done ? "completed" : "skipped",
      completed_at: new Date().toISOString(),
    });
    if (won) {
      await logActivity(supabase, {
        actionType: "truth_or_dare_completed",
        description: `${name(state.turn)} won a game of Truth or Dare.`,
        targetType: "game_session",
      });
    }
  }

  async function addPrompt() {
    if (!newText.trim()) return;
    const { data, error } = await supabase
      .from("truth_dare_prompts")
      .insert({ type: newType, level: newLevel, prompt: newText.trim(), is_custom: true, created_by: profile.id })
      .select()
      .single();
    if (error || !data) return push("Couldn't add that. Try again.", "error");
    setCustom([...custom, data]);
    setNewText("");
    setAddOpen(false);
    push("Added to the deck.", "success");
  }

  let body: React.ReactNode;
  if (loading) body = <Skeleton className="h-56 w-full" />;
  else if (!match) {
    body = (
      <Card className="space-y-5 rounded-2xl p-6">
        <p className="text-sm text-muted-foreground">
          Take turns. Truths and dares earn points (deeper and bolder ones earn more), and every fifth round counts double. You get {SKIPS} free
          skips each; after that a skip costs 2 points.
        </p>
        <div>
          <p className="label-eyebrow mb-3">First to</p>
          <Chips options={TARGETS} value={target} onChange={setTarget} label={(n) => `${n} points`} />
        </div>
        <Button
          className="w-full"
          size="lg"
          disabled={busy}
          onClick={() =>
            start(
              {
                target,
                turn: profile.id,
                round: 0,
                current: null,
                scores: { [profile.id]: 0, [partner.id]: 0 },
                skips: { [profile.id]: SKIPS, [partner.id]: SKIPS },
                used: [],
              },
              "match"
            )
          }
        >
          Start the game
        </Button>
      </Card>
    );
  } else {
    const state = match.state;
    const mine = state.turn === profile.id;
    const scoreboard = (
      <Versus
        a={{ name: profile.display_name, score: state.scores[profile.id] }}
        b={{ name: partner.display_name, score: state.scores[partner.id] }}
        note={`first to ${state.target}`}
      />
    );

    if (match.status === "completed") {
      const [a, b] = [state.scores[profile.id], state.scores[partner.id]];
      body = (
        <div className="space-y-4">
          {scoreboard}
          <Card className="flex flex-col items-center gap-3 rounded-3xl p-8 text-center">
            <Trophy className="h-8 w-8 text-accent" />
            <p className="font-serif-display text-2xl">{name(a > b ? profile.id : partner.id)} wins!</p>
            <p className="text-sm text-muted-foreground">{state.round} rounds played. The loser owes a forfeit of the winner&apos;s choice.</p>
            <Button onClick={close}>New game</Button>
          </Card>
        </div>
      );
    } else {
      body = (
        <div className="space-y-4">
          {scoreboard}
          <p className="text-center text-xs text-muted-foreground">
            Round {state.round + 1}
            {isBonus(state.round) && <b className="text-accent"> · double points!</b>} · skips left: you {state.skips[profile.id]},{" "}
            {partner.display_name} {state.skips[partner.id]}
          </p>
          {state.current ? (
            <>
              <Card className="flex min-h-56 flex-col items-center justify-center gap-4 rounded-3xl p-8 text-center">
                <span className="rounded-full bg-accent/10 px-3 py-1 text-[11px] font-medium uppercase tracking-wide text-accent">
                  {name(state.turn)}&apos;s {state.current.type} · {state.current.level} · +{worth(state.current, state.round)}
                </span>
                <p className="font-serif-display text-2xl leading-snug">{state.current.text}</p>
                {state.current.type === "dare" && <Countdown key={state.current.text} seconds={60} />}
              </Card>
              {mine ? (
                <>
                  <Button variant="outline" className="w-full" disabled={busy} onClick={() => resolve(state, false)}>
                    <X className="h-4 w-4" /> Skip {state.skips[profile.id] ? "(free)" : "(−2 points)"}
                  </Button>
                  <p className="text-center text-xs text-muted-foreground">Done it? {partner.display_name} taps to confirm.</p>
                </>
              ) : (
                <Button className="w-full" size="lg" disabled={busy} onClick={() => resolve(state, true)}>
                  <Check className="h-4 w-4" /> {name(state.turn)} did it
                </Button>
              )}
            </>
          ) : mine ? (
            <Card className="space-y-5 rounded-2xl p-6">
              <p className="font-serif-display text-lg">Your turn. How brave?</p>
              <Chips options={LEVELS} value={level} onChange={setLevel} label={(l) => `${l} +${POINTS[l]}`} />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Button variant="outline" className="h-16 flex-col gap-1" disabled={busy} onClick={() => draw(state, "truth")}>
                  <MessageCircleQuestion className="h-4 w-4" /> Truth
                </Button>
                <Button variant="outline" className="h-16 flex-col gap-1" disabled={busy} onClick={() => draw(state, "dare")}>
                  <Flame className="h-4 w-4" /> Dare +1
                </Button>
                <Button className="h-16 flex-col gap-1" disabled={busy} onClick={() => draw(state, Math.random() < 0.5 ? "truth" : "dare")}>
                  <Shuffle className="h-4 w-4" /> Surprise me
                </Button>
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

  return (
    <GameShell game={game}>
      {body}
      <button onClick={() => setAddOpen(true)} className="mt-6 flex items-center gap-1 text-xs font-medium text-accent hover:underline">
        <Plus className="h-3 w-3" /> Add your own truth or dare
      </button>
      <Dialog open={addOpen} onClose={() => setAddOpen(false)}>
        <p className="mb-4 font-serif-display text-lg">Add a custom truth or dare</p>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={newType} onChange={(e) => setNewType(e.target.value as TruthDareType)}>
                <option value="truth">Truth</option>
                <option value="dare">Dare</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Level</Label>
              <Select value={newLevel} onChange={(e) => setNewLevel(e.target.value as Level)}>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Prompt</Label>
            <Input value={newText} onChange={(e) => setNewText(e.target.value)} placeholder="What's..." />
          </div>
          <Button className="w-full" onClick={addPrompt} disabled={!newText.trim()}>
            Add to deck
          </Button>
        </div>
      </Dialog>
    </GameShell>
  );
}
