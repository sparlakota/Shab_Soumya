import { createECDH, createHmac } from "node:crypto";
import { sendNotification, type PushSubscription, type WebPushError } from "web-push";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Rings the other person's device when the site isn't open. Each browser that
// turns alerts on is remembered in a small private file per person.

/** The push keys are derived from a secret the server already has, so there is
 * nothing extra to set up. */
function keys() {
  const secret = process.env.CLOUDFLARE_TURN_API_TOKEN?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secret) return null;
  const privateKey = createHmac("sha256", secret).update("between-us-push").digest();
  const pair = createECDH("prime256v1");
  pair.setPrivateKey(privateKey);
  return { publicKey: pair.getPublicKey().toString("base64url"), privateKey: privateKey.toString("base64url") };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;
const fileFor = (userId: string) => `push/${userId}.json`;

async function read(supabase: Supabase, userId: string): Promise<PushSubscription[]> {
  const { data } = await supabase.storage.from("memories").createSignedUrl(fileFor(userId), 60);
  if (!data) return [];
  const response = await fetch(data.signedUrl, { cache: "no-store" });
  return response.ok ? response.json() : [];
}

async function write(supabase: Supabase, userId: string, list: PushSubscription[]) {
  return supabase.storage
    .from("memories")
    .upload(fileFor(userId), new Blob([JSON.stringify(list)], { type: "application/json" }), { upsert: true, cacheControl: "0" });
}

export async function GET() {
  if (!(await getCurrentProfile())) return Response.json({ key: null }, { status: 401 });
  return Response.json({ key: keys()?.publicKey ?? null });
}

/** Remembers this browser. */
export async function POST(request: Request) {
  const session = await getCurrentProfile();
  if (!session) return Response.json({ ok: false }, { status: 401 });

  const subscription = await request.json().catch(() => null);
  if (!subscription?.endpoint?.startsWith("https://") || !subscription.keys?.auth || !subscription.keys?.p256dh) {
    return Response.json({ ok: false }, { status: 400 });
  }
  const supabase = await createClient();
  const others = (await read(supabase, session.profile.id)).filter((s) => s.endpoint !== subscription.endpoint);
  const { error } = await write(supabase, session.profile.id, [...others, subscription].slice(-5));
  return Response.json({ ok: !error }, { status: error ? 500 : 200 });
}

/** Notifies the other person about a call. */
export async function PUT(request: Request) {
  const session = await getCurrentProfile();
  const vapid = keys();
  if (!session || !vapid) return Response.json({ sent: 0 }, { status: session ? 200 : 401 });

  const { video, missed } = await request.json().catch(() => ({}));
  const supabase = await createClient();
  const list = await read(supabase, session.partner.id);
  const name = session.profile.display_name;
  const payload = JSON.stringify({
    title: missed ? `You missed ${name}'s call` : `📞 ${name} is calling…`,
    body: missed ? "Open BETWEEN US to call back." : `Tap to answer the ${video ? "video" : "voice"} call.`,
    missed: !!missed,
  });

  const gone = new Set<string>();
  let sent = 0;
  await Promise.all(
    list.map((subscription) =>
      Promise.resolve()
        .then(() => sendNotification(subscription, payload, {
          vapidDetails: { subject: "https://shab-soumya.vercel.app", ...vapid },
          TTL: missed ? 24 * 3600 : 45,
          urgency: "high",
        }))
        .then(() => sent++)
        .catch((error: WebPushError) => {
          if (error.statusCode === 404 || error.statusCode === 410) gone.add(subscription.endpoint);
        })
    )
  );
  if (gone.size) await write(supabase, session.partner.id, list.filter((s) => !gone.has(s.endpoint)));
  return Response.json({ sent });
}
