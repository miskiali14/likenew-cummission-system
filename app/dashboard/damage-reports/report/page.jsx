'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import API from '@/lib/api';
import { Loader2, MessageSquareWarning, CheckCircle2, Clock, Download, Timer } from 'lucide-react';
import DateRangePicker from '@/components/DateRangePicker';

const STATUS_LABEL = { OPEN: 'Open', IN_PROGRESS: 'In Progress', RESOLVED: 'Resolved' };
const STATUS_STYLE = {
  OPEN: 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800',
  IN_PROGRESS: 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800',
  RESOLVED: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
};
const DEPARTMENT_LABEL = { WASHING: 'Washing', IRONING: 'Ironing' };

const exportToCSV = (filename, rows) => {
  if (!rows || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escapeCell = (value) => {
    const str = String(value ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csvLines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

export default function DamageReportsReportPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [branchFilter, setBranchFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [reports, setReports] = useState([]);

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (!storedUser) {
      router.push('/login');
      return;
    }
    const parsedUser = JSON.parse(storedUser);
    if (!['SUPERVISOR', 'ADMIN', 'CUSTOMER_CARE'].includes(parsedUser.role)) {
      router.push('/dashboard');
      return;
    }
    setUser(parsedUser);
  }, [router]);

  const fetchReports = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const branchParam = branchFilter !== 'All' ? branchFilter : '';
      const res = await API.get(`/damage-reports?branch=${branchParam}&status=${statusFilter}`);
      setReports(res.data || []);
    } catch (err) {
      console.error('Failed to load damage reports report:', err);
    } finally {
      setLoading(false);
    }
  }, [user, branchFilter, statusFilter]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const dateFiltered = useMemo(() => {
    return reports.filter((r) => {
      if (dateFrom && r.date < dateFrom) return false;
      if (dateTo && r.date > dateTo) return false;
      return true;
    });
  }, [reports, dateFrom, dateTo]);

  const stats = useMemo(() => {
    const total = dateFiltered.length;
    const open = dateFiltered.filter((r) => r.status === 'OPEN').length;
    const inProgress = dateFiltered.filter((r) => r.status === 'IN_PROGRESS').length;
    const resolved = dateFiltered.filter((r) => r.status === 'RESOLVED').length;
    const resolutionRate = total > 0 ? (resolved / total) * 100 : 0;

    const resolvedWithTimes = dateFiltered.filter((r) => r.status === 'RESOLVED' && r.resolvedAt);
    const avgResolutionHours = resolvedWithTimes.length
      ? resolvedWithTimes.reduce((sum, r) => {
          const hours = (new Date(r.resolvedAt) - new Date(r.createdAt)) / (1000 * 60 * 60);
          return sum + hours;
        }, 0) / resolvedWithTimes.length
      : null;

    return { total, open, inProgress, resolved, resolutionRate, avgResolutionHours };
  }, [dateFiltered]);

  const byBranch = useMemo(() => {
    const map = new Map();
    for (const r of dateFiltered) map.set(r.branch, (map.get(r.branch) || 0) + 1);
    return [...map.entries()].map(([branch, count]) => ({ branch, count })).sort((a, b) => b.count - a.count);
  }, [dateFiltered]);

  const byDepartment = useMemo(() => {
    const map = new Map();
    for (const r of dateFiltered) map.set(r.department, (map.get(r.department) || 0) + 1);
    return [...map.entries()].map(([department, count]) => ({ department, count })).sort((a, b) => b.count - a.count);
  }, [dateFiltered]);

  const sortedReports = useMemo(
    () => [...dateFiltered].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    [dateFiltered]
  );

  const dateRangeLabel = dateFrom && dateTo && dateFrom !== dateTo
    ? `${dateFrom}_to_${dateTo}`
    : (dateFrom || dateTo || 'all');
  const statusFilterLabel = statusFilter === 'All' ? 'All' : STATUS_LABEL[statusFilter];

  const formatHours = (hours) => {
    if (hours == null) return '—';
    if (hours < 1) return `${Math.round(hours * 60)} min`;
    if (hours < 48) return `${hours.toFixed(1)} hrs`;
    return `${(hours / 24).toFixed(1)} days`;
  };

  if (!user) {
    return (
      <div className="p-10 flex items-center justify-center">
        <Loader2 size={28} className="animate-spin text-brand-500" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Damage Reports — Report</h1>
          <p className="text-sm text-gray-500 dark:text-ink-400">How many items were damaged, broken down by branch and department</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-4 shadow-sm flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center bg-slate-100 dark:bg-ink-700 rounded-xl p-1">
          {['All', 'OPEN', 'IN_PROGRESS', 'RESOLVED'].map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition whitespace-nowrap ${
                statusFilter === tab ? 'bg-white dark:bg-ink-800 text-brand-700 dark:text-brand-300 shadow-sm' : 'text-slate-500 dark:text-ink-400 hover:text-slate-700 dark:hover:text-ink-200'
              }`}
            >
              {tab === 'All' ? 'All' : STATUS_LABEL[tab]}
            </button>
          ))}
        </div>
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-700 text-sm font-medium text-slate-700 dark:text-ink-200 rounded-xl p-2 focus:outline-none cursor-pointer"
        >
          <option value="All">All Branches</option>
          <option value="HQ">HQ</option>
          <option value="KM5">KM5</option>
        </select>
        <DateRangePicker
          from={dateFrom}
          to={dateTo}
          onChange={(f, t) => { setDateFrom(f); setDateTo(t); }}
        />
        {sortedReports.length > 0 && (
          <button
            onClick={() =>
              exportToCSV(
                `damage-reports-${statusFilterLabel}-${dateRangeLabel}.csv`,
                sortedReports.map((r) => ({
                  Date: r.date,
                  Branch: r.branch,
                  Department: DEPARTMENT_LABEL[r.department] || r.department,
                  Customer: r.customerName,
                  Phone: r.phone || '',
                  OrderID: r.orderId || '',
                  Status: STATUS_LABEL[r.status] || r.status,
                  ReportedBy: r.createdByName || '',
                  ResolutionNotes: r.resolutionNotes || '',
                  ResolvedBy: r.resolvedByName || '',
                }))
              )
            }
            className="flex items-center gap-2 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 hover:bg-slate-100 dark:hover:bg-ink-600 rounded-xl px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-ink-200 transition ml-auto"
          >
            <Download size={16} /> Export CSV
          </button>
        )}
      </div>

      {loading ? (
        <div className="p-10 flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-ink-500"><Loader2 size={28} className="animate-spin text-brand-500" /><span className="text-sm font-medium">Loading data...</span></div>
      ) : dateFiltered.length === 0 ? (
        <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-10 flex flex-col items-center gap-2 text-slate-400 dark:text-ink-500 text-sm shadow-sm">
          <MessageSquareWarning size={28} className="text-slate-300 dark:text-ink-600" />
          No damage reports found for this filter.
        </div>
      ) : (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
              <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-slate-400 to-slate-600" />
              <div className="p-3 bg-gradient-to-br from-slate-50 to-slate-100 dark:from-ink-700 dark:to-ink-700/60 text-slate-600 dark:text-ink-300 rounded-xl border border-slate-100 dark:border-ink-600 group-hover:scale-105 transition-transform">
                <MessageSquareWarning size={24} />
              </div>
              <div>
                <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Total</p>
                <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{stats.total}</h3>
              </div>
            </div>
            <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
              <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-red-400 to-red-600" />
              <div className="p-3 bg-gradient-to-br from-red-50 to-red-100 dark:from-red-900/40 dark:to-red-800/40 text-red-600 dark:text-red-400 rounded-xl border border-red-100 dark:border-red-800 group-hover:scale-105 transition-transform">
                <MessageSquareWarning size={24} />
              </div>
              <div>
                <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Open</p>
                <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{stats.open}</h3>
              </div>
            </div>
            <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
              <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 to-amber-600" />
              <div className="p-3 bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-900/40 dark:to-amber-800/40 text-amber-600 dark:text-amber-400 rounded-xl border border-amber-100 dark:border-amber-800 group-hover:scale-105 transition-transform">
                <Clock size={24} />
              </div>
              <div>
                <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">In Progress</p>
                <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{stats.inProgress}</h3>
              </div>
            </div>
            <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
              <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 to-emerald-600" />
              <div className="p-3 bg-gradient-to-br from-emerald-50 to-emerald-100 dark:from-emerald-900/40 dark:to-emerald-800/40 text-emerald-600 dark:text-emerald-400 rounded-xl border border-emerald-100 dark:border-emerald-800 group-hover:scale-105 transition-transform">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Resolved</p>
                <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">
                  {stats.resolved} <span className="text-sm font-medium text-slate-400 dark:text-ink-500">({stats.resolutionRate.toFixed(0)}%)</span>
                </h3>
              </div>
            </div>
            <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
              <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-400 to-brand-600" />
              <div className="p-3 bg-gradient-to-br from-brand-50 to-brand-100 dark:from-brand-900/40 dark:to-brand-800/40 text-brand-600 dark:text-brand-300 rounded-xl border border-brand-100 dark:border-brand-700 group-hover:scale-105 transition-transform">
                <Timer size={24} />
              </div>
              <div>
                <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Avg. Resolution Time</p>
                <h3 className="text-xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{formatHours(stats.avgResolutionHours)}</h3>
              </div>
            </div>
          </div>

          {/* Breakdown by branch / department */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-slate-700 dark:text-ink-200">By Branch</h3>
              <div className="space-y-2">
                {byBranch.map((b) => (
                  <div key={b.branch} className="flex items-center justify-between text-sm">
                    <span className="text-slate-600 dark:text-ink-300">{b.branch}</span>
                    <span className="font-semibold text-slate-800 dark:text-white">{b.count}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-slate-700 dark:text-ink-200">By Department</h3>
              <div className="space-y-2">
                {byDepartment.map((d) => (
                  <div key={d.department} className="flex items-center justify-between text-sm">
                    <span className="text-slate-600 dark:text-ink-300">{DEPARTMENT_LABEL[d.department] || d.department}</span>
                    <span className="font-semibold text-slate-800 dark:text-white">{d.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Full table */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-700 dark:text-ink-200">
              {statusFilter === 'All' ? 'All Damage Reports' : `${STATUS_LABEL[statusFilter]} Damage Reports`}
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-ink-700">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase bg-slate-50/70 dark:bg-ink-700/40">
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Branch</th>
                    <th className="py-3 px-3">Department</th>
                    <th className="py-3 px-3">Customer</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Resolution Time</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedReports.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50/80 dark:hover:bg-ink-700/40 transition">
                      <td className="py-3 px-3 text-slate-600 dark:text-ink-300">{r.date}</td>
                      <td className="py-3 px-3 text-slate-600 dark:text-ink-300">{r.branch}</td>
                      <td className="py-3 px-3 text-slate-600 dark:text-ink-300">{DEPARTMENT_LABEL[r.department] || r.department}</td>
                      <td className="py-3 px-3 font-semibold text-slate-800 dark:text-white">{r.customerName}</td>
                      <td className="py-3 px-3">
                        <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${STATUS_STYLE[r.status]}`}>
                          {STATUS_LABEL[r.status]}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-ink-300">
                        {r.status === 'RESOLVED' && r.resolvedAt
                          ? formatHours((new Date(r.resolvedAt) - new Date(r.createdAt)) / (1000 * 60 * 60))
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
