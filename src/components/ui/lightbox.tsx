"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getSignedUrls, type Bucket } from "@/lib/storage";

const BUTTON = "rounded-full bg-white/10 p-2.5 text-white transition-colors hover:bg-white/25";

/** Full-screen view of the full-resolution photos. The small preview, when we
 * have one, stays on screen until the large file has arrived. */
export function Lightbox({
  bucket,
  paths,
  start,
  previews,
  onClose,
}: {
  bucket: Bucket;
  paths: string[];
  start: number;
  previews?: Record<string, string>;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(start);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  const path = paths[index];
  const full = urls[path];
  const count = paths.length;

  useEffect(() => {
    getSignedUrls(createClient(), bucket, [path]).then((found) => setUrls((prev) => ({ ...prev, ...found })));
  }, [bucket, path]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") setIndex((i) => (i + 1) % count);
      else if (e.key === "ArrowLeft") setIndex((i) => (i - 1 + count) % count);
      else return;
      // Keep the dialog underneath from reacting to the same key.
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = overflow;
    };
  }, [count, onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/90 p-3 sm:p-10"
    >
      {previews?.[path] && !loaded[path] && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={previews[path]} alt="" className="absolute max-h-[85%] max-w-[92%] object-contain" />
      )}
      {full && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={path}
          src={full}
          alt=""
          onClick={(e) => e.stopPropagation()}
          onLoad={() => setLoaded((prev) => ({ ...prev, [path]: true }))}
          className={`relative max-h-full max-w-full object-contain transition-opacity ${loaded[path] ? "opacity-100" : "opacity-0"}`}
        />
      )}
      {!loaded[path] && <p className="absolute bottom-4 text-xs text-white/70">Loading full quality…</p>}

      <div className="absolute right-3 top-3 flex gap-2" onClick={(e) => e.stopPropagation()}>
        {full && (
          <a href={`${full}&download=`} className={BUTTON} aria-label="Download original">
            <Download className="h-5 w-5" />
          </a>
        )}
        <button onClick={onClose} className={BUTTON} aria-label="Close photo">
          <X className="h-5 w-5" />
        </button>
      </div>
      {count > 1 && (
        <>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setIndex((index - 1 + count) % count);
            }}
            className={`absolute left-3 ${BUTTON}`}
            aria-label="Previous photo"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setIndex((index + 1) % count);
            }}
            className={`absolute right-3 ${BUTTON}`}
            aria-label="Next photo"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}
    </div>,
    document.body
  );
}
