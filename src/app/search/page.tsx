import { Suspense } from "react";
import { Results } from "./results";
import { connection } from "next/server";
import Link from "@/components/link";
import { Cards } from "@/components/catalog";
import { hasTMDB, searchCatalog, type Query } from "@/lib/data/tmdb";
import { Unavailable } from "@/components/unavailable";

export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Query> }) {
  await connection();
  if (!hasTMDB()) return <Suspense fallback={<p>Loading catalog…</p>}><Results/></Suspense>;
  const params = await searchParams;
  const result = await searchCatalog(params).catch(() => null);
  if (!result) return <Unavailable/>;
  const { items, page, genres, more, heading } = result;
  const filters = new URLSearchParams();
  for (const k of ["q", "type", "genre", "list"]) {
    const value = params[k];
    if (typeof value === "string" && value) filters.set(k, value.slice(0, 100));
  }
  function url(number: number) {
    const next = new URLSearchParams(filters);
    next.set("page", String(number));
    return "/search?" + next;
  }
  return <>
    <h1>{heading}</h1>
    <form key={filters.toString()} className="filters" action="/search" method="get">
      <label className="query"><input name="q" type="search" aria-label="Search titles" placeholder="Movie or series title"
        defaultValue={filters.get("q") ?? ""} maxLength={100}/></label>
      <select name="genre" aria-label="Genre" defaultValue={filters.get("genre") ?? ""}>
        <option value="">All genres</option>
        {genres.map(name => <option key={name}>{name}</option>)}
      </select>
      <select name="type" aria-label="Type" defaultValue={filters.get("type") ?? ""}>
        <option value="">All types</option><option value="Movie">Movies</option><option value="Series">Series</option>
      </select>
      <button className="button primary">Search</button>
      <Link className="see text-accent" href="/search">Clear all</Link>
    </form>
    {items.length ? <div className="grid-cards"><Cards items={items}/></div> :
      <div className="empty"><h2>No titles found on this page</h2><p>Try another title or genre.</p></div>}
    {(page > 1 || more) && <nav aria-label="Search pages" className="actions mt-7">
      {page > 1 && <Link className="button" href={url(page - 1)}>Previous</Link>}
      <span>Page {page}</span>
      {more && <Link className="button" href={url(page + 1)}>Next</Link>}
    </nav>}
  </>;
}
