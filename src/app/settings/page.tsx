"use client";

import { UserRound } from "lucide-react";
import { update, useGuest } from "@/lib/guest";

export default function SettingsPage() {
  const { theme, reduced, progress } = useGuest();
  return <>
    <h1>Profile & settings</h1>
    <section className="panel">
      <h2 className="flex items-center gap-3"><span className="avatar"><UserRound/></span>Guest</h2>
      <p className="text-muted">Your watchlist, preview history and preferences stay in this browser. Anyone using this profile can see them.</p>
      <fieldset><legend>Appearance</legend>
        <div className="actions mt-3">
          {(["dark", "light", "system"] as const).map(mode =>
            <button key={mode} className="button" aria-pressed={theme === mode} onClick={() => update({theme: mode})}>{mode.charAt(0).toUpperCase() + mode.slice(1)}</button>)}
        </div>
      </fieldset>
      <label className="flex items-center gap-3 cursor-pointer">
        <input type="checkbox" checked={reduced} onChange={e => update({ reduced: e.target.checked })}/>
        Reduce motion and transparency
      </label>
      <button className="button" disabled={!progress.length} onClick={() => update({progress: [], notice: "Preview history cleared", undo: ""})}>Clear preview history ({progress.length})</button>
    </section>
  </>;
}
