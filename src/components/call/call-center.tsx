"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BellRing, Heart, Maximize2, Mic, MicOff, Minimize2, MonitorOff, MonitorUp, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCall, type CallPhase } from "@/lib/use-call";
import { usePresenceContext } from "@/lib/presence-context";
import { useDraggable } from "@/hooks/use-draggable";
import { enableRinging, type AlertState } from "@/lib/push";
import { playRingtone, RING_SECONDS } from "@/lib/ringtone";
import type { Profile } from "@/lib/database.types";

const ROUND = "flex h-12 w-12 items-center justify-center rounded-full transition-colors";
const TOP = "flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-accent shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-40";

/** Sounds while a call is ringing. Browsers usually allow sound only after the
 * person has clicked somewhere on the page (installed apps are exempt). */
function useRingtone(phase: CallPhase) {
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    const unlock = () => {
      audio.current ??= new AudioContext();
      audio.current.resume();
    };
    window.addEventListener("pointerdown", unlock);
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    if (phase !== "incoming" && phase !== "outgoing") return;
    const ctx = (audio.current ??= new AudioContext());
    ctx.resume().catch(() => {});
    // One volume control per ring, so answering silences it at once.
    const out = ctx.createGain();
    out.gain.value = phase === "incoming" ? 1 : 0.15;
    const limiter = ctx.createDynamicsCompressor();
    out.connect(limiter).connect(ctx.destination);
    const play = () => {
      if (ctx.state === "running") playRingtone(ctx, out, ctx.currentTime + 0.05);
    };
    play();
    // A tap during the ring unlocks sound; start right then.
    const onState = () => play();
    ctx.addEventListener("statechange", onState);
    const timer = window.setInterval(play, RING_SECONDS * 1000);
    return () => {
      window.clearInterval(timer);
      ctx.removeEventListener("statechange", onState);
      out.disconnect();
    };
  }, [phase]);
}

/** Connects straight away when "Answer" was pressed on the notification. */
function useAnswerFromAlert(phase: CallPhase, accept: () => void) {
  const wanted = useRef(0); // until when an incoming call should be answered
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    const answer = () => {
      wanted.current = Date.now() + 60_000;
      setAsked(Date.now());
    };
    const url = new URL(window.location.href);
    if (url.searchParams.has("answer")) {
      url.searchParams.delete("answer");
      window.history.replaceState(null, "", url);
      answer();
    }
    const onMessage = (e: MessageEvent) => e.data?.type === "answer-call" && answer();
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (phase !== "incoming" || Date.now() > wanted.current) return;
    wanted.current = 0;
    accept();
  }, [phase, asked, accept]);

  // Once the call is answered or over, its notification is stale.
  useEffect(() => {
    if (phase !== "connecting" && phase !== "active") return;
    navigator.serviceWorker
      ?.getRegistration()
      .then((r) => r?.getNotifications({ tag: "call" }))
      .then((list) => list?.forEach((n) => n.close()));
  }, [phase]);
}

const notificationState = () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission);
const noSubscribe = () => () => {};
// Phone browsers can show a shared screen but can't share their own.
const canShareScreen = () => !!navigator.mediaDevices?.getDisplayMedia && !/Android|iPhone|iPad/.test(navigator.userAgent);

function Clock() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <>{`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`}</>;
}

function useStreamOn<T extends HTMLVideoElement>(stream: MediaStream | null) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
  });
  return ref;
}

// Shown at the top of every page.
function OnlineStatus() {
  const { profile, partner } = usePresenceContext();
  const people = [profile, partner].sort((a, b) => a.display_name.localeCompare(b.display_name));
  return (
    <div className="mr-auto flex flex-wrap items-center gap-1.5">
      {people.map((p) => (
        <span key={p.id} className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium">
          <span className={cn("h-2 w-2 rounded-full", p.is_online ? "bg-success shadow-[0_0_0_3px_rgba(95,122,92,0.25)]" : "bg-muted-foreground/40")} />
          {p.display_name}
          <span className="text-muted-foreground">{p.is_online ? "online" : "offline"}</span>
        </span>
      ))}
    </div>
  );
}

