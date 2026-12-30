"use client";

import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { catalog, genres, trending } from "@/lib/data/provider";
import { useGuest } from "@/lib/guest";
import { Cards } from "@/components/catalog";

export function Results() {
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const genre = params.get("genre") ?? "";
  const kind = params.get("type") ?? "";
  const list = params.get("list");
  const { progress } = useGuest();
  const results = catalog.search({ query, genre, kind });
  const recent = list === "recent";
  const items = recent ? progress.flatMap(p => results.find(t => t.slug === p.slug) ?? []) :
    list === "trending" ? results.filter(item => trending.includes(item)) : results;

  function filter(key?: string, value?: string) {
    const next = new URLSearchParams(location.search);
    if (key && value) next.set(key, value);
    else if (key) next.delete(key);
    history.replaceState(null, "", key && next.size ? "/search?" + next.toString() : "/search");
  }
  return <>
    <h1>{recent ? "Continue previews" : list === "trending" ? "Trending now" : "Search"}</h1>
    <div className="filters">
      <label className="query"><Search/>
        <input type="search" aria-label="Filter by title or genre" value={query} maxLength={100}
          onChange={e => filter("q", e.target.value)} placeholder="Title or genre"/>
      </label>
      <select aria-label="Genre" value={genre} onChange={e => filter("genre", e.target.value)}>
        <option value="">All genres</option>
        {genres.map(name => <option key={name}>{name}</option>)}
      </select>
      <select aria-label="Type" value={kind} onChange={e => filter("type", e.target.value)}>
        <option value="">All types</option><option value="Movie">Movies</option><option value="Series">Series</option>
      </select>
      <button className="text-accent" onClick={() => filter()}>Clear all</button>
    </div>
    <p role="status" className="text-muted mb-5">{items.length} {items.length === 1 ? "title" : "titles"}</p>
    {items.length ? <div className="grid-cards"><Cards items={items} resume={recent}/></div>
      : <div className="empty"><h2>No titles found</h2><p>Try a different title or clear your filters.</p></div>}
  </>;
}
