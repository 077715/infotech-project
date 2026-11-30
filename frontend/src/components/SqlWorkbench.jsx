import Editor from '@monaco-editor/react';
import { Code2, RotateCcw, Sparkles } from 'lucide-react';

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
    monaco.editor.defineTheme('shadowbase-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'keyword', foreground: '22d3ee', fontStyle: 'bold' },
        { token: 'comment', foreground: '64748b', fontStyle: 'italic' },
        { token: 'string', foreground: '34d399' },
        { token: 'number', foreground: 'f59e0b' },
      ],
      colors: {
        'editor.background': '#080d16',
        'editor.lineHighlightBackground': '#11192a',
        'editorLineNumber.foreground': '#475569',
        'editorLineNumber.activeForeground': '#22d3ee',
        'editorCursor.foreground': '#22d3ee',
      },
    });
  }

  return (
    <section className="card">
      <div className="panel-header">
        <h2 className="panel-title">
          <Code2 size={16} color="#22d3ee" />
          SQL Migration Studio (Monaco Editor)
        </h2>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span className="phase-pill">PostgreSQL Dialect</span>
          <button type="button" className="btn" onClick={onResetSql}>
            <RotateCcw size={13} />
            Reset Sample
          </button>
        </div>
      </div>

      <div className="editor-shell">
        <Editor
          height="320px"
          defaultLanguage="sql"
          theme="shadowbase-dark"
          value={sql}
          beforeMount={handleBeforeMount}
          onChange={(val) => onChangeSql(val ?? '')}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            fontFamily: "'JetBrains Mono', monospace",
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 14, bottom: 14 },
          }}
        />
        <div className="editor-statusbar">
          <span>
            Lines: {lineCount} | Statements detected: {statementCount} | Characters: {sql.length}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#94a3b8' }}>
            <Sparkles size={12} color="#818cf8" />
            Sandbox execution endpoint wires in Phase 4
          </span>
        </div>
      </div>
    </section>
  );
}
