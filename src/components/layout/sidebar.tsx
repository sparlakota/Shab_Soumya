"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Settings } from "lucide-react";
import { NAV_ITEMS } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { usePresenceContext } from "@/lib/presence-context";

export function Sidebar({ avatarUrl, initialCollapsed }: { avatarUrl: string | null; initialCollapsed: boolean }) {
  const pathname = usePathname();
  const { profile, partner } = usePresenceContext();
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    // A cookie so the server renders the right width on the next visit.
    document.cookie = `sidebar=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <aside
      className={cn(
        "dark-section sticky top-0 z-30 hidden h-screen shrink-0 flex-col overflow-y-auto overflow-x-hidden border-r border-border bg-background py-4 transition-[width] duration-200 ease-out lg:flex",
        collapsed ? "w-20" : "w-60"
      )}
    >
      <div className={cn("mb-4 flex items-center px-4", collapsed ? "justify-center" : "justify-between")}>
        {!collapsed && (
          <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap pl-2">
            <span className="font-serif-display text-lg italic text-accent">S&amp;S</span>
            <span className="text-sm font-medium">Between Us</span>
          </Link>
        )}
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "Expand menu" : "Minimize menu"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand menu" : "Minimize menu"}
          className="rounded-full p-2 text-foreground/60 transition-colors hover:bg-foreground/5 hover:text-foreground"
        >
          {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
        </button>
      </div>

      <nav className="flex w-full flex-1 flex-col gap-1.5 px-3">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              aria-label={item.label}
              className={cn(
                "flex h-11 w-full shrink-0 items-center gap-3 whitespace-nowrap rounded-full transition-colors",
                collapsed ? "justify-center" : "px-[13px]",
                active ? "bg-accent/15 text-accent" : "text-foreground/60 hover:bg-foreground/5 hover:text-foreground"
              )}
            >
              <item.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} />
              {!collapsed && (
                <span className="text-sm font-medium">
                  <span className="mr-1.5 text-xs text-muted-foreground">{item.number}</span>
                  {item.label}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mx-auto my-3 h-px w-8 bg-border" />
      <Link
        href="/settings"
        title={collapsed ? "Settings" : undefined}
        aria-label="Settings"
        className={cn(
          "mx-3 flex items-center gap-3 whitespace-nowrap rounded-full py-2 transition-colors hover:bg-foreground/5",
          collapsed ? "justify-center" : "px-2"
        )}
      >
        <Avatar src={avatarUrl} name={profile.display_name} size={38} online={profile.is_online} className="shrink-0" />
        {!collapsed && (
          <span>
            <span className="flex items-center gap-1.5 text-sm font-medium">
              {profile.display_name} <Settings className="h-3 w-3 text-muted-foreground" />
            </span>
            <span className="block text-xs text-muted-foreground">
              {partner.display_name} is {partner.is_online ? "online" : "offline"}
            </span>
          </span>
        )}
      </Link>
    </aside>
  );
}
