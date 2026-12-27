// Shows incoming calls when BETWEEN US isn't open.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("push", (event) => {
  const data = event.data?.json();
  if (!data) return;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // The open page is already ringing. Only Chrome-based browsers allow
      // staying quiet; Safari turns alerts off if a push shows nothing.
      if (/Chrome/.test(self.navigator.userAgent) && windows.some((w) => w.focused)) return;
      await self.registration.showNotification(data.title, {
        body: data.body,
        icon: "/icon-192.png",
        tag: "call",
        renotify: true,
        requireInteraction: !data.missed,
        vibrate: [400, 200, 400, 200, 400],
        silent: false,
        // Chrome shows these buttons; on a Mac they sit under "Options".
        actions: data.missed
          ? []
          : [
              { action: "answer", title: "Answer" },
              { action: "later", title: "Not now" },
            ],
      });
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "later") return;
  const answer = event.action === "answer";
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (!open) return self.clients.openWindow(answer ? "/?answer=1" : "/");
      if (answer) open.postMessage({ type: "answer-call" });
      return open.focus();
    })()
  );
});
