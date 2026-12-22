'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import API from '@/lib/api';
import { Loader2, Trash2, Inbox, Search, X } from 'lucide-react';

export default function DeletedLogsPage() {
  const router = useRouter();
  const [authLoading, setAuthLoading] = useState(true);
  const [deletedLogs, setDeletedLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    if (!storedToken) {
      router.push('/login');
      return;
    }
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      if (parsedUser.role !== 'ADMIN' && parsedUser.role !== 'REPORTS_VIEWER') {
        router.push('/dashboard');
        return;
      }
    }
    setAuthLoading(false);
  }, [router]);

  const fetchDeletedLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get('/deleted-logs');
      setDeletedLogs(res.data || []);
    } catch (err) {
      console.error('Failed to load deleted orders:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) fetchDeletedLogs();
  }, [authLoading, fetchDeletedLogs]);

  const filteredDeletedLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return deletedLogs;
    return deletedLogs.filter(
      (row) =>
        (row.staffName || '').toLowerCase().includes(q) ||
        String(row.orderId || '').toLowerCase().includes(q) ||
        (row.deletedBy || '').toLowerCase().includes(q)
    );
  }, [deletedLogs, search]);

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
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Deleted Orders</h1>
        <p className="text-sm text-gray-500 dark:text-ink-400">
          A record of every order ever deleted — what it was, who deleted it, and when.
        </p>
      </div>

      {!loading && deletedLogs.length > 0 && (
        <div className="flex items-center gap-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2 max-w-sm">
          <Search size={15} className="text-slate-400 dark:text-ink-500 shrink-0" />
          <input
            type="text"
            placeholder="Search by staff, order ID, or who deleted it..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none w-full"
          />
          {search && (
            <button onClick={() => setSearch('')} className="text-slate-400 dark:text-ink-500 hover:text-red-500 transition">
              <X size={15} />
            </button>
          )}
        </div>
      )}

      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm">
        {loading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-ink-500">
            <Loader2 size={28} className="animate-spin text-brand-500 dark:text-brand-400" />
            <span className="text-sm font-medium">Loading...</span>
          </div>
        ) : filteredDeletedLogs.length === 0 ? (
          <div className="py-10 flex flex-col items-center gap-2 text-slate-400 dark:text-ink-500 text-sm">
            <Inbox size={28} className="text-slate-300 dark:text-ink-600" />
            {deletedLogs.length === 0 ? 'No orders have been deleted yet.' : `No deleted orders match "${search}".`}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase">
                  <th className="py-3 px-2">Order ID</th>
                  <th className="py-3 px-2">Staff</th>
                  <th className="py-3 px-2">Branch / Dept</th>
                  <th className="py-3 px-2 text-right">Qty</th>
                  <th className="py-3 px-2">Date</th>
                  <th className="py-3 px-2">Deleted By</th>
                  <th className="py-3 px-2">Deleted At</th>
                </tr>
              </thead>
              <tbody>
                {filteredDeletedLogs.map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700/40">
                    <td className="py-3 px-2 font-extrabold text-slate-900 dark:text-white text-base">
                      #{row.orderId}
                      <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-600 border border-red-200 align-middle">
                        <Trash2 size={10} /> Deleted
                      </span>
                    </td>
                    <td className="py-3 px-2 text-slate-700 dark:text-ink-200">{row.staffName}</td>
                    <td className="py-3 px-2 text-slate-500 dark:text-ink-400">
                      {row.branch} / {row.department === 'IRONING' ? 'Ironing' : 'Washing'}
                    </td>
                    <td className="py-3 px-2 text-right font-semibold text-emerald-700 dark:text-emerald-400">{row.quantity} Pcs</td>
                    <td className="py-3 px-2 text-slate-500 dark:text-ink-400">{row.date}</td>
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
