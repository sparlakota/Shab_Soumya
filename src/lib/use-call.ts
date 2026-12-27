"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { privateChannelName } from "@/lib/private-channel";
import { notifyPartner } from "@/lib/push";
import { useToast } from "@/components/ui/toast";
import type { Profile } from "@/lib/database.types";

// Peer-to-peer calls. Supabase Realtime only carries the ringing and the
// connection details; sound and picture go directly between the two browsers.
// When the two can't reach each other directly, a relay (TURN) server from
// /api/turn carries the call instead.
const DIRECT_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
];

const RING_EVERY = 2000;
const RING_LIMIT = 60_000;
const PUSH_EVERY = 10_000;
const CONNECT_LIMIT = 25_000;

export type CallPhase = "idle" | "outgoing" | "incoming" | "connecting" | "active";

type Signal = {
  type: "ring" | "accept" | "decline" | "busy" | "offer" | "answer" | "ice" | "camera" | "hangup" | "report";
  callId: string;
  user: string;
  tab: string;
  to?: string;
  video?: boolean;
  on?: boolean;
  screen?: boolean;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  text?: string;
};

type Call = {
  id: string;
  video: boolean;
  peerTab: string | null;
  pc: RTCPeerConnection | null;
  queued: RTCIceCandidateInit[];
  // For the report shown when a call fails to connect.
  steps: string[];
  mine: string[];
  theirs: string[];
  checks: string;
};

/** What kind of network route a candidate is. Never includes the address. */
function routeKind(candidate: string) {
  const type = / typ (\w+)/.exec(candidate)?.[1] ?? "unknown";
  return candidate.includes(".local ") ? `${type} (hidden address)` : type;
}

function summarise(kinds: string[]) {
  const counts = new Map<string, number>();
  for (const k of kinds) counts.set(k, (counts.get(k) ?? 0) + 1);
  return [...counts].map(([k, n]) => `${n} ${k}`).join(", ") || "none";
}

function describe(call: Call) {
  return [
    `Browser: ${browserName()}`,
    `Steps: ${call.steps.join(" > ") || "none"}`,
    `Routes from this laptop: ${summarise(call.mine)}`,
    `Routes from the other laptop: ${summarise(call.theirs)}`,
    `Connection: ${call.pc?.iceConnectionState ?? "not started"} / ${call.pc?.signalingState ?? "-"}`,
    `Tests: ${call.checks}`,
  ].join("\n");
}

const newCall = (id: string, video: boolean, peerTab: string | null): Call => ({
  id,
  video,
  peerTab,
  pc: null,
  queued: [],
  steps: [],
  mine: [],
  theirs: [],
  checks: "none run",
});

function browserName() {
  const found = /(Edg|OPR|SamsungBrowser|Firefox|Chrome|Version)\/(\d+)/.exec(navigator.userAgent);
  const names: Record<string, string> = { Edg: "Edge", OPR: "Opera", Version: "Safari" };
  return found ? `${names[found[1]] ?? found[1]} ${found[2]}` : "unknown";
}

/** Adds up the connection tests the browser has run between the two laptops. */
async function countChecks(call: Call) {
  const stats = await call.pc?.getStats();
  if (!stats) return;
  let sent = 0;
  let replies = 0;
  let received = 0;
  stats.forEach((entry) => {
    if (entry.type !== "candidate-pair") return;
    sent += entry.requestsSent ?? 0;
    replies += entry.responsesReceived ?? 0;
    received += entry.requestsReceived ?? 0;
  });
  call.checks = `${sent} sent, ${replies} replied, ${received} received`;
}

