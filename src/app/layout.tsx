import type { Metadata } from "next";
import { Shell } from "@/components/shell";
import { connection } from "next/server";
import { hasTMDB } from "@/lib/data/tmdb";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Discover | PanFlix", template: "%s | PanFlix" },
  description: "Discover movies and series, explore trailers and build your watchlist."
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  await connection();
  return <html lang="en"><body><Shell>{children}
    {hasTMDB() && <footer className="credits">
      <h2>Credits</h2>
      <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/tmdb.svg" alt="TMDB" width="108" height="14"/>
      </a>
      <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
    </footer>}
  </Shell></body></html>;
}
