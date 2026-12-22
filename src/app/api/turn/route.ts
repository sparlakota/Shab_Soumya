import { getCurrentProfile } from "@/lib/auth";

// Hands the two signed-in accounts temporary access to the Cloudflare relay
// used by calls. The long-lived key never leaves the server. Returns an empty
// list until the key is set up.
export async function GET() {
  if (!(await getCurrentProfile())) return Response.json({ iceServers: [] }, { status: 401 });

  const keyId = process.env.CLOUDFLARE_TURN_KEY_ID?.trim();
  const token = process.env.CLOUDFLARE_TURN_API_TOKEN?.trim();
  if (!keyId || !token) return Response.json({ iceServers: [] });

  const response = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${keyId}/credentials/generate-ice-servers`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ttl: 24 * 3600 }),
    cache: "no-store",
  });
  if (!response.ok) {
    console.error("TURN credentials request failed", response.status);
    return Response.json({ iceServers: [] }, { status: 502 });
  }
  const { iceServers } = await response.json();
  return Response.json({ iceServers }, { headers: { "Cache-Control": "no-store" } });
}
