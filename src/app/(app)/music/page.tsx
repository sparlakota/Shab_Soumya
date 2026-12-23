import { PageHeader } from "@/components/layout/page-header";
import { Playlist } from "@/components/music/playlist";

export default function MusicPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-8 sm:px-8 sm:py-12">
      <PageHeader title="Music" tagline="Same song, same second, two screens." number="09" />
      <Playlist />
    </div>
  );
}
