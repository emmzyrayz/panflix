"use client";

import Link from "@/components/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { Bookmark, ChevronDown, Compass, Film, Ghost, Laugh, Moon, Orbit, Search, Settings, Sun, Swords, Theater, Tv, UserRound, X } from "lucide-react";
import { save, update, useGuest } from "@/lib/guest";

const desktop = [
  ["/", "Discover", Compass],
  ["/search?type=Movie", "Movies", Film],
  ["/search?type=Series", "Series", Tv],
  ["/saved", "Watchlist", Bookmark]
] as const;
const mobile = [
  desktop[0], ["/search", "Search", Search], desktop[3], ["/settings", "Profile", UserRound]
] as const;
const categories = [["Action", Swords], ["Comedy", Laugh], ["Drama", Theater], ["Sci-Fi", Orbit], ["Thriller", Ghost]] as const;

function Logo() {
  return <Link href="/" className="brand" aria-label="PanFlix home">
    <svg width="32" height="36" viewBox="0 0 40 44" fill="currentColor" aria-hidden="true">
      <path d="M3 6a5 5 0 0 1 7.5-4.3l26 15a5 5 0 0 1 0 8.6L18 36v-8l12-7-20-11.5V38l-7 4z"/>
      <path d="m13 15 10 6-10 6z"/>
    </svg>
    <span>Pan<span className="text-accent">Flix</span></span>
  </Link>;
}

function Navigation({ path, type, genre }: { path: string; type?: string; genre?: string }) {
  const { saved } = useGuest();
  return <>
    <aside className="sidebar">
      <Logo/>
      <nav aria-label="Main">
        <p className="label">Menu</p>
        {desktop.map(([url, label, Icon]) =>
          <Link key={url} href={url} aria-current={path === url || (path === "/search" && type && url.endsWith("=" + type)) ? "page" : undefined}>
            <Icon/>{label}{url === "/saved" && saved.length > 0 && <span className="ml-auto">{saved.length}</span>}
          </Link>)}
        <p className="label genres">Genres</p>
        {categories.map(([name, Icon]) =>
          <Link key={name} href={"/search?genre=" + name} aria-current={path === "/search" && genre === name ? "true" : undefined}>
            <Icon/>{name}
          </Link>)}
      </nav>
      <Link className="settings-link" href="/settings" aria-current={path === "/settings" ? "page" : undefined}><Settings/>Settings</Link>
    </aside>
    <nav aria-label="Quick access" className="compact">
      {mobile.map(([url, label, Icon]) => <Link key={url} href={url} aria-current={url === path ? "page" : undefined}><Icon/>{label}</Link>)}
    </nav>
  </>;
}

function ActiveNavigation({path}: {path: string}) {
  const params = useSearchParams();
  return <Navigation path={path} genre={params.get("genre") ?? ""} type={params.get("type") ?? ""}/>;
}

function Header() {
  const { theme } = useGuest();
  const router = useRouter();
  const shortcut = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "/" && !event.ctrlKey && !event.metaKey && !(event.target instanceof HTMLInputElement)) {
        event.preventDefault();
        shortcut.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return <header>
    <Logo/>
    <form className="quick-search" role="search" onSubmit={event => {
      event.preventDefault();
      router.push("/search?q=" + encodeURIComponent(shortcut.current?.value.trim() ?? ""));
    }}>
      <button aria-label="Submit search"><Search/></button>
      <input type="search" name="q" aria-label="Search catalog" ref={shortcut} placeholder="Search movies, series, genres..." maxLength={100}/>
      <kbd>/</kbd>
    </form>
    <div className="flex items-center ml-auto gap-2">
      <button className="square theme-switch" aria-label="Switch theme" title="Switch theme" onClick={() =>
        update({theme: theme === "light" || (theme === "system" && matchMedia("(prefers-color-scheme: light)").matches) ? "dark" : "light"})}>
        <Moon className="moon"/><Sun className="sun"/>
      </button>
      <Link className="guest" href="/settings" aria-label="Guest profile">
        <span className="avatar"><UserRound/></span><span>Guest</span><ChevronDown size={16}/>
      </Link>
    </div>
  </header>;
}

export function Shell({children}: {children: React.ReactNode}) {
  const path = usePathname();
  const { notice, undo, temporary, theme, reduced } = useGuest();
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => update({notice: "", undo: ""}), 6500);
    return () => clearTimeout(timer);
  }, [notice]);

  return <div className="app bg-canvas text-ink" data-theme={theme} data-reduced={reduced}>
    <a href="#content" className="skip">Skip to content</a>
    <Suspense fallback={<Navigation path={path}/>}><ActiveNavigation path={path}/></Suspense>
    <div className="workspace">
      <Header key={path}/>
      {temporary && <p role="status" className="warning">Storage unavailable. Changes last until you reload.</p>}
      <main id="content" tabIndex={-1}>{children}</main>
    </div>
    <div role="status" className="toast">{notice}
      {undo && <button className="text-accent" onClick={() => save(undo)}>Undo</button>}
      {notice && <button aria-label="Dismiss" className="square" onClick={() => update({notice:"",undo:""})}><X/></button>}
    </div>
  </div>;
}
