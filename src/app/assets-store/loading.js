export default function AssetsStoreLoading() {
  return (
    <div style={{ maxWidth: 1180, margin: '0 auto', padding: '1.5rem 1.25rem 4rem' }}>
      <div
        className="sk-pulse"
        style={{
          width: 210,
          height: 36,
          borderRadius: 10,
          background: 'rgba(255, 246, 230, 0.08)',
          marginBottom: '0.9rem',
        }}
      />
      <div
        className="sk-pulse"
        style={{
          maxWidth: 460,
          height: 42,
          borderRadius: 999,
          background: 'rgba(255, 246, 230, 0.08)',
          marginBottom: '0.65rem',
        }}
      />
      <div
        className="sk-pulse"
        style={{
          height: 38,
          borderRadius: 999,
          background: 'rgba(255, 246, 230, 0.06)',
          marginBottom: '1.35rem',
        }}
      />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: '1.25rem',
        }}
      >
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="sk-pulse"
            style={{
              height: 310,
              borderRadius: 12,
              background: 'rgba(255, 246, 230, 0.08)',
              border: '2px solid rgba(255, 246, 230, 0.07)',
            }}
          />
        ))}
      </div>
    </div>
  );
}
