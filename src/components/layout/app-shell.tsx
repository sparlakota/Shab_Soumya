"use client";

import { ReactNode } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { BottomNav } from "@/components/layout/bottom-nav";
import { ToastProvider } from "@/components/ui/toast";
import { MusicProvider } from "@/components/music/music-provider";
import { CallCenter } from "@/components/call/call-center";
import { PresenceProvider } from "@/lib/presence-context";
import type { Profile } from "@/lib/database.types";

export function AppShell({
  profile,
  partner,
  avatarUrl,
  sidebarCollapsed,
  children,
}: {
  profile: Profile;
  partner: Profile;
  avatarUrl: string | null;
  sidebarCollapsed: boolean;
  children: ReactNode;
}) {
  return (
    <PresenceProvider profile={profile} partner={partner}>
      <ToastProvider>
        <MusicProvider profile={profile} partner={partner}>
          <div className="flex min-h-screen">
            <Sidebar avatarUrl={avatarUrl} initialCollapsed={sidebarCollapsed} />
            <div className="flex min-h-screen min-w-0 flex-1 flex-col">
              <CallCenter profile={profile} partner={partner} />
              <main className="flex-1 pb-24 lg:pb-0">{children}</main>
            </div>
          </div>
          <BottomNav />
        </MusicProvider>
      </ToastProvider>
    </PresenceProvider>
  );
}
