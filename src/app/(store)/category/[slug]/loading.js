export default function GridPageLoading() {
  return (
    <div style={{ maxWidth: 1180, margin: '0 auto', padding: '1.5rem 1.25rem 3rem' }}>
      <div
        className="sk-pulse"
        style={{
          width: 260,
          height: 32,
          borderRadius: 8,
          background: 'rgba(255, 246, 230, 0.1)',
          marginBottom: '1.25rem',
        }}
      />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          gap: '1rem',
        }}
      >
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div
            key={i}
            className="sk-pulse"
            style={{
              height: 220,
              borderRadius: 12,
              background: 'rgba(255, 246, 230, 0.07)',
              border: '2px solid rgba(255, 246, 230, 0.06)',
            }}
          />
        ))}
      </div>
    </div>
  );
}