export function useCall(profile: Profile, partner: Profile) {
  const { push } = useToast();
  const [phase, setPhase] = useState<CallPhase>("idle");
  const [withVideo, setWithVideo] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [peerCameraOn, setPeerCameraOn] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [peerSharing, setPeerSharing] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [report, setReport] = useState<string | null>(null);

  // Signals arrive outside React's render cycle, so the live values are refs.
  const phaseRef = useRef<CallPhase>("idle");
  const call = useRef<Call | null>(null);
  const local = useRef<MediaStream | null>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  const ready = useRef(false);
  const ringTimer = useRef<number | undefined>(undefined);
  const limitTimer = useRef<number | undefined>(undefined);
  const pushTimer = useRef<number | undefined>(undefined);
  const tab = useRef("");
  const screen = useRef<{ stream: MediaStream; mixer: AudioContext | null } | null>(null);
  const relay = useRef<{ servers: RTCIceServer[]; at: number }>({ servers: [], at: 0 });

  // Fetched before a call starts, and reused for an hour.
  async function loadRelay() {
    if (relay.current.servers.length && Date.now() - relay.current.at < 3_600_000) return;
    try {
      const response = await fetch("/api/turn", { signal: AbortSignal.timeout(5000) });
      const { iceServers } = await response.json();
      relay.current = { servers: iceServers ?? [], at: Date.now() };
    } catch {
      // Carry on without it; a direct connection may still work.
    }
  }

  const move = useCallback((next: CallPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const send = useCallback(
    (signal: Omit<Signal, "user" | "tab">) => {
      channel.current?.send({
        type: "broadcast",
        event: "call",
        payload: { ...signal, user: profile.id, tab: tab.current },
      });
    },
    [profile.id]
  );

  const stopTimers = () => {
    window.clearInterval(ringTimer.current);
    window.clearInterval(pushTimer.current);
    window.clearTimeout(limitTimer.current);
  };

  const releaseScreen = () => {
    screen.current?.stream.getTracks().forEach((t) => t.stop());
    screen.current?.mixer?.close();
    screen.current = null;
  };

  const reset = useCallback(() => {
    stopTimers();
    releaseScreen();
    setSharing(false);
    setPeerSharing(false);
    call.current?.pc?.close();
    call.current = null;
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setMuted(false);
    setCameraOn(false);
    setPeerCameraOn(false);
    move("idle");
  }, [move]);

  const end = useCallback(
    (message?: string, tellPeer = true) => {
      const current = call.current;
      if (!current) return;
      const failed = phaseRef.current === "connecting" ? describe(current) : null;
      // Given up before an answer: swap the ringing alert for a missed call.
      if (phaseRef.current === "outgoing") notifyPartner({ missed: true });
      if (tellPeer) send({ type: "hangup", callId: current.id, to: current.peerTab ?? undefined });
      if (failed) {
        setReport(failed);
        // Swap reports, so one screenshot shows both laptops.
        send({ type: "report", callId: current.id, to: current.peerTab ?? undefined, text: failed });
      }
      reset();
      if (message) push(message, "info");
    },
    [push, reset, send]
  );

  async function getMedia(video: boolean): Promise<MediaStream | null> {
    const audio = { echoCancellation: true, noiseSuppression: true };
    try {
      return await navigator.mediaDevices.getUserMedia({ audio, video });
    } catch {
      if (video) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio });
          push("Couldn't use the camera, so this is audio only.", "info");
          return stream;
        } catch {
          // fall through to the message below
        }
      }
      push("Allow microphone access in your browser to make calls.", "error");
      return null;
    }
  }

  function attach(stream: MediaStream) {
    local.current = stream;
    setLocalStream(stream);
    setCameraOn(stream.getVideoTracks().length > 0);
  }

  function createPeer(current: Call) {
    const pc = new RTCPeerConnection({ iceServers: [...DIRECT_SERVERS, ...relay.current.servers] });
    const remote = new MediaStream();
    current.pc = pc;
    const sampler = window.setInterval(() => {
      if (pc.signalingState === "closed" || pc.connectionState === "connected") return window.clearInterval(sampler);
      countChecks(current).catch(() => {});
    }, 1000);
    pc.ontrack = (e) => {
      remote.addTrack(e.track);
      setRemoteStream(new MediaStream(remote.getTracks()));
    };
    pc.onicecandidate = (e) => {
      if (e.candidate) current.mine.push(routeKind(e.candidate.candidate));
      if (e.candidate) send({ type: "ice", callId: current.id, to: current.peerTab!, candidate: e.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (call.current !== current) return;
      if (pc.connectionState === "connected") {
        window.clearTimeout(limitTimer.current);
        move("active");
        send({ type: "camera", callId: current.id, to: current.peerTab!, on: !!local.current?.getVideoTracks()[0]?.enabled });
      } else if (pc.connectionState === "failed") {
        end("The call couldn't connect on this network.");
      } else if (pc.connectionState === "disconnected") {
        // Often a brief network blip; give it a moment to come back.
        window.setTimeout(() => {
          if (call.current === current && pc.connectionState === "disconnected") end("The call dropped.");
        }, 10_000);
      }
    };
    return pc;
  }

  function startConnecting() {
    stopTimers();
    move("connecting");
    limitTimer.current = window.setTimeout(() => end("The call couldn't connect on this network."), CONNECT_LIMIT);
  }

  async function start(video: boolean) {
    if (phaseRef.current !== "idle") return;
    if (!ready.current) return push("Still connecting. Try again in a moment.", "info");
    const current = newCall(crypto.randomUUID(), video, null);
    setReport(null);
    call.current = current;
    setWithVideo(video);
    move("outgoing");
    const [stream] = await Promise.all([getMedia(video), loadRelay()]);
    // Hung up while the permission prompt was open.
    if (call.current !== current) return stream?.getTracks().forEach((t) => t.stop());
    if (!stream) return reset();
    attach(stream);
    const ring = () => send({ type: "ring", callId: current.id, video });
    ring();
    // Repeats so it still rings if the site is opened a few seconds later.
    ringTimer.current = window.setInterval(ring, RING_EVERY);
    // And alert their device, for when the site is closed. Repeating it makes
    // the notification sound again.
    notifyPartner({ video });
    pushTimer.current = window.setInterval(() => notifyPartner({ video }), PUSH_EVERY);
    limitTimer.current = window.setTimeout(() => end(`${partner.display_name} didn't answer.`), RING_LIMIT);
  }

  async function accept() {
    const current = call.current;
    if (!current || phaseRef.current !== "incoming") return;
    stopTimers();
    move("connecting");
    const [stream] = await Promise.all([getMedia(current.video), loadRelay()]);
    current.steps.push(relay.current.servers.length ? "relay ready" : "no relay");
    if (call.current !== current) return stream?.getTracks().forEach((t) => t.stop());
    if (!stream) return end(undefined, true);
    attach(stream);
    current.steps.push("accepted");
    // Timed from here, so a slow answer to the permission prompt doesn't count.
    startConnecting();
    send({ type: "accept", callId: current.id, to: current.peerTab! });
  }

  function decline() {
    const current = call.current;
    if (!current) return;
    send({ type: "decline", callId: current.id, to: current.peerTab ?? undefined });
    reset();
  }

  function ringing(signal: Signal) {
    const current = call.current;
    if (current && current.id === signal.callId) {
      // The caller is still there; restart the "they stopped ringing" timer.
      if (phaseRef.current === "incoming") expireIncoming();
      return;
    }
    if (current) {
      // Both pressed call at once: one side gives way and answers instead.
      const giveWay = phaseRef.current === "outgoing" && profile.id > partner.id;
      if (giveWay) reset();
      else {
        if (phaseRef.current !== "outgoing") send({ type: "busy", callId: signal.callId, to: signal.tab });
        return;
      }
    }
    call.current = newCall(signal.callId, !!signal.video, signal.tab);
    setReport(null);
    setWithVideo(!!signal.video);
    move("incoming");
    expireIncoming();
  }

  function expireIncoming() {
    window.clearTimeout(limitTimer.current);
    limitTimer.current = window.setTimeout(() => {
      reset();
      push(`Missed call from ${partner.display_name}.`, "info");
    }, RING_EVERY * 4);
  }

  async function receive(signal: Signal) {
    if (signal.to && signal.to !== tab.current && signal.user !== profile.id) return;
    const current = call.current;

    // Another of my own tabs answered or declined: stop ringing here.
    if (signal.user === profile.id) {
      if (current?.id === signal.callId && phaseRef.current === "incoming" && (signal.type === "accept" || signal.type === "decline")) reset();
      return;
    }
    if (signal.type === "ring") return ringing(signal);
    // Arrives after the call has ended.
    if (signal.type === "report") {
      return setReport((mine) => `${mine ?? "No report here."}\n\nOther laptop\n${signal.text}`);
    }
    if (!current || current.id !== signal.callId) return;

    if (signal.type === "decline") end(`${partner.display_name} declined.`, false);
    else if (signal.type === "busy") end(`${partner.display_name} is on another call.`, false);
    else if (signal.type === "hangup") end("Call ended.", false);
    else if (signal.type === "camera") {
      setPeerCameraOn(!!signal.on);
      setPeerSharing(!!signal.screen);
    }
    else if (signal.type === "accept" && phaseRef.current === "outgoing") {
      current.peerTab = signal.tab;
      current.steps.push("they accepted");
      startConnecting();
      current.steps.push(relay.current.servers.length ? "relay ready" : "no relay");
      const pc = createPeer(current);
      const stream = local.current!;
      // Both slots are always opened, so the camera can be switched on later.
      pc.addTransceiver(stream.getAudioTracks()[0], { direction: "sendrecv" });
      pc.addTransceiver(stream.getVideoTracks()[0] ?? "video", { direction: "sendrecv" });
      await pc.setLocalDescription();
      send({ type: "offer", callId: current.id, to: signal.tab, sdp: pc.localDescription!.toJSON() });
      current.steps.push("offer sent");
    } else if (signal.type === "offer" && signal.sdp) {
      current.steps.push("offer received");
      const pc = createPeer(current);
      await pc.setRemoteDescription(signal.sdp);
      for (const transceiver of pc.getTransceivers()) {
        transceiver.direction = "sendrecv";
        const track = local.current?.getTracks().find((t) => t.kind === transceiver.receiver.track.kind);
        if (track) await transceiver.sender.replaceTrack(track);
      }
      await pc.setLocalDescription();
      send({ type: "answer", callId: current.id, to: signal.tab, sdp: pc.localDescription!.toJSON() });
      current.steps.push("answer sent");
      for (const c of current.queued.splice(0)) await pc.addIceCandidate(c);
    } else if (signal.type === "answer" && signal.sdp && current.pc) {
      current.steps.push("answer received");
      await current.pc.setRemoteDescription(signal.sdp);
      for (const c of current.queued.splice(0)) await current.pc.addIceCandidate(c);
    } else if (signal.type === "ice" && signal.candidate) {
      current.theirs.push(routeKind(signal.candidate.candidate ?? ""));
      if (current.pc?.remoteDescription) await current.pc.addIceCandidate(signal.candidate);
      else current.queued.push(signal.candidate);
    }
  }

  // The subscription lives as long as the app is open; keep it pointed at the
  // latest handlers.
  const handlers = useRef({ receive, end });
  useEffect(() => {
    handlers.current = { receive, end };
  });

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let queue = Promise.resolve();
    tab.current = crypto.randomUUID();

    privateChannelName("call", profile, partner).then((name) => {
      if (cancelled) return;
      channel.current = supabase
        .channel(name)
        .on("broadcast", { event: "call" }, ({ payload }) => {
          // One at a time, in the order they were sent.
          queue = queue
            .then(() => handlers.current.receive(payload as Signal))
            .catch(() => handlers.current.end("Something went wrong with the call."));
        })
        .subscribe((status) => {
          ready.current = status === "SUBSCRIBED";
        });
    });

    const leave = () => handlers.current.end();
    window.addEventListener("pagehide", leave);
    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", leave);
      leave();
      ready.current = false;
      if (channel.current) supabase.removeChannel(channel.current);
      channel.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id, partner.id]);

  function toggleMute() {
    const track = local.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMuted(!track.enabled);
  }

  async function toggleCamera() {
    const current = call.current;
    const stream = local.current;
    if (!current || !stream) return;
    const sender = current.pc?.getTransceivers().find((t) => t.receiver.track.kind === "video")?.sender;
    let on = false;
    const existing = stream.getVideoTracks()[0];
    if (existing) {
      // Stopping the track also turns the camera light off.
      existing.stop();
      stream.removeTrack(existing);
      if (!screen.current) await sender?.replaceTrack(null);
    } else {
      try {
        const [track] = (await navigator.mediaDevices.getUserMedia({ video: true })).getVideoTracks();
        if (call.current !== current) return track.stop();
        stream.addTrack(track);
        if (!screen.current) await sender?.replaceTrack(track);
        on = true;
      } catch {
        return push("Couldn't use the camera.", "error");
      }
    }
    setCameraOn(on);
    setLocalStream(new MediaStream(stream.getTracks()));
    tellPicture(current, on);
  }

  const senderFor = (current: Call, kind: "audio" | "video") =>
    current.pc?.getTransceivers().find((t) => t.receiver.track.kind === kind)?.sender;

  /** Lets the other side know whether to show our video, and what it is. */
  function tellPicture(current: Call, cameraIsOn: boolean) {
    const shared = !!screen.current;
    send({ type: "camera", callId: current.id, to: current.peerTab ?? undefined, on: shared || cameraIsOn, screen: shared });
  }

  async function stopSharing() {
    const current = call.current;
    if (!current || !screen.current) return;
    releaseScreen();
    setSharing(false);
    const camera = local.current?.getVideoTracks()[0] ?? null;
    await senderFor(current, "video")?.replaceTrack(camera);
    await senderFor(current, "audio")?.replaceTrack(local.current?.getAudioTracks()[0] ?? null);
    tellPicture(current, !!camera);
  }

  // The screen takes the camera's place in the call, so nothing has to reconnect.
  async function toggleShare() {
    if (screen.current) return stopSharing();
    const current = call.current;
    if (!current || phaseRef.current !== "active") return;
    let shared: MediaStream;
    try {
      shared = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    } catch {
      return; // Closed the picker without choosing anything.
    }
    if (call.current !== current || screen.current) return shared.getTracks().forEach((t) => t.stop());
    const [picture] = shared.getVideoTracks();
    let mixer: AudioContext | null = null;
    const mic = local.current?.getAudioTracks()[0];
    // If sound was shared too, send it mixed with the microphone.
    if (shared.getAudioTracks().length && mic) {
      mixer = new AudioContext();
      const out = mixer.createMediaStreamDestination();
      mixer.createMediaStreamSource(new MediaStream([mic])).connect(out);
      mixer.createMediaStreamSource(new MediaStream(shared.getAudioTracks())).connect(out);
      await senderFor(current, "audio")?.replaceTrack(out.stream.getAudioTracks()[0]);
    }
    screen.current = { stream: shared, mixer };
    // Fired by the browser's own "Stop sharing" button.
    picture.onended = () => void stopSharing();
    await senderFor(current, "video")?.replaceTrack(picture);
    setSharing(true);
    tellPicture(current, true);
  }

  return {
    phase,
    withVideo,
    muted,
    cameraOn,
    peerCameraOn,
    sharing,
    peerSharing,
    toggleShare,
    localStream,
    remoteStream,
    report,
    clearReport: () => setReport(null),
    start,
    accept,
    decline,
    hangUp: () => end(),
    toggleMute,
    toggleCamera,
  };
}
