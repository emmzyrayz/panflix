"use client";

import Link from "@/components/link";
import { useEffect, useRef, useState } from "react";
import { Bookmark, Check, ChevronLeft, ChevronRight, Film, Flame, History, Info, Play, Star, Tv, type LucideIcon } from "lucide-react";
import { catalog, duration, featured, trending, type Title } from "@/lib/data/provider";
import { save, useGuest } from "@/lib/guest";

export function Art({item, wide = false}: {item: Title; wide?: boolean}) {
  const [failed, setFailed] = useState(false);
  const banner = wide && featured.includes(item.slug);
  return failed ? <span className="fallback">{item.name}</span> :
    // Already-sized local WebPs. Keep the player and rails free of image loader runtime.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={"/art/" + item.slug + (banner ? "-wide" : "") + ".webp"} alt=""
      loading={wide ? "eager" : "lazy"} fetchPriority={wide ? "high" : "auto"}
      className={banner ? "banner-art" : "poster-art"} onError={() => setFailed(true)}/>;
}

function SaveButton({item}: {item: Title}) {
  const active = useGuest().saved.includes(item.slug);
  const label = (active ? "Remove " : "Save ") + item.name + (active ? " from watchlist" : " to watchlist");
  return <button type="button" className="save square" onClick={() => save(item.slug)} aria-pressed={active} aria-label={label} title={label}>
    {active ? <Check/> : <Bookmark/>}
  </button>;
}

export function Feature({detail}: {detail?: Title}) {
  const [index, setIndex] = useState(0);
  const item = detail ?? catalog.find(featured[index] ?? "");
  if (!item) return null;
  const series = item.kind === "Series";
  const target = "/title/" + item.slug;
  return <section className={"feature " + (featured.includes(item.slug) ? "" : "portrait")} aria-label={detail ? "Title details" : "Featured"}>
    <div className="hero-image" key={item.slug}><Art item={item} wide/></div>
    <div className="hero-copy" aria-live="polite">
      <p className="eyebrow">{!detail && "Featured "}{item.kind}</p>
      <h1 className={item.slug === "orbit" ? "orbit" : ""}>{item.name}</h1>
      <div className="metadata">
        <span className="rating"><Star fill="currentColor"/>{item.score.toFixed(1)}</span>
        <span>{item.year}</span><span>{duration(item)}</span><span>{item.genres.join(" / ")}</span>
      </div>
      <p className="summary">{item.summary}</p>
      <div className="actions">
        <Link className="button primary" href={series ? (detail ? "#episodes" : target + "#episodes") : "/watch/" + item.slug}>
          <Play size={18} fill="currentColor"/>{series ? "Episodes" : "Play preview"}
        </Link>
        {!detail && <Link href={target} className="button secondary"><Info size={19}/>Details</Link>}
        <SaveButton item={item}/>
      </div>
    </div>
    {!detail && <div className="dots">
      {featured.map((id, i) => <button key={id} aria-label={"Feature " + catalog.find(id)?.name} aria-pressed={index === i} onClick={() => setIndex(i)}/>)}
    </div>}
  </section>;
}

export function Cards({items, resume = false}: {items: readonly Title[]; resume?: boolean}) {
  const { progress } = useGuest();
  return items.map(item => {
    const last = resume && progress.find(p => p.slug === item.slug);
    const url = last ? "/watch/" + item.slug + "?s=" + last.season + "&e=" + last.episode : "/title/" + item.slug;
    return <article key={item.slug} className="card">
      <Link href={url}>
        <div className="cover"><Art item={item}/></div>
        <h3>{item.name}</h3>
        <p className="text-muted text-sm">{last ? "Resume at " + last.seconds + "s" : item.year + " · " + item.kind}</p>
      </Link>
      <SaveButton item={item}/>
    </article>;
  });
}

export function Rail({name, items, href, icon: Icon, resume}: {
  name: string; items: readonly Title[]; href: string; icon: LucideIcon; resume?: boolean
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({start: true, end: false});
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    function check() {
      if (!el) return;
      const start = el.scrollLeft <= 1;
      const end = el.scrollWidth - el.clientWidth - el.scrollLeft < 2;
      setEdges(prev => prev.start === start && prev.end === end ? prev : {start, end});
    }
    const observer = new ResizeObserver(check);
    observer.observe(el);
    el.addEventListener("scroll", check);
    check();
    return () => { observer.disconnect(); el.removeEventListener("scroll", check); };
  }, [items.length]);
  function step(direction: number) {
    const el = track.current;
    if (el) el.scrollBy({ left: direction * el.clientWidth });
  }
  return <section className="rail" aria-label={name}>
    <div className="rail-title">
      <h2><Icon className="text-accent"/>{name}</h2>
      <Link className="see text-accent" href={href}>See all</Link>
      {!(edges.start && edges.end) && <div className="flex">
        <button className="square arrow" aria-label={"Previous " + name} disabled={edges.start} onClick={() => step(-1)}><ChevronLeft/></button>
        <button className="square arrow" aria-label={"Next " + name} disabled={edges.end} onClick={() => step(1)}><ChevronRight/></button>
      </div>}
    </div>
    <div ref={track} className="track" onFocus={event => {
      event.target.closest("article")?.scrollIntoView({block:"nearest",inline:"nearest"});
    }}><Cards items={items} resume={resume}/></div>
  </section>;
}

export function Discover() {
  const { progress } = useGuest();
  const recent = progress.flatMap(p => catalog.find(p.slug) ?? []);
  return <>
    <Feature/>
    {recent.length > 0 && <Rail items={recent} name="Continue previews" icon={History} href="/search?list=recent" resume/>}
    <Rail name="Trending now" items={trending} href="/search?list=trending" icon={Flame}/>
    <Rail name="Movies" items={catalog.search({kind:"Movie"}).reverse()} href="/search?type=Movie" icon={Film}/>
    <Rail name="Series" items={catalog.search({kind:"Series"}).reverse()} href="/search?type=Series" icon={Tv}/>
  </>;
}
