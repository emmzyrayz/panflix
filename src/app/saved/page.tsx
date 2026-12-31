"use client";

import Link from "@/components/link";
import { Bookmark } from "lucide-react";
import { Cards } from "@/components/catalog";
import { catalog } from "@/lib/data/provider";
import { useGuest } from "@/lib/guest";

export default function Saved() {
  const { saved, cards } = useGuest();
  return <>
    <h1 className="mb-7">Watchlist</h1>
    {saved.length ? <div className="grid-cards"><Cards items={saved.flatMap(id => catalog.find(id) ?? cards[id] ?? [])}/></div> :
      <div className="empty"><Bookmark size={40} className="text-accent"/><h2>Your watchlist is empty</h2>
        <p>Use the bookmark on a movie or series to save it here.</p>
        <Link className="button primary" href="/">Discover titles</Link>
      </div>}
  </>;
}
