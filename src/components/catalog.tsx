"use client";

import Link from "@/components/link";
import { useEffect, useRef, useState } from "react";
import { Bookmark, Check, ChevronLeft, ChevronRight, Film, Flame, History, Info, Pause, Play, Star, Tv, type LucideIcon } from "lucide-react";
import { catalog, duration, featured, remoteSlug, trending, type Card, type FeatureTitle } from "@/lib/data/provider";
import { Trailer } from "./trailer";
import { save, useGuest } from "@/lib/guest";

export function Art({item, wide = false, priority = wide}: {item: Card & {backdrop?: string}; wide?: boolean; priority?: boolean}) {
  const [failed, setFailed] = useState(false);
  const banner = wide && (item.backdrop || featured.includes(item.slug));
  const path = wide && item.backdrop || item.poster;
  const src = remoteSlug(item.slug) ? path && "https://image.tmdb.org/t/p/" + (banner ? "w1280" : "w342") + path :
    "/art/" + item.slug + (banner ? "-wide" : "") + ".webp";
  return failed || !src ? <span className="fallback">{item.name}</span> :
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt=""
      loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : wide ? "low" : "auto"}
      className={banner ? "banner-art" : "poster-art"} onError={() => setFailed(true)}/>;
}

function SaveButton({item}: {item: Card}) {
  const active = useGuest().saved.includes(item.slug);
  const label = (active ? "Remove " : "Save ") + item.name + (active ? " from watchlist" : " to watchlist");
  return <button type="button" className="save square" onClick={() => save(item.slug, item)} aria-pressed={active} aria-label={label} title={label}>
    {active ? <Check/> : <Bookmark/>}
  </button>;
}

export function Feature({detail, highlights}: {detail?: FeatureTitle; highlights?: FeatureTitle[]}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const { reduced } = useGuest();
  const slides = detail ? [detail] : highlights ?? featured.flatMap(id => catalog.find(id) ?? []);
  const count = slides.length;
  const current = index < count ? index : 0;
  const item = slides[current];
  const autoplay = count > 1 && !paused && !reduced && !hovered;

  useEffect(() => {
    if (!autoplay) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number;
    function schedule() {
      window.clearTimeout(timer);
      if (!document.hidden && !motion.matches) {
        timer = window.setTimeout(() => setIndex((current + 1) % count), 7000);
      }
    }
    schedule();
    motion.addEventListener("change", schedule);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      motion.removeEventListener("change", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [autoplay, count, current]);

  if (!item) return null;
  return <section className={"feature " + (item.backdrop || featured.includes(item.slug) ? "" : "portrait")}
    aria-label={detail ? "Title details" : "Featured"} aria-roledescription={count > 1 ? "carousel" : undefined}>
    <div className="hero-image">
      {slides.map((slide, i) => <div key={slide.slug} className="backdrop" aria-hidden={current !== i}>
        <Art item={slide} wide priority={current === i}/>
      </div>)}
    </div>
    <div className="hero-copy" aria-live={autoplay ? "off" : "polite"}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocus={() => setPaused(true)}>
      {slides.map((slide, i) => <div className="feature-text" key={slide.slug} inert={current !== i} aria-hidden={current !== i}>
        <FeatureCopy item={slide} detail={!!detail}/>
      </div>)}
    </div>
    {count > 1 && <div className="dots">
      <button className="rotation" aria-label={paused ? "Resume slideshow" : "Pause slideshow"} onClick={() => setPaused(!paused)}>
        {paused ? <Play size={16} fill="currentColor"/> : <Pause size={16} fill="currentColor"/>}
      </button>
      {slides.map((slide, i) => <button key={slide.slug} aria-label={"Feature " + slide.name} aria-pressed={current === i} onClick={() => setIndex(i)}/>)}
    </div>}
  </section>;
}

function FeatureCopy({item, detail}: {item: FeatureTitle; detail: boolean}) {
  const live = remoteSlug(item.slug);
  const local = !live && catalog.find(item.slug);
  const length = local ? duration(local) : item.length;
  const series = item.kind === "Series";
  const target = "/title/" + item.slug;
  return <>
      <p className="eyebrow">{!detail && "Featured "}{item.kind}</p>
      <h1 className={item.slug === "orbit" ? "orbit" : ""}>{item.name}</h1>
      <div className="metadata">
        <span className="rating"><Star fill="currentColor"/>{live && "TMDB "}{item.score ? item.score.toFixed(1) : "Unrated"}</span>
        {!!item.year && <span>{item.year}</span>}{length && <span>{length}</span>}{!!item.genres.length && <span>{item.genres.join(" / ")}</span>}
      </div>
      <p className="summary">{item.summary}</p>
      <div className="actions">
        {live ? <Trailer slug={item.slug}/> : <Link className="button primary" href={series ? (detail ? "#episodes" : target + "#episodes") : "/watch/" + item.slug}>
          <Play size={18} fill="currentColor"/>{series ? "Episodes" : "Play preview"}
        </Link>}
        {!detail && <Link href={target} className="button secondary"><Info size={19}/>Details</Link>}
        <SaveButton item={item}/>
      </div>
  </>;
}

export function Cards({items, resume = false}: {items: readonly Card[]; resume?: boolean}) {
  const { progress } = useGuest();
  return items.map(item => {
    const last = resume && progress.find(p => p.slug === item.slug);
    const url = last ? "/watch/" + item.slug + "?s=" + last.season + "&e=" + last.episode : "/title/" + item.slug;
    return <article key={item.slug} className="card">
      <Link href={url}>
        <div className="cover"><Art item={item}/></div>
        <h3>{item.name}</h3>
        <p className="text-muted text-sm">{last ? "Resume at " + last.seconds + "s" : [item.year || "", item.kind].filter(Boolean).join(" · ")}</p>
      </Link>
      <SaveButton item={item}/>
    </article>;
  });
}

export function Rail({name, items, href, icon: Icon, resume}: {
  name: string; items: readonly Card[]; href: string; icon: LucideIcon; resume?: boolean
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

export function Discover({live}: {live?: {highlights: FeatureTitle[]; rails: {name: string; list: string; items: Card[]}[]}}) {
  const { progress } = useGuest();
  if (live) return <>
    <Feature highlights={live.highlights}/>
    {live.rails.map(row => row.items.length > 0 && <Rail key={row.list} name={row.name} items={row.items}
      href={"/search?list=" + row.list} icon={row.list === "trending" ? Flame : row.list === "series" ? Tv : Film}/>)}
  </>;
  const recent = progress.flatMap(p => catalog.find(p.slug) ?? []);
  return <>
    <Feature/>
    {recent.length > 0 && <Rail items={recent} name="Continue previews" icon={History} href="/search?list=recent" resume/>}
    <Rail name="Trending now" items={trending} href="/search?list=trending" icon={Flame}/>
    <Rail name="Movies" items={catalog.search({kind:"Movie"}).reverse()} href="/search?type=Movie" icon={Film}/>
    <Rail name="Series" items={catalog.search({kind:"Series"}).reverse()} href="/search?type=Series" icon={Tv}/>
  </>;
}
