export function PageLoading() {
  return (
    <section className="ea-loading" role="status" aria-live="polite">
      <span className="ea-spinner" aria-hidden="true" />
      <div>
        <strong>正在加载管理页面</strong>
        <p>正在准备当前企业配置…</p>
      </div>
    </section>
  );
}
