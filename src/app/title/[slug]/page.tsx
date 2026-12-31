import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "@/components/link";
import { catalog, remoteSlug } from "@/lib/data/provider";
import { hasTMDB, titleDetails } from "@/lib/data/tmdb";
import { Unavailable } from "@/components/unavailable";
import { Feature } from "@/components/catalog";
import { Facts, Recommendations } from "@/components/title-info";
import { Episodes } from "./episodes";

type Props = { params: Promise<{slug: string}>; searchParams: Promise<{season?: string}> };

export default async function TitlePage({ params, searchParams }: Props) {
  await connection();
  const { slug } = await params;
  if (hasTMDB() && remoteSlug(slug)) {
    const season = Number((await searchParams).season ?? 1);
    const data = await titleDetails(slug, season).catch(() => undefined);
    if (data === undefined) return <Unavailable/>;
    if (!data) notFound();
    const { item, seasons, selected, episodes, recommendations } = data;
    return <>
      <Feature detail={item}/>
      <Facts data={data}/>
      {!!seasons.length && <section id="episodes" className="panel">
        <h2>Episodes</h2>
        <nav aria-label="Seasons" className="actions">
          {seasons.map(s => <Link className="button" key={s.season_number} aria-current={selected === s.season_number ? "page" : undefined}
            href={"/title/" + slug + "?season=" + s.season_number + "#episodes"}>{s.name}</Link>)}
        </nav>
        {episodes.map(e => <details key={e.episode_number}>
          <summary>{e.episode_number}. {e.name}</summary>
          <p className="text-muted">{e.overview || "No synopsis available."}</p>
        </details>)}
        {!episodes.length && <p>Episode details are unavailable.</p>}
      </section>}
      <Recommendations item={item} items={recommendations}/>
    </>;
  }
  const item = catalog.find(slug);
  if (!item) notFound();
  return <>
    <Feature detail={item}/>
    {item.kind === "Series" && <Episodes slug={item.slug} seasons={item.seasons}/>}
    <Recommendations item={item}/>
  </>;
}
