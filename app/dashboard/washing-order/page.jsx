'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import API from '@/lib/api';
import { Loader2, Send, WashingMachine, Calendar, X, Edit2, Trash2, Search } from 'lucide-react';
import { groupLogsByDate } from '@/lib/logsDisplay';
import { findDuplicateOrderKeys, duplicateKey } from '@/lib/duplicates';
import StaffSummaryReport from '@/components/StaffSummaryReport';

// Dedicated entry page for a "full access" Viewer (canManageLogs) — kept
// separate from Branch Overview (/dashboard), which stays a pure read-only
// view (Daily Totals, Logs, Staff Summary) for EVERY order in the branch.
// Only 3 things are ever entered here: Order ID, Quantity, who washed/
// ironed it — no Branch picker (derived from the chosen employee) and no
// Assigned By picker (recorded under this account's own name server-side).
// Below the form is this account's own dedicated report — a running
// pieces-per-day calculator scoped ONLY to orders entered through this
// page (never earns commission — see getCommissionCountedIds in
// lib/duplicates.js), kept separate from Branch Overview's combined totals.
export default function WashingOrderPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [employees, setEmployees] = useState([]);
  const [orderId, setOrderId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const todayStr = new Date().toISOString().split('T')[0];
  const [dateFrom, setDateFrom] = useState(todayStr);
  const [dateTo, setDateTo] = useState(todayStr);
  const [ownLogs, setOwnLogs] = useState([]);
  const [reportLoading, setReportLoading] = useState(false);

  // The order currently open in the Edit modal — null when closed. Backend
  // already allows this account (canManageLogs) to edit/delete any order in
  // its own branch/department (null = both), any date — see
  // app/api/logs/[id]/route.js. Only Order ID/Quantity/Staff are editable,
  // matching the 3 fields this page itself ever collects.
  const [editingLog, setEditingLog] = useState(null);
  const [editForm, setEditForm] = useState({ orderId: '', quantity: '', employeeId: '' });
  const [editEmployees, setEditEmployees] = useState([]);
  const [savingEdit, setSavingEdit] = useState(false);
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
      if (parsedUser.role !== 'VIEWER' || !parsedUser.canManageLogs) {
        router.push('/dashboard');
        return;
      }
      setUser(parsedUser);
    }
    setAuthLoading(false);
  }, [router]);

  const fetchEmployees = useCallback(async () => {
    if (!user) return;
    try {
      // A cross-branch Viewer (branch === null) sees employees from both
      // HQ and KM5 — the branch comes from whichever one is picked here.
      const branchParam = user.branch || '';
      const res = await API.get(`/employees?branch=${branchParam}&department=${user.department || ''}`);
      setEmployees(res.data || []);
    } catch (err) {
      console.error('Failed to load employees:', err);
    }
  }, [user]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  // This account's own report — fetches every log in its branch/department
  // scope, same as Branch Overview does, then narrows it down client-side to
  // just the ones this page itself created (isWashingOrderEntry — see
  // app/api/logs/route.js — and recorded under this account's own name;
  // an Approver-approved STAFF request also has no registrarId, so that
  // alone isn't a safe filter here).
  const fetchOwnLogs = useCallback(async () => {
    if (!user) return;
    setReportLoading(true);
    try {
      const branchParam = user.branch || '';
      const dateParams = `&dateFrom=${dateFrom || ''}&dateTo=${dateTo || ''}`;
      let combined;
      if (!user.department) {
        const [washingRes, ironingRes] = await Promise.all([
          API.get(`/logs/washing?branch=${branchParam}${dateParams}`),
          API.get(`/logs/ironing?branch=${branchParam}${dateParams}`),
        ]);
        combined = [...(washingRes.data || []), ...(ironingRes.data || [])];
      } else {
        const endpoint = user.department === 'IRONING' ? '/logs/ironing' : '/logs/washing';
        const res = await API.get(`${endpoint}?branch=${branchParam}${dateParams}`);
        combined = res.data || [];
      }
      setOwnLogs(combined.filter((log) => log.isWashingOrderEntry));
    } catch (err) {
      console.error('Failed to load own report:', err);
    } finally {
      setReportLoading(false);
    }
  }, [user, dateFrom, dateTo]);

  useEffect(() => {
    fetchOwnLogs();
  }, [fetchOwnLogs]);

  // Per-day breakdown, same shape as Branch Overview's Daily Totals — a
  // cross-branch account (branch === null) gets one row per date PER
  // branch so HQ/KM5 totals are never silently mixed together.
  const dailyTotals = useMemo(() => {
    if (!user?.branch) {
      const map = new Map();
      ownLogs.forEach((log) => {
        const key = `${log.date}|${log.branch}`;
        if (!map.has(key)) map.set(key, { date: log.date, branch: log.branch, orders: [] });
        map.get(key).orders.push(log);
      });
      return Array.from(map.values())
        .sort((a, b) => (a.date === b.date ? a.branch.localeCompare(b.branch) : a.date < b.date ? 1 : -1))
        .map((group) => ({
          date: group.date,
          branch: group.branch,
          totalOrders: group.orders.length,
          totalQuantity: group.orders.reduce((sum, o) => sum + Number(o.quantity || 0), 0),
        }));
    }
    return groupLogsByDate(ownLogs).map((group) => ({
      date: group.date,
      totalOrders: group.orders.length,
      totalQuantity: group.orders.reduce((sum, o) => sum + Number(o.quantity || 0), 0),
    }));
  }, [ownLogs, user?.branch]);

  // Individual orders, newest first — the Order ID list behind the Daily
  // Totals above.
  const sortedOwnLogs = useMemo(
    () => [...ownLogs].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    [ownLogs]
  );

  // Orders sharing the same orderId + department + branch among THIS
  // page's own entries only — never mixed with Sales/QC/STAFF orders (see
  // lib/duplicates.js's isWashingOrderEntry discriminator).
  const duplicateOrderKeys = useMemo(() => findDuplicateOrderKeys(ownLogs), [ownLogs]);

  // Per-staff breakdown — e.g. "Qasim washed this many orders" — within
  // this page's own entries and the selected date range, so every staff
  // member's own share of the washing orders can be seen on its own.
  const staffSummary = useMemo(() => {
    const map = new Map();
    ownLogs.forEach((log) => {
      const key = log.employeeId || log.staffName;
      if (!map.has(key)) {
        map.set(key, {
          staffName: log.staffName,
          department: log.department,
          branch: log.branch,
          totalQuantity: 0,
          totalOrdersHandled: 0,
          totalDuration: 0,
        });
      }
      const entry = map.get(key);
      entry.totalQuantity += Number(log.quantity || 0);
      entry.totalOrdersHandled += 1;
      entry.totalDuration += Number(log.durationMinutes || 0);
    });
    return Array.from(map.values());
  }, [ownLogs]);

  const filteredOwnLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedOwnLogs;
    return sortedOwnLogs.filter(
      (log) => String(log.orderId || '').toLowerCase().includes(q) || log.staffName.toLowerCase().includes(q)
    );
  }, [sortedOwnLogs, search]);

  const openEditModal = async (log) => {
    setEditingLog(log);
    setEditForm({ orderId: log.orderId, quantity: log.quantity, employeeId: log.employeeId || '' });
    try {
      const res = await API.get(`/employees?branch=${log.branch}&department=${log.department}`);
      setEditEmployees(res.data || []);
    } catch {
      setEditEmployees([]);
    }
  };

  const closeEditModal = () => {
    setEditingLog(null);
    setEditEmployees([]);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingLog) return;

    setSavingEdit(true);
    try {
      await API.patch(`/logs/${editingLog.id}`, {
        orderId: Number(editForm.orderId),
        quantity: Number(editForm.quantity),
        employeeId: editForm.employeeId,
      });
      closeEditModal();
      fetchOwnLogs();
    } catch (err) {
      alert(err.response?.data?.message || 'An error occurred while saving the order');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (logId) => {
    if (!confirm('Are you sure you want to delete this order? This action cannot be undone.')) return;
    try {
      await API.delete(`/logs/${logId}`);
      fetchOwnLogs();
    } catch (err) {
      alert(err.response?.data?.message || 'An error occurred while deleting the order');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!employeeId) {
      setError(`Please select who ${user?.department === 'IRONING' ? 'ironed' : 'washed'} it`);
      return;
    }

    setSubmitting(true);
    try {
      const selectedBranch = employees.find((emp) => emp.id === employeeId)?.branch;
      await API.post('/logs', {
        orderId,
        quantity,
        employeeId,
        ...(user.branch ? {} : { branch: selectedBranch }),
      });
      setOrderId('');
      setQuantity('');
      setEmployeeId('');
      fetchOwnLogs();
      alert('Order saved successfully!');
    } catch (err) {
      setError(err.response?.data?.message || 'An error occurred while saving the order');
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="p-10 flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-ink-500">
        <Loader2 size={28} className="animate-spin text-brand-500 dark:text-brand-400" />
        <span className="text-sm font-medium">Loading...</span>
      </div>
    );
  }

  const label = user?.department === 'IRONING' ? 'Ironing' : 'Washing';

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">{label} Order</h1>
        <p className="text-sm text-gray-500 dark:text-ink-400">
          Register a new order — Order ID, Quantity, and who {user?.department === 'IRONING' ? 'ironed' : 'washed'} it.
        </p>
      </div>

      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-3 border-b border-slate-100 dark:border-ink-700 pb-4 mb-5">
          <div className="p-2.5 bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-300 rounded-xl border border-brand-100 dark:border-brand-700">
            <WashingMachine size={20} />
          </div>
          <h2 className="text-lg font-bold text-slate-800 dark:text-white">New {label} Order</h2>
        </div>

        {error && (
          <div className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">1. Order ID</label>
            <input
              type="number"
              required
              placeholder="E.g. 1024"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">2. Quantity</label>
            <input
              type="number"
              required
              placeholder="E.g. 12"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">
              3. Who {user?.department === 'IRONING' ? 'ironed' : 'washed'} it
            </label>
            <select
              required
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer"
            >
              <option value="">Select staff member...</option>
              {employees.length === 0 && <option value="" disabled>No employees found</option>}
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}{!user?.branch ? ` — ${emp.branch}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold transition disabled:opacity-50"
            >
              <Send size={16} />
              <span>{submitting ? 'Saving...' : 'Save Order'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* OWN REPORT — a dedicated pieces-per-day calculator for only the
          orders entered on this page (never mixed with Sales/QC-registered
          orders, and never a commission figure — see lib/duplicates.js). */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-ink-700 pb-4 mb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-white">{label} Order Report</h2>
            <p className="text-xs text-slate-500 dark:text-ink-400">
              Only orders entered on this page — total pieces and orders per day. Not mixed with Branch Overview&apos;s combined totals, and never a commission figure.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2">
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
                title="Clear date range — show all dates"
                className="text-slate-400 dark:text-ink-500 hover:text-red-500 transition ml-1"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase">
                <th className="py-3 px-2">Date</th>
                {!user?.branch && <th className="py-3 px-2">Branch</th>}
                <th className="py-3 px-2 text-right">Total Orders</th>
                <th className="py-3 px-2 text-right">Total Pcs</th>
              </tr>
            </thead>
            <tbody>
              {reportLoading ? (
                <tr>
                  <td colSpan={user?.branch ? 3 : 4} className="text-center py-6 text-slate-400 dark:text-ink-500">
                    Loading...
                  </td>
                </tr>
              ) : dailyTotals.length === 0 ? (
                <tr>
                  <td colSpan={user?.branch ? 3 : 4} className="text-center py-6 text-slate-400 dark:text-ink-500">
                    No orders found in this date range.
                  </td>
                </tr>
              ) : (
                dailyTotals.map((day) => (
                  <tr key={`${day.date}|${day.branch || ''}`} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700/40">
                    <td className="py-3 px-2 font-semibold text-slate-800 dark:text-white">{day.date}</td>
                    {!user?.branch && (
                      <td className="py-3 px-2">
                        <span className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-ink-300 border border-slate-200 dark:border-ink-600">
                          {day.branch}
                        </span>
                      </td>
                    )}
                    <td className="py-3 px-2 text-right">
                      <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-brand-50 dark:bg-brand-900/30 border-2 border-brand-200 dark:border-brand-700 text-brand-700 dark:text-brand-300 font-extrabold text-base">
                        {day.totalOrders} Orders
                      </span>
                    </td>
                    <td className="py-3 px-2 text-right">
                      <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 border-2 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 font-extrabold text-base">
                        {day.totalQuantity} Pcs
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ORDERS — the individual Order ID list behind the Daily Totals above */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-md font-bold text-slate-800 dark:text-white">{label} Orders</h3>
          {ownLogs.length > 0 && (
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2 min-w-[200px]">
              <Search size={15} className="text-slate-400 dark:text-ink-500 shrink-0" />
              <input
                type="text"
                placeholder="Search by order ID or staff..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none w-full"
              />
              {search && (
                <button onClick={() => setSearch('')} className="text-slate-400 dark:text-ink-500 hover:text-red-500 transition shrink-0">
                  <X size={15} />
                </button>
              )}
            </div>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase">
                <th className="py-3 px-2">Order ID</th>
                <th className="py-3 px-2">Date</th>
                {!user?.branch && <th className="py-3 px-2">Branch</th>}
                <th className="py-3 px-2">Who {user?.department === 'IRONING' ? 'ironed' : 'washed'} it</th>
                <th className="py-3 px-2 text-right">Qty</th>
                <th className="py-3 px-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {reportLoading ? (
                <tr>
                  <td colSpan={user?.branch ? 5 : 6} className="text-center py-6 text-slate-400 dark:text-ink-500">
                    Loading...
                  </td>
                </tr>
              ) : filteredOwnLogs.length === 0 ? (
                <tr>
                  <td colSpan={user?.branch ? 5 : 6} className="text-center py-6 text-slate-400 dark:text-ink-500">
                    {sortedOwnLogs.length === 0 ? 'No orders found in this date range.' : `No orders match "${search}".`}
                  </td>
                </tr>
              ) : (
                filteredOwnLogs.map((log) => (
                  <tr key={log.id} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700/40">
                    <td className="py-3 px-2 font-extrabold text-slate-900 dark:text-white text-base">
                      #{log.orderId}
                      {duplicateOrderKeys.has(duplicateKey(log)) && (
                        <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-600 border border-red-200 align-middle">
                          Duplicate
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-2 text-slate-600 dark:text-ink-300">{log.date}</td>
                    {!user?.branch && (
                      <td className="py-3 px-2">
                        <span className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-ink-300 border border-slate-200 dark:border-ink-600">
                          {log.branch}
                        </span>
                      </td>
                    )}
                    <td className="py-3 px-2 text-slate-700 dark:text-ink-200">{log.staffName}</td>
                    <td className="py-3 px-2 text-right">
                      <span className="inline-flex items-center justify-center min-w-[2.5rem] px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 border-2 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 font-extrabold text-base">
                        {log.quantity}
                      </span>
                    </td>
                    <td className="py-3 px-2">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEditModal(log)}
                          className="p-1 text-slate-400 dark:text-ink-500 hover:text-brand-600 dark:hover:text-brand-400 rounded"
                          title="Edit Order"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(log.id)}
                          className="p-1 text-slate-400 dark:text-ink-500 hover:text-red-600 dark:hover:text-red-400 rounded"
                          title="Delete Order"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* PER-STAFF BREAKDOWN — each staff member's own share of this page's
          orders within the selected date range (e.g. how much Qasim
          personally washed), never mixed with Sales/QC/STAFF totals and
          never a commission figure. */}
      {!reportLoading && (
        <StaffSummaryReport
          staffSummary={staffSummary}
          title={`${label} Order — Staff Breakdown`}
          subtitle="Each staff member's own share of the orders entered on this page, for the selected date range."
          showBranchColumn={!user?.branch}
        />
      )}

      {/* EDIT ORDER MODAL */}
      {editingLog && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-ink-800 rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <h2 className="text-xl font-bold text-slate-800 dark:text-white">
              Edit Order #{editingLog.orderId}
            </h2>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">Order ID</label>
                  <input
                    type="number"
                    required
                    value={editForm.orderId}
                    onChange={(e) => setEditForm({ ...editForm, orderId: e.target.value })}
                    className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">Quantity</label>
                  <input
                    type="number"
                    required
                    value={editForm.quantity}
                    onChange={(e) => setEditForm({ ...editForm, quantity: e.target.value })}
                    className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">
                  Who {user?.department === 'IRONING' ? 'ironed' : 'washed'} it
                </label>
                <select
                  required
                  value={editForm.employeeId}
                  onChange={(e) => setEditForm({ ...editForm, employeeId: e.target.value })}
                  className="w-full border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer"
                >
                  {editEmployees.length === 0 && <option value="">Loading employees…</option>}
                  {editEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="px-4 py-2 border border-slate-300 dark:border-ink-600 rounded-lg text-sm font-medium text-slate-600 dark:text-ink-300 hover:bg-slate-50 dark:hover:bg-ink-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
