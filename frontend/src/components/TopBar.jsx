import { RefreshCw, Server } from 'lucide-react';

export default function TopBar({ health, apiError, loading, onRefresh }) {
  let dotClass = 'offline';
  let statusText = 'Backend Offline';

  if (loading && !health) {
    dotClass = 'degraded';
    statusText = 'Probing Control Plane...';
  } else if (health && !apiError) {
    dotClass = health.overallStatus === 'ONLINE' ? 'online' : 'degraded';
    statusText = `Control Plane: ${health.overallStatus}`;
  }

  return (
    <header className="topbar">
      <div className="topbar-title-group">
        <h1 className="topbar-title">Zero-Downtime Schema Migration Sandbox</h1>
      </div>

      <div className="topbar-meta">
        <div className="status-badge" title="Live Spring Boot REST API status">
          <span className={`status-dot ${dotClass}`} />
          <span>{statusText}</span>
        </div>

        <div className="status-badge">
          <Server size={13} color="#22d3ee" />
          <span>
            {health?.runtime?.javaVersion
              ? `Java ${health.runtime.javaVersion}`
              : 'Java 21 API'}
          </span>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCw size={13} className={loading ? 'spin' : ''} />
          <span>{loading ? 'Checking...' : 'Refresh Telemetry'}</span>
        </button>
      </div>
    </header>
  );
}
