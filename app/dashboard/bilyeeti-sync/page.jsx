'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import API from '@/lib/api';
import { Gift, RefreshCw, AlertTriangle, Loader2 } from 'lucide-react';

export default function BilyeetiSyncPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (!storedUser) {
      router.push('/login');
      return;
    }
    const parsedUser = JSON.parse(storedUser);
    if (parsedUser.role !== 'ADMIN') {
      router.push('/dashboard');
      return;
    }
    setUser(parsedUser);
  }, [router]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await API.get('/admin/bilyeeti-sync');
      setData(res.data);
    } catch (err) {
      console.error('Failed to load bilyeeti sync data:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  async function retryMatch(memberId) {
    setBusyId(memberId);
    try {
      await API.post('/admin/bilyeeti-sync', { action: 'retry_match', memberId });
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function syncNow(memberId) {
    setBusyId(memberId);
    try {
      await API.post('/admin/bilyeeti-sync', { action: 'sync_now', memberId });
      await load();
    } finally {
      setBusyId(null);
    }
  }

  if (!user) return null;

  const usagePct = data?.usage ? Math.round((data.usage.count / data.usage.limit) * 100) : 0;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center">
          <Gift className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">bilyeeti Sync</h1>
          <p className="text-sm text-gray-500">CleanCloud loyalty points mirrored onto bilyeeti cards.</p>
        </div>
      </div>

      {loading && !data && (
        <div className="flex items-center gap-2 text-gray-500 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading...
        </div>
      )}

      {data && (
        <>
          <div className="bg-white dark:bg-ink-800 border border-gray-200 dark:border-ink-700 rounded-2xl p-4">
            <p className="text-sm text-gray-500 mb-1">CleanCloud API usage this month</p>
            <div className="flex items-center justify-between text-sm mb-1">
              <span>{data.usage.count} / {data.usage.limit}</span>
              <span>{usagePct}%</span>
            </div>
            <div className="w-full h-2 bg-gray-100 dark:bg-ink-700 rounded-full overflow-hidden">
              <div className={`h-full ${usagePct > 80 ? 'bg-red-500' : 'bg-brand-600'}`} style={{ width: `${Math.min(usagePct, 100)}%` }} />
            </div>
          </div>

          <div className="bg-white dark:bg-ink-800 border border-gray-200 dark:border-ink-700 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 dark:border-ink-700 font-semibold">
              Matched members ({data.matched.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-ink-900 text-gray-500">
                  <tr>
                    <th className="text-left px-4 py-2">Phone</th>
                    <th className="text-left px-4 py-2">Name</th>
                    <th className="text-right px-4 py-2">Points</th>
                    <th className="text-right px-4 py-2">KG left</th>
                    <th className="text-left px-4 py-2">Last pushed</th>
                    <th className="px-4 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {data.matched.map((m) => (
                    <tr key={m.id} className="border-t border-gray-100 dark:border-ink-700">
                      <td className="px-4 py-2">{m.phone}</td>
                      <td className="px-4 py-2">{m.name || '—'}</td>
                      <td className="px-4 py-2 text-right">{m.points ?? '—'}</td>
                      <td className="px-4 py-2 text-right">{m.kgRemaining ?? '—'}</td>
                      <td className="px-4 py-2">{m.lastPushedAt ? new Date(m.lastPushedAt).toLocaleString() : 'never'}</td>
                      <td className="px-4 py-2 text-right">
                        <button
                          onClick={() => syncNow(m.id)}
                          disabled={busyId === m.id}
                          className="inline-flex items-center gap-1 text-brand-600 hover:text-brand-700 text-xs font-medium disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${busyId === m.id ? 'animate-spin' : ''}`} /> Sync now
                        </button>
                      </td>
                    </tr>
                  ))}
                  {data.matched.length === 0 && (
                    <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-400">No matched members yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white dark:bg-ink-800 border border-gray-200 dark:border-ink-700 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 dark:border-ink-700 font-semibold">
              Not found in CleanCloud ({data.notFound.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-ink-900 text-gray-500">
                  <tr>
                    <th className="text-left px-4 py-2">Phone</th>
                    <th className="text-left px-4 py-2">Name</th>
                    <th className="text-left px-4 py-2">Joined bilyeeti</th>
                    <th className="px-4 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {data.notFound.map((m) => (
                    <tr key={m.id} className="border-t border-gray-100 dark:border-ink-700">
                      <td className="px-4 py-2">{m.phone}</td>
                      <td className="px-4 py-2">{m.name || '—'}</td>
                      <td className="px-4 py-2">{new Date(m.createdAt).toLocaleString()}</td>
                      <td className="px-4 py-2 text-right">
                        <button
                          onClick={() => retryMatch(m.id)}
                          disabled={busyId === m.id}
                          className="inline-flex items-center gap-1 text-brand-600 hover:text-brand-700 text-xs font-medium disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${busyId === m.id ? 'animate-spin' : ''}`} /> Retry match
                        </button>
                      </td>
                    </tr>
                  ))}
                  {data.notFound.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-6 text-center text-gray-400">Nothing unmatched.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {data.recentLogs.length > 0 && (
            <div className="bg-white dark:bg-ink-800 border border-gray-200 dark:border-ink-700 rounded-2xl p-4">
              <div className="flex items-center gap-2 font-semibold mb-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" /> Recent errors
              </div>
              <div className="space-y-1 text-xs font-mono text-gray-600 dark:text-gray-400 max-h-48 overflow-y-auto">
                {data.recentLogs.map((log) => (
                  <div key={log.id}>[{new Date(log.createdAt).toLocaleString()}] {log.type}: {log.message}</div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
