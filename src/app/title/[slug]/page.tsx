import { notFound } from "next/navigation";
import { catalog } from "@/lib/data/provider";
import { Feature } from "@/components/catalog";
import { Episodes } from "./episodes";

export function generateStaticParams() {
  return catalog.list().map(({slug}) => ({slug}));
}

export default async function TitlePage({ params }: { params: Promise<{slug: string}> }) {
  const item = catalog.find((await params).slug);
  if (!item) notFound();
  return <>
    <Feature detail={item}/>
    {item.kind === "Series" && <Episodes slug={item.slug} seasons={item.seasons}/>}
  </>;
}
