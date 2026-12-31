"use client";

import { Play } from "lucide-react";
import Link from "./link";

// One short-lived navigation intent, only set by an explicit client click.
// A direct visit, reload or crawler gets a still and a play button.
let intent: {slug: string; expires: number} | undefined;

export function consumeTrailerClick(slug: string) {
  const current = intent;
  intent = undefined;
  return current?.slug === slug && current.expires > Date.now();
}

export function Trailer({slug}: {slug: string}) {
  return <Link className="button primary" href={"/watch/" + slug}
    onNavigate={() => { intent = {slug, expires: Date.now() + 30000}; }}>
    <Play size={18} fill="currentColor"/>Watch Trailer
  </Link>;
}
