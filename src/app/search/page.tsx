import { Suspense } from "react";
import { Results } from "./results";

export const metadata = { title: "Search" };

export default function SearchPage() {
  return <Suspense fallback={<p>Loading catalog…</p>}><Results/></Suspense>;
}
