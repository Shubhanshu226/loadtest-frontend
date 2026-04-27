import React, { useMemo, useState } from 'react';

type TestStatus = 'created' | 'running' | 'completed' | 'failed';

type TestSummary = {
  id: string;
  status: TestStatus;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  vus: number;
  duration: string;
  collectionName?: string;
  error?: string;
  k6Summary?: any;
  perRequestTimings?: Record<
    string,
    { count?: number; avg?: number; p90?: number; p95?: number; max?: number; min?: number }
  >;
  perRequestReport?: Array<{
    api: string;
    count: number;
    errorCount: number;
    errorPct: number;
    avgMs?: number;
    minMs?: number;
    maxMs?: number;
    p50Ms?: number;
    p90Ms?: number;
    p95Ms?: number;
    p99Ms?: number;
    rps?: number;
    bytesReceivedPerSec?: number;
    bytesSentPerSec?: number;
  }>;
  config?: any;
};

export function App() {
  const [file, setFile] = useState<File | null>(null);
  const [vus, setVus] = useState(1000);
  const [duration, setDuration] = useState('30s');
  const [configJson, setConfigJson] = useState<string>(
    JSON.stringify(
      {
        extractions: [
          { match: '/Auth :: Login/i', jsonPath: '$.accessToken', var: 'accessToken' },
          { match: '/Tasks :: Create/i', jsonPath: '$._id', var: 'taskId' },
        ],
      },
      null,
      2,
    ),
  );
  const [testId, setTestId] = useState<string>('');
  const [test, setTest] = useState<TestSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>('');
  const [copyMsg, setCopyMsg] = useState<string>('');

  const canRun = useMemo(() => Boolean(file) && vus > 0 && duration.trim().length > 0, [file, vus, duration]);

  async function createTest() {
    if (!file) return;
    setBusy(true);
    setError('');
    setTest(null);
    setTestId('');
    try {
      const fd = new FormData();
      fd.append('collection', file);
      if (configJson.trim()) {
        // backend expects a form field called "config" containing JSON text
        fd.append('config', configJson);
      }

      const res = await fetch(`/api/tests?vus=${encodeURIComponent(String(vus))}&duration=${encodeURIComponent(duration)}`, {
        method: 'POST',
        body: fd,
      });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as { testId: string };
      setTestId(data.testId);
      await refresh(data.testId);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function runTest() {
    if (!testId) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/tests/${encodeURIComponent(testId)}/run`, { method: 'POST' });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as TestSummary;
      setTest(data);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function refresh(id = testId) {
    if (!id) return;
    const res = await fetch(`/api/tests/${encodeURIComponent(id)}`);
    if (!res.ok) return;
    const data = (await res.json()) as TestSummary;
    setTest(data);
  }

  async function copyResult() {
    if (!test) return;
    setCopyMsg('');
    const text = JSON.stringify(test, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setCopyMsg('Copied result to clipboard.');
      setTimeout(() => setCopyMsg(''), 2000);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (!ok) throw new Error('copy failed');
        setCopyMsg('Copied result to clipboard.');
        setTimeout(() => setCopyMsg(''), 2000);
      } catch (e: any) {
        setCopyMsg(`Copy failed: ${String(e?.message || e)}`);
        setTimeout(() => setCopyMsg(''), 3000);
      }
    }
  }

  return (
    <div className="page">
      <header className="header">
        <div>
          <div className="title">Simple Load Testing</div>
          <div className="subtitle">Upload a Postman collection → generate k6 → run → view summary</div>
        </div>
      </header>

      <section className="card">
        <div className="grid">
          <label className="field">
            <div className="label">Postman collection (JSON)</div>
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              disabled={busy}
            />
          </label>

          <label className="field">
            <div className="label">VUs</div>
            <input type="number" min={1} value={vus} onChange={(e) => setVus(Number(e.target.value))} disabled={busy} />
          </label>

          <label className="field">
            <div className="label">Duration</div>
            <input value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="30s" disabled={busy} />
          </label>
        </div>

        <label className="field" style={{ marginTop: 12 }}>
          <div className="label">Optional generator config (JSON)</div>
          <textarea
            value={configJson}
            onChange={(e) => setConfigJson(e.target.value)}
            disabled={busy}
            rows={6}
            style={{
              width: '100%',
              marginTop: 6,
              padding: 10,
              borderRadius: 12,
              background: 'rgba(0,0,0,0.25)',
              color: 'rgba(255,255,255,0.92)',
              border: '1px solid rgba(255,255,255,0.14)',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
            }}
          />
        </label>

        <div className="actions">
          <button onClick={createTest} disabled={!canRun || busy}>
            Create test
          </button>
          <button onClick={runTest} disabled={!testId || busy}>
            Run k6
          </button>
          <button onClick={() => refresh()} disabled={!testId || busy}>
            Refresh
          </button>
        </div>

        {error ? <pre className="error">{error}</pre> : null}

        <div className="meta">
          <div>
            <span className="pill">Test ID</span> <code>{testId || '-'}</code>
          </div>
          <div>
            <span className="pill">Backend</span> <code>/api</code> (proxied to <code>localhost:3001</code>)
          </div>
        </div>
      </section>

      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div className="sectionTitle" style={{ marginBottom: 0 }}>
            Result
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {copyMsg ? <div className="label">{copyMsg}</div> : null}
            <button onClick={copyResult} disabled={!test}>
              Copy result
            </button>
          </div>
        </div>
        {test ? (
          <div className="resultGrid">
            <div>
              <div className="label">Status</div>
              <div className={`status ${test.status}`}>{test.status}</div>
            </div>
            <div>
              <div className="label">Collection</div>
              <div>{test.collectionName ?? '-'}</div>
            </div>
            <div>
              <div className="label">VUs / Duration</div>
              <div>
                {test.vus} / {test.duration}
              </div>
            </div>
            <div>
              <div className="label">Created</div>
              <div>{test.createdAt}</div>
            </div>
            <div>
              <div className="label">Started</div>
              <div>{test.startedAt ?? '-'}</div>
            </div>
            <div>
              <div className="label">Finished</div>
              <div>{test.finishedAt ?? '-'}</div>
            </div>
            {test.error ? (
              <div className="fullRow">
                <div className="label">Error</div>
                <pre className="error">{test.error}</pre>
              </div>
            ) : null}
            <div className="fullRow">
              <div className="label">k6 summary.json</div>
              <pre className="code">{JSON.stringify(test.k6Summary ?? null, null, 2)}</pre>
            </div>
            <div className="fullRow">
              <div className="label">Per API timings (http_req_duration)</div>
              <pre className="code">{JSON.stringify(test.perRequestTimings ?? null, null, 2)}</pre>
            </div>
            <div className="fullRow">
              <div className="label">Aggregate report (per API)</div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr>
                      {[
                        'API',
                        '#',
                        'Err %',
                        'Avg (ms)',
                        'Min',
                        'Max',
                        'P50',
                        'P90',
                        'P95',
                        'P99',
                        'RPS',
                        'RX B/s',
                        'TX B/s',
                      ].map((h) => (
                        <th
                          key={h}
                          style={{
                            textAlign: 'left',
                            padding: '8px 8px',
                            borderBottom: '1px solid rgba(255,255,255,0.14)',
                            color: 'rgba(255,255,255,0.75)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(test.perRequestReport || []).map((r) => (
                      <tr key={r.api}>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)', whiteSpace: 'nowrap' }}>
                          <code>{r.api}</code>
                        </td>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>{r.count}</td>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                          {Number.isFinite(r.errorPct) ? r.errorPct.toFixed(2) : '-'}
                        </td>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                          {r.avgMs?.toFixed?.(2) ?? '-'}
                        </td>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                          {r.minMs?.toFixed?.(2) ?? '-'}
                        </td>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                          {r.maxMs?.toFixed?.(2) ?? '-'}
                        </td>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                          {r.p50Ms?.toFixed?.(2) ?? '-'}
                        </td>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                          {r.p90Ms?.toFixed?.(2) ?? '-'}
                        </td>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                          {r.p95Ms?.toFixed?.(2) ?? '-'}
                        </td>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                          {r.p99Ms?.toFixed?.(2) ?? '-'}
                        </td>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                          {r.rps?.toFixed?.(2) ?? '-'}
                        </td>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                          {r.bytesReceivedPerSec?.toFixed?.(2) ?? '-'}
                        </td>
                        <td style={{ padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                          {r.bytesSentPerSec?.toFixed?.(2) ?? '-'}
                        </td>
                      </tr>
                    ))}
                    {!test.perRequestReport?.length ? (
                      <tr>
                        <td colSpan={13} style={{ padding: 10, color: 'rgba(255,255,255,0.6)' }}>
                          No per-API rows yet (run a new test after regenerating the script).
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="fullRow">
              <div className="label">Generator config</div>
              <pre className="code">{JSON.stringify(test.config ?? null, null, 2)}</pre>
            </div>
          </div>
        ) : (
          <div className="empty">Create a test first, then run it to see results.</div>
        )}
      </section>
    </div>
  );
}

