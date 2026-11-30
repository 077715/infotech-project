import {
  Activity,
  Box,
  Database,
  FileCheck2,
  GitBranch,
  Play,
  ShieldCheck,
  TerminalSquare,
  AlertTriangle,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'overview', label: 'Command Center', icon: Activity, phase: 'LIVE', live: true },
  { id: 'connections', label: 'Connections', icon: Database, phase: 'P2', live: false },
  { id: 'sandbox', label: 'Sandbox Containers', icon: Box, phase: 'P3', live: false },
  { id: 'editor', label: 'SQL Migration Studio', icon: TerminalSquare, phase: 'P4', live: true },
  { id: 'cdc', label: 'Debezium & Kafka CDC', icon: GitBranch, phase: 'P5', live: false },
  { id: 'replay', label: 'SQL Traffic Replay', icon: Play, phase: 'P6', live: false },
  { id: 'errors', label: 'SQL Error Telemetry', icon: AlertTriangle, phase: 'P6', live: false },
  { id: 'reports', label: 'Evaluation & Reports', icon: FileCheck2, phase: 'P7', live: false },
];

export default function Sidebar({ activeView, onSelectView }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <ShieldCheck size={20} />
        </div>
        <div>
          <div className="brand-title">SHADOWBASE</div>
          <div className="brand-subtitle">Migration Sandbox</div>
        </div>
      </div>

      <div>
        <div className="nav-section-label">Control Plane</div>
        <nav className="nav-list" aria-label="ShadowBase modules">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${isActive ? 'active' : ''}`}
                onClick={() => onSelectView(item.id)}
              >
                <span className="nav-item-left">
                  <Icon size={16} />
                  <span className="nav-item-label">{item.label}</span>
                </span>
                <span className={`phase-pill ${item.live ? 'live' : ''}`}>{item.phase}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="isolation-card">
        <div className="isolation-card-title">
          <ShieldCheck size={15} />
          Production Guard Active
        </div>
        All DDL tests and SQL replay runs execute inside ephemeral Testcontainers sandboxes—never against production targets.
      </div>
    </aside>
  );
}
