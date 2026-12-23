"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { parseMeta } from "@/components/play/kit";
import { useToast } from "@/components/ui/toast";
import type { GameSession, Profile } from "@/lib/database.types";

type Match<T> = { id: string; status: GameSession["status"]; state: T & { v: 2; seq: number } };

/**
 * A turn-based match that both players see live. The whole state is JSON in one
 * game_sessions row. The screens only ever let one person act at each step, so
 * two writes can't race.
 */
export function useSharedMatch<T extends object>(gameId: string, profile: Profile) {
  const supabase = useMemo(() => createClient(), []);
  const { push } = useToast();
  const [match, setMatch] = useState<Match<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const seen = useRef<string | null>(null); // a match this screen has watched live
  const dismissed = useRef<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("game_sessions")
      .select("*")
      .eq("game_id", gameId)
      .in("status", ["active", "completed"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    setLoading(false);
    const state = parseMeta<T & { seq: number }>(data?.custom_question);
    const usable =
      data && state && data.id !== dismissed.current && (data.status === "active" || data.id === seen.current);
    setMatch((current) => {
      // A finished match stays up until it's closed, even if a new one starts.
      if (current?.status === "completed" && current.id === seen.current && data?.id !== current.id) return current;
      if (!usable) return null;
      if (current?.id === data.id && current.state.seq > state.seq) return current;
      seen.current = data.id;
      return { id: data.id, status: data.status, state };
    });
  }, [supabase, gameId]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`match-${gameId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_sessions", filter: `game_id=eq.${gameId}` }, () => load())
      .subscribe();
    const poll = setInterval(load, 3000);
    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [supabase, gameId, load]);

  const activeId = match?.status === "active" ? match.id : null;
  useEffect(() => {
    if (!activeId) return;
    supabase
      .from("game_players")
      .upsert({ session_id: activeId, user_id: profile.id, is_ready: true }, { onConflict: "session_id,user_id", ignoreDuplicates: true })
      .then();
  }, [supabase, activeId, profile.id]);

  async function run(action: () => Promise<void>) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      await action();
      return true;
    } catch {
      push("That didn't save. Check your connection and try again.", "error");
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const start = (state: T, category: string) =>
    run(async () => {
      const full = { ...state, v: 2 as const, seq: 0 };
      const { data, error } = await supabase
        .from("game_sessions")
        .insert({ game_id: gameId, status: "active", category, custom_question: JSON.stringify(full), created_by: profile.id })
        .select()
        .single();
      if (error || !data) throw error;
      seen.current = data.id;
      setMatch({ id: data.id, status: "active", state: full });
    });

  /** Saves the next state. Passing `result` also finishes the match. Resolves
   * false if nothing was written, so callers don't log the same turn twice. */
  const save = (next: T, result?: { winnerId: string | null; summary: Record<string, unknown> }) =>
    run(async () => {
      if (!match) return;
      const full = { ...next, v: 2 as const, seq: match.state.seq + 1 };
      const status = result ? ("completed" as const) : ("active" as const);
      const { error } = await supabase
        .from("game_sessions")
        .update({ custom_question: JSON.stringify(full), status, completed_at: result ? new Date().toISOString() : null })
        .eq("id", match.id)
        .eq("status", "active");
      if (error) throw error;
      if (result) {
        await supabase
          .from("game_results")
          .upsert(
            { session_id: match.id, is_match: result.winnerId === null, winner_id: result.winnerId, summary: result.summary },
            { onConflict: "session_id" }
          );
      }
      setMatch({ id: match.id, status, state: full });
    });

  function close() {
    if (match) dismissed.current = match.id;
    seen.current = null;
    setMatch(null);
    load();
  }

  const abandon = () =>
    run(async () => {
      if (!match) return;
      await supabase.from("game_sessions").update({ status: "abandoned" }).eq("id", match.id);
      close();
    });

  return { loading, busy, match, start, save, close, abandon };
}
