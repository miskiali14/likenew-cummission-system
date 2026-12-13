'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import API from '../../lib/api';
import { findDuplicateOrderKeys } from '../../lib/duplicates';
import ThemeToggle from '../../components/ThemeToggle';
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import { 
  LogOut, 
  Shirt, 
  Flame, 
  ShoppingBag, 
  DollarSign, 
  RefreshCw, 
  Building2, 
  Send,
  Edit2,
  Clock,
  Filter,
  Users,
  Loader2,
  UserCheck,
  Trash2,
  Download,
  Calendar,
  X,
  Printer
} from 'lucide-react';

const BRANCHES = [
  { id: 'All', name: 'All Branches' },
  { id: 'HQ', name: 'HQ Branch' },
  { id: 'KM5', name: 'KM5 Branch' },
];

const getInitials = (name) => {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : (parts[0][0] + parts[1][0]).toUpperCase();
};

// Exports an array of flat objects to a downloaded CSV file.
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

// Groups a logs array (already sorted newest-first) by staff member, so a
// staff name isn't repeated on every order row — each group keeps its
// orders together under one name, ordered by that staff's most recent order.
const groupLogsByStaff = (logsArr) => {
  const map = new Map();
  logsArr.forEach((log) => {
    // Normalized (case/whitespace-insensitive) so accidental duplicate Employee
    // records for the same person (e.g. "hassan nur" vs "Hasan Nur") still merge.
    const key = (log.staffName || '').trim().toLowerCase();
    if (!map.has(key)) {
      map.set(key, { key, staffName: log.staffName.trim(), orders: [] });
    }
    map.get(key).orders.push(log);
  });
  return Array.from(map.values());
};

