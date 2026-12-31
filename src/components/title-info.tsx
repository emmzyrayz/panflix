import { catalog, type Card, type FeatureTitle } from "@/lib/data/provider";
import type { titleDetails } from "@/lib/data/tmdb";
import { Cards } from "./catalog";

type Details = NonNullable<Awaited<ReturnType<typeof titleDetails>>>;
const usd = new Intl.NumberFormat("en-US", {style:"currency", currency:"USD", maximumFractionDigits:0});

export function Facts({data}: {data: Details}) {
  const { item, votes, cast, imdb, budget, revenue } = data;
  const facts = [
    ["TMDB rating", votes ? item.score.toFixed(1) + " / 10 · " + votes.toLocaleString("en-US") + (votes === 1 ? " vote" : " votes") : "Unrated"],
    [item.kind === "Movie" ? "Released" : "First aired", data.release],
    ["Status", data.status],
    ["Directed by", data.directors.join(", ")],
    ["Created by", data.creators.join(", ")],
    ["Original language", data.language?.toUpperCase()],
    ["Production", data.countries?.join(", ")],
    ["Networks", data.networks?.join(", ")],
    ["Episodes", data.episodeCount],
    ["Budget", budget && budget > 0 ? usd.format(budget) : null],
    ["Revenue", revenue && revenue > 0 ? usd.format(revenue) : null]
  ];
  return <>
    <section className="rail">
      <div className="rail-title">
        <h2>Title details</h2>
        {imdb && <a className="see text-accent" href={imdb} target="_blank" rel="noopener noreferrer">View on IMDb ↗</a>}
      </div>
      <dl className="facts">{facts.map(([key, value]) => value ?
        <div key={key}><dt className="text-muted text-sm">{key}</dt><dd>{value}</dd></div> : null)}</dl>
    </section>
    {!!cast.length && <section className="rail">
      <h2 className="mb-5">Cast</h2>
      <ul className="cast">{cast.map(({name, role, portrait}, i) => <li key={i}>
        {portrait ?
          // eslint-disable-next-line @next/next/no-img-element
          <img src={"https://image.tmdb.org/t/p/w185" + portrait} loading="lazy" alt="" width="56" height="56"/> :
          <span aria-hidden="true">{name.slice(0, 1)}</span>}
        <div><strong>{name}</strong>{role && <p className="text-muted text-sm">{role}</p>}</div>
      </li>)}</ul>
    </section>}
  </>;
}

export function Recommendations({item, items}: {item: FeatureTitle; items?: Card[]}) {
  const score = (other: FeatureTitle) => other.genres.filter(g => item.genres.includes(g)).length;
  const picks = items ?? catalog.list().filter(other => other.slug !== item.slug)
    .sort((a, b) => score(b) - score(a)).slice(0, 6)
    .map(({slug, kind, year, name}) => ({slug, kind, year, name}));
  if (!picks.length) return null;
  return <section className="rail">
    <h2 className="mb-5">More like this</h2>
    <div className="grid-cards"><Cards items={picks}/></div>
  </section>;
}
