import { Discover } from "@/components/catalog";
import { connection } from "next/server";
import { hasTMDB, homeCatalog } from "@/lib/data/tmdb";
import { Unavailable } from "@/components/unavailable";

export default async function Home() {
  await connection();
  if (!hasTMDB()) return <Discover/>;
  const live = await homeCatalog().catch(() => null);
  return live ? <Discover live={live}/> : <Unavailable/>;
}
