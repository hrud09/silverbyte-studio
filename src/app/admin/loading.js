export default function AdminLoading() {
  const block = (h, w = '100%', r = 12) => ({
    height: h,
    width: w,
    borderRadius: r,
    border: '1px solid var(--color-border)',
  });
  return (
    <div aria-busy="true" aria-label="Loading" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div className="sk-pulse" style={block(28, 260, 8)} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="sk-pulse" style={block(120)} />
        ))}
      </div>
      <div className="sk-pulse" style={block(320)} />
    </div>
  );
}
