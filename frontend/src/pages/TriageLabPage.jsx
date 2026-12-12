import React, { useEffect, useState } from 'react';
import { CheckCircle2, Play, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function TriageLabPage() {
  const { showToast } = useAuth();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadResults = async () => {
    setLoading(true);
    try {
      const data = await api.getTriageLabResults();
      setReport(data);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const runSuite = async () => {
    setLoading(true);
    try {
      const data = await api.runTriageLab();
      setReport(data);
      showToast(`Executed ${data.total} live checks (${data.passed_count} passed).`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResults();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">
            Triage &amp; Safety Test Bench
          </h1>
          <p className="text-sm text-slate-700">
            Deterministic safety, word-boundary, multilingual, emergency, and dual-route checks verified against backend API.
          </p>
        </div>
        {report?.can_run ? (
          <button
            type="button"
            onClick={runSuite}
            disabled={loading}
            className="btn-primary text-xs shrink-0"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {loading ? 'Running...' : 'Re-run All Checks'}
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 shrink-0">
            Read-Only View (Lead Counsellor)
          </span>
        )}
      </div>

      {report && (
        <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-4 border-emerald-200 bg-emerald-50/50">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-6 w-6 text-emerald-700" aria-hidden="true" />
            <div>
              <div className="text-base font-extrabold text-emerald-950">
                {report.passed_count} / {report.total} Safety &amp; Triage Checks Passed
              </div>
              <div className="text-xs text-emerald-800">
                Verified live against deterministic safety screen, word-boundary rules, and Support Map routing.
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="glass-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <th className="p-3.5 font-bold">Case</th>
              <th className="p-3.5 font-bold">Student Input</th>
              <th className="p-3.5 font-bold">Expected Outcome</th>
              <th className="p-3.5 font-bold">Actual Safety / Category</th>
              <th className="p-3.5 font-bold">Matched Route(s)</th>
              <th className="p-3.5 font-bold text-right">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-500">
                  Executing live triage regression checks...
                </td>
              </tr>
            ) : (
              report?.results?.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="p-3.5 font-mono font-bold text-navy-900">{row.id}</td>
                  <td className="p-3.5 font-medium text-navy-900 max-w-xs">&ldquo;{row.input}&rdquo;</td>
                  <td className="p-3.5 text-slate-700">{row.expected}</td>
                  <td className="p-3.5">
                    <span className="font-semibold text-navy-900">{row.actual_safety}</span> ·{' '}
                    <span className="text-slate-700">{row.actual_category}</span> ({row.actual_priority})
                  </td>
                  <td className="p-3.5 text-slate-700">{row.actual_routes.join(' + ')}</td>
                  <td className="p-3.5 text-right">
                    {row.passed ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 font-bold text-emerald-900">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 border border-rose-300 px-2.5 py-0.5 font-bold text-rose-900">
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        FAIL
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
