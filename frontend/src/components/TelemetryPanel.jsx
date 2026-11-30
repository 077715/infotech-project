import { AlertCircle, Cpu, Database, HardDrive, Layers } from 'lucide-react';

export default function TelemetryPanel({ health, apiError }) {
  const dbStatus = health?.metadataDatabase?.status ?? 'UNKNOWN';
  const dbUp = dbStatus === 'UP';
  const modules = health?.modules ?? [];

  return (
    <>
      {apiError && (
        <div className="alert-banner error" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
          <div>
            <strong>Spring Boot backend unreachable:</strong> {apiError}. Start the backend with{' '}
            <code>mvn spring-boot:run</code> on port <code>8080</code>.
          </div>
        </div>
      )}

      {!apiError && health && !dbUp && (
        <div className="alert-banner" role="status">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
          <div>
            <strong>Metadata PostgreSQL is {dbStatus}:</strong> {health.metadataDatabase?.detail}. Start local
            infrastructure via <code>docker compose up -d</code> to enable persistent PostgreSQL storage.
          </div>
        </div>
      )}

      <section className="metrics-grid" aria-label="Live control plane telemetry">
        <article className="card">
          <div className="metric-label">
            <span>Control Plane API</span>
            <Layers size={15} color="#22d3ee" />
          </div>
          <div className="metric-value" style={{ color: apiError ? '#f43f5e' : '#10b981' }}>
            {apiError ? 'OFFLINE' : health?.overallStatus ?? 'LOADING'}
          </div>
          <div className="metric-sub">
            {health ? `${health.application} v${health.version}` : 'Waiting for /api/v1/system/health'}
          </div>
        </article>

        <article className="card">
          <div className="metric-label">
            <span>Metadata PostgreSQL</span>
            <Database size={15} color={dbUp ? '#10b981' : '#f59e0b'} />
          </div>
          <div className="metric-value" style={{ color: dbUp ? '#10b981' : '#f59e0b' }}>
            {dbStatus}
          </div>
          <div className="metric-sub">
            {health?.metadataDatabase?.engine || 'PostgreSQL'} — {health?.metadataDatabase?.detail || 'Not checked'}
          </div>
        </article>

        <article className="card">
          <div className="metric-label">
            <span>JVM Heap Memory</span>
            <HardDrive size={15} color="#818cf8" />
          </div>
          <div className="metric-value">
            {health?.runtime ? `${health.runtime.usedMemoryMb} MB` : '—'}
          </div>
          <div className="metric-sub">
            {health?.runtime
              ? `Max heap ${health.runtime.maxMemoryMb} MB • ${health.runtime.osName}`
              : 'Live JVM telemetry'}
          </div>
        </article>

        <article className="card">
          <div className="metric-label">
            <span>Architecture Phases</span>
            <Cpu size={15} color="#22d3ee" />
          </div>
          <div className="metric-value">
            {modules.filter((m) => m.status === 'ACTIVE').length}/{modules.length || 7}
          </div>
          <div className="metric-sub">
            {health?.runtime ? `${health.runtime.availableProcessors} vCPUs available` : 'Incremental delivery'}
          </div>
        </article>
      </section>
    </>
  );
}
