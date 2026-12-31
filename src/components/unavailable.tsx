export function Unavailable() {
  return <section className="empty" role="status">
    <h1>Catalog temporarily unavailable</h1>
    <p>We couldn’t load TMDB data. Please try again in a few minutes.</p>
  </section>;
}
