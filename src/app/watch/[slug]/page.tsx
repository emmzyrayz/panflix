import { notFound } from "next/navigation";
import { catalog, episodeName, remoteSlug } from "@/lib/data/provider";
import { hasTMDB, titleDetails } from "@/lib/data/tmdb";
import { Facts, Recommendations } from "@/components/title-info";
import { Unavailable } from "@/components/unavailable";
import { TrailerPlayer } from "./trailer-player";
import { Player } from "./player";

export const metadata = { title: "Watch" };

type Props = {
  params: Promise<{slug: string}>;
  searchParams: Promise<{s?: string; e?: string}>;
};

export default async function Watch({params, searchParams}: Props) {
  const { slug } = await params;
  if (hasTMDB() && remoteSlug(slug)) {
    const data = await titleDetails(slug).catch(() => undefined);
    if (data === undefined) return <Unavailable/>;
    if (!data) notFound();
    return <>
      <TrailerPlayer key={slug} item={data.item}/>
      <Recommendations item={data.item} items={data.recommendations}/>
      <Facts data={data}/>
    </>;
  }
  const item = catalog.find(slug);
  if (!item) notFound();
  const {s, e} = await searchParams;
  const season = Number(s ?? 1);
  const episode = Number(e ?? 1);
  const valid = item.kind === "Movie" ? season === 1 && episode === 1 : episodeName(item, season, episode);
  if (!valid) notFound();
  return <>
    <Player key={[item.slug, season, episode].join("-")} item={item} season={season} episode={episode}/>
    <Recommendations item={item}/>
  </>;
}
