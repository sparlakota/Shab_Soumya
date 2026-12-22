"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BellRing, Maximize2, Mic, MicOff, Minimize2, MonitorOff, MonitorUp, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCall, type CallPhase } from "@/lib/use-call";
import type { Profile } from "@/lib/database.types";

const ROUND = "flex h-12 w-12 items-center justify-center rounded-full transition-colors";
const TOP = "flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-accent shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-40";

/** A ringtone made in the browser. Browsers only allow sound after the person
 * has clicked somewhere on the page. */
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
    const notes = phase === "incoming" ? [660, 880, 660, 880] : [440];
    const play = () => {
      const ctx = audio.current;
      if (!ctx || ctx.state !== "running") return;
      notes.forEach((frequency, i) => {
        const at = ctx.currentTime + i * 0.25;
        const tone = ctx.createOscillator();
        const volume = ctx.createGain();
        tone.frequency.value = frequency;
        volume.gain.setValueAtTime(phase === "incoming" ? 0.18 : 0.06, at);
        volume.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
        tone.connect(volume).connect(ctx.destination);
        tone.start(at);
        tone.stop(at + 0.23);
      });
    };
    play();
    const timer = window.setInterval(play, 2000);
    return () => window.clearInterval(timer);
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

export function CallCenter({ profile, partner }: { profile: Profile; partner: Profile }) {
  const call = useCall(profile, partner);
  const { phase } = call;
  const name = partner.display_name;
  const remoteRef = useStreamOn(call.remoteStream);
  const localRef = useStreamOn(call.localStream);
  const [large, setLarge] = useState(false);
  const permission = useSyncExternalStore(noSubscribe, notificationState, () => "unsupported");
  const [asked, setAsked] = useState(false);
  const shareable = useSyncExternalStore(noSubscribe, canShareScreen, () => false);
  useRingtone(phase);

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
        ? new Notification(`${name} is calling`, { body: "Click to answer in BETWEEN US.", tag: "call" })
        : null;
    if (note) note.onclick = () => window.focus();
    return () => {
      document.title = title;
      note?.close();
    };
  }, [phase, name]);

  const inCall = phase === "outgoing" || phase === "connecting" || phase === "active";
  const status = phase === "outgoing" ? "Ringing…" : phase === "connecting" ? "Connecting…" : null;
  const showRemote = phase === "active" && call.peerCameraOn;

  return (
    <>
      <div className="flex justify-end gap-2 px-3 pt-3">
        {permission === "default" && !asked && (
          <button
            type="button"
            className={TOP}
            aria-label="Turn on call alerts"
            title="Turn on call alerts"
            onClick={() => Notification.requestPermission().finally(() => setAsked(true))}
          >
            <BellRing className="h-4 w-4" />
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
          aria-label={`Call with ${name}`}
          className={cn(
            "fixed z-[3500] flex flex-col overflow-hidden border border-border bg-[#2a0a10] text-white shadow-2xl",
            large ? "inset-0 lg:inset-6 lg:rounded-3xl" : "bottom-24 right-3 w-80 rounded-3xl lg:bottom-4"
          )}
        >
          <div className={cn("relative", large ? "min-h-0 flex-1" : "aspect-video")}>
            {/* Always mounted: this element also plays the other person's voice. */}
            <video ref={remoteRef} autoPlay playsInline className={cn("h-full w-full object-contain", !showRemote && "invisible")} />
            {!showRemote && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                <p className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10 font-serif-display text-2xl">{name[0]}</p>
              </div>
            )}
            <video
              ref={localRef}
              autoPlay
              playsInline
              muted
              className={cn("absolute bottom-2 right-2 w-1/4 -scale-x-100 rounded-xl border border-white/30", !call.cameraOn && "hidden")}
            />
            <p className="absolute left-3 top-3 rounded-full bg-black/45 px-3 py-1 text-xs font-medium">
              {name} · {status ?? <Clock />}
            </p>
            <button type="button" onClick={() => setLarge(!large)} className="absolute right-2 top-2 rounded-full bg-black/45 p-2 hover:bg-black/70" aria-label={large ? "Make call window small" : "Make call window large"}>
              {large ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            {call.sharing && (
              <p className="absolute bottom-2 left-2 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
                You&apos;re sharing your screen
              </p>
            )}
          </div>
          <div className="flex justify-center gap-4 py-3">
            <button type="button" onClick={call.toggleMute} className={cn(ROUND, call.muted ? "bg-white text-[#2a0a10]" : "bg-white/15 hover:bg-white/25")} aria-label={call.muted ? "Unmute" : "Mute"} aria-pressed={call.muted}>
              {call.muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
            <button type="button" onClick={call.toggleCamera} className={cn(ROUND, call.cameraOn ? "bg-white text-[#2a0a10]" : "bg-white/15 hover:bg-white/25")} aria-label={call.cameraOn ? "Turn camera off" : "Turn camera on"} aria-pressed={call.cameraOn}>
              {call.cameraOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
            </button>
            {shareable && (
              <button type="button" onClick={call.toggleShare} disabled={phase !== "active"} className={cn(ROUND, "disabled:opacity-40", call.sharing ? "bg-white text-[#2a0a10]" : "bg-white/15 hover:bg-white/25")} aria-label={call.sharing ? "Stop sharing screen" : "Share screen"} title={call.sharing ? "Stop sharing screen" : "Share screen"} aria-pressed={call.sharing}>
                {call.sharing ? <MonitorOff className="h-5 w-5" /> : <MonitorUp className="h-5 w-5" />}
              </button>
            )}
            <button type="button" onClick={call.hangUp} className={cn(ROUND, "bg-danger hover:opacity-85")} aria-label="Hang up">
              <PhoneOff className="h-5 w-5" />
            </button>
          </div>
        </section>
      )}
    </>
  );
}
