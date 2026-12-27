export type AlertState = "unsupported" | "off" | "on" | "blocked";

const supported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const toBytes = (base64url: string) =>
  Uint8Array.from(atob(base64url.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Subscribes this browser so it can ring with the site closed. With `ask`
 * false it only refreshes an existing permission and never prompts. */
export async function enableRinging(ask: boolean): Promise<AlertState> {
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted" && (!ask || (await Notification.requestPermission()) !== "granted")) {
    return "off";
  }
  try {
    const { key } = await (await fetch("/api/push")).json();
    if (!key) return "unsupported";
    await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
    const registration = await navigator.serviceWorker.ready;
    const wanted = toBytes(key);
    let subscription = await registration.pushManager.getSubscription();
    const current = subscription?.options.applicationServerKey;
    if (subscription && current && new Uint8Array(current).join() !== wanted.join()) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
    const saved = await fetch("/api/push", { method: "POST", body: JSON.stringify(subscription) });
    return saved.ok ? "on" : "off";
  } catch {
    return "off";
  }
}

export function notifyPartner(call: { video?: boolean; missed?: boolean }) {
  fetch("/api/push", { method: "PUT", body: JSON.stringify(call), keepalive: true }).catch(() => {});
}
