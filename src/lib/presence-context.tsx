"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { privateChannelName } from "@/lib/private-channel";
import type { Profile } from "@/lib/database.types";

const PresenceContext = createContext<{ profile: Profile; partner: Profile } | null>(null);

/** Single source of truth for online/offline state, provided once from
 * AppShell. Avoids every page opening its own duplicate realtime
 * subscription for the same two profile rows.
 *
 * Note: Supabase's query/RPC builders are lazy — a call is only sent once
 * it's awaited or `.then()`'d, so every fire-and-forget call here is
 * deliberately chained with `.then()`. */
export function PresenceProvider({
  profile,
  partner: initialPartner,
  children,
}: {
  profile: Profile;
  partner: Profile;
  children: ReactNode;
}) {
  const [partner, setPartner] = useState(initialPartner);
  const [selfOnline, setSelfOnline] = useState(false);
  const [partnerOnline, setPartnerOnline] = useState(false);

  // Online means "has the site open right now": Realtime drops someone from the
  // channel as soon as their tab closes or loses its connection.
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    privateChannelName("online", profile, initialPartner).then((name) => {
      if (cancelled) return;
      const next = supabase.channel(name, { config: { presence: { key: profile.id } } });
      channel = next;
      next
        .on("presence", { event: "sync" }, () => setPartnerOnline(initialPartner.id in next.presenceState()))
        .subscribe((status) => {
          setSelfOnline(status === "SUBSCRIBED");
          if (status === "SUBSCRIBED") next.track({ at: Date.now() });
        });
    });

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [profile, initialPartner]);

  // Keeps "last seen" and the status message up to date.
  useEffect(() => {
    const supabase = createClient();
    const touch = (online: boolean) => supabase.rpc("touch_presence", { p_online: online }).then();
    touch(true);
    const onVisibility = () => touch(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    const changes = supabase
      .channel(`presence-${initialPartner.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${initialPartner.id}` },
        (payload) => setPartner(payload.new as Profile)
      )
      .subscribe();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      supabase.removeChannel(changes);
    };
  }, [initialPartner.id]);

  const liveProfile: Profile = { ...profile, is_online: selfOnline };

  return <PresenceContext.Provider value={{ profile: liveProfile, partner: { ...partner, is_online: partnerOnline } }}>{children}</PresenceContext.Provider>;
}

export function usePresenceContext() {
  const ctx = useContext(PresenceContext);
  if (!ctx) throw new Error("usePresenceContext must be used within PresenceProvider");
  return ctx;
}
