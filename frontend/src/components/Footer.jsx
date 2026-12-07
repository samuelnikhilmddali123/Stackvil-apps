export function Footer() {
  return (
    <footer className="site-footer">
      <div
        className="container"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <span>Software Hub — Universal Download Center</span>
        <span>Direct public installer downloads with complete version history.</span>
      </div>
    </footer>
  );
}
