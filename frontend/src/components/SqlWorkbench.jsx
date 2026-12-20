import LiveMigration from './LiveMigration';
import Editor from '@monaco-editor/react';
import { Code2, RotateCcw, ShieldCheck } from 'lucide-react';

export const SAMPLE_MIGRATION_SQL = `-- ShadowBase Phase 1 Workbench Preview
-- Example: Zero-downtime expand-and-contract column migration (PostgreSQL)

BEGIN;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS settlement_currency VARCHAR(3) DEFAULT 'USD';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_settlement_currency
    ON orders (settlement_currency);

COMMIT;
`;

export default function SqlWorkbench({ sql, onChangeSql, onResetSql }) {
  const lineCount = sql.split('\n').length;
  const statementCount = sql
    .split(';')
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0 && !chunk.startsWith('--')).length;

  function handleBeforeMount(monaco) {
    monaco.editor.defineTheme('shadowbase-light', {
      base: 'vs',
      inherit: true,
      rules: [
        { token: 'keyword', foreground: '1d4ed8', fontStyle: 'bold' },
        { token: 'comment', foreground: '64748b', fontStyle: 'italic' },
        { token: 'string', foreground: '15803d' },
        { token: 'number', foreground: 'b45309' },
      ],
      colors: {
        'editor.background': '#ffffff',
        'editor.foreground': '#1e293b',
        'editor.lineHighlightBackground': '#f1f5f9',
        'editorLineNumber.foreground': '#94a3b8',
        'editorLineNumber.activeForeground': '#2563eb',
        'editorCursor.foreground': '#2563eb',
        'editor.selectionBackground': '#dbeafe',
        'editorIndentGuide.background1': '#e2e8f0',
      },
    });
  }

  return (
    <section className="card">
      <div className="panel-header">
        <h2 className="panel-title">
          <Code2 size={18} color="#2563eb" />
          SQL Migration Editor
        </h2>

        <div style={{
          display: 'flex',
          gap: '8px',
          alignItems: 'center',
          flexWrap: 'wrap'
        }}>
          <span className="phase-pill">PostgreSQL</span>

          <button
            type="button"
            className="btn"
            onClick={onResetSql}
          >
            <RotateCcw size={14} />
            Reset SQL
          </button>
        </div>
      </div>

      <div className="editor-shell">
        <Editor
          height="320px"
          defaultLanguage="sql"
          theme="shadowbase-light"
          value={sql}
          beforeMount={handleBeforeMount}
          onChange={(val) => onChangeSql(val ?? '')}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            fontFamily: "'Consolas', monospace",
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            wordWrap: 'on',
            smoothScrolling: false,
            padding: { top: 14, bottom: 14 },
          }}
        />

        <div className="editor-statusbar">
          <span>
            Lines: {lineCount} | Statements: {statementCount} | Characters: {sql.length}
          </span>

          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            color: '#64748b'
          }}>
            <ShieldCheck size={14} color="#2563eb" />
            Sandbox execution planned for Phase 4
          </span>
        </div>
      </div>
      <LiveMigration />
    </section>
  );
}
