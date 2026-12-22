import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowDownRight, ArrowRight, CheckCircle2, CircleAlert, Database, GitBranch, History, Layers, LayoutDashboard, Play, RefreshCw, RotateCcw, ShieldCheck, Table2, Terminal, Zap } from 'lucide-react';
import { fetchSystemHealth } from './api/systemApi';
import SqlWorkbench, { SAMPLE_MIGRATION_SQL } from './components/SqlWorkbench';
import TelemetryPanel from './components/TelemetryPanel';
import './styles/lab.css';

const sections = [
  ['overview', 'Overview', LayoutDashboard],
  ['migration', 'Migration lab', GitBranch],
  ['schema', 'Schema explorer', Table2],
  ['validation', 'Validation', ShieldCheck],
  ['history', 'Migration history', History],
  ['rollback', 'Rollback', RotateCcw],
  ['probe', 'Concurrent read test', Activity],
  ['editor', 'SQL workbench', Terminal],
  ['health', 'Backend health', Database],
];

const presets = [
  { column: 'settlement_currency', type: 'VARCHAR', backfill: 'USD', title: 'Add settlement currency', description: 'Expand the shadow schema and populate all copied orders with USD.' },
  { column: 'order_status', type: 'VARCHAR', backfill: 'PENDING', title: 'Add order status', description: 'Add a nullable order status and backfill existing sample records.' },
  { column: 'priority_level', type: 'INTEGER', backfill: '', title: 'Add priority level', description: 'Add an optional numeric column without populating existing values.' },
];

