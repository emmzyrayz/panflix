"use client";

import { useState } from "react";
import Link from "@/components/link";
import { Play } from "lucide-react";

export function Episodes({ slug, seasons }: {slug: string; seasons: string[][]}) {
  const [season, setSeason] = useState(1);
  return <section id="episodes" className="panel">
    <div className="flex items-center justify-between flex-wrap gap-3">
      <h2>Episodes</h2>
      <select aria-label="Season" value={season} onChange={e => setSeason(Number(e.target.value))}>
        {seasons.map((_, i) => <option key={i} value={i+1}>Season {i+1}</option>)}
      </select>
    </div>
    {seasons[season-1]?.map((name, i) =>
      <Link key={name} className="episode" href={"/watch/" + slug + "?s=" + season + "&e=" + (i+1)}>
        <span>{i+1}. {name}</span><span className="flex items-center gap-2 text-accent"><Play size={18}/>Preview</span>
      </Link>)}
  </section>;
}