// Reusable Staff Work Summary / Leaderboard Report.
// Used by ADMIN (all staff, filterable) and by SALES / QUALITY_CONTROL users
// (scoped to their own branch & department) so everyone can see the report.
function StaffSummaryReport({
  staffSummary,
  title,
  subtitle,
  showBranchColumn = true,
  showChart = true,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
}) {
  const hasDateRangePicker = onDateFromChange && onDateToChange;
  const dateRangeLabel = dateFrom && dateTo && dateFrom !== dateTo
    ? `${dateFrom}_to_${dateTo}`
    : (dateFrom || dateTo || 'all');
  const showCommission = staffSummary.some((s) => s.commissionEarned !== undefined);

  const staffSummaryTotals = useMemo(() => {
    return staffSummary.reduce(
      (acc, item) => ({
        totalItems: acc.totalItems + Number(item.totalQuantity || 0),
        totalOrders: acc.totalOrders + Number(item.totalOrdersHandled || 0),
        totalMinutes: acc.totalMinutes + Number(item.totalDuration || 0),
      }),
      { totalItems: 0, totalOrders: 0, totalMinutes: 0 }
    );
  }, [staffSummary]);

  const rankedStaffSummary = useMemo(() => {
    return [...staffSummary].sort(
      (a, b) => Number(b.totalQuantity || 0) - Number(a.totalQuantity || 0)
    );
  }, [staffSummary]);

  const maxStaffQuantity = useMemo(() => {
    return Math.max(1, ...staffSummary.map((s) => Number(s.totalQuantity || 0)));
  }, [staffSummary]);

  return (
    <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 dark:border-ink-700 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-gradient-to-br from-brand-50 to-brand-100 dark:from-brand-900/40 dark:to-brand-800/40 text-brand-600 dark:text-brand-300 rounded-xl border border-brand-100 dark:border-brand-700">
            <Users size={20} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-white">{title}</h2>
            <p className="text-xs text-slate-500 dark:text-ink-400">{subtitle}</p>
          </div>
        </div>
        {hasDateRangePicker && (
          <div className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2">
            <Calendar size={15} className="text-brand-500 dark:text-brand-400 shrink-0" />
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400 dark:text-ink-500 uppercase tracking-wide">From</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => onDateFromChange(e.target.value)}
                className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none"
              />
            </div>
            <span className="w-3 h-px bg-slate-300 dark:bg-ink-600" />
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400 dark:text-ink-500 uppercase tracking-wide">To</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => onDateToChange(e.target.value)}
                className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none"
              />
            </div>
            {(dateFrom || dateTo) && (
              <button
                onClick={() => { onDateFromChange(''); onDateToChange(''); }}
                title="Clear date range — show all dates"
                className="text-slate-400 dark:text-ink-500 hover:text-red-500 transition ml-1"
              >
                <X size={15} />
              </button>
            )}
          </div>
        )}
        {staffSummary.length > 0 && (
          <button
            onClick={() =>
              exportToCSV(
                `staff-report-${dateRangeLabel}.csv`,
                rankedStaffSummary.map((s) => ({
                  Rank: rankedStaffSummary.indexOf(s) + 1,
                  StaffName: s.staffName,
                  Department: s.department,
                  ...(showBranchColumn ? { Branch: s.branch } : {}),
                  TotalItems: s.totalQuantity,
                  TotalOrders: s.totalOrdersHandled,
                  TotalMinutes: s.totalDuration,
                  ...(s.commissionEarned !== undefined
                    ? { Commission: s.commissionEarned ?? '' }
                    : {}),
                }))
              )
            }
            className="flex items-center gap-2 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 hover:bg-slate-100 dark:hover:bg-ink-600 rounded-xl px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-ink-200 transition"
          >
            <Download size={16} /> Export CSV
          </button>
        )}
        {staffSummary.length > 0 && (
          <div className="flex items-center gap-4 text-xs bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl px-4 py-2.5">
            <span className="text-slate-500 dark:text-ink-400">
              Team Total: <b className="text-emerald-600 dark:text-emerald-400">{staffSummaryTotals.totalItems} Pcs</b>
            </span>
            <span className="w-px h-4 bg-slate-200 dark:bg-ink-600" />
            <span className="text-slate-500 dark:text-ink-400">
              <b className="text-slate-900 dark:text-white">{staffSummaryTotals.totalOrders}</b> Orders
            </span>
            <span className="w-px h-4 bg-slate-200 dark:bg-ink-600" />
            <span className="text-slate-500 dark:text-ink-400">
              <b className="text-brand-700 dark:text-brand-300">{staffSummaryTotals.totalMinutes}</b> Min
            </span>
          </div>
        )}
      </div>

      {staffSummary.length === 0 ? (
        <div className="py-10 flex flex-col items-center gap-2 text-slate-400 dark:text-ink-500">
          <Users size={28} className="text-slate-300 dark:text-ink-600" />
          <p className="text-sm">No staff summary data found for this filter.</p>
        </div>
      ) : (
        <>
          {/* Top performer highlight cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rankedStaffSummary.slice(0, 3).map((staff, idx) => {
              const medal = ['🥇', '🥈', '🥉'][idx];
              const ringColor = ['ring-amber-300', 'ring-slate-300', 'ring-orange-300'][idx];
              const badgeColor = [
                'bg-amber-100 text-amber-700 border-amber-200',
                'bg-slate-100 text-slate-600 border-slate-200',
                'bg-orange-100 text-orange-700 border-orange-200',
              ][idx];
              return (
                <div
                  key={idx}
                  className={`relative rounded-2xl p-4 border border-slate-200/80 dark:border-ink-700 bg-gradient-to-br from-white to-slate-50 dark:from-ink-800 dark:to-ink-800/60 ring-1 ${ringColor} dark:ring-opacity-40 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200`}
                >
                  <span className={`absolute -top-2.5 -right-2.5 text-xs font-bold px-2 py-1 rounded-full border shadow-sm ${badgeColor}`}>
                    {medal} #{idx + 1}
                  </span>
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 shrink-0 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">
                      {getInitials(staff.staffName)}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 dark:text-white truncate">{staff.staffName}</p>
                      <p className="text-[11px] text-slate-400 dark:text-ink-500">{staff.branch} &middot; {staff.department}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between">
                    <span className="text-2xl font-extrabold text-slate-900 dark:text-white">{staff.totalOrdersHandled}</span>
                    <span className="text-[11px] text-slate-400 dark:text-ink-500">orders handled</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-ink-700 rounded-full mt-2 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-brand-500 to-brand-400 rounded-full"
                      style={{ width: `${(Number(staff.totalQuantity || 0) / maxStaffQuantity) * 100}%` }}
                    />
                  </div>
                  <div className="mt-3 flex items-center gap-3 text-[11px] text-slate-500 dark:text-ink-400">
                    <span>{staff.totalQuantity} pieces</span>
                    <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-ink-600" />
                    <span>{staff.totalDuration} min</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Ranking Graph */}
          {showChart && (
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rankedStaffSummary} layout="vertical" margin={{ left: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="staffName" width={110} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="totalQuantity" name="Pieces Handled" fill="#6d4698" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Full ranked table */}
          <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-ink-700">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase bg-slate-50/70 dark:bg-ink-700/40">
                  <th className="py-3 px-3">#</th>
                  <th className="py-3 px-3">Staff Name</th>
                  <th className="py-3 px-3">Department</th>
                  {showBranchColumn && <th className="py-3 px-3">Branch</th>}
                  <th className="py-3 px-3">Performance</th>
                  <th className="py-3 px-3 text-right">Total Orders</th>
                  <th className="py-3 px-3 text-right">Total Items</th>
                  <th className="py-3 px-3 text-right">Total Minutes</th>
                  {showCommission && <th className="py-3 px-3 text-right">Commission</th>}
                </tr>
              </thead>
              <tbody>
                {rankedStaffSummary.map((staff, idx) => (
                  <tr key={idx} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50/80 dark:hover:bg-ink-700/40 transition">
                    <td className="py-3 px-3 text-slate-400 dark:text-ink-500 font-semibold">{idx + 1}</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 shrink-0 rounded-full bg-brand-50 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 border border-brand-100 dark:border-brand-700 flex items-center justify-center text-[10px] font-bold">
                          {getInitials(staff.staffName)}
                        </div>
                        <span className="font-semibold text-slate-800 dark:text-white">{staff.staffName}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                          staff.department === 'IRONING'
                            ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                            : 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                        }`}
                      >
                        {staff.department}
                      </span>
                    </td>
                    {showBranchColumn && <td className="py-3 px-3 text-slate-600 dark:text-ink-300">{staff.branch}</td>}
                    <td className="py-3 px-3">
                      <div className="w-28 h-1.5 bg-slate-100 dark:bg-ink-700 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-brand-500 to-brand-400 rounded-full"
                          style={{ width: `${(Number(staff.totalQuantity || 0) / maxStaffQuantity) * 100}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-brand-50 dark:bg-brand-900/30 border-2 border-brand-200 dark:border-brand-700 text-brand-700 dark:text-brand-300 font-extrabold text-base">
                        {staff.totalOrdersHandled} Orders
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 border-2 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 font-extrabold text-base">
                        {staff.totalQuantity} Pcs
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-brand-700 dark:text-brand-300">{staff.totalDuration} Min</td>
                    {showCommission && (
                      <td className="py-3 px-3 text-right font-bold text-amber-700 dark:text-amber-400">
                        {staff.commissionEarned != null ? `$${staff.commissionEarned.toFixed(2)}` : '—'}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-100/80 dark:bg-ink-700/60 font-bold border-t border-slate-300 dark:border-ink-600">
                <tr>
                  <td colSpan={showBranchColumn ? 5 : 4} className="py-3 px-3 text-slate-800 dark:text-white">Overall Report Total:</td>
                  <td className="py-3 px-3 text-right text-slate-900 dark:text-white">{staffSummaryTotals.totalOrders} Orders</td>
                  <td className="py-3 px-3 text-right text-emerald-700 dark:text-emerald-400">{staffSummaryTotals.totalItems} Pcs</td>
                  <td className="py-3 px-3 text-right text-brand-800 dark:text-brand-300">{staffSummaryTotals.totalMinutes} Min</td>
                  {showCommission && (
                    <td className="py-3 px-3 text-right text-amber-800 dark:text-amber-400">
                      $
                      {rankedStaffSummary
                        .reduce((sum, s) => sum + (s.commissionEarned || 0), 0)
                        .toFixed(2)}
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [selectedBranch, setSelectedBranch] = useState('All');
  const [selectedDept, setSelectedDept] = useState('All');
  // Date range filter for the Branch/Staff Report — Admin can pick a single
  // day (from === to) or a range (e.g. the 1st through the 20th of a month).
  const [staffReportDateFrom, setStaffReportDateFrom] = useState('');
  const [staffReportDateTo, setStaffReportDateTo] = useState('');
  // Independent date filter for "All Registered Logs" — defaults to showing
  // every date; Admin can narrow it down to one specific day.
  const [allLogsDate, setAllLogsDate] = useState('');
  // Date range filter for the top stat cards + Registration Analytics chart —
  // defaults to showing every date.
  const [analyticsDateFrom, setAnalyticsDateFrom] = useState('');
  const [analyticsDateTo, setAnalyticsDateTo] = useState('');
  // Date range filter for the Viewer role — defaults to today, but unlike
  // Sales/QC a Viewer can widen it to see past dates.
  const [viewerDateFrom, setViewerDateFrom] = useState('');
  const [viewerDateTo, setViewerDateTo] = useState('');
  // Lets a Viewer narrow the branch report down to one staff member's
  // complete record, instead of always seeing everyone mixed together.
  const [viewerStaffFilter, setViewerStaffFilter] = useState('');
  const [stats, setStats] = useState({ washing: 0, ironing: 0, totalOrders: 0, totalCommission: 0 });
  const [logs, setLogs] = useState([]);
  const [staffSummary, setStaffSummary] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [registrars, setRegistrars] = useState([]);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  // Personal My Logs State
  const [myLogsData, setMyLogsData] = useState({
    staffName: '',
    totalQuantity: 0,
    totalDuration: 0,
    totalOrdersHandled: 0,
    logs: []
  });

  // Full order edit modal state
  const [editingOrderLog, setEditingOrderLog] = useState(null);
  const [editOrderForm, setEditOrderForm] = useState({
    orderId: '',
    quantity: '',
    shift: 'SHIFT_1',
    employeeId: '',
    durationMinutes: '',
  });
  const [editOrderEmployees, setEditOrderEmployees] = useState([]);
  const [savingOrderEdit, setSavingOrderEdit] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    orderId: '',
    quantity: '',
    date: '',
    registrarId: '',
    shift: 'SHIFT_1',
    employeeId: '',
    durationMinutes: '',
  });

  // Hydration Safe Today Date
  useEffect(() => {
    const today = new Date().toISOString().split('T')[0];
    setFormData((prev) => ({ ...prev, date: today }));
    setStaffReportDateFrom(today);
    setStaffReportDateTo(today);
    setViewerDateFrom(today);
    setViewerDateTo(today);
  }, []);

  // 1. Initial User Load & Authentication Check
  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');

    if (!storedToken) {
      router.push('/login');
      return;
    }

    if (storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser);

        // Customer Care has no washing/ironing logs to register or view here —
        // their entire job lives on the Complaints page.
        if (parsedUser.role === 'CUSTOMER_CARE') {
          router.push('/dashboard/complaints');
          return;
        }

        // Call Center's job is logging Customer Items and Complaints —
        // the washing/ironing log form here doesn't apply to them either.
        if (parsedUser.role === 'CALL_CENTER') {
          router.push('/dashboard/customer-items');
          return;
        }

        // Customer Ops (bespoke role) has no washing/ironing logs either —
        // their work lives on Customer Items, Complaints, and Dead Stock.
        if (parsedUser.role === 'CUSTOMER_OPS') {
          router.push('/dashboard/complaints');
          return;
        }

        // Recruiter (bespoke role) has no washing/ironing logs either —
        // their entire job lives on the Job Applications page.
        if (parsedUser.role === 'RECRUITER') {
          router.push('/dashboard/job-applications');
          return;
        }

        // Reports Viewer (bespoke role) has no washing/ironing logs either —
        // their entire job lives on Financial Report and Print Reports.
        if (parsedUser.role === 'REPORTS_VIEWER') {
          router.push('/dashboard/financial-report');
          return;
        }

        setUser(parsedUser);

        if (parsedUser.role !== 'ADMIN') {
          setSelectedBranch(parsedUser.branch || 'HQ');
        }
      } catch (e) {
        console.error('Error parsing stored user', e);
      }
    }
    setAuthLoading(false);
  }, [router]);

  // A cross-branch Sales/QC user (branch = null, works both KM5 and HQ) has
  // to pick which branch each new log belongs to — everyone else's branch
  // is fixed by their account, so this is only ever read for them.
  const [logFormBranch, setLogFormBranch] = useState('HQ');

  // Dynamic Staff Memoization
  const currentBranch = user?.branch || logFormBranch;
  // Display-only label: a Viewer with no branch assigned (branch = null) sees
  // both KM5 and HQ combined — the branch filter above is never actually
  // applied to their queries server-side (lib/branch.js resolveBranch), but
  // `currentBranch` still needs *some* value there, so this keeps the header
  // text honest without touching that query logic.
  const branchLabel = user?.branch || (user?.role === 'VIEWER' ? 'KM5 & HQ' : currentBranch);
  const currentDept =
    user?.role === 'QUALITY_CONTROL' ? 'IRONING' : user?.role === 'VIEWER' ? (user?.department || 'WASHING') : 'WASHING';
  // True for Sales/QC (who always create logs) and a bespoke "full access"
  // Viewer (canManageLogs) — gates the Register New Log form and the
  // Edit/Delete actions on the Viewer's own logs table.
  const canCreateLogs = (user?.role !== 'ADMIN' && user?.role !== 'VIEWER') || (user?.role === 'VIEWER' && user?.canManageLogs);
  // Sales/QC can only edit or delete orders registered today; Admin has no such limit.
  const todayStr = new Date().toISOString().split('T')[0];

  // Fetch real Employees for this branch/department (replaces the old hardcoded staff list)
  const fetchEmployees = useCallback(async () => {
    try {
      const res = await API.get(`/employees?branch=${currentBranch}&department=${currentDept}`);
      setEmployees(res.data || []);
    } catch (err) {
      console.error('Error fetching employees:', err);
    }
  }, [currentBranch, currentDept]);

  // Fetch real Registrars ("Assigned By") for this branch/role
  const fetchRegistrars = useCallback(async () => {
    try {
      const res = await API.get(`/registrars?branch=${currentBranch}&role=${user?.role}`);
      setRegistrars(res.data || []);
    } catch (err) {
      console.error('Error fetching registrars:', err);
    }
  }, [currentBranch, user?.role]);

  useEffect(() => {
    // Only roles that actually register logs need the Employee/Registrar
    // pickers — a plain (read-only) Viewer never creates a log.
    if (user && canCreateLogs) {
      fetchEmployees();
      fetchRegistrars();
    }
  }, [user, canCreateLogs, fetchEmployees, fetchRegistrars]);

  // Update default staff selection in form when the employee list changes
  useEffect(() => {
    if (employees.length > 0) {
      setFormData((prev) => ({
        ...prev,
        employeeId: prev.employeeId && employees.some((e) => e.id === prev.employeeId)
          ? prev.employeeId
          : employees[0].id,
      }));
    }
  }, [employees]);

  // Update default registrar selection in form when the registrar list changes
  useEffect(() => {
    if (registrars.length > 0) {
      setFormData((prev) => ({
        ...prev,
        registrarId: prev.registrarId && registrars.some((r) => r.id === prev.registrarId)
          ? prev.registrarId
          : registrars[0].id,
      }));
    }
  }, [registrars]);

  // Admin Data Fetching
  const fetchAdminDashboardData = useCallback(async () => {
    setLoading(true);
    try {
      const branchParam = selectedBranch === 'All' ? '' : selectedBranch;
      const deptParam = selectedDept === 'All' ? '' : selectedDept;

      const results = await Promise.allSettled([
        API.get(`/logs/stats?branch=${branchParam}&dateFrom=${analyticsDateFrom || ''}&dateTo=${analyticsDateTo || ''}`),
        API.get(`/logs/all?branch=${branchParam}&department=${deptParam}&date=${allLogsDate}`),
        API.get(`/logs/staff-summary?branch=${branchParam}&department=${deptParam}&dateFrom=${staffReportDateFrom || ''}&dateTo=${staffReportDateTo || ''}`)
      ]);

      if (results[0].status === 'fulfilled') {
        const statsData = results[0].value.data;
        setStats({
          washing: statsData?.washing || 0,
          ironing: statsData?.ironing || 0,
          totalOrders: statsData?.totalOrders || 0,
          totalCommission: statsData?.totalCommission || 0,
        });
      }

      if (results[1].status === 'fulfilled') {
        setLogs(results[1].value.data || []);
      }

      if (results[2].status === 'fulfilled') {
        setStaffSummary(results[2].value.data || []);
      }
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedBranch, selectedDept, staffReportDateFrom, staffReportDateTo, allLogsDate, analyticsDateFrom, analyticsDateTo]);

  // Safe Staff Data Fetching. A Viewer with no assigned department sees both
  // combined (read-only); a department-scoped Viewer (or Sales/QC) sees only
  // their own department.
  const fetchRoleLogs = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const dateParams = user.role === 'VIEWER'
        ? `&dateFrom=${viewerDateFrom || ''}&dateTo=${viewerDateTo || ''}`
        : '';
      if (user.role === 'VIEWER' && !user.department) {
        const [washingRes, ironingRes] = await Promise.all([
          API.get(`/logs/washing?branch=${currentBranch}${dateParams}`),
          API.get(`/logs/ironing?branch=${currentBranch}${dateParams}`),
        ]);
        const combined = [...(washingRes.data || []), ...(ironingRes.data || [])].sort(
          (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
        );
        setLogs(combined);
      } else {
        const dept = user.role === 'VIEWER' ? user.department : user.role;
        const endpoint = dept === 'IRONING' || dept === 'QUALITY_CONTROL' ? '/logs/ironing' : '/logs/washing';
        const res = await API.get(`${endpoint}?branch=${currentBranch}${dateParams}`);
        setLogs(res.data || []);
      }
    } catch (err) {
      console.error('Error fetching logs:', err);
    } finally {
      setLoading(false);
    }
  }, [user, currentBranch, viewerDateFrom, viewerDateTo]);

  // Fetching Personal Logs for whichever Registrar is currently selected
  // in the "Assigned By" dropdown (/logs/my-logs?registrarId=...)
  const fetchMyLogs = useCallback(async () => {
    if (!formData.registrarId) return;

    try {
      const res = await API.get("/logs/my-logs", { params: { registrarId: formData.registrarId } });
      const data = res.data || {};

      setMyLogsData({
        staffName: data.staffName || "",
        totalQuantity: data.totalQuantity || 0,
        totalDuration: data.totalDuration || 0,
        totalOrdersHandled: data.totalOrdersHandled || 0,
        logs: data.logs || [],
      });
    } catch (err) {
      console.error("MY LOGS ERROR:", err.response?.data || err.message);
    }
  }, [formData.registrarId]);

  // Fetching the Staff Summary Report for SALES / QUALITY_CONTROL / VIEWER
  // users, scoped to their own branch. Viewer sees both departments combined;
  // Sales/QC see only their own department.
  const fetchMyBranchStaffSummary = useCallback(async () => {
    try {
      const deptParam = user?.role === 'VIEWER' ? (user?.department || 'All') : currentDept;
      const dateParams = user?.role === 'VIEWER'
        ? `&dateFrom=${viewerDateFrom || ''}&dateTo=${viewerDateTo || ''}`
        : '';
      const res = await API.get(
        `/logs/staff-summary?branch=${currentBranch}&department=${deptParam}${dateParams}`
      );
      setStaffSummary(res.data || []);
    } catch (err) {
      console.error('Failed to load staff summary:', err.response?.data || err.message);
    }
  }, [currentBranch, currentDept, user?.role, viewerDateFrom, viewerDateTo]);

  // Main Effect for fetching Dashboard Data
  useEffect(() => {
    if (user) {
      if (user.role === 'ADMIN') {
        fetchAdminDashboardData();
      } else if (user.role === 'VIEWER') {
        fetchRoleLogs();
        fetchMyBranchStaffSummary();
      } else {
        fetchRoleLogs();
        fetchMyLogs();
        fetchMyBranchStaffSummary();
      }
    }
  }, [user, selectedBranch, selectedDept, formData.registrarId, fetchAdminDashboardData, fetchRoleLogs, fetchMyLogs, fetchMyBranchStaffSummary]);

  // Calculated Totals for Reports
  const logsTotals = useMemo(() => {
    return logs.reduce(
      (acc, item) => ({
        totalQuantity: acc.totalQuantity + Number(item.quantity || 0),
        totalMinutes: acc.totalMinutes + Number(item.durationMinutes || 0),
      }),
      { totalQuantity: 0, totalMinutes: 0 }
    );
  }, [logs]);

  // Orders sharing the same orderId + department + branch — flags accidental
  // double-registration in the log tables below.
  const duplicateOrderKeys = useMemo(() => findDuplicateOrderKeys(logs), [logs]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/login');
  };

  const handleSubmitLog = async (e) => {
    e.preventDefault();

    const orderIdNum = Number(formData.orderId);
    const quantityNum = Number(formData.quantity);

    if (!orderIdNum || !quantityNum) {
      alert('Please enter valid positive numbers for Order ID and Quantity!');
      return;
    }

    if (!formData.employeeId) {
      alert('Please select a staff member!');
      return;
    }

    if (!formData.registrarId) {
      alert('Please select who is registering this (Assigned By)!');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        orderId: orderIdNum,
        quantity: quantityNum,
        date: formData.date,
        registrarId: formData.registrarId,
        shift: formData.shift,
        employeeId: formData.employeeId,
        durationMinutes: formData.durationMinutes === '' ? null : Number(formData.durationMinutes),
        // Only meaningful for a cross-branch user (user.branch === null) —
        // the server ignores this and uses the account's own branch otherwise.
        ...(!user.branch ? { branch: currentBranch } : {}),
      };

      await API.post('/logs', payload);

      setFormData((prev) => ({
        ...prev,
        orderId: '',
        quantity: '',
        durationMinutes: '',
      }));

      alert('Log saved successfully!');
      fetchRoleLogs();
      fetchMyLogs();
      fetchMyBranchStaffSummary();
    } catch (err) {
      console.error('API Error Response:', err.response?.data);
      alert(err.response?.data?.message || 'An error occurred while saving the log');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditOrderModal = async (log) => {
    setEditingOrderLog(log);
    setEditOrderForm({
      orderId: log.orderId,
      quantity: log.quantity,
      shift: log.shift,
      employeeId: log.employeeId || '',
      durationMinutes: log.durationMinutes ?? '',
    });
    try {
      const res = await API.get(`/employees?branch=${log.branch}&department=${log.department}`);
      setEditOrderEmployees(res.data || []);
    } catch (err) {
      setEditOrderEmployees([]);
    }
  };

  const closeEditOrderModal = () => {
    setEditingOrderLog(null);
    setEditOrderEmployees([]);
  };

  const handleSaveOrderEdit = async (e) => {
    e.preventDefault();
    if (!editingOrderLog) return;

    setSavingOrderEdit(true);
    try {
      await API.patch(`/logs/${editingOrderLog.id}`, {
        orderId: Number(editOrderForm.orderId),
        quantity: Number(editOrderForm.quantity),
        shift: editOrderForm.shift,
        employeeId: editOrderForm.employeeId,
        durationMinutes: editOrderForm.durationMinutes === '' ? null : Number(editOrderForm.durationMinutes),
      });
      closeEditOrderModal();
      if (user?.role === 'ADMIN') {
        fetchAdminDashboardData();
      } else {
        fetchRoleLogs();
        fetchMyLogs();
        fetchMyBranchStaffSummary();
      }
    } catch (err) {
      console.error('Update Error:', err.response?.data);
      alert(err.response?.data?.message || 'An error occurred while saving the order');
    } finally {
      setSavingOrderEdit(false);
    }
  };

  const handleDeleteLog = async (logId) => {
    if (!confirm('Are you sure you want to delete this log? This action cannot be undone.')) return;

    try {
      await API.delete(`/logs/${logId}`);
      if (user?.role === 'ADMIN') {
        fetchAdminDashboardData();
      } else {
        fetchRoleLogs();
        fetchMyLogs();
        fetchMyBranchStaffSummary();
      }
    } catch (err) {
      console.error('Delete Error:', err.response?.data);
      alert(err.response?.data?.message || 'An error occurred while deleting the log');
    }
  };

  const chartData = [
    { name: 'Washing Department', Logs: stats.washing },
    { name: 'Ironing Department', Logs: stats.ironing },
  ];

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-ink-900 flex items-center justify-center">
        <Loader2 className="animate-spin text-brand-600" size={36} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-ink-900 text-slate-800 dark:text-ink-100 p-6 transition-colors">
      {/* Top Header */}
      <header className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 pb-6 border-b border-slate-200 dark:border-ink-700 bg-white dark:bg-ink-800 p-5 rounded-2xl shadow-sm">
        <div className="flex items-center gap-3.5">
          <img src="/likenew-logo.png" alt="" className="w-11 h-11 rounded-xl shadow-sm shrink-0" />
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-3">
              <span className="text-slate-900 dark:text-white">Likenew</span>
              <span className="text-xs px-3 py-1 rounded-full font-semibold text-brand-700 dark:text-brand-200 bg-brand-100 dark:bg-brand-900/50 border border-brand-200 dark:border-brand-700">
                {user?.role || 'STAFF'}
              </span>
            </h1>
            <p className="text-slate-500 dark:text-ink-400 text-sm mt-1">
              Welcome back, <span className="text-slate-900 dark:text-white font-medium">{user?.fullName || 'User'}</span>
              {user?.role !== 'ADMIN' && (
                <span className="ml-2 font-bold text-slate-700 dark:text-ink-300">({currentBranch})</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user?.role === 'ADMIN' && (
            <>
              {/* Branch Filter Dropdown */}
              <div className="flex items-center gap-2 bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2">
                <Building2 size={18} className="text-slate-500 dark:text-ink-400" />
                <select
                  value={selectedBranch}
                  onChange={(e) => setSelectedBranch(e.target.value)}
                  className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none cursor-pointer"
                >
                  {BRANCHES.map((b) => (
                    <option key={b.id} value={b.id} className="bg-white dark:bg-ink-800 text-slate-800 dark:text-white">
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={() => fetchAdminDashboardData()}
                className="p-2.5 bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 hover:bg-slate-200 dark:hover:bg-ink-600 rounded-xl text-slate-600 dark:text-ink-300 transition"
                title="Refresh Data"
              >
                <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
              </button>
            </>
          )}

          <ThemeToggle />

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 px-4 py-2.5 rounded-xl transition text-sm font-medium"
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto mt-8 space-y-8">
        {/* ADMIN DASHBOARD VIEW */}
        {user?.role === 'ADMIN' && (
          <>
            {/* Stats Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
                <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-400 to-blue-600" />
                <div className="p-3 bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/40 dark:to-blue-800/40 text-blue-600 dark:text-blue-400 rounded-xl border border-blue-100 dark:border-blue-800 group-hover:scale-105 transition-transform">
                  <Shirt size={28} />
                </div>
                <div>
                  <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Washing Logs</p>
                  <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{stats.washing}</h3>
                </div>
              </div>

              <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
                <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 to-amber-600" />
                <div className="p-3 bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-900/40 dark:to-amber-800/40 text-amber-600 dark:text-amber-400 rounded-xl border border-amber-100 dark:border-amber-800 group-hover:scale-105 transition-transform">
                  <Flame size={28} />
                </div>
                <div>
                  <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Ironing Logs</p>
                  <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{stats.ironing}</h3>
                </div>
              </div>

              <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
                <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-400 to-brand-600" />
                <div className="p-3 bg-gradient-to-br from-brand-50 to-brand-100 dark:from-brand-900/40 dark:to-brand-800/40 text-brand-600 dark:text-brand-300 rounded-xl border border-brand-100 dark:border-brand-700 group-hover:scale-105 transition-transform">
                  <ShoppingBag size={28} />
                </div>
                <div>
                  <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Total Orders</p>
                  <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{stats.totalOrders}</h3>
                </div>
              </div>

              <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
                <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 to-emerald-600" />
                <div className="p-3 bg-gradient-to-br from-emerald-50 to-emerald-100 dark:from-emerald-900/40 dark:to-emerald-800/40 text-emerald-600 dark:text-emerald-400 rounded-xl border border-emerald-100 dark:border-emerald-800 group-hover:scale-105 transition-transform">
                  <DollarSign size={28} />
                </div>
                <div>
                  <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Total Commission</p>
                  <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">${stats.totalCommission.toFixed(2)}</h3>
                </div>
              </div>
            </div>

            {/* Chart Graph */}
            <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-800 dark:text-white">Registration Analytics</h2>
                  <p className="text-xs text-slate-500 dark:text-ink-400 mt-0.5">Washing vs. Ironing volume — {selectedBranch}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2">
                  <Calendar size={15} className="text-brand-500 dark:text-brand-400 shrink-0" />
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-400 dark:text-ink-500 uppercase tracking-wide">From</span>
                    <input
                      type="date"
                      value={analyticsDateFrom}
                      onChange={(e) => setAnalyticsDateFrom(e.target.value)}
                      className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none"
                    />
                  </div>
                  <span className="w-3 h-px bg-slate-300 dark:bg-ink-600" />
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-400 dark:text-ink-500 uppercase tracking-wide">To</span>
                    <input
                      type="date"
                      value={analyticsDateTo}
                      onChange={(e) => setAnalyticsDateTo(e.target.value)}
                      className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none"
                    />
                  </div>
                  {(analyticsDateFrom || analyticsDateTo) && (
                    <button
                      onClick={() => { setAnalyticsDateFrom(''); setAnalyticsDateTo(''); }}
                      title="Clear date range — show all dates"
                      className="text-slate-400 dark:text-ink-500 hover:text-red-500 transition ml-1"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              </div>
              <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Logs" radius={[10, 10, 0, 0]}>
                      <Cell fill="#2563eb" />
                      <Cell fill="#d97706" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* STAFF SUMMARY — LEADERBOARD (all staff, admin-filterable) */}
            <StaffSummaryReport
              staffSummary={staffSummary}
              title="Staff Work Summary Report"
              subtitle="Total items, orders, and duration processed by each staff member"
              showBranchColumn={true}
              dateFrom={staffReportDateFrom}
              dateTo={staffReportDateTo}
              onDateFromChange={setStaffReportDateFrom}
              onDateToChange={setStaffReportDateTo}
            />

            {/* ALL LOGS TABLE FOR ADMIN */}
            <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 dark:border-ink-700 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-800 dark:text-white">All Registered Logs</h2>
                  <p className="text-xs text-slate-500 dark:text-ink-400">View and manage all registered logs from KM5 and HQ branches</p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Filter size={16} className="text-slate-500 dark:text-ink-400" />
                  <span className="text-xs font-semibold text-slate-600 dark:text-ink-300">Department:</span>
                  <select
                    value={selectedDept}
                    onChange={(e) => setSelectedDept(e.target.value)}
                    className="border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-700 text-sm font-medium text-slate-700 dark:text-ink-200 rounded-xl p-2 focus:outline-none cursor-pointer"
                  >
                    <option value="All">All Departments</option>
                    <option value="WASHING">Washing</option>
                    <option value="IRONING">Ironing</option>
                  </select>
                  <span className="text-xs font-semibold text-slate-600 dark:text-ink-300 ml-1">Date:</span>
                  <input
                    type="date"
                    value={allLogsDate}
                    onChange={(e) => setAllLogsDate(e.target.value)}
                    className="border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-700 text-sm font-medium text-slate-700 dark:text-ink-200 rounded-xl p-2 focus:outline-none"
                  />
                  {allLogsDate && (
                    <button
                      onClick={() => setAllLogsDate('')}
                      className="text-xs font-medium text-brand-600 hover:text-brand-700 underline"
                    >
                      All Dates
                    </button>
                  )}
                  {logs.length > 0 && (
                    <button
                      onClick={() =>
                        exportToCSV(
                          `all-logs-${new Date().toISOString().split('T')[0]}.csv`,
                          logs.map((item) => ({
                            OrderID: item.orderId,
                            Branch: item.branch,
                            Department: item.department,
                            Staff: item.staffName,
                            Quantity: item.quantity,
                            DurationMinutes: item.durationMinutes,
                            AssignedBy: item.assignedBy,
                            Date: item.date,
                          }))
                        )
                      }
                      className="flex items-center gap-2 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 hover:bg-slate-100 dark:hover:bg-ink-600 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 dark:text-ink-200 transition"
                    >
                      <Download size={16} /> Export CSV
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase bg-slate-50/50 dark:bg-ink-700/40">
                      <th className="py-3 px-3">Order ID</th>
                      <th className="py-3 px-3">Branch</th>
                      <th className="py-3 px-3">Department</th>
                      <th className="py-3 px-3">Staff</th>
                      <th className="py-3 px-3">Qty</th>
                      <th className="py-3 px-3">Duration</th>
                      <th className="py-3 px-3">Assigned By</th>
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.length === 0 ? (
                      <tr>
                        <td colSpan="9" className="text-center py-6 text-slate-400 dark:text-ink-500">
                          No log records found.
                        </td>
                      </tr>
                    ) : (
                      groupLogsByStaff(logs).flatMap((group) =>
                        group.orders.map((item, idx) => (
                          <tr key={item.id} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700/40 transition">
                            <td className="py-3 px-3 font-extrabold text-slate-900 dark:text-white text-base">
                              #{item.orderId}
                              {duplicateOrderKeys.has(`${item.orderId}|${item.department}|${item.branch}`) && (
                                <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-600 border border-red-200 align-middle">
                                  Duplicate
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <span className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-ink-300 border border-slate-200 dark:border-ink-600">
                                {item.branch || 'HQ'}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                                  item.department === 'IRONING'
                                    ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                                    : 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                                }`}
                              >
                                {item.department}
                              </span>
                            </td>
                            {idx === 0 && (
                              <td
                                className="py-3 px-3 font-medium text-slate-700 dark:text-ink-200 align-top border-l border-slate-100 dark:border-ink-700"
                                rowSpan={group.orders.length}
                              >
                                {group.staffName}
                                {group.orders.length > 1 && (
                                  <span className="ml-1.5 text-[11px] font-semibold text-brand-600 bg-brand-50 px-1.5 py-0.5 rounded-full">
                                    {group.orders.length} orders
                                  </span>
                                )}
                              </td>
                            )}
                            <td className="py-3 px-3">
                              <span className="inline-flex items-center justify-center min-w-[2.5rem] px-3 py-1.5 rounded-lg bg-emerald-50 border-2 border-emerald-200 text-emerald-700 font-extrabold text-lg">
                                {item.quantity}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              <span className="flex items-center gap-1 text-slate-600 dark:text-ink-300">
                                <Clock size={14} className="text-slate-400 dark:text-ink-500" />
                                {item.durationMinutes != null ? `${item.durationMinutes} Min` : (
                                  <span className="text-slate-400 dark:text-ink-500 italic">Not set</span>
                                )}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-slate-500 dark:text-ink-400">{item.assignedBy}</td>
                            <td className="py-3 px-3 text-slate-500 dark:text-ink-400">{item.date}</td>
                            <td className="py-3 px-3 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    onClick={() => openEditOrderModal(item)}
                                    className="p-1.5 text-slate-400 dark:text-ink-500 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/30 rounded-lg transition"
                                    title="Edit Order"
                                  >
                                    <Edit2 size={16} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteLog(item.id)}
                                    className="p-1.5 text-slate-400 dark:text-ink-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition"
                                    title="Delete Log"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                            </td>
                          </tr>
                        ))
                      )
                    )}
                  </tbody>
                  {logs.length > 0 && (
                    <tfoot className="bg-slate-100/80 dark:bg-ink-700/60 font-bold border-t border-slate-300 dark:border-ink-600">
                      <tr>
                        <td colSpan="4" className="py-3 px-3 text-slate-800 dark:text-white">Total ({logs.length} Log Entries):</td>
                        <td className="py-3 px-3 text-emerald-700">{logsTotals.totalQuantity} Pcs</td>
                        <td className="py-3 px-3 text-brand-800">{logsTotals.totalMinutes} Min</td>
                        <td colSpan="3"></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </>
        )}

        {/* REGISTER NEW LOG — Sales/QC always; also a bespoke "full access"
            Viewer (canManageLogs), who otherwise keeps the read-only Viewer
            dashboard below rather than switching to the Sales/QC one. */}
        {canCreateLogs && (
          <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm mb-8">
            <div className="border-b border-slate-100 dark:border-ink-700 pb-3 mb-5 flex justify-between items-center">
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">
                  Register New Log ({user?.role === 'QUALITY_CONTROL' ? 'Ironing' : 'Washing'})
                </h2>
                {user?.branch ? (
                  <span className="text-xs px-3 py-1 bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-ink-300 rounded-lg font-semibold border border-slate-200 dark:border-ink-600">
                    Branch: {currentBranch}
                  </span>
                ) : (
                  <select
                    value={logFormBranch}
                    onChange={(e) => setLogFormBranch(e.target.value)}
                    className="text-xs px-3 py-1 bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-ink-300 rounded-lg font-semibold border border-slate-200 dark:border-ink-600 focus:outline-none focus:ring-2 focus:ring-brand-500 cursor-pointer"
                  >
                    <option value="HQ">Branch: HQ</option>
                    <option value="KM5">Branch: KM5</option>
                  </select>
                )}
              </div>

              <form onSubmit={handleSubmitLog} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">1. Order ID</label>
                  <input
                    type="number"
                    required
                    placeholder="E.g. 1024"
                    value={formData.orderId}
                    onChange={(e) => setFormData({ ...formData, orderId: e.target.value })}
                    className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">2. Quantity</label>
                  <input
                    type="number"
                    required
                    placeholder="E.g. 12"
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                    className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">3. Date (today only)</label>
                  <input
                    type="date"
                    required
                    disabled
                    value={formData.date}
                    className="w-full border border-slate-200 dark:border-ink-600 rounded-xl p-2.5 text-sm bg-slate-100 dark:bg-ink-700 text-slate-500 dark:text-ink-400 cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">4. Assigned By</label>
                  <select
                    required
                    value={formData.registrarId}
                    onChange={(e) => setFormData({ ...formData, registrarId: e.target.value })}
                    className="w-full border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer"
                  >
                    {registrars.length === 0 && <option value="">No one found — add one first</option>}
                    {registrars.map((reg) => (
                      <option key={reg.id} value={reg.id}>
                        {reg.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">5. Shift</label>
                  <select
                    value={formData.shift}
                    onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                    className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer"
                  >
                    <option value="SHIFT_1">SHIFT 1</option>
                    <option value="SHIFT_2">SHIFT 2</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">6. Staff Member ({currentBranch})</label>
                  <select
                    required
                    value={formData.employeeId}
                    onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                    className="w-full border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer"
                  >
                    {employees.length === 0 && <option value="">No employees found — add one first</option>}
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">7. Duration (Min) — optional</label>
                  <input
                    type="number"
                    placeholder="Leave blank if not known yet"
                    value={formData.durationMinutes}
                    onChange={(e) => setFormData({ ...formData, durationMinutes: e.target.value })}
                    className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>

                <div className="md:col-span-2 lg:col-span-4 flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex items-center gap-2 px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold transition disabled:opacity-50"
                  >
                    <Send size={16} />
                    <span>{submitting ? 'Saving...' : 'Save Log'}</span>
                  </button>
                </div>
              </form>
          </div>
        )}

        {/* STAFF (SALES / QUALITY CONTROL) DASHBOARD */}
        {user?.role !== 'ADMIN' && user?.role !== 'VIEWER' && (
          <div className="space-y-8">
            {/* MY LOGS PERSONAL STATS */}
            {myLogsData.staffName && (
              <div className="bg-gradient-to-br from-brand-800 to-brand-900 text-white rounded-2xl p-6 shadow-md border border-brand-800/50 space-y-4">
                <div className="flex items-center gap-3 border-b border-brand-700/50 pb-3">
                  <UserCheck className="text-brand-300" size={24} />
                  <div>
                    <h2 className="text-lg font-bold">Personal Work Report ({myLogsData.staffName})</h2>
                    <p className="text-xs text-brand-200">Personal summary of logs handled under your account</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/10">
                    <p className="text-xs font-medium text-brand-200">Total Items</p>
                    <h4 className="text-2xl font-extrabold text-white mt-1">{myLogsData.totalQuantity} Pcs</h4>
                  </div>
                  <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/10">
                    <p className="text-xs font-medium text-brand-200">Total Duration</p>
                    <h4 className="text-2xl font-extrabold text-brand-300 mt-1">{myLogsData.totalDuration} Min</h4>
                  </div>
                  <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/10">
                    <p className="text-xs font-medium text-brand-200">Orders Processed</p>
                    <h4 className="text-2xl font-extrabold text-emerald-400 mt-1">{myLogsData.totalOrdersHandled} Orders</h4>
                  </div>
                </div>
              </div>
            )}

            {/* STAFF SUMMARY — visible to SALES / QUALITY_CONTROL, scoped to their own branch & department.
                Always today's report — only Admin can browse other dates. */}
            <StaffSummaryReport
              staffSummary={staffSummary}
              title={`${user?.branch ? currentBranch : 'KM5 & HQ'} Branch Report — Today (${currentDept === 'IRONING' ? 'Ironing' : 'Washing'})`}
              subtitle={`How everyone${user?.branch ? ' in your branch' : ''} is performing today`}
              showBranchColumn={!user?.branch}
            />

            {/* LOGS LIST FOR STAFF */}
            <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm">
              <h3 className="text-md font-bold text-slate-800 dark:text-white mb-4">
                Today's Logs — {user?.branch ? `${currentBranch} Branch` : 'KM5 & HQ'} ({user?.role === 'QUALITY_CONTROL' ? 'Ironing' : 'Washing'})
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase">
                      <th className="py-3 px-2">Order ID</th>
                      {!user?.branch && <th className="py-3 px-2">Branch</th>}
                      <th className="py-3 px-2">Staff</th>
                      <th className="py-3 px-2">Qty</th>
                      <th className="py-3 px-2">Duration (Min)</th>
                      <th className="py-3 px-2">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.length === 0 ? (
                      <tr>
                        <td colSpan={user?.branch ? 5 : 6} className="text-center py-6 text-slate-400 dark:text-ink-500">
                          No logs registered today for {user?.branch ? `${currentBranch} branch` : 'KM5 & HQ'} yet.
                        </td>
                      </tr>
                    ) : (
                      groupLogsByStaff(logs).flatMap((group) =>
                        group.orders.map((item, idx) => (
                          <tr key={item.id} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700/40">
                            <td className="py-3 px-2 font-extrabold text-slate-900 dark:text-white text-base">
                              #{item.orderId}
                              {duplicateOrderKeys.has(`${item.orderId}|${item.department}|${item.branch}`) && (
                                <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-600 border border-red-200 align-middle">
                                  Duplicate
                                </span>
                              )}
                            </td>
                            {!user?.branch && (
                              <td className="py-3 px-2 text-slate-600 dark:text-ink-300">{item.branch}</td>
                            )}
                            {idx === 0 && (
                              <td className="py-3 px-2 align-top" rowSpan={group.orders.length}>
                                {group.staffName}
                                {group.orders.length > 1 && (
                                  <span className="ml-1.5 text-[11px] font-semibold text-brand-600 bg-brand-50 px-1.5 py-0.5 rounded-full">
                                    {group.orders.length} orders
                                  </span>
                                )}
                              </td>
                            )}
                            <td className="py-3 px-2">
                              <span className="inline-flex items-center justify-center min-w-[2.5rem] px-3 py-1.5 rounded-lg bg-emerald-50 border-2 border-emerald-200 text-emerald-700 font-extrabold text-lg">
                                {item.quantity}
                              </span>
                            </td>
                            <td className="py-3 px-2 font-medium">
                              {item.durationMinutes != null ? `${item.durationMinutes} Min` : (
                                <span className="text-slate-400 dark:text-ink-500 italic">Not set</span>
                              )}
                            </td>
                            <td className="py-3 px-2">
                              {item.date !== todayStr ? (
                                <span className="text-[11px] text-slate-400 dark:text-ink-500 italic">Locked</span>
                              ) : (
                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={() => openEditOrderModal(item)}
                                    className="p-1 text-slate-400 dark:text-ink-500 hover:text-brand-600 dark:hover:text-brand-400 rounded"
                                    title="Edit Order"
                                  >
                                    <Edit2 size={16} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteLog(item.id)}
                                    className="p-1 text-slate-400 dark:text-ink-500 hover:text-red-600 dark:hover:text-red-400 rounded"
                                    title="Delete Log"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))
                      )
                    )}
                  </tbody>
                  {logs.length > 0 && (
                    <tfoot className="bg-slate-100/80 dark:bg-ink-700/60 font-bold border-t border-slate-300 dark:border-ink-600">
                      <tr>
                        <td colSpan="2" className="py-3 px-2 text-slate-800 dark:text-white">Total ({logs.length} Orders):</td>
                        <td className="py-3 px-2 text-emerald-700">{logsTotals.totalQuantity} Pcs</td>
                        <td className="py-3 px-2 text-brand-800">{logsTotals.totalMinutes} Min</td>
                        <td></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>
        )}

        {/* VIEWER DASHBOARD — read-only, own date range (defaults to today).
            Combined (both depts) if no department is assigned, otherwise
            scoped to just one. */}
        {user?.role === 'VIEWER' && (
          <div className="space-y-8">
            <style>{`
              @media print {
                aside, .no-print { display: none !important; }
                main { margin: 0 !important; padding: 0 !important; width: 100% !important; }
                body { background: #fff !important; }
              }
            `}</style>
            <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300 rounded-xl border border-brand-100 dark:border-brand-700">
                  <Users size={22} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-800 dark:text-white">
                    {branchLabel} {user?.canManageLogs ? '' : '— Read-Only View'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-ink-400">
                    You can {user?.canManageLogs ? 'view and manage' : 'view'} {user?.department ? (user.department === 'IRONING' ? 'Ironing' : 'Washing') : 'Washing and Ironing'} activity for {branchLabel}.{user?.canManageLogs ? '' : ' Viewing only — no changes can be made.'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => window.print()}
                className="no-print flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl px-4 py-2 text-sm font-medium transition shrink-0"
              >
                <Printer size={16} /> Print / Save as PDF
              </button>
              <div className="no-print flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2">
                <Calendar size={15} className="text-brand-500 dark:text-brand-400 shrink-0" />
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400 dark:text-ink-500 uppercase tracking-wide">From</span>
                  <input
                    type="date"
                    value={viewerDateFrom}
                    onChange={(e) => setViewerDateFrom(e.target.value)}
                    className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none"
                  />
                </div>
                <span className="w-3 h-px bg-slate-300 dark:bg-ink-600" />
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400 dark:text-ink-500 uppercase tracking-wide">To</span>
                  <input
                    type="date"
                    value={viewerDateTo}
                    onChange={(e) => setViewerDateTo(e.target.value)}
                    className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none"
                  />
                </div>
                {(viewerDateFrom || viewerDateTo) && (
                  <button
                    onClick={() => { setViewerDateFrom(''); setViewerDateTo(''); }}
                    title="Clear date range — show all dates"
                    className="text-slate-400 dark:text-ink-500 hover:text-red-500 transition ml-1"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

            {/* STAFF FILTER — narrow everything below to one person's complete record */}
            <div className="no-print bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-4 shadow-sm flex items-center gap-3">
              <Users size={15} className="text-brand-500 dark:text-brand-400 shrink-0" />
              <span className="text-[11px] font-semibold text-slate-400 dark:text-ink-500 uppercase tracking-wide">Staff</span>
              <select
                value={viewerStaffFilter}
                onChange={(e) => setViewerStaffFilter(e.target.value)}
                className="bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="">Everyone</option>
                {[...new Set(staffSummary.map((s) => s.staffName))].sort().map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
              {viewerStaffFilter && (
                <button
                  onClick={() => setViewerStaffFilter('')}
                  title="Clear — show everyone again"
                  className="text-slate-400 dark:text-ink-500 hover:text-red-500 transition"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            {/* STAFF SUMMARY — scoped to assigned department (or both), with its own date range */}
            <StaffSummaryReport
              staffSummary={viewerStaffFilter ? staffSummary.filter((s) => s.staffName === viewerStaffFilter) : staffSummary}
              title={viewerStaffFilter ? `${viewerStaffFilter} — Full Report` : `${branchLabel} Report`}
              subtitle={viewerStaffFilter ? `Everything logged under ${viewerStaffFilter} in this date range` : `How everyone is performing${user?.department ? '' : ' (Washing & Ironing)'}`}
              showBranchColumn={!user?.branch}
              showChart={false}
            />

            {/* LOGS — no actions */}
            <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm">
              <h3 className="text-md font-bold text-slate-800 dark:text-white mb-4">
                Logs — {viewerStaffFilter || `${branchLabel}`} ({user?.department ? (user.department === 'IRONING' ? 'Ironing' : 'Washing') : 'Washing & Ironing'})
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase">
                      <th className="py-3 px-2">Order ID</th>
                      {!user?.department && <th className="py-3 px-2">Department</th>}
                      {!user?.branch && <th className="py-3 px-2">Branch</th>}
                      <th className="py-3 px-2">Staff</th>
                      <th className="py-3 px-2">Qty</th>
                      <th className="py-3 px-2">Duration (Min)</th>
                      {user?.canManageLogs && <th className="py-3 px-2">Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {(viewerStaffFilter ? logs.filter((l) => l.staffName === viewerStaffFilter) : logs).length === 0 ? (
                      <tr>
                        <td colSpan={(user?.department ? 4 : 5) + (user?.branch ? 0 : 1) + (user?.canManageLogs ? 1 : 0)} className="text-center py-6 text-slate-400 dark:text-ink-500">
                          No logs found for {viewerStaffFilter || branchLabel} in this date range.
                        </td>
                      </tr>
                    ) : (
                      groupLogsByStaff(viewerStaffFilter ? logs.filter((l) => l.staffName === viewerStaffFilter) : logs).flatMap((group) =>
                        group.orders.map((item, idx) => (
                          <tr key={item.id} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700/40">
                            <td className="py-3 px-2 font-extrabold text-slate-900 dark:text-white text-base">
                              #{item.orderId}
                              {duplicateOrderKeys.has(`${item.orderId}|${item.department}|${item.branch}`) && (
                                <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-600 border border-red-200 align-middle">
                                  Duplicate
                                </span>
                              )}
                            </td>
                            {!user?.department && (
                              <td className="py-3 px-2">
                                <span
                                  className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                                    item.department === 'IRONING'
                                      ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                                      : 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                                  }`}
                                >
                                  {item.department}
                                </span>
                              </td>
                            )}
                            {!user?.branch && (
                              <td className="py-3 px-2 text-slate-600 dark:text-ink-300">{item.branch}</td>
                            )}
                            {idx === 0 && (
                              <td className="py-3 px-2 align-top" rowSpan={group.orders.length}>
                                {group.staffName}
                                {group.orders.length > 1 && (
                                  <span className="ml-1.5 text-[11px] font-semibold text-brand-600 bg-brand-50 px-1.5 py-0.5 rounded-full">
                                    {group.orders.length} orders
                                  </span>
                                )}
                              </td>
                            )}
                            <td className="py-3 px-2">
                              <span className="inline-flex items-center justify-center min-w-[2.5rem] px-3 py-1.5 rounded-lg bg-emerald-50 border-2 border-emerald-200 text-emerald-700 font-extrabold text-lg">
                                {item.quantity}
                              </span>
                            </td>
                            <td className="py-3 px-2 font-medium">
                              {item.durationMinutes != null ? `${item.durationMinutes} Min` : (
                                <span className="text-slate-400 dark:text-ink-500 italic">Not set</span>
                              )}
                            </td>
                            {user?.canManageLogs && (
                              <td className="py-3 px-2">
                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={() => openEditOrderModal(item)}
                                    className="p-1 text-slate-400 dark:text-ink-500 hover:text-brand-600 dark:hover:text-brand-400 rounded"
                                    title="Edit Order"
                                  >
                                    <Edit2 size={16} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteLog(item.id)}
                                    className="p-1 text-slate-400 dark:text-ink-500 hover:text-red-600 dark:hover:text-red-400 rounded"
                                    title="Delete Log"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        ))
                      )
                    )}
                  </tbody>
                  {logs.length > 0 && (
                    <tfoot className="bg-slate-100/80 dark:bg-ink-700/60 font-bold border-t border-slate-300 dark:border-ink-600">
                      <tr>
                        <td colSpan={user?.department ? 2 : 3} className="py-3 px-2 text-slate-800 dark:text-white">Total ({logs.length} Orders):</td>
                        <td className="py-3 px-2 text-emerald-700">{logsTotals.totalQuantity} Pcs</td>
                        <td className="py-3 px-2 text-brand-800">{logsTotals.totalMinutes} Min</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* EDIT ORDER MODAL */}
      {editingOrderLog && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-ink-800 rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <h2 className="text-xl font-bold text-slate-800 dark:text-white">
              Edit Order #{editingOrderLog.orderId}
            </h2>
            <form onSubmit={handleSaveOrderEdit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">Order ID</label>
                  <input
                    type="number"
                    required
                    value={editOrderForm.orderId}
                    onChange={(e) => setEditOrderForm({ ...editOrderForm, orderId: e.target.value })}
                    className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">Quantity</label>
                  <input
                    type="number"
                    required
                    value={editOrderForm.quantity}
                    onChange={(e) => setEditOrderForm({ ...editOrderForm, quantity: e.target.value })}
                    className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">Shift</label>
                  <select
                    value={editOrderForm.shift}
                    onChange={(e) => setEditOrderForm({ ...editOrderForm, shift: e.target.value })}
                    className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  >
                    <option value="SHIFT_1">SHIFT 1</option>
                    <option value="SHIFT_2">SHIFT 2</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">Duration (Min) — optional</label>
                  <input
                    type="number"
                    placeholder="Leave blank if not known yet"
                    value={editOrderForm.durationMinutes}
                    onChange={(e) => setEditOrderForm({ ...editOrderForm, durationMinutes: e.target.value })}
                    className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">Staff Member</label>
                <select
                  required
                  value={editOrderForm.employeeId}
                  onChange={(e) => setEditOrderForm({ ...editOrderForm, employeeId: e.target.value })}
                  className="w-full border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer"
                >
                  {editOrderEmployees.length === 0 && <option value="">Loading employees…</option>}
                  {editOrderEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeEditOrderModal}
                  className="px-4 py-2 border border-slate-300 dark:border-ink-600 rounded-lg text-sm font-medium text-slate-600 dark:text-ink-300 hover:bg-slate-50 dark:hover:bg-ink-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingOrderEdit}
                  className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
                >
                  {savingOrderEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
