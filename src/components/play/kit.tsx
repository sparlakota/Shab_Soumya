"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

// Small pieces shared by the games.

export function Chips<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  label?: (v: T) => string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          aria-pressed={value === o}
          className={cn(
            "rounded-full border px-3.5 py-1.5 text-xs font-medium capitalize transition-colors",
            value === o ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted-foreground hover:border-accent-soft"
          )}
        >
          {label ? label(o) : o}
        </button>
      ))}
    </div>
  );
}

export function Progress({ done, total }: { done: number; total: number }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-border/60">
      <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
    </div>
  );
}

export function Versus({ a, b, note }: { a: { name: string; score: number }; b: { name: string; score: number }; note?: string }) {
  return (
    <Card className="flex items-center justify-around rounded-2xl p-4 text-center">
      {[a, b].map((p, i) => (
        <div key={p.name} className={i === 1 ? "order-3" : "order-1"}>
          <p className="font-serif-display text-3xl text-accent">{p.score}</p>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{p.name}</p>
        </div>
      ))}
      <p className="order-2 text-xs text-muted-foreground">{note ?? "vs"}</p>
    </Card>
  );
}

export function RevealCountdown({ value }: { value: number | null }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 p-16">
      <AnimatePresence mode="wait">
        <motion.p
          key={value}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.4 }}
          transition={{ duration: 0.3 }}
          className="font-serif-display text-7xl text-accent"
        >
          {value}
        </motion.p>
      </AnimatePresence>
      <p className="text-sm uppercase tracking-widest text-muted-foreground">Revealing</p>
    </div>
  );
}

export function Countdown({ seconds, onDone, autoStart = false }: { seconds: number; onDone?: () => void; autoStart?: boolean }) {
  const [left, setLeft] = useState(seconds);
  const [running, setRunning] = useState(autoStart);

  useEffect(() => {
    if (!running) return;
    if (left <= 0) {
      onDone?.();
      return;
    }
    const timer = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [running, left]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <button
      type="button"
      onClick={() => {
        if (left <= 0) setLeft(seconds);
        setRunning(true);
      }}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium tabular-nums",
        left <= 5 && running ? "border-danger text-danger" : "border-border text-muted-foreground"
      )}
    >
      <Timer className="h-4 w-4" />
      {left <= 0 ? "Time's up" : running ? `${left}s` : `Start ${seconds}s timer`}
    </button>
  );
}

/** Reads JSON stored in a text column, returning null for older plain-text rows. */
export function parseMeta<T>(text: string | null | undefined): (T & { v: 2 }) | null {
  try {
    const value = JSON.parse(text ?? "");
    return value && value.v === 2 ? value : null;
  } catch {
    return null;
  }
}

export function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
