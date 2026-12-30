import Link from "@/components/link";

export default function NotFound() {
  return <div className="empty"><h1>Title or page unavailable</h1>
    <Link href="/" className="button primary">Back to Discover</Link>
  </div>;
}
