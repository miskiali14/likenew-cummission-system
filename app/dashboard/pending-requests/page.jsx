'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import API from '@/lib/api';
import { Loader2, Hourglass, Check, X, Inbox, ClipboardList, Split, Timer } from 'lucide-react';
import { findDuplicateOrderKeys } from '@/lib/duplicates';
import { groupLogsByStaff } from '@/lib/logsDisplay';
import StaffSummaryReport from '@/components/StaffSummaryReport';

export default function PendingRequestsPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [todaysLogs, setTodaysLogs] = useState([]);
  const [staffSummary, setStaffSummary] = useState([]);
  const [reportLoading, setReportLoading] = useState(true);

  // The request currently open in the Approve popup — null when closed.
  const [approvingRequest, setApprovingRequest] = useState(null);
  const [approveDuration, setApproveDuration] = useState('');
  const [approving, setApproving] = useState(false);

  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    if (!storedToken) {
      router.push('/login');
      return;
    }
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      if (parsedUser.role !== 'APPROVER' && parsedUser.role !== 'ADMIN') {
        router.push('/dashboard');
        return;
      }
      setUser(parsedUser);
    }
    setAuthLoading(false);
  }, [router]);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get('/logs/pending');
      setRequests(res.data || []);
    } catch (err) {
      console.error('Failed to load pending requests:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) fetchRequests();
  }, [user, fetchRequests]);

  const fetchReportData = useCallback(async () => {
    if (!user?.department) return;
    setReportLoading(true);
    try {
      const endpoint = user.department === 'IRONING' ? '/logs/ironing' : '/logs/washing';
      const [logsRes, summaryRes] = await Promise.all([
        API.get(endpoint),
        API.get(`/logs/staff-summary?department=${user.department}`),
      ]);
      setTodaysLogs(logsRes.data || []);
      setStaffSummary(summaryRes.data || []);
    } catch (err) {
      console.error('Failed to load report data:', err);
    } finally {
      setReportLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) fetchReportData();
  }, [user, fetchReportData]);

  const duplicateOrderKeys = useMemo(() => findDuplicateOrderKeys(todaysLogs), [todaysLogs]);

  const logsTotals = useMemo(() => {
    return todaysLogs.reduce(
      (acc, item) => ({
        totalQuantity: acc.totalQuantity + Number(item.quantity || 0),
        totalMinutes: acc.totalMinutes + Number(item.durationMinutes || 0),
      }),
      { totalQuantity: 0, totalMinutes: 0 }
    );
  }, [todaysLogs]);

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

  const handleReject = async (requestId) => {
    if (!confirm('Reject this request? It will be removed — the staff member will need to resubmit.')) return;
    try {
      await API.delete(`/logs/${requestId}`);
      fetchRequests();
    } catch (err) {
      alert(err.response?.data?.message || 'An error occurred while rejecting this request');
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

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Pending Requests</h1>
        <p className="text-sm text-gray-500 dark:text-ink-400">
          Orders staff submitted themselves — approve to count them, or reject to send them back.
        </p>
      </div>

      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm">
        {loading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-ink-500"><Loader2 size={28} className="animate-spin text-brand-500 dark:text-brand-400" /><span className="text-sm font-medium">Loading...</span></div>
        ) : requests.length === 0 ? (
          <div className="py-10 flex flex-col items-center gap-2 text-slate-400 dark:text-ink-500 text-sm">
            <Inbox size={28} className="text-slate-300 dark:text-ink-600" />
            No pending requests right now.
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((req) => (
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
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openApprovePopup(req)}
                    className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-3 py-1.5 text-xs font-semibold transition"
                  >
                    <Check size={14} /> Approve
                  </button>
                  <button
                    onClick={() => handleReject(req.id)}
                    className="flex items-center gap-1 bg-slate-100 dark:bg-ink-700 hover:bg-red-50 dark:hover:bg-red-900/30 text-slate-600 dark:text-ink-300 hover:text-red-600 dark:hover:text-red-400 rounded-lg px-3 py-1.5 text-xs font-semibold transition"
                  >
                    <X size={14} /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-gradient-to-br from-brand-50 to-brand-100 dark:from-brand-900/40 dark:to-brand-800/40 text-brand-600 dark:text-brand-300 rounded-xl border border-brand-100 dark:border-brand-700">
            <ClipboardList size={20} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-white">Today&apos;s Logs</h2>
            <p className="text-xs text-slate-500 dark:text-ink-400">
              {user?.department === 'IRONING' ? 'Ironing' : 'Washing'} orders registered today — read-only.
            </p>
          </div>
        </div>

        {reportLoading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-ink-500"><Loader2 size={28} className="animate-spin text-brand-500 dark:text-brand-400" /><span className="text-sm font-medium">Loading...</span></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase">
                  <th className="py-3 px-2">Order ID</th>
                  <th className="py-3 px-2">Staff</th>
                  <th className="py-3 px-2">Qty</th>
                  <th className="py-3 px-2">Duration (Min)</th>
                  <th className="py-3 px-2">Assigned By</th>
                </tr>
              </thead>
              <tbody>
                {todaysLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-6 text-slate-400 dark:text-ink-500">
                      No logs registered today for {user?.branch} branch yet.
                    </td>
                  </tr>
                ) : (
                  groupLogsByStaff(todaysLogs).flatMap((group) =>
                    group.orders.map((item, idx) => (
                      <tr key={item.id} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700/40">
                        <td className="py-3 px-2 font-extrabold text-slate-900 dark:text-white text-base">
                          #{item.orderId}
                          {duplicateOrderKeys.has(`${item.orderId}|${item.department}|${item.branch}`) && (
                            <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-600 border border-red-200 align-middle">
                              Duplicate
                            </span>
                          )}
                          {item.isSplitOrder && (
                            <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-600 border border-blue-200 align-middle">
                              <Split size={10} /> Split
                            </span>
                          )}
                        </td>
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
                      </tr>
                    ))
                  )
                )}
              </tbody>
              {todaysLogs.length > 0 && (
                <tfoot className="bg-slate-100/80 dark:bg-ink-700/60 font-bold border-t border-slate-300 dark:border-ink-600">
                  <tr>
                    <td colSpan="2" className="py-3 px-2 text-slate-800 dark:text-white">Total ({todaysLogs.length} Orders):</td>
                    <td className="py-3 px-2 text-emerald-700">{logsTotals.totalQuantity} Pcs</td>
                    <td className="py-3 px-2 text-brand-800">{logsTotals.totalMinutes} Min</td>
                    <td></td>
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
          title={`${user?.branch} Branch Report — Today (${user?.department === 'IRONING' ? 'Ironing' : 'Washing'})`}
          subtitle="How everyone in your branch is performing today"
          showBranchColumn={false}
        />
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
    </div>
  );
}
