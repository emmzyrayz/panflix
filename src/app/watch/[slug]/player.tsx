"use client";

import Link from "@/components/link";
import { ArrowLeft, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { Art } from "@/components/catalog";
import { episodeName, previewLength, type Title } from "@/lib/data/provider";
import { record, useGuest } from "@/lib/guest";

export function Player({item, season, episode}: {item: Title; season: number; episode: number}) {
  const slug = item.slug;
  const { progress } = useGuest();
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const last = progress.find(p => p.slug === slug && p.season === season && p.episode === episode);
  const seconds = ended ? previewLength : last?.seconds ?? 0;
  const name = episodeName(item, season, episode);

  function seek(value: number) {
    if (value === previewLength) setPlaying(false);
    setEnded(value === previewLength);
    record({ slug, season, episode, seconds: value });
  }

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      const next = seconds + 1;
      if (next >= previewLength) {
        setEnded(true);
        setPlaying(false);
      }
      record({slug, season, episode, seconds: next});
    }, 1000);
    return () => clearTimeout(timer);
  }, [playing, slug, season, episode, seconds]);

  return <section className="player">
    <Link href={"/title/" + slug} className="inline-flex items-center gap-2 text-accent mb-3"><ArrowLeft/>Title details</Link>
    <h1>{item.name}</h1>
    {name && <p className="mt-2">S{season} E{episode} · {name}</p>}
    <div className="screen">
      <Art item={item} wide/>
      <span role="status">Demo preview · {ended ? "Ended" : playing ? "Playing" : "Paused"}</span>
    </div>
    <div className="controls">
      <button className="square" aria-label={playing ? "Pause" : "Play"} onClick={() => {
        if (ended) seek(0);
        setPlaying(!playing);
      }}>{playing ? <Pause/> : <Play/>}</button>
      <button className="square" aria-label="Restart" onClick={() => seek(0)}><RotateCcw/></button>
      <input aria-label="Seek" type="range" min={0} max={previewLength} value={seconds} onChange={e => seek(Number(e.target.value))}/>
      <span>0:{String(seconds).padStart(2,"0")} / 0:{previewLength}</span>
    </div>
    <p className="text-muted mt-4">Simulated playback with a local still image. No video or audio is streamed.</p>
  </section>;
}
