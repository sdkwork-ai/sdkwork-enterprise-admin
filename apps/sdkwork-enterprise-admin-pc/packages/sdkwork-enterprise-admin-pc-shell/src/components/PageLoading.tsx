export function PageLoading() {
  return (
    <section className="ea-loading" role="status" aria-live="polite">
      <span className="ea-spinner" aria-hidden="true" />
      <div>
        <strong>Loading workspace</strong>
        <p>Preparing the selected administration surface.</p>
      </div>
    </section>
  );
}
