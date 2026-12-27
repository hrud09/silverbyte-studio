export default function AssetDetailLoading() {
  return (
    <div style={{ maxWidth: 1180, margin: '0 auto', padding: '2rem 1.25rem 4rem' }}>
      <div
        className="sk-pulse"
        style={{
          width: 240,
          height: 18,
          borderRadius: 6,
          background: 'rgba(255, 246, 230, 0.1)',
          marginBottom: '1.25rem',
        }}
      />
      <div
        className="sk-pulse"
        style={{
          height: 280,
          borderRadius: 14,
          background: 'rgba(255, 246, 230, 0.08)',
          marginBottom: '1.5rem',
        }}
      />
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem' }}>
        <div
          className="sk-pulse"
          style={{
            height: 360,
            borderRadius: 14,
            background: 'rgba(255, 246, 230, 0.07)',
          }}
        />
        <div
          className="sk-pulse"
          style={{
            height: 280,
            borderRadius: 14,
            background: 'rgba(255, 246, 230, 0.07)',
          }}
        />
      </div>
    </div>
  );
}
