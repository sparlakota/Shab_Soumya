"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Heart, Plus, RefreshCw, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useSharedMatch } from "@/hooks/use-shared-match";
import { logActivity } from "@/lib/activity";
import { CARDS } from "@/lib/content/prompts";
import { GameShell } from "@/components/play/game-shell";
import { Chips, Progress, Versus, shuffled } from "@/components/play/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import type { CardItem, Game, Profile } from "@/lib/database.types";

type DeckCard = { c: string; p: string };
type State = {
  deck: DeckCard[];
  spare: DeckCard[];
  i: number;
  starter: string;
  hearts: Record<string, number>;
  swaps: Record<string, number>;
};

const CATEGORIES = Object.keys(CARDS);
// The journey deck warms up first and gets closer as it goes.
const STAGES = [
  ["funny", "random", "challenge"],
  ["deep", "romantic"],
  ["flirty", "intimate", "wild"],
];
const DECKS = ["journey", ...CATEGORIES];
const LENGTHS = [12, 24, 36] as const;
// Every fifth card is for both of you.
const isBoth = (i: number) => i % 5 === 4;

export function CardGame({ game, profile, partner }: { game: Game; profile: Profile; partner: Profile }) {
  const supabase = useMemo(() => createClient(), []);
  const { push } = useToast();
  const { loading, busy, match, start, save, close, abandon } = useSharedMatch<State>(game.id, profile);
  const [custom, setCustom] = useState<CardItem[]>([]);
  const [deckName, setDeckName] = useState("journey");
  const [length, setLength] = useState<(typeof LENGTHS)[number]>(24);
  const [addOpen, setAddOpen] = useState(false);
  const [newCategory, setNewCategory] = useState(CATEGORIES[0]);
  const [newPrompt, setNewPrompt] = useState("");
  const name = (id: string) => (id === profile.id ? profile.display_name : partner.display_name);

  useEffect(() => {
    supabase
      .from("cards")
      .select("*")
      .then(({ data }) => setCustom(data ?? []));
  }, [supabase]);

  function cardsOf(category: string): DeckCard[] {
    const prompts = new Set([...(CARDS[category] ?? []), ...custom.filter((c) => c.category === category).map((c) => c.prompt)]);
    return [...prompts].map((p) => ({ c: category, p }));
  }

  async function begin() {
    const groups = deckName === "journey" ? STAGES : [[deckName]];
    const perGroup = Math.ceil(length / groups.length);
    const pools = groups.map((g) => shuffled(g.flatMap(cardsOf)));
    const deck = pools.flatMap((pool) => pool.slice(0, perGroup)).slice(0, length);
    const spare = pools.flatMap((pool) => pool.slice(perGroup, perGroup + 3));
    await start({ deck, spare, i: 0, starter: profile.id, hearts: { [profile.id]: 0, [partner.id]: 0 }, swaps: { [profile.id]: 3, [partner.id]: 3 } }, deckName);
    await logActivity(supabase, {
      actionType: "game_started",
      description: `${profile.display_name} dealt a ${deck.length}-card deck.`,
      targetType: "game_session",
    });
  }

  async function addCard() {
    if (!newPrompt.trim()) return;
    const { data, error } = await supabase
      .from("cards")
      .insert({ category: newCategory, prompt: newPrompt.trim(), is_custom: true, created_by: profile.id })
      .select()
      .single();
    if (error || !data) return push("Couldn't add that. Try again.", "error");
    setCustom([...custom, data]);
    setNewPrompt("");
    setAddOpen(false);
    push("Custom card added to the deck.", "success");
  }

  let body: React.ReactNode;
  if (loading) body = <Skeleton className="h-56 w-full" />;
  else if (!match) {
    body = (
      <Card className="space-y-5 rounded-2xl p-6">
        <p className="text-sm text-muted-foreground">
          Take turns answering. The listener gives 1 to 3 hearts for the answer, and every fifth card is for you both.
        </p>
        <div>
          <p className="label-eyebrow mb-3">Deck</p>
          <Chips options={DECKS} value={deckName} onChange={setDeckName} label={(d) => (d === "journey" ? "The journey (warm → close)" : d)} />
        </div>
        <div>
          <p className="label-eyebrow mb-3">Cards</p>
          <Chips options={LENGTHS} value={length} onChange={setLength} />
        </div>
        <Button className="w-full" size="lg" disabled={busy} onClick={begin}>
          Deal the cards
        </Button>
      </Card>
    );
  } else {
    const state = match.state;
    const scoreboard = (
      <Versus
        a={{ name: profile.display_name, score: state.hearts[profile.id] }}
        b={{ name: partner.display_name, score: state.hearts[partner.id] }}
        note="hearts"
      />
    );

    if (match.status === "completed") {
      const [a, b] = [state.hearts[profile.id], state.hearts[partner.id]];
      body = (
        <div className="space-y-4">
          {scoreboard}
          <Card className="flex flex-col items-center gap-3 rounded-3xl p-8 text-center">
            <Trophy className="h-8 w-8 text-accent" />
            <p className="font-serif-display text-2xl">{a === b ? "A perfect tie." : `${name(a > b ? profile.id : partner.id)} won the most hearts!`}</p>
            <p className="text-sm text-muted-foreground">{state.deck.length} cards, all played.</p>
            <Button onClick={close}>New deck</Button>
          </Card>
        </div>
      );
    } else {
      const card = state.deck[state.i];
      const both = isBoth(state.i);
      const answerer = state.i % 2 === 0 ? state.starter : state.starter === profile.id ? partner.id : profile.id;
      const iAnswer = answerer === profile.id;

      const advance = (hearts: number) => {
        const totals = { ...state.hearts };
        if (both) {
          totals[profile.id] += 1;
          totals[partner.id] += 1;
        } else totals[answerer] += hearts;
        const last = state.i + 1 >= state.deck.length;
        const [a, b] = [totals[profile.id], totals[partner.id]];
        save(
          { ...state, hearts: totals, i: last ? state.i : state.i + 1 },
          last ? { winnerId: a === b ? null : a > b ? profile.id : partner.id, summary: { hearts: totals } } : undefined
        );
      };

      const swap = () => {
        const [next, ...spare] = state.spare;
        save({
          ...state,
          deck: state.deck.map((d, i) => (i === state.i ? next : d)),
          spare,
          swaps: { ...state.swaps, [profile.id]: state.swaps[profile.id] - 1 },
        });
      };

      body = (
        <div className="space-y-4">
          {scoreboard}
          <Progress done={state.i} total={state.deck.length} />
          <p className="text-center text-xs text-muted-foreground">
            Card {state.i + 1} of {state.deck.length}
          </p>
          <motion.div key={card.p} initial={{ opacity: 0, rotateY: 90 }} animate={{ opacity: 1, rotateY: 0 }} transition={{ duration: 0.35 }}>
            <Card className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-3xl border-accent-soft bg-gradient-to-b from-accent/10 to-card p-8 text-center">
              <span className="rounded-full bg-accent/10 px-3 py-1 text-[11px] font-medium uppercase tracking-wide text-accent">
                {card.c} · {both ? "you both answer" : iAnswer ? "you answer" : `${name(answerer)} answers`}
              </span>
              <p className="font-serif-display text-2xl leading-snug">{card.p}</p>
            </Card>
          </motion.div>
          {iAnswer ? (
            <>
              {state.swaps[profile.id] > 0 && state.spare.length > 0 && !both && (
                <Button variant="outline" className="w-full" disabled={busy} onClick={swap}>
                  <RefreshCw className="h-4 w-4" /> Swap this card ({state.swaps[profile.id]} left)
                </Button>
              )}
              <p className="text-center text-xs text-muted-foreground">
                {partner.display_name} moves the game on {both ? "when you've both answered" : "after your answer"}.
              </p>
            </>
          ) : both ? (
            <Button className="w-full" size="lg" disabled={busy} onClick={() => advance(1)}>
              We both answered · next card
            </Button>
          ) : (
            <div>
              <p className="mb-2 text-center text-xs text-muted-foreground">How good was {name(answerer)}&apos;s answer?</p>
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3].map((n) => (
                  <Button key={n} variant={n === 3 ? "primary" : "outline"} disabled={busy} onClick={() => advance(n)}>
                    {Array.from({ length: n }, (_, i) => (
                      <Heart key={i} className="h-4 w-4 fill-current" />
                    ))}
                  </Button>
                ))}
              </div>
            </div>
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
        <Plus className="h-3 w-3" /> Add your own card
      </button>
      <Dialog open={addOpen} onClose={() => setAddOpen(false)}>
        <p className="mb-4 font-serif-display text-lg">Add a custom card</p>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={newCategory} onChange={(e) => setNewCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Prompt</Label>
            <Input value={newPrompt} onChange={(e) => setNewPrompt(e.target.value)} placeholder="What's something..." />
          </div>
          <Button className="w-full" onClick={addCard} disabled={!newPrompt.trim()}>
            Add to deck
          </Button>
        </div>
      </Dialog>
    </GameShell>
  );
}
