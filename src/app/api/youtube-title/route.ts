import { getCurrentProfile } from "@/lib/auth";

// Looks up song names for the playlist. YouTube's public oEmbed needs no API
// key but can't be called from the browser.
export async function GET(request: Request) {
  if (!(await getCurrentProfile())) return Response.json({ title: null }, { status: 401 });

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[\w-]{11}$/.test(id)) return Response.json({ title: null }, { status: 400 });

  const response = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`, { cache: "no-store" });
  if (!response.ok) return Response.json({ title: null });
  const { title, author_name } = await response.json();
  return Response.json({ title, artist: author_name });
}
