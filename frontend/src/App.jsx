import { useCallback, useEffect, useState } from 'react';
import { Layers, Terminal } from 'lucide-react';
import { fetchSystemHealth } from './api/systemApi';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import TelemetryPanel from './components/TelemetryPanel';
import SqlWorkbench, { SAMPLE_MIGRATION_SQL } from './components/SqlWorkbench';

export default function App() {
  const [activeView, setActiveView] = useState('overview');
  const [health, setHealth] = useState(null);
  const [apiError, setApiError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sql, setSql] = useState(SAMPLE_MIGRATION_SQL);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    const result = await fetchSystemHealth();
    if (result.ok) {
      setHealth(result.data);
      setApiError(null);
    } else {
      setApiError(result.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const modules = health?.modules ?? [];

  return (
    <div className="app-shell">
      <Sidebar activeView={activeView} onSelectView={setActiveView} />

      <div className="main-column">
        <TopBar health={health} apiError={apiError} loading={loading} onRefresh={loadHealth} />

        <main className="workspace-content">
          <section className="hero-banner">
            <div>
              <div className="hero-kicker">Phase 1 • Control Plane Foundation</div>
              <h2 className="hero-heading">Isolated PostgreSQL Schema Migration Testing</h2>
              <p className="hero-desc">
                ShadowBase provisions ephemeral Testcontainers databases, streams WAL changes via Debezium &amp; Apache
                Kafka, replays realistic SQL traffic, and evaluates lock and compatibility risks before production.
              </p>
            </div>
            <div className="status-badge">
              <Terminal size={14} color="#22d3ee" />
              <span>Active View: {activeView.toUpperCase()}</span>
            </div>
          </section>

          <TelemetryPanel health={health} apiError={apiError} />

          <div className="split-grid">
            <SqlWorkbench
              sql={sql}
              onChangeSql={setSql}
              onResetSql={() => setSql(SAMPLE_MIGRATION_SQL)}
            />

            <section className="card">
              <div className="panel-header">
                <h2 className="panel-title">
                  <Layers size={16} color="#818cf8" />
                  Incremental Implementation Roadmap
                </h2>
                <span className="phase-pill">Backend-Driven</span>
              </div>

              {modules.length === 0 ? (
                <div className="metric-sub">
                  Module registry loads dynamically from <code>GET /api/v1/system/health</code> once the Spring Boot
                  backend is running.
                </div>
              ) : (
                <div className="module-list">
                  {modules.map((mod) => (
                    <div key={mod.id} className="module-row">
                      <div>
                        <div className="module-name">
                          {mod.phase}: {mod.name}
                        </div>
                        <div className="module-desc">{mod.description}</div>
                      </div>
                      <span className={`phase-pill ${mod.status === 'ACTIVE' ? 'live' : ''}`}>
                        {mod.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
