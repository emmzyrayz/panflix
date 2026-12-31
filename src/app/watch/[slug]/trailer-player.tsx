"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Play } from "lucide-react";
import Link from "@/components/link";
import { Art } from "@/components/catalog";
import { consumeTrailerClick } from "@/components/trailer";
import type { FeatureTitle } from "@/lib/data/provider";

export function TrailerPlayer({item}: {item: FeatureTitle}) {
  const [video, setVideo] = useState<string | null>();
  const [loading, setLoading] = useState(false);
  const query = [item.name, item.year || "", "official trailer"].join(" ");
  const play = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/trailer/" + item.slug, { method: "POST", headers: { "x-panflix": "trailer" } });
      const id = res.ok && (await res.json()).id;
      setVideo(typeof id === "string" && /^[\w-]{11}$/.test(id) ? id : null);
    } catch {
      setVideo(null);
    } finally {
      setLoading(false);
    }
  }, [item.slug]);

  useEffect(() => {
    const timer = setTimeout(() => { if (consumeTrailerClick(item.slug)) void play(); }, 0);
    return () => clearTimeout(timer);
  }, [item.slug, play]);

  return <section className="player">
    <Link href={"/title/" + item.slug} className="inline-flex items-center gap-2 text-accent mb-3"><ArrowLeft/>Title details</Link>
    <h1>{item.name}</h1>
    <p className="text-muted mt-2">{[item.kind, item.year, item.length, item.genres.join(" / ")].filter(Boolean).join(" · ")}</p>
    <div className="screen trailer">
      {video ? <iframe title={item.name + " trailer"} src={"https://www.youtube-nocookie.com/embed/" + video + "?autoplay=1"}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/> :
        <>
          <Art item={item} wide/>
          <div className="trailer-still">
            {loading ? <p role="status">Looking for a trailer…</p> : video === null ?
              <p role="status">No trailer available here.</p> :
              <button className="button primary" onClick={play}><Play size={18} fill="currentColor"/>Watch Trailer</button>}
          </div>
        </>}
    </div>
    {video !== undefined && <a className="see text-accent" href={"https://www.youtube.com/results?search_query=" + encodeURIComponent(query)}
      target="_blank" rel="noopener noreferrer">Search Trailer on YouTube</a>}
    <p className="text-muted mt-3">{item.summary}</p>
  </section>;
}
