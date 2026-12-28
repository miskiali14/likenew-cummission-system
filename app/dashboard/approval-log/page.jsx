'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import API from '@/lib/api';
import { Loader2, CheckCircle2, Inbox, UserCheck, Search, X } from 'lucide-react';
import DateRangePicker from '@/components/DateRangePicker';

export default function ApprovalLogPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  // 'ALL' or one approver's assignedBy name — filters the table below;
  // the "By Approver" summary always shows every approver regardless.
  const [selectedApprover, setSelectedApprover] = useState('ALL');
  // Empty string = no bound on that side. Filters by the order's own date
  // (row.date), not approvedAt, so it lines up with every other report's
  // date filter in the app.
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  // 'All' (the default) shows both branches combined — only offered to a
  // user who actually covers both (Admin, Reports Viewer, or a Supervisor,
  // who always does); see the Branch select below.
  const [branch, setBranch] = useState('All');
  // A Supervisor always covers both branches regardless of what's stored on
  // their own account (same as Admin/Reports Viewer) — see lib/branch.js.
  const coversBothBranches = !user?.branch || user?.role === 'SUPERVISOR';

  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    if (!storedToken) {
      router.push('/login');
      return;
    }
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      if (parsedUser.role !== 'ADMIN' && parsedUser.role !== 'REPORTS_VIEWER' && parsedUser.role !== 'SUPERVISOR') {
        router.push('/dashboard');
        return;
      }
      setUser(parsedUser);
    }
    setAuthLoading(false);
  }, [router]);

  const fetchApprovals = useCallback(async (from, to, branchFilter) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (from) params.set('dateFrom', from);
      if (to) params.set('dateTo', to);
      if (branchFilter && branchFilter !== 'All') params.set('branch', branchFilter);
      const qs = params.toString();
      const res = await API.get(`/logs/approvals${qs ? `?${qs}` : ''}`);
      setApprovals(res.data || []);
    } catch (err) {
      console.error('Failed to load approval log:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) fetchApprovals(dateFrom, dateTo, branch);
  }, [authLoading, dateFrom, dateTo, branch, fetchApprovals]);

  // Per-approver counts — assignedBy holds the approver's own name, set at
  // the moment they approved the request (see app/api/logs/[id]/approve).
  // `approvals` is already scoped to the selected date range by the server.
  const byApprover = useMemo(() => {
    const map = new Map();
    approvals.forEach((row) => {
      const key = row.assignedBy || 'Unknown';
      if (!map.has(key)) map.set(key, { name: key, count: 0, totalQuantity: 0 });
      const entry = map.get(key);
      entry.count += 1;
      entry.totalQuantity += Number(row.quantity || 0);
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [approvals]);

  const approverFilteredApprovals = useMemo(() => {
    if (selectedApprover === 'ALL') return approvals;
    return approvals.filter((row) => (row.assignedBy || 'Unknown') === selectedApprover);
  }, [approvals, selectedApprover]);

  const filteredApprovals = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return approverFilteredApprovals;
    return approverFilteredApprovals.filter(
      (row) => row.staffName.toLowerCase().includes(q) || String(row.orderId || '').toLowerCase().includes(q)
    );
  }, [approverFilteredApprovals, search]);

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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Approval Log</h1>
          <p className="text-sm text-gray-500 dark:text-ink-400">
            Every staff request ever approved — who approved it, and when.
          </p>
        </div>
        {coversBothBranches && (
          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Branch</label>
            <select
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className="border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer"
            >
              <option value="All">KM5 &amp; HQ</option>
              <option value="HQ">HQ only</option>
              <option value="KM5">KM5 only</option>
            </select>
          </div>
        )}
        {!loading && approvals.length > 0 && (
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Date Range</label>
              <DateRangePicker
                from={dateFrom}
                to={dateTo}
                onChange={(f, t) => { setDateFrom(f); setDateTo(t); }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Approver</label>
              <select
                value={selectedApprover}
                onChange={(e) => setSelectedApprover(e.target.value)}
                className="border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Approvers</option>
                {byApprover.map((row) => (
                  <option key={row.name} value={row.name}>
                    {row.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {!loading && approvals.length > 0 && (
        <div className="flex items-center gap-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2 max-w-sm">
          <Search size={15} className="text-slate-400 dark:text-ink-500 shrink-0" />
          <input
            type="text"
            placeholder="Search by staff name or order ID..."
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

      {!loading && byApprover.length > 0 && (
        <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-brand-50 to-brand-100 dark:from-brand-900/40 dark:to-brand-800/40 text-brand-600 dark:text-brand-300 rounded-xl border border-brand-100 dark:border-brand-700">
              <UserCheck size={20} />
            </div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-white">By Approver</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase">
                  <th className="py-3 px-2">Approver</th>
                  <th className="py-3 px-2 text-right">Requests Approved</th>
                  <th className="py-3 px-2 text-right">Total Pcs</th>
                </tr>
              </thead>
              <tbody>
                {byApprover.map((row) => (
                  <tr
                    key={row.name}
                    onClick={() => setSelectedApprover(selectedApprover === row.name ? 'ALL' : row.name)}
                    className={`border-b border-slate-100 dark:border-ink-700 cursor-pointer transition ${
                      selectedApprover === row.name
                        ? 'bg-brand-50 dark:bg-brand-900/20'
                        : 'hover:bg-slate-50 dark:hover:bg-ink-700/40'
                    }`}
                  >
                    <td className="py-3 px-2 font-semibold text-slate-800 dark:text-white">{row.name}</td>
                    <td className="py-3 px-2 text-right">{row.count}</td>
                    <td className="py-3 px-2 text-right font-semibold text-emerald-700 dark:text-emerald-400">{row.totalQuantity} Pcs</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm">
        {loading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-ink-500">
            <Loader2 size={28} className="animate-spin text-brand-500 dark:text-brand-400" />
            <span className="text-sm font-medium">Loading...</span>
          </div>
        ) : filteredApprovals.length === 0 ? (
          <div className="py-10 flex flex-col items-center gap-2 text-slate-400 dark:text-ink-500 text-sm">
            <Inbox size={28} className="text-slate-300 dark:text-ink-600" />
            {approvals.length === 0
              ? 'No staff requests have been approved yet.'
              : 'No approvals match the selected filters.'}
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
                  <th className="py-3 px-2">Approved By</th>
                  <th className="py-3 px-2">Approved At</th>
                </tr>
              </thead>
              <tbody>
                {filteredApprovals.map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700/40">
                    <td className="py-3 px-2 font-extrabold text-slate-900 dark:text-white text-base">
                      #{row.orderId}
                      <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-200 align-middle">
                        <CheckCircle2 size={10} /> Approved
                      </span>
                    </td>
                    <td className="py-3 px-2 text-slate-700 dark:text-ink-200">{row.staffName}</td>
                    <td className="py-3 px-2 text-slate-500 dark:text-ink-400">
                      {row.branch} / {row.department === 'IRONING' ? 'Ironing' : 'Washing'}
                    </td>
                    <td className="py-3 px-2 text-right font-semibold text-emerald-700 dark:text-emerald-400">{row.quantity} Pcs</td>
                    <td className="py-3 px-2 text-slate-500 dark:text-ink-400">{row.date}</td>
                    <td className="py-3 px-2 text-slate-700 dark:text-ink-200">{row.assignedBy}</td>
                    <td className="py-3 px-2 text-slate-500 dark:text-ink-400">
                      {row.approvedAt ? new Date(row.approvedAt).toLocaleString() : (
                        <span className="italic text-slate-400 dark:text-ink-500">Before tracking started</span>
                      )}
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
