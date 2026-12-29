'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import API from '@/lib/api';
import { Loader2, Hourglass, Check, X, Inbox, ClipboardList, Split, Undo2, Timer, Edit2, Trash2, AlertTriangle, Search, Printer } from 'lucide-react';
import { findDuplicateOrderKeys, duplicateKey } from '@/lib/duplicates';
import { groupLogsByStaff } from '@/lib/logsDisplay';
import StaffSummaryReport from '@/components/StaffSummaryReport';
import DateRangePicker from '@/components/DateRangePicker';

export default function PendingRequestsPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [todaysLogs, setTodaysLogs] = useState([]);
  const [staffSummary, setStaffSummary] = useState([]);
  const [reportLoading, setReportLoading] = useState(true);
  // Empty string = no bound. The backend defaults to today when neither is
  // set (see app/api/logs/washing|ironing|staff-summary/route.js), so this
  // table is still "Today's Logs" out of the box, with the option to browse
  // other dates.
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  // 'All' (the default) shows both branches combined — only offered to a
  // user who actually covers both (Admin, Reports Viewer, or a Supervisor
  // scoped to no single branch); see the Branch select below.
  const [branch, setBranch] = useState('All');

  // The request currently open in the Approve popup — null when closed.
  const [approvingRequest, setApprovingRequest] = useState(null);
  const [approveDuration, setApproveDuration] = useState('');
  const [approving, setApproving] = useState(false);

  // The request currently open in the Reject popup — null when closed.
  // A reason is required, kept in Rejected Requests (see
  // app/dashboard/rejected-requests/page.jsx) so a rejection is never a
  // silent disappearance.
  const [rejectingRequest, setRejectingRequest] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  // The order (pending or already-approved) currently open in the Edit
  // modal — null when closed. A pending request only exposes its own
  // fields (Order ID/Quantity/Shift/Split/Return), not Employee/Duration,
  // since those are set by the Approver separately when approving.
  const [editingOrderLog, setEditingOrderLog] = useState(null);
  const [editOrderForm, setEditOrderForm] = useState({ orderId: '', quantity: '', shift: 'SHIFT_1', employeeId: '', durationMinutes: '', isSplitOrder: false, isReturn: false });
  const [editOrderEmployees, setEditOrderEmployees] = useState([]);
  const [savingOrderEdit, setSavingOrderEdit] = useState(false);
  const [search, setSearch] = useState('');
  const [pendingSearch, setPendingSearch] = useState('');

  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    if (!storedToken) {
      router.push('/login');
      return;
    }
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      if (parsedUser.role !== 'APPROVER' && parsedUser.role !== 'SUPERVISOR' && parsedUser.role !== 'ADMIN' && parsedUser.role !== 'REPORTS_VIEWER') {
        router.push('/dashboard');
        return;
      }
      setUser(parsedUser);
    }
    setAuthLoading(false);
  }, [router]);

  // A Supervisor always covers both branches regardless of what's stored on
  // their own account (same as Admin/Reports Viewer) — see lib/branch.js.
  const coversBothBranches = !user?.branch || user?.role === 'SUPERVISOR';

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const branchParam = coversBothBranches && branch !== 'All' ? `&branch=${branch}` : '';
      const res = await API.get(`/logs/pending?dateFrom=${dateFrom || ''}&dateTo=${dateTo || ''}${branchParam}`);
      setRequests(res.data || []);
    } catch (err) {
      console.error('Failed to load pending requests:', err);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, branch, coversBothBranches]);

  useEffect(() => {
    if (user) fetchRequests();
  }, [user, fetchRequests]);

  const fetchReportData = useCallback(async () => {
    if (!user) return;
    setReportLoading(true);
    try {
      const dateParams = `&dateFrom=${dateFrom || ''}&dateTo=${dateTo || ''}`;
      // Admin/Reports Viewer have no single department (they see both
      // Washing and Ironing combined, same as the Viewer's Branch Overview
      // with no department assigned) — an Approver always has exactly one.
      let logsCombined;
      if (!user.department) {
        const [washingRes, ironingRes] = await Promise.all([
          API.get(`/logs/washing?${dateParams}`),
          API.get(`/logs/ironing?${dateParams}`),
        ]);
        logsCombined = [...(washingRes.data || []), ...(ironingRes.data || [])];
      } else {
        const endpoint = user.department === 'IRONING' ? '/logs/ironing' : '/logs/washing';
        const res = await API.get(`${endpoint}?${dateParams}`);
        logsCombined = res.data || [];
      }
      const summaryRes = await API.get(`/logs/staff-summary?department=${user.department || 'All'}${dateParams}`);
      // Washing Order entries (see app/dashboard/washing-order/page.jsx)
      // stay on that page's own report only — never shown here.
      setTodaysLogs(logsCombined.filter((log) => !log.isWashingOrderEntry));
      setStaffSummary(summaryRes.data || []);
    } catch (err) {
      console.error('Failed to load report data:', err);
    } finally {
      setReportLoading(false);
    }
  }, [user, dateFrom, dateTo]);

  useEffect(() => {
    if (user) fetchReportData();
  }, [user, fetchReportData]);

  // Reports Viewer gets the same full, all-branch visibility as Admin on
  // this page, but can't approve/reject or edit/delete — view-only, same
  // as its existing Financial Report / Print Reports access.
  const isReadOnly = user?.role === 'REPORTS_VIEWER';
  // An Approver's only removal action is Reject (on a pending request,
  // above) — deleting an already-approved order in Today's Logs is now
  // Admin-only (see the matching check in app/api/logs/[id]/route.js).
  const canDeleteApprovedLogs = user?.role === 'ADMIN';

  const filteredRequests = useMemo(() => {
    const q = pendingSearch.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter(
      (req) =>
        String(req.orderId || '').toLowerCase().includes(q) ||
        (req.employee?.name || req.staffName || '').toLowerCase().includes(q)
    );
  }, [requests, pendingSearch]);

  // When "From" is earlier than any pending request actually on file, the
  // table still (correctly) shows only the dates that exist — this note
  // says so explicitly instead of silently starting later than picked.
  const earliestPendingDate = useMemo(() => {
    if (requests.length === 0) return null;
    return requests.reduce((min, r) => (r.date < min ? r.date : min), requests[0].date);
  }, [requests]);
  const noDataBeforeNote = dateFrom && earliestPendingDate && dateFrom < earliestPendingDate ? earliestPendingDate : null;

  const duplicateOrderKeys = useMemo(() => findDuplicateOrderKeys(todaysLogs), [todaysLogs]);

  // Other logs already registered today sharing this pending request's
  // orderId/department/branch — shown as a warning in the Approve popup
  // so the Approver can see it's a duplicate, and who already registered
  // it, before confirming.
  const approveDuplicateMatches = useMemo(() => {
    if (!approvingRequest) return [];
    return todaysLogs.filter(
      (log) => log.id !== approvingRequest.id && duplicateKey(log) === duplicateKey(approvingRequest)
    );
  }, [approvingRequest, todaysLogs]);

  const filteredTodaysLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return todaysLogs;
    return todaysLogs.filter(
      (item) => String(item.orderId || '').toLowerCase().includes(q) || item.staffName.toLowerCase().includes(q)
    );
  }, [todaysLogs, search]);

  const logsTotals = useMemo(() => {
    return todaysLogs.reduce(
      (acc, item) => ({
        totalQuantity: acc.totalQuantity + Number(item.quantity || 0),
        totalMinutes: acc.totalMinutes + Number(item.durationMinutes || 0),
      }),
      { totalQuantity: 0, totalMinutes: 0 }
    );
  }, [todaysLogs]);

  // Counts for the selected date range (and search, where applicable) —
  // Pending from the list above, Split/Return counted across both Pending
  // and Today's Logs since either can be in either status.
  const overviewTotals = useMemo(
    () => ({
      totalPending: filteredRequests.length,
      totalSplit:
        requests.filter((r) => r.isSplitOrder).length + todaysLogs.filter((l) => l.isSplitOrder).length,
      totalReturn:
        requests.filter((r) => r.isReturn).length + todaysLogs.filter((l) => l.isReturn).length,
    }),
    [filteredRequests, requests, todaysLogs]
  );

  const openApprovePopup = (req) => {
    setApprovingRequest(req);
    setApproveDuration('');
  };

  const confirmApprove = async () => {
    if (approveDuration === '' || Number(approveDuration) < 0) return;
    setApproving(true);
    try {
      await API.patch(`/logs/${approvingRequest.id}/approve`, { durationMinutes: approveDuration });
      setApprovingRequest(null);
      fetchRequests();
    } catch (err) {
      alert(err.response?.data?.message || 'An error occurred while approving this request');
    } finally {
      setApproving(false);
    }
  };

  const openRejectPopup = (req) => {
    setRejectingRequest(req);
    setRejectReason('');
  };

  const confirmReject = async () => {
    if (!rejectReason.trim()) return;
    setRejecting(true);
    try {
      await API.delete(`/logs/${rejectingRequest.id}`, { data: { reason: rejectReason.trim() } });
      setRejectingRequest(null);
      fetchRequests();
    } catch (err) {
      alert(err.response?.data?.message || 'An error occurred while rejecting this request');
    } finally {
      setRejecting(false);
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
      isSplitOrder: Boolean(log.isSplitOrder),
      isReturn: Boolean(log.isReturn),
    });
    // A still-pending request has no Employee/Duration to edit here — those
    // only apply once it's approved — so skip loading the Employee picker.
    if (log.status !== 'PENDING') {
      try {
        const res = await API.get(`/employees?branch=${log.branch}&department=${log.department}`);
        setEditOrderEmployees(res.data || []);
      } catch {
        setEditOrderEmployees([]);
      }
    } else {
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

    const isPending = editingOrderLog.status === 'PENDING';
    const payload = isPending
      ? {
          orderId: Number(editOrderForm.orderId),
          quantity: Number(editOrderForm.quantity),
          shift: editOrderForm.shift,
          isSplitOrder: editOrderForm.isSplitOrder,
          isReturn: editOrderForm.isReturn,
        }
      : {
          orderId: Number(editOrderForm.orderId),
          quantity: Number(editOrderForm.quantity),
          shift: editOrderForm.shift,
          employeeId: editOrderForm.employeeId,
          durationMinutes: editOrderForm.durationMinutes === '' ? null : Number(editOrderForm.durationMinutes),
        };

    setSavingOrderEdit(true);
    try {
      await API.patch(`/logs/${editingOrderLog.id}`, payload);
      closeEditOrderModal();
      if (isPending) fetchRequests();
      else fetchReportData();
    } catch (err) {
      alert(err.response?.data?.message || 'An error occurred while saving the order');
    } finally {
      setSavingOrderEdit(false);
    }
  };

  const handleDeleteLog = async (logId) => {
    if (!confirm('Are you sure you want to delete this order? This action cannot be undone.')) return;
    try {
      await API.delete(`/logs/${logId}`);
      fetchReportData();
    } catch (err) {
      alert(err.response?.data?.message || 'An error occurred while deleting the order');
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

  const pendingDateRangeLabel = dateFrom || dateTo ? `${dateFrom || '…'} to ${dateTo || '…'}` : 'All dates';

  return (
    <div className="p-6 space-y-6">
      <style>{`
        .print-only { display: none; }
        @media print {
          aside, .no-print { display: none !important; }
          .print-only { display: block !important; }
          main { margin: 0 !important; padding: 0 !important; width: 100% !important; }
          body { background: #fff !important; }
          .print-page { box-shadow: none !important; border: none !important; padding: 0 !important; overflow: visible !important; }
          table { break-inside: auto; }
          tr { break-inside: avoid; }
        }
      `}</style>

      <div className="no-print space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Pending Requests</h1>
        <p className="text-sm text-gray-500 dark:text-ink-400">
          {isReadOnly
            ? 'Orders staff submitted themselves, awaiting Sales/QC review.'
            : 'Orders staff submitted themselves — approve to count them, or reject to send them back.'}
        </p>
      </div>

      {/* OVERVIEW — Pending from the list below, Split/Return across both
          Pending and Today's Logs; follows the same date range/search as
          each. */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 to-amber-600" />
          <div className="p-3 bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-900/40 dark:to-amber-800/40 text-amber-600 dark:text-amber-400 rounded-xl border border-amber-100 dark:border-amber-800">
            <Hourglass size={26} />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Total Pending</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{overviewTotals.totalPending}</h3>
          </div>
        </div>
        <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-400 to-blue-600" />
          <div className="p-3 bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/40 dark:to-blue-800/40 text-blue-600 dark:text-blue-400 rounded-xl border border-blue-100 dark:border-blue-800">
            <Split size={26} />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Total Split</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{overviewTotals.totalSplit}</h3>
          </div>
        </div>
        <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-purple-400 to-purple-600" />
          <div className="p-3 bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-900/40 dark:to-purple-800/40 text-purple-600 dark:text-purple-400 rounded-xl border border-purple-100 dark:border-purple-800">
            <Undo2 size={26} />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Total Return</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{overviewTotals.totalReturn}</h3>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <DateRangePicker
              from={dateFrom}
              to={dateTo}
              onChange={(f, t) => { setDateFrom(f); setDateTo(t); }}
            />
            {coversBothBranches && (
              <select
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer"
              >
                <option value="All">KM5 &amp; HQ</option>
                <option value="HQ">HQ only</option>
                <option value="KM5">KM5 only</option>
              </select>
            )}
          </div>
          {requests.length > 0 && (
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2 min-w-[200px]">
              <Search size={15} className="text-slate-400 dark:text-ink-500 shrink-0" />
              <input
                type="text"
                placeholder="Search by order ID or staff..."
                value={pendingSearch}
                onChange={(e) => setPendingSearch(e.target.value)}
                className="bg-transparent text-sm font-medium text-slate-700 dark:text-ink-200 focus:outline-none w-full"
              />
              {pendingSearch && (
                <button onClick={() => setPendingSearch('')} className="text-slate-400 dark:text-ink-500 hover:text-red-500 transition shrink-0">
                  <X size={15} />
                </button>
              )}
            </div>
          )}
          {filteredRequests.length > 0 && (
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl px-4 py-2 text-sm font-medium transition"
            >
              <Printer size={16} /> Print / Save as PDF
            </button>
          )}
        </div>

        {noDataBeforeNote && (
          <p className="text-xs text-slate-500 dark:text-ink-400 italic">
            No pending requests between {dateFrom} and {noDataBeforeNote} — showing from {noDataBeforeNote}, the earliest one on file.
          </p>
        )}

        {loading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-ink-500"><Loader2 size={28} className="animate-spin text-brand-500 dark:text-brand-400" /><span className="text-sm font-medium">Loading...</span></div>
        ) : filteredRequests.length === 0 ? (
          <div className="py-10 flex flex-col items-center gap-2 text-slate-400 dark:text-ink-500 text-sm">
            <Inbox size={28} className="text-slate-300 dark:text-ink-600" />
            {requests.length === 0
              ? (dateFrom || dateTo ? 'No pending requests in this date range.' : 'No pending requests right now.')
              : `No pending requests match "${pendingSearch}".`}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 bg-amber-50/60 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-900/40 rounded-xl p-3"
              >
                <div className="text-sm">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 mr-2 rounded-md text-[10px] font-bold uppercase bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400">
                    <Hourglass size={10} /> Pending
                  </span>
                  <span className="font-bold text-slate-800 dark:text-white">#{req.orderId}</span>
                  {req.isSplitOrder && (
                    <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-600 border border-blue-200 align-middle">
                      <Split size={10} /> Split
                    </span>
                  )}
                  {req.isReturn && (
                    <span
                      className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-600 border border-purple-200 align-middle"
                      title={req.originalStaffName ? `Original order entered by ${req.originalStaffName}` : undefined}
                    >
                      <Undo2 size={10} /> Return{req.originalStaffName ? ` (orig: ${req.originalStaffName})` : ''}
                    </span>
                  )}
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="font-medium text-slate-700 dark:text-ink-200">{req.employee?.name || req.staffName}</span>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="text-slate-500 dark:text-ink-400">{req.branch} / {req.department === 'IRONING' ? 'Ironing' : 'Washing'}</span>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="text-slate-500 dark:text-ink-400">{req.quantity} Pcs</span>
                  {req.durationMinutes != null && (
                    <>
                      <span className="mx-2 text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-ink-400">{req.durationMinutes} Min</span>
                    </>
                  )}
                </div>
                {!isReadOnly && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openEditOrderModal(req)}
                      className="p-1.5 text-slate-400 dark:text-ink-500 hover:text-brand-600 dark:hover:text-brand-400 rounded"
                      title="Edit Request"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      onClick={() => openApprovePopup(req)}
                      className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-3 py-1.5 text-xs font-semibold transition"
                    >
                      <Check size={14} /> Approve
                    </button>
                    <button
                      onClick={() => openRejectPopup(req)}
                      className="flex items-center gap-1 bg-slate-100 dark:bg-ink-700 hover:bg-red-50 dark:hover:bg-red-900/30 text-slate-600 dark:text-ink-300 hover:text-red-600 dark:hover:text-red-400 rounded-lg px-3 py-1.5 text-xs font-semibold transition"
                    >
                      <X size={14} /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-brand-50 to-brand-100 dark:from-brand-900/40 dark:to-brand-800/40 text-brand-600 dark:text-brand-300 rounded-xl border border-brand-100 dark:border-brand-700">
              <ClipboardList size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">
                {dateFrom || dateTo ? 'Logs' : "Today's Logs"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-ink-400">
                {user?.department === 'IRONING' ? 'Ironing' : 'Washing'} orders — edit or delete if needed.
              </p>
            </div>
          </div>
          <DateRangePicker
            from={dateFrom}
            to={dateTo}
            onChange={(f, t) => { setDateFrom(f); setDateTo(t); }}
            placeholder="Today"
          />
          {todaysLogs.length > 0 && (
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

        {reportLoading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-ink-500"><Loader2 size={28} className="animate-spin text-brand-500 dark:text-brand-400" /><span className="text-sm font-medium">Loading...</span></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase">
                  <th className="py-3 px-2">Order ID</th>
                  {!user?.branch && <th className="py-3 px-2">Branch</th>}
                  <th className="py-3 px-2">Staff</th>
                  <th className="py-3 px-2">Qty</th>
                  <th className="py-3 px-2">Duration (Min)</th>
                  <th className="py-3 px-2">Assigned By</th>
                  {!isReadOnly && <th className="py-3 px-2">Action</th>}
                </tr>
              </thead>
              <tbody>
                {filteredTodaysLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5 + (!user?.branch ? 1 : 0) + (!isReadOnly ? 1 : 0)} className="text-center py-6 text-slate-400 dark:text-ink-500">
                      {todaysLogs.length === 0
                        ? `No logs found${user?.branch ? ` for ${user.branch} branch` : ''} in this date range.`
                        : `No logs match "${search}".`}
                    </td>
                  </tr>
                ) : (
                  groupLogsByStaff(filteredTodaysLogs).flatMap((group) =>
                    group.orders.map((item, idx) => (
                      <tr key={item.id} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700/40">
                        <td className="py-3 px-2 font-extrabold text-slate-900 dark:text-white text-base">
                          #{item.orderId}
                          {duplicateOrderKeys.has(duplicateKey(item)) && (
                            <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-600 border border-red-200 align-middle">
                              Duplicate
                            </span>
                          )}
                          {item.isSplitOrder && (
                            <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-600 border border-blue-200 align-middle">
                              <Split size={10} /> Split
                            </span>
                          )}
                          {item.isReturn && (
                            <span
                              className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-600 border border-purple-200 align-middle"
                              title={item.originalStaffName ? `Original order entered by ${item.originalStaffName}` : undefined}
                            >
                              <Undo2 size={10} /> Return{item.originalStaffName ? ` (orig: ${item.originalStaffName})` : ''}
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
                        <td className="py-3 px-2 text-slate-500 dark:text-ink-400">{item.assignedBy}</td>
                        {!isReadOnly && (
                          <td className="py-3 px-2">
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => openEditOrderModal(item)}
                                className="p-1 text-slate-400 dark:text-ink-500 hover:text-brand-600 dark:hover:text-brand-400 rounded"
                                title="Edit Order"
                              >
                                <Edit2 size={16} />
                              </button>
                              {canDeleteApprovedLogs && (
                                <button
                                  onClick={() => handleDeleteLog(item.id)}
                                  className="p-1 text-slate-400 dark:text-ink-500 hover:text-red-600 dark:hover:text-red-400 rounded"
                                  title="Delete Order"
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )
                )}
              </tbody>
              {todaysLogs.length > 0 && (
                <tfoot className="bg-slate-100/80 dark:bg-ink-700/60 font-bold border-t border-slate-300 dark:border-ink-600">
                  <tr>
                    <td colSpan={!user?.branch ? 3 : 2} className="py-3 px-2 text-slate-800 dark:text-white">Total ({todaysLogs.length} Orders):</td>
                    <td className="py-3 px-2 text-emerald-700">{logsTotals.totalQuantity} Pcs</td>
                    <td className="py-3 px-2 text-brand-800">{logsTotals.totalMinutes} Min</td>
                    {!isReadOnly && <td></td>}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>

      {!reportLoading && (
        <StaffSummaryReport
          staffSummary={staffSummary}
          title={`${user?.branch || 'KM5 & HQ'} Branch Report — ${dateFrom || dateTo ? 'Selected Range' : 'Today'} (${user?.department ? (user.department === 'IRONING' ? 'Ironing' : 'Washing') : 'Washing & Ironing'})`}
          subtitle={`How everyone${user?.branch ? ' in your branch' : ''} is performing${dateFrom || dateTo ? '' : ' today'}`}
          showBranchColumn={!user?.branch}
        />
      )}
      </div>

      {/* PRINT-ONLY — just the still-pending requests (see the Print button
          above the Pending list), not Today's Logs or the Staff Summary. */}
      <div className="print-only print-page bg-white p-8 space-y-6 text-slate-800">
        <div>
          <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">Likenew Smart Laundry</p>
          <h1 className="text-2xl font-bold mt-1">Pending Requests</h1>
          <p className="text-sm text-slate-500 italic mt-1">
            {user?.branch ? `${user.branch} branch` : branch !== 'All' ? `${branch} branch` : 'Both branches'} — {pendingDateRangeLabel}
          </p>
        </div>
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-slate-100 text-left">
              <th className="p-2.5 border border-slate-200 font-semibold">Order ID</th>
              {!user?.branch && <th className="p-2.5 border border-slate-200 font-semibold">Branch / Dept</th>}
              <th className="p-2.5 border border-slate-200 font-semibold">Staff</th>
              <th className="p-2.5 border border-slate-200 font-semibold">Date</th>
              <th className="p-2.5 border border-slate-200 font-semibold text-right">Qty</th>
              <th className="p-2.5 border border-slate-200 font-semibold text-right">Duration (Min)</th>
            </tr>
          </thead>
          <tbody>
            {filteredRequests.map((req) => (
              <tr key={req.id}>
                <td className="p-2.5 border border-slate-200 font-bold">
                  #{req.orderId}{req.isSplitOrder ? ' (Split)' : ''}{req.isReturn ? ' (Return)' : ''}
                </td>
                {!user?.branch && (
                  <td className="p-2.5 border border-slate-200">
                    {req.branch} / {req.department === 'IRONING' ? 'Ironing' : 'Washing'}
                  </td>
                )}
                <td className="p-2.5 border border-slate-200">{req.employee?.name || req.staffName}</td>
                <td className="p-2.5 border border-slate-200">{req.date}</td>
                <td className="p-2.5 border border-slate-200 text-right">{req.quantity}</td>
                <td className="p-2.5 border border-slate-200 text-right">{req.durationMinutes ?? '—'}</td>
              </tr>
            ))}
            {filteredRequests.length === 0 && (
              <tr>
                <td colSpan={!user?.branch ? 6 : 5} className="p-4 text-center text-slate-500">No pending requests.</td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="text-sm font-bold">Total Pending: {filteredRequests.length}</p>
      </div>

      {/* EDIT ORDER MODAL */}
      {editingOrderLog && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-ink-800 rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <h2 className="text-xl font-bold text-slate-800 dark:text-white">
              {editingOrderLog.status === 'PENDING' ? 'Edit Request' : 'Edit Order'} #{editingOrderLog.orderId}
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
                {editingOrderLog.status !== 'PENDING' && (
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
                )}
              </div>

              {editingOrderLog.status === 'PENDING' ? (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-ink-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editOrderForm.isSplitOrder}
                      onChange={(e) => setEditOrderForm({ ...editOrderForm, isSplitOrder: e.target.checked })}
                      className="rounded border-slate-300 dark:border-ink-600 text-brand-600 focus:ring-brand-500"
                    />
                    This is a Split Order (shared with another staff member)
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-ink-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editOrderForm.isReturn}
                      onChange={(e) => setEditOrderForm({ ...editOrderForm, isReturn: e.target.checked })}
                      className="rounded border-slate-300 dark:border-ink-600 text-brand-600 focus:ring-brand-500"
                    />
                    This is a Return (same order coming back for rework)
                  </label>
                </div>
              ) : (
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
              )}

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

      {/* APPROVE POPUP — Duration is set here by the Approver, not the
          staff member (see app/api/logs/route.js); "Approved" stays
          disabled until it's filled in. */}
      {approvingRequest && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-ink-800 rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-xl border border-emerald-100 dark:border-emerald-800">
                <Check size={18} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">Approve #{approvingRequest.orderId}</h2>
                <p className="text-xs text-slate-500 dark:text-ink-400">
                  {approvingRequest.employee?.name || approvingRequest.staffName} · {approvingRequest.quantity} Pcs
                </p>
              </div>
            </div>

            {approveDuplicateMatches.length > 0 && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/10 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-red-700 dark:text-red-400">
                  <AlertTriangle size={14} /> Duplicate Order
                </div>
                <p className="text-xs text-red-600 dark:text-red-400">
                  Order #{approvingRequest.orderId} is already registered today by:
                </p>
                <ul className="text-xs text-red-700 dark:text-red-400 space-y-0.5 list-disc list-inside">
                  {approveDuplicateMatches.map((m) => (
                    <li key={m.id}>
                      <span className="font-semibold">{m.assignedBy}</span> — {m.staffName}, {m.quantity} Pcs
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">
                <Timer size={13} /> Duration (Min)
              </label>
              <input
                autoFocus
                type="number"
                min="0"
                placeholder="E.g. 20"
                value={approveDuration}
                onChange={(e) => setApproveDuration(e.target.value)}
                className="w-full border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setApprovingRequest(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-ink-300 hover:bg-slate-100 dark:hover:bg-ink-700 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                onClick={confirmApprove}
                disabled={approveDuration === '' || Number(approveDuration) < 0 || approving}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Check size={16} />
                <span>{approving ? 'Approving...' : 'Approved'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT POPUP — a reason is required and kept in Rejected Requests
          (see app/dashboard/rejected-requests/page.jsx), so a rejection is
          never a silent disappearance. */}
      {rejectingRequest && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-ink-800 rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-xl border border-red-100 dark:border-red-800">
                <X size={18} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">Reject #{rejectingRequest.orderId}</h2>
                <p className="text-xs text-slate-500 dark:text-ink-400">
                  {rejectingRequest.employee?.name || rejectingRequest.staffName} · {rejectingRequest.quantity} Pcs
                </p>
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">
                Reason
              </label>
              <textarea
                autoFocus
                rows={3}
                placeholder="Why is this being rejected?"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-red-500 focus:outline-none resize-none"
              />
              <p className="text-xs text-slate-400 dark:text-ink-500 mt-1">
                The staff member will need to resubmit. This reason is saved in Rejected Requests.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setRejectingRequest(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-ink-300 hover:bg-slate-100 dark:hover:bg-ink-700 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                onClick={confirmReject}
                disabled={!rejectReason.trim() || rejecting}
                className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <X size={16} />
                <span>{rejecting ? 'Rejecting...' : 'Reject'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
