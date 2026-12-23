'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import API from '@/lib/api';
import { Loader2, X as XIcon, Inbox, Search, Calendar } from 'lucide-react';

export default function RejectedRequestsPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [rejectedLogs, setRejectedLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  // Empty = no bound, shows the full history (capped at 300 — see
  // app/api/rejected-logs/route.js); either filled in, every match is
  // returned uncapped, same pattern as Approval Log.
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    if (!storedToken) {
      router.push('/login');
      return;
    }
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      if (parsedUser.role !== 'ADMIN' && parsedUser.role !== 'APPROVER') {
        router.push('/dashboard');
        return;
      }
      setUser(parsedUser);
    }
    setAuthLoading(false);
  }, [router]);

  const fetchRejectedLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get(`/rejected-logs?dateFrom=${dateFrom || ''}&dateTo=${dateTo || ''}`);
      setRejectedLogs(res.data || []);
    } catch (err) {
      console.error('Failed to load rejected requests:', err);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    if (!authLoading) fetchRejectedLogs();
  }, [authLoading, fetchRejectedLogs]);

  const filteredRejectedLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rejectedLogs;
    return rejectedLogs.filter(
      (row) =>
        (row.staffName || '').toLowerCase().includes(q) ||
        String(row.orderId || '').toLowerCase().includes(q) ||
        (row.deletedBy || '').toLowerCase().includes(q)
    );
  }, [rejectedLogs, search]);

  if (authLoading) {
    return (
      <div className="p-10 flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-ink-500">
        <Loader2 size={28} className="animate-spin text-brand-500 dark:text-brand-400" />
        <span className="text-sm font-medium">Loading...</span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Rejected Requests</h1>
        <p className="text-sm text-gray-500 dark:text-ink-400">
          Staff requests an Approver sent back — who rejected it, when, and why.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2">
          <Calendar size={15} className="text-brand-500 dark:text-brand-400 shrink-0" />
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400 dark:text-ink-500 uppercase tracking-wide">From</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none"
            />
          </div>
          <span className="w-3 h-px bg-slate-300 dark:bg-ink-600" />
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400 dark:text-ink-500 uppercase tracking-wide">To</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none"
            />
          </div>
          {(dateFrom || dateTo) && (
            <button
              onClick={() => { setDateFrom(''); setDateTo(''); }}
              title="Clear date range — show all"
              className="text-slate-400 dark:text-ink-500 hover:text-red-500 transition ml-1"
            >
              <XIcon size={15} />
            </button>
          )}
        </div>

        {!loading && rejectedLogs.length > 0 && (
          <div className="flex items-center gap-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2 min-w-[220px]">
            <Search size={15} className="text-slate-400 dark:text-ink-500 shrink-0" />
            <input
              type="text"
              placeholder="Search by staff, order ID, or who rejected it..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none w-full"
            />
            {search && (
              <button onClick={() => setSearch('')} className="text-slate-400 dark:text-ink-500 hover:text-red-500 transition">
                <XIcon size={15} />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm">
        {loading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-ink-500">
            <Loader2 size={28} className="animate-spin text-brand-500 dark:text-brand-400" />
            <span className="text-sm font-medium">Loading...</span>
          </div>
        ) : filteredRejectedLogs.length === 0 ? (
          <div className="py-10 flex flex-col items-center gap-2 text-slate-400 dark:text-ink-500 text-sm">
            <Inbox size={28} className="text-slate-300 dark:text-ink-600" />
            {rejectedLogs.length === 0 ? 'No requests have been rejected yet.' : `No rejected requests match "${search}".`}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase">
                  <th className="py-3 px-2">Order ID</th>
                  {!user?.branch && <th className="py-3 px-2">Branch / Dept</th>}
                  <th className="py-3 px-2">Staff</th>
                  <th className="py-3 px-2 text-right">Qty</th>
                  <th className="py-3 px-2">Date</th>
                  <th className="py-3 px-2">Reason</th>
                  <th className="py-3 px-2">Rejected By</th>
                  <th className="py-3 px-2">Rejected At</th>
                </tr>
              </thead>
              <tbody>
                {filteredRejectedLogs.map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700/40">
                    <td className="py-3 px-2 font-extrabold text-slate-900 dark:text-white text-base">
                      #{row.orderId}
                      <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-600 border border-red-200 align-middle">
                        <XIcon size={10} /> Rejected
                      </span>
                    </td>
                    {!user?.branch && (
                      <td className="py-3 px-2 text-slate-500 dark:text-ink-400">
                        {row.branch} / {row.department === 'IRONING' ? 'Ironing' : 'Washing'}
                      </td>
                    )}
                    <td className="py-3 px-2 text-slate-700 dark:text-ink-200">{row.staffName}</td>
                    <td className="py-3 px-2 text-right font-semibold text-emerald-700 dark:text-emerald-400">{row.quantity} Pcs</td>
                    <td className="py-3 px-2 text-slate-500 dark:text-ink-400">{row.date}</td>
                    <td className="py-3 px-2 text-slate-600 dark:text-ink-300 max-w-xs">
                      {row.rejectReason || <span className="text-slate-400 dark:text-ink-500 italic">No reason given</span>}
                    </td>
                    <td className="py-3 px-2 text-slate-700 dark:text-ink-200">
                      {row.deletedBy}
                      <span className="ml-1.5 text-[11px] text-slate-400 dark:text-ink-500">({row.deletedByRole})</span>
                    </td>
                    <td className="py-3 px-2 text-slate-500 dark:text-ink-400">
                      {new Date(row.deletedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