export function CallCenter({ profile, partner }: { profile: Profile; partner: Profile }) {
  const call = useCall(profile, partner);
  const { phase } = call;
  const name = partner.display_name;
  const remoteRef = useStreamOn(call.remoteStream);
  const localRef = useStreamOn(call.localStream);
  const [large, setLarge] = useState(false);
  const [alerts, setAlerts] = useState<AlertState>("unsupported");
  useEffect(() => {
    enableRinging(false).then(setAlerts);
  }, []);
  const shareable = useSyncExternalStore(noSubscribe, canShareScreen, () => false);
  useRingtone(phase);
  useAnswerFromAlert(phase, call.accept);
  const { ref: dragRef, style: dragStyle, handle: dragHandle } = useDraggable<HTMLElement>(!large);

  // Crop the picture to fill the screen only when little would be lost: a phone's
  // upright video on a laptop (or a shared screen) is shown whole instead.
  const [fills, setFills] = useState(false);
  const measure = () => {
    const video = remoteRef.current;
    if (!video?.videoWidth) return;
    const ratio = video.videoWidth / video.videoHeight / (window.innerWidth / window.innerHeight);
    setFills(ratio > 0.7 && ratio < 1.4);
  };
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  });

  // Enlarging also asks the browser for true full screen. iPhones don't allow
  // that for a call, so there it fills the page instead.
  function resize(next: boolean) {
    setLarge(next);
    if (next) dragRef.current?.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  useEffect(() => {
    // Leaving full screen with Esc or the back gesture shrinks the call too.
    const onChange = () => !document.fullscreenElement && setLarge(false);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // A shared screen is hard to read in the small window, so enlarge it.
  const [wasSharing, setWasSharing] = useState(false);
  if (call.peerSharing !== wasSharing) {
    setWasSharing(call.peerSharing);
    if (call.peerSharing) setLarge(true);
  }

  // Draw attention when the site is in a background tab.
  useEffect(() => {
    if (phase !== "incoming") return;
    const title = document.title;
    document.title = `📞 ${name} is calling…`;
    const note =
      notificationState() === "granted" && document.hidden
        ? new Notification(`${name} is calling`, { body: "Click to answer in BETWEEN US.", tag: "call", icon: "/icon-192.png" })
        : null;
    if (note) note.onclick = () => window.focus();
    return () => {
      document.title = title;
      note?.close();
    };
  }, [phase, name]);

  const inCall = phase === "outgoing" || phase === "connecting" || phase === "active";
  if (!inCall && large) setLarge(false); // the next call starts small
  const status = phase === "outgoing" ? "Ringing…" : phase === "connecting" ? "Connecting…" : null;
  const showRemote = phase === "active" && call.peerCameraOn;

  return (
    <>
      <div className="flex items-center justify-end gap-2 px-3 pt-3">
        <OnlineStatus />
        {alerts === "off" && (
          <button
            type="button"
            className="flex h-9 items-center gap-1.5 rounded-full bg-accent px-3 text-xs font-medium text-accent-foreground shadow-sm"
            title="Get rung even when this site is closed"
            onClick={() => enableRinging(true).then(setAlerts)}
          >
            <BellRing className="h-4 w-4 animate-pulse" /> Turn on ringing
          </button>
        )}
        <button type="button" className={TOP} disabled={phase !== "idle"} onClick={() => call.start(false)} aria-label={`Voice call ${name}`} title={`Voice call ${name}`}>
          <Phone className="h-4 w-4" />
        </button>
        <button type="button" className={TOP} disabled={phase !== "idle"} onClick={() => call.start(true)} aria-label={`Video call ${name}`} title={`Video call ${name}`}>
          <Video className="h-4 w-4" />
        </button>
      </div>

      {call.report && phase === "idle" && (
        <div role="status" className="fixed bottom-24 left-3 z-[3500] max-w-[calc(100%-1.5rem)] rounded-2xl border border-border bg-card p-4 text-xs shadow-xl lg:bottom-4 max-h-[75vh] overflow-y-auto">
          <p className="mb-2 font-semibold">Call report (screenshot this)</p>
          <pre className="whitespace-pre-wrap font-mono">{call.report}</pre>
          <button type="button" onClick={call.clearReport} className="mt-3 font-semibold text-accent">
            Close
          </button>
        </div>
      )}

      {phase === "incoming" && (
        <div role="alertdialog" aria-label={`${name} is calling`} className="fixed inset-0 z-[4000] flex items-center justify-center bg-[#2a0a10]/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-3xl border border-border bg-card p-8 text-center shadow-2xl">
            <p className="mx-auto mb-4 flex h-20 w-20 animate-pulse items-center justify-center rounded-full bg-accent/10 font-serif-display text-3xl text-accent">
              {name[0]}
            </p>
            <p className="font-serif-display text-2xl">{name}</p>
            <p className="mb-8 text-sm text-muted-foreground">Incoming {call.withVideo ? "video" : "voice"} call</p>
            <div className="flex justify-around">
              <button type="button" onClick={call.decline} className={cn(ROUND, "bg-danger text-white hover:opacity-85")} aria-label="Decline">
                <PhoneOff className="h-5 w-5" />
              </button>
              <button type="button" onClick={call.accept} className={cn(ROUND, "bg-success text-white hover:opacity-85")} aria-label="Accept">
                {call.withVideo ? <Video className="h-5 w-5" /> : <Phone className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {inCall && (
        <section
          ref={dragRef}
          style={dragStyle}
          aria-label={`Call with ${name}`}
          {...dragHandle}
          className={cn(
            "fixed z-[3500] flex flex-col overflow-hidden text-foreground shadow-2xl",
            large
              ? "inset-0 bg-gradient-to-br from-[#fbe4e8] via-[#fff3f5] to-[#f0c9d0]"
              : "bottom-24 right-3 w-72 cursor-grab touch-none select-none rounded-3xl border-2 border-accent-soft bg-card active:cursor-grabbing sm:w-80 lg:bottom-4"
          )}
        >
          {large && (
            <>
              <div aria-hidden className="pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full bg-rose/30 blur-2xl" />
              <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-accent/15 blur-2xl" />
              {["left-6 top-1/4", "right-7 top-1/3", "left-10 bottom-28", "right-10 bottom-36"].map((spot, i) => (
                <Heart key={spot} aria-hidden className={cn("pointer-events-none absolute hidden animate-pulse fill-rose/50 text-transparent lg:block", spot, i % 2 ? "h-5 w-5" : "h-8 w-8")} />
              ))}
            </>
          )}
          {/* Where the picture doesn't reach the edges, the rose background shows. */}
          <div className={cn("overflow-hidden text-white", large ? "absolute inset-0" : "relative aspect-video bg-[#2a0a10]")}>
            {/* Always mounted: this element also plays the other person's voice. */}
            <video
              ref={remoteRef}
              autoPlay
              playsInline
              onResize={measure}
              className={cn("h-full w-full", large && fills && !call.peerSharing ? "object-cover" : "object-contain", !showRemote && "invisible")}
            />
            {!showRemote && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                <p className={cn("flex items-center justify-center rounded-full bg-gradient-to-br from-rose to-accent font-serif-display", large ? "h-28 w-28 text-5xl" : "h-16 w-16 text-2xl")}>
                  {name[0]}
                </p>
              </div>
            )}
            <video
              ref={localRef}
              autoPlay
              playsInline
              muted
              className={cn(
                "absolute -scale-x-100 rounded-2xl border-2 border-card shadow-lg",
                // Keeps its own shape, upright or wide.
                large ? "bottom-28 right-4 max-h-[28%] max-w-[25%] sm:bottom-6" : "bottom-2 right-2 max-h-[45%] max-w-[25%]",
                !call.cameraOn && "hidden"
              )}
            />
            <p className="absolute left-3 top-3 rounded-full bg-accent/85 px-3 py-1 text-xs font-medium">
              {name} · {status ?? <Clock />}
            </p>
            <button type="button" onClick={() => resize(!large)} className="absolute right-2 top-2 rounded-full bg-accent/85 p-2 hover:bg-accent" aria-label={large ? "Make call window small" : "Make call window large"}>
              {large ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            {large && (
              <p className="pointer-events-none absolute left-1/2 top-14 -translate-x-1/2 whitespace-nowrap rounded-full border border-accent-soft bg-card/90 px-5 py-1.5 font-serif-display text-lg italic text-accent shadow-lg sm:top-3">
                {profile.display_name} <Heart className="inline h-4 w-4 fill-accent" /> {name}
              </p>
            )}
            {call.sharing && (
              <p className="absolute bottom-2 left-2 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
                You&apos;re sharing your screen
              </p>
            )}
          </div>
          <div
            className={cn(
              "flex justify-center gap-3",
              large ? "absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full border border-accent-soft bg-card/90 px-6 py-3 shadow-lg" : "relative py-3"
            )}
          >
            <button type="button" onClick={call.toggleMute} className={cn(ROUND, call.muted ? "bg-accent text-accent-foreground" : "bg-accent/10 text-accent hover:bg-accent/20")} aria-label={call.muted ? "Unmute" : "Mute"} aria-pressed={call.muted}>
              {call.muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
            <button type="button" onClick={call.toggleCamera} className={cn(ROUND, call.cameraOn ? "bg-accent text-accent-foreground" : "bg-accent/10 text-accent hover:bg-accent/20")} aria-label={call.cameraOn ? "Turn camera off" : "Turn camera on"} aria-pressed={call.cameraOn}>
              {call.cameraOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
            </button>
            {shareable && (
              <button type="button" onClick={call.toggleShare} disabled={phase !== "active"} className={cn(ROUND, "disabled:opacity-40", call.sharing ? "bg-accent text-accent-foreground" : "bg-accent/10 text-accent hover:bg-accent/20")} aria-label={call.sharing ? "Stop sharing screen" : "Share screen"} title={call.sharing ? "Stop sharing screen" : "Share screen"} aria-pressed={call.sharing}>
                {call.sharing ? <MonitorOff className="h-5 w-5" /> : <MonitorUp className="h-5 w-5" />}
              </button>
            )}
            <button type="button" onClick={call.hangUp} className={cn(ROUND, "bg-danger text-white hover:opacity-85")} aria-label="Hang up">
              <PhoneOff className="h-5 w-5" />
            </button>
          </div>
        </section>
      )}
    </>
  );
}
