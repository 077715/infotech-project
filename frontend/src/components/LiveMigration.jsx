
import { useState } from 'react';

export default function LiveMigration() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function runMigration() {
    setLoading(true);
    setError('');
    setResult(null);

    try {
      const response = await fetch(
        'http://localhost:8080/api/demo/migrate',
        { method: 'POST' }
      );

      if (!response.ok) {
        throw new Error(
          'Migration failed: HTTP ' + response.status
        );
      }

      setResult(await response.json());

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section style={{
      marginTop: 20,
      padding: 20,
      background: '#ffffff',
      border: '1px solid #e2e8f0',
      borderRadius: 12,
      color: '#1e293b'
    }}>
      <h2 style={{ marginTop: 0, fontSize: 18 }}>
        Live PostgreSQL Migration Demo
      </h2>

      <p style={{ color: '#64748b' }}>
        Copy sample orders into an isolated shadow
        table and validate a currency-column migration.
        This runs a fixed demo, not the SQL editor text.
      </p>

      <button
        onClick={runMigration}
        disabled={loading}
        style={{
          padding: '12px 20px',
          background: '#2563eb',
          color: 'white',
          border: 0,
          borderRadius: 8,
          cursor: 'pointer',
          fontWeight: 600
        }}
      >
        {loading ? 'Running...' : 'Run Migration'}
      </button>

      {error && (
        <p style={{ color: '#dc2626' }}>
          {error}
        </p>
      )}

      {result && (
        <div style={{ marginTop: 20 }}>
          <h3 style={{ color: '#16a34a' }}>
            Migration {result.status}
          </h3>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 10
          }}>
            {[
              ['Source Rows', result.sourceRows],
              ['Shadow Rows', result.shadowRows],
              ['Mismatches', result.mismatches]
            ].map(([label, value]) => (
              <div key={label} style={{
                background: '#f1f5f9',
                padding: 12,
                borderRadius: 8
              }}>
                <small>{label}</small>
                <h2>{value}</h2>
              </div>
            ))}
          </div>

          <p>
            Source schema: {
              result.sourceUnchanged
                ? 'Unchanged'
                : 'Changed'
            }
          </p>

          <p>
            Shadow schema: {
              result.shadowUpdated
                ? 'Updated successfully'
                : 'Pending'
            }
          </p>

          <p>{result.message}</p>
        </div>
      )}
    </section>
  );
}