async function api(path, options = {}) {
  const response = await fetch('/api/lab' + path, {
    ...options, headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.message || 'Backend returned HTTP ' + response.status);
  return payload;
}
function Pill({ tone = 'neutral', children }) { return <span className={'sb-pill ' + tone}>{children}</span>; }
function Panel({ title, sub, action, children }) {
  return <section className="sb-panel"><div className="sb-panel-heading"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{action}</div>{children}</section>;
}
function Metric({ label, value, detail, icon: Icon, tone }) {
  return <div className="sb-metric"><div className="sb-metric-top"><span>{label}</span><span className={'sb-metric-icon ' + (tone || '')}><Icon size={18}/></span></div><strong>{value ?? '—'}</strong><small>{detail}</small></div>;
}
function Empty({ children }) { return <div className="sb-empty">{children}</div>; }
function DataTable({ columns, rows, empty = 'No records yet.' }) {
  if (!rows?.length) return <Empty>{empty}</Empty>;
  return <div className="sb-table-wrap"><table className="sb-table"><thead><tr>{columns.map(col => <th key={col.key}>{col.label}</th>)}</tr></thead><tbody>
    {rows.map((r,i) => <tr key={r.id ?? r.column_name ?? i}>{columns.map(col => <td key={col.key}>{col.render ? col.render(r) : r[col.key] ?? <span className="sb-muted">NULL</span>}</td>)}</tr>)}
  </tbody></table></div>;
}
function ValuesTable({ columns, rows }) {
  return <DataTable columns={columns.map(c => ({ key: c.column_name, label: c.column_name }))} rows={rows}/>;
}
function AuditTable({ rows, detail = true }) {
  return <DataTable rows={rows} empty="No operations recorded. Run your first migration." columns={[
    { key: 'id', label: 'ID', render: r => '#' + r.id },
    { key: 'operation', label: 'Operation', render: r => <div><strong>{r.operation.replaceAll('_',' ')}</strong><small className="sb-cell-note">{r.column_name}</small></div> },
    { key: 'phase', label: 'Phase' },
    { key: 'version', label: 'Version', render: r => 'V' + r.version_before + ' → V' + r.version_after },
    { key: 'status', label: 'Result', render: r => <Pill tone={r.status === 'FAILED' ? 'bad' : r.reversed ? 'neutral' : 'good'}>{r.reversed ? 'REVERSED' : r.status}</Pill> },
    { key: 'duration_ms', label: 'Time', render: r => r.duration_ms + ' ms' },
    ...(detail ? [
      { key: 'created_at', label: 'Recorded', render: r => new Date(r.created_at).toLocaleString() },
      { key: 'message', label: 'Details' },
    ] : [])
  ]}/>;
}
function Checks({ result }) {
  if (!result) return <Empty>Run validation to inspect the two tables.</Empty>;
  const checks = [
    ['Source schema has expected baseline columns and types', result.sourceSchemaUnchanged],
    ['Shared column definitions match', result.commonSchemaMatches],
    ['Shadow columns match the migration history', result.trackedColumnsMatch],
    ['Row counts match', result.sourceRows === result.shadowRows],
    ['All baseline row values match', result.mismatches === 0],
  ];
  return <div className="sb-checks">{checks.map(([label, ok]) => <div className="sb-check" key={label}><span>{ok ? <CheckCircle2 className="sb-green" size={18}/> : <CircleAlert className="sb-red" size={18}/>} {label}</span><Pill tone={ok ? 'good' : 'bad'}>{ok ? 'PASS' : 'FAIL'}</Pill></div>)}</div>;
}

export default function App() {
  const [view, setView] = useState('overview');
  const [state, setState] = useState(null);
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [form, setForm] = useState({ column: '', type: 'VARCHAR', backfill: '' });
  const [validation, setValidation] = useState(null);
  const [probe, setProbe] = useState(null);
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [sql, setSql] = useState(SAMPLE_MIGRATION_SQL);
  const [schemaTable, setSchemaTable] = useState('shadow');
  const title = sections.find(s => s[0] === view)?.[1];

  const refresh = useCallback(async () => {
    setChecking(true);
    setError('');
    const [lab, sys] = await Promise.allSettled([api('/state'), fetchSystemHealth()]);
    if (lab.status === 'fulfilled') { setState(lab.value); setValidation(lab.value.validation); }
    else { setState(null); setError(lab.reason?.message || 'Unable to reach PostgreSQL lab.'); }
    if (sys.status === 'fulfilled' && sys.value.ok) { setHealth(sys.value.data); setHealthError(null); }
    else { setHealth(null); setHealthError(sys.value?.error || 'Backend unreachable'); }
    setChecking(false);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  async function run(path, body) {
    setBusy(true); setMessage(null);
    try {
      const result = await api(path,{ method: 'POST', ...(body ? { body: JSON.stringify(body) } : {}) });
      setMessage(result);
      if (path === '/read-test') setProbe(result);
      await refresh();
    } catch (err) { setMessage({ status: 'FAILED', message: err.message }); }
    finally { setBusy(false); }
  }
  async function checkValidation() {
    setBusy(true); setMessage(null);
    try { setValidation(await api('/validate')); }
    catch (err) { setMessage({ status: 'FAILED', message: err.message }); }
    finally { setBusy(false); }
  }
  const go = page => { setView(page); setMessage(null); };
  const history = state?.history || [];
  const stats = state?.stats || {};
  const v = state?.validation;
  const lock = busy || checking || !state;
  const eligible = state?.rollbackEligible;
  const actualColumns = schemaTable === 'shadow' ? state?.shadowColumns || [] : state?.sourceColumns || [];
  const actualRows = schemaTable === 'shadow' ? state?.shadowRows || [] : state?.sourceRows || [];
  const filtered = history.filter(r => {
    const status = r.reversed ? 'REVERSED' : r.status;
    return (filter === 'ALL' || status === filter) && Object.values(r).join(' ').toLowerCase().includes(search.toLowerCase());
  });

  return <div className="sb-app">
    <aside className="sb-sidebar">
      <div className="sb-brand"><span><Layers size={24}/></span><div><strong>ShadowBase</strong><small>PostgreSQL lab</small></div></div>
      <div className="sb-nav-group"><span className="sb-nav-label">Workspace</span>
        {sections.slice(0,2).map(([id,label,Icon]) => <button key={id} className={view===id?'selected':''} onClick={()=>go(id)}><Icon size={18}/>{label}</button>)}
        <span className="sb-nav-label">Database controls</span>
        {sections.slice(2,7).map(([id,label,Icon]) => <button key={id} className={view===id?'selected':''} onClick={()=>go(id)}><Icon size={18}/>{label}</button>)}
        <span className="sb-nav-label">Developer tools</span>
        {sections.slice(7).map(([id,label,Icon]) => <button key={id} className={view===id?'selected':''} onClick={()=>go(id)}><Icon size={18}/>{label}</button>)}
      </div>
      <div className="sb-sidebar-footer"><ShieldCheck size={19}/><div><strong>Local sandbox</strong><small>Dedicated sample tables only</small></div></div>
    </aside>
    <div className="sb-main">
      <header className="sb-header"><div><small>Workspace / PostgreSQL sandbox</small><h1>{title}</h1></div><div className="sb-header-actions"><Pill tone={state?'good':'bad'}><span className="sb-dot"/>{checking?'Checking':state?'PostgreSQL connected':'Disconnected'}</Pill><button className="sb-button" disabled={checking || busy} onClick={refresh}><RefreshCw size={16}/><span>Refresh</span></button></div></header>
      <main className="sb-content">
        {error && <div className="sb-notice bad" role="alert">Lab connection unavailable: {error}. Make sure the local Spring Boot server and PostgreSQL are running.</div>}
        {message && <div className={'sb-notice '+(message.status==='FAILED'?'bad':'good')} role="status">{message.status}: {message.message}{message.logged===false?' (Failure could not be saved to history.)':''}</div>}
        {view === 'overview' && <>
          <div className="sb-hero"><div><Pill tone="good"><ShieldCheck size={14}/> Isolated sample data</Pill><h2>Change the copy.<br/>Protect the original.</h2><p>Test additive schema changes against a dedicated PostgreSQL shadow table, compare preserved records and keep an audit trail.</p><button className="sb-button primary" onClick={()=>go('migration')}>Open migration lab <ArrowRight size={17}/></button></div><div className="sb-hero-visual"><div><Database size={23}/><strong>Source</strong><small>{v?.sourceRows ?? '—'} rows · read baseline</small></div><ArrowDownRight size={28}/><div><Layers size={23}/><strong>Shadow</strong><small>{v?.shadowRows ?? '—'} rows · editable copy</small></div></div></div>
          <div className="sb-metrics">
            <Metric label="Schema version" value={state?'V'+state.version:null} detail="Monotonic change revision" icon={GitBranch}/>
            <Metric label="Applied migrations" value={stats.applied} detail="Successful column additions" icon={CheckCircle2} tone="good"/>
            <Metric label="Failed operations" value={stats.failed} detail="Logged aborted attempts" icon={CircleAlert} tone="bad"/>
            <Metric label="Rollbacks" value={stats.rollbacks} detail="Successful reversals" icon={RotateCcw}/>
          </div>
          <div className="sb-two">
            <Panel title="Data integrity" sub="Live comparison of the source and shadow tables" action={<Pill tone={v?.valid?'good':'neutral'}>{v?.valid?'VALID':state?'CHECK REQUIRED':'NOT CHECKED'}</Pill>}>
              <div className="sb-counts"><div><small>Source rows</small><strong>{v?.sourceRows ?? '—'}</strong></div><div><small>Shadow rows</small><strong>{v?.shadowRows ?? '—'}</strong></div><div><small>Mismatches</small><strong>{v && v.mismatches >=0?v.mismatches:'—'}</strong></div></div>
              <button className="sb-button" onClick={()=>go('validation')}>View validation <ArrowRight size={15}/></button>
            </Panel>
            <Panel title="Database connection" sub="Current lab environment"><dl className="sb-facts"><dt>Database engine</dt><dd>PostgreSQL {state?.database || '—'}</dd><dt>Java runtime</dt><dd>{health?.runtime?.javaVersion ?? '—'}</dd><dt>Lab schema</dt><dd>shadowbase_lab</dd><dt>Read probes passed</dt><dd>{stats.read_tests ?? '—'}</dd></dl></Panel>
          </div>
          <Panel title="Recent operations" action={<button className="sb-button text" onClick={()=>go('history')}>View all <ArrowRight size={15}/></button>}><AuditTable rows={history.slice(0,5)} detail={false}/></Panel>
        </>}
        {view === 'migration' && <>
          <div className="sb-notice">Expand and optionally backfill the copied orders table. Every change is validated in a transaction; the original table is not changed by these migrations. No arbitrary SQL or production cutover.</div>
          <div className="sb-presets">{presets.map(p => {
            const applied = !!state?.shadowColumns.some(c=>c.column_name===p.column);
            return <Panel title={p.title} sub={p.description} key={p.column}><div className="sb-code">{p.column} · {p.type}</div><button className="sb-button primary" disabled={lock || applied} onClick={()=>run('/migrate',{column:p.column,type:p.type,backfill:p.backfill})}>{applied?'Already applied':busy?'Working…':'Apply migration'} <Play size={14}/></button></Panel>;
          })}</div>
          <Panel title="Custom additive migration" sub="Use a new nullable column and an optional backfill. Only allowlisted types are accepted.">
            <form className="sb-form" onSubmit={e=>{e.preventDefault();run('/migrate',form);}}>
              <label>Target table<input value="shadowbase_lab.shadow_orders" readOnly/></label>
              <label>Column name<input required pattern="[a-z][a-z0-9_]{0,39}" maxLength={40} placeholder="e.g. delivery_note" value={form.column} onChange={e=>setForm({...form,column:e.target.value})}/></label>
              <label>Data type<select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>{['VARCHAR','TEXT','INTEGER','DECIMAL','BOOLEAN'].map(t=><option key={t}>{t}</option>)}</select></label>
              <label>Backfill value (optional)<input maxLength={500} placeholder="Leave blank for NULL" value={form.backfill} onChange={e=>setForm({...form,backfill:e.target.value})}/></label>
              <div className="sb-form-footer"><button className="sb-button primary" type="submit" disabled={lock}>Validate & apply</button><button className="sb-button" type="button" onClick={()=>setForm({column:'',type:'VARCHAR',backfill:''})}>Clear</button></div>
            </form>
          </Panel>
          <Panel title="Source data" sub="The original sample orders"><ValuesTable columns={state?.sourceColumns || []} rows={state?.sourceRows}/></Panel>
          <Panel title="Shadow data" sub="The copy, including all added columns"><ValuesTable columns={state?.shadowColumns || []} rows={state?.shadowRows}/></Panel>
        </>}
        {view === 'schema' && <>
          <Panel title="Inspect table definitions" sub="PostgreSQL information_schema metadata" action={<div className="sb-segments">{['source','shadow'].map(t=><button key={t} className={schemaTable===t?'selected':''} onClick={()=>setSchemaTable(t)}>{t==='source'?'Source':'Shadow'}</button>)}</div>}>
            <DataTable rows={actualColumns} columns={[{key:'column_name',label:'Column',render:r=><strong>{r.column_name}</strong>},{key:'data_type',label:'Data type'},{key:'character_maximum_length',label:'Length'},{key:'numeric_precision',label:'Precision'},{key:'numeric_scale',label:'Scale'},{key:'is_nullable',label:'Nullable'},{key:'column_default',label:'Default'}]}/>
          </Panel>
          <Panel title={schemaTable==='shadow'?'Shadow table records':'Source table records'} sub="Up to 100 rows returned directly from PostgreSQL"><ValuesTable columns={actualColumns} rows={actualRows}/></Panel>
          <button className="sb-button primary" onClick={()=>go('migration')}>Add a column to the shadow table <ArrowRight size={16}/></button>
        </>}
        {view === 'validation' && <>
          <Panel title="Consistency checks" sub="Compare baseline column definitions, row counts, values and tracked column names" action={<button className="sb-button primary" disabled={lock} onClick={checkValidation}><ShieldCheck size={16}/>Run validation</button>}><Checks result={validation}/></Panel>
          <div className="sb-two"><Panel title="Source records"><ValuesTable columns={state?.sourceColumns || []} rows={state?.sourceRows}/></Panel><Panel title="Shadow records"><ValuesTable columns={state?.shadowColumns || []} rows={state?.shadowRows}/></Panel></div>
          <div className="sb-notice">The checks cover this controlled dataset. They do not verify all database constraints, dependent applications or production availability.</div>
        </>}
        {view === 'history' && <Panel title="Persistent migration log" sub="Latest 100 events, including aborted operations and read tests">
          <div className="sb-filters"><input placeholder="Search history" aria-label="Search history" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filter result" value={filter} onChange={e=>setFilter(e.target.value)}>{['ALL','SUCCESS','FAILED','REVERSED'].map(s=><option key={s}>{s}</option>)}</select></div><AuditTable rows={filtered}/>
        </Panel>}
        {view === 'rollback' && <>
          <div className="sb-notice warning">Rollback is restricted to the latest active additive migration. It removes its shadow column and all values in it. PostgreSQL can reject the operation if other objects depend on the column. The source table is not modified.</div>
          <Panel title="Eligible migration" sub="Last-in, first-out reversal; schema revisions always increase">
            {eligible ? <div className="sb-rollback"><div><strong>{eligible.column_name}</strong><small>{eligible.data_type} · Migration #{eligible.id}</small></div><button className="sb-button danger" disabled={lock} onClick={()=>{if(window.confirm('Remove shadow column '+eligible.column_name+' and its values?'))run('/rollback/'+eligible.id);}}><RotateCcw size={16}/> Roll back</button></div>:<Empty>No active column addition to reverse.</Empty>}
          </Panel><Panel title="Rollback events"><AuditTable rows={history.filter(r=>r.operation==='ROLLBACK')}/></Panel>
        </>}
        {view === 'probe' && <>
          <Panel title="Concurrent source-read probe" sub="Real read queries on a separate connection while a temporary shadow DDL change is held open." action={<button className="sb-button primary" disabled={lock} onClick={()=>run('/read-test')}><Zap size={16}/>Run read test</button>}>
            <div className="sb-probe-flow"><div><Database size={22}/><strong>Read source</strong><small>8 row-count queries</small></div><div><Activity size={24}/><strong>Parallel connection</strong><small>Measured responses</small></div><div><GitBranch size={22}/><strong>Shadow DDL</strong><small>Temporary column, then removed</small></div></div>
            {probe?.reads ? <><div className="sb-counts"><div><small>Passed</small><strong>{probe.passed}</strong></div><div><small>Attempts</small><strong>{probe.attempts}</strong></div><div><small>Status</small><strong>{probe.status}</strong></div></div><DataTable rows={probe.reads} columns={[{key:'attempt',label:'Read'},{key:'rows',label:'Rows'},{key:'durationMs',label:'Latency',render:r=>r.durationMs+' ms'},{key:'ok',label:'Result',render:r=><Pill tone={r.ok?'good':'bad'}>{r.ok?'PASS':'FAIL'}</Pill>}]}/></>:<Empty>Start the probe to measure concurrent source reads.</Empty>}
          </Panel><div className="sb-notice">This is an isolated read-availability test, not a production zero-downtime guarantee, a workload replay, or a live cutover.</div>
        </>}
        {view === 'editor' && <><div className="sb-notice">The SQL editor is a preview. It does not execute editor text. The original fixed demo below uses the separate shadowbase_demo schema.</div><SqlWorkbench sql={sql} onChangeSql={setSql} onResetSql={()=>setSql(SAMPLE_MIGRATION_SQL)}/></>}
        {view === 'health' && <><TelemetryPanel health={health} apiError={healthError}/><Panel title="Original architecture roadmap" sub="Testcontainers, CDC and traffic replay remain future work."><div className="sb-checks">{(health?.modules || []).map(m=><div className="sb-check" key={m.id}><div><strong>{m.name}</strong><small className="sb-cell-note">{m.description}</small></div><Pill tone={m.status==='ACTIVE'?'good':'neutral'}>{m.status}</Pill></div>)}</div></Panel></>}
      </main>
    </div>
  </div>;
}
