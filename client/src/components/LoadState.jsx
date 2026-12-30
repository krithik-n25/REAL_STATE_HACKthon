// Spinner while loading, error + "Try again" when it failed. Shows nothing once there is data.
export default function LoadState({ data, error, retry, text = 'Loading…' }) {
  if (error) {
    return (
      <div className="error-box">
        <p>{error}</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={retry}>Try again</button>
      </div>
    );
  }
  if (data) return null;
  return <div className="center-state"><div className="spinner" /><p className="muted">{text}</p></div>;
}
