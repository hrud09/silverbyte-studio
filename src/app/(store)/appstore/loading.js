export default function StoreHomeLoading() {
  return (
    <div style={{ maxWidth: 1180, margin: '0 auto', padding: '1.5rem 1.25rem 3rem' }}>
      {/* Hero Skeleton */}
      <div
        className="sk-pulse"
        style={{
          height: 320,
          borderRadius: 16,
          background: 'rgba(255, 246, 230, 0.08)',
          border: '2px solid rgba(255, 246, 230, 0.08)',
          marginBottom: '2rem',
        }}
      />
      {/* Shelf Skeletons */}
      {[0, 1].map((row) => (
        <div key={row} style={{ marginBottom: '2rem' }}>
          <div
            className="sk-pulse"
            style={{
              width: 220,
              height: 26,
              borderRadius: 8,
              background: 'rgba(255, 246, 230, 0.1)',
              marginBottom: '1rem',
            }}
          />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: '1rem',
            }}
          >
            {[0, 1, 2, 3].map((card) => (
              <div
                key={card}
                className="sk-pulse"
                style={{
                  height: 210,
                  borderRadius: 12,
                  background: 'rgba(255, 246, 230, 0.07)',
                  border: '2px solid rgba(255, 246, 230, 0.06)',
                }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
