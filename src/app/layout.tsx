import type { Metadata } from "next";
import { Shell } from "@/components/shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Discover | PanFlix", template: "%s | PanFlix" },
  description: "Discover movies and series, try a local preview and build your watchlist."
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><Shell>{children}</Shell></body></html>;
}
