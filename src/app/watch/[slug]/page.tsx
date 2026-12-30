import { notFound } from "next/navigation";
import { catalog, episodeName } from "@/lib/data/provider";
import { Player } from "./player";

export const metadata = { title: "Demo preview" };

type Props = {
  params: Promise<{slug: string}>;
  searchParams: Promise<{s?: string; e?: string}>;
};

export default async function Watch({params, searchParams}: Props) {
  const item = catalog.find((await params).slug);
  if (!item) notFound();
  const {s, e} = await searchParams;
  const season = Number(s ?? 1);
  const episode = Number(e ?? 1);
  const valid = item.kind === "Movie" ? season === 1 && episode === 1 : episodeName(item, season, episode);
  if (!valid) notFound();
  return <Player key={[item.slug, season, episode].join("-")} item={item} season={season} episode={episode}/>;
}
