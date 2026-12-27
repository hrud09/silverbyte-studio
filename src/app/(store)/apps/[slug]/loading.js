export default function AppDetailLoading() {
  return (
    <div style={{ maxWidth: 1040, margin: '0 auto', padding: '1.5rem 1.25rem 3rem' }}>
      <div
        className="sk-pulse"
        style={{
          width: 240,
          height: 18,
          borderRadius: 6,
          background: 'rgba(255, 246, 230, 0.1)',
          marginBottom: '1rem',
        }}
      />
      <div
        className="sk-pulse"
        style={{
          height: 380,
          borderRadius: 16,
          background: 'rgba(255, 246, 230, 0.08)',
          border: '2px solid rgba(255, 246, 230, 0.08)',
          marginBottom: '1.5rem',
        }}
      />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem', marginBottom: '1.5rem' }}>
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="sk-pulse"
            style={{
              height: 68,
              borderRadius: 10,
              background: 'rgba(255, 246, 230, 0.07)',
            }}
          />
        ))}
      </div>
      <div
        className="sk-pulse"
        style={{
          height: 220,
          borderRadius: 14,
          background: 'rgba(255, 246, 230, 0.06)',
        }}
      />
    </div>
  );
}
