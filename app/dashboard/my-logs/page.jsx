'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import API from '@/lib/api';
import { Loader2, Inbox, Send, Hourglass, CheckCircle2, Split, Undo2, DollarSign, TrendingUp, Package, Printer, AlertTriangle } from 'lucide-react';
import DateRangePicker from '@/components/DateRangePicker';
import { calculateOrderCommission } from '@/lib/commission';
import { getCommissionCountedIds } from '@/lib/duplicates';
import { groupLogsByDate } from '@/lib/logsDisplay';
import { todayStr } from '@/lib/date';

export default function MyLogsPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [orderId, setOrderId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [shift, setShift] = useState('SHIFT_1');
  const [isSplitOrder, setIsSplitOrder] = useState(false);
  const [isReturn, setIsReturn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [orderLookup, setOrderLookup] = useState(null);

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  const todayStrVal = todayStr();
  const [dateFrom, setDateFrom] = useState(todayStrVal);
  const [dateTo, setDateTo] = useState(todayStrVal);

  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    if (!storedToken) {
      router.push('/login');
      return;
    }
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      if (parsedUser.role !== 'STAFF') {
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
      const res = await API.get('/logs/my-requests');
      setRequests(res.data || []);
    } catch (err) {
      console.error('Failed to load my requests:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) fetchRequests();
  }, [user, fetchRequests]);

  // As the staff member types an Order ID, check whether it was already
  // entered before (by them or by a colleague in the same department/
  // branch — e.g. the order was first ironed by someone else and is now
  // coming back for rework) so they can see who handled it and decide
  // whether to check "This is a Return". Debounced so it doesn't fire on
  // every keystroke.
  useEffect(() => {
    if (!orderId || !user) {
      setOrderLookup(null);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        const res = await API.get(`/logs/order-lookup?orderId=${orderId}`);
        setOrderLookup(res.data);
      } catch {
        setOrderLookup(null);
      }
    }, 450);
    return () => clearTimeout(timeout);
  }, [orderId, user]);

  // Today's own performance — Orders/Pieces count every order submitted
  // today regardless of status, same as the Daily Totals table below, so
  // the two never disagree; Commission only counts once per duplicate
  // orderId among today's APPROVED orders (see lib/duplicates.js), since a
  // still-pending request hasn't earned anything yet.
  const todaysStats = useMemo(() => {
    const todaysAll = requests.filter((r) => r.date === todayStr());
    const todaysApproved = todaysAll.filter((r) => r.status === 'APPROVED');
    const commissionCountedIds = getCommissionCountedIds(todaysApproved);
    let totalQuantity = 0;
    let commissionEarned = 0;
    todaysAll.forEach((r) => {
      totalQuantity += Number(r.quantity || 0);
    });
    todaysApproved.forEach((r) => {
      if (commissionCountedIds.has(r.id)) {
        commissionEarned += calculateOrderCommission(r.quantity, r.department);
      }
    });
    return { totalOrders: todaysAll.length, totalQuantity, commissionEarned };
  }, [requests]);

  // Own order history, filtered to the selected date range — same Daily
  // Totals + Orders list format the Viewer's Washing Order page uses, so a
  // staff member can see their own pieces-per-day the same way.
  const rangeRequests = useMemo(() => {
    return requests.filter((r) => (!dateFrom || r.date >= dateFrom) && (!dateTo || r.date <= dateTo));
  }, [requests, dateFrom, dateTo]);

  // Commission is figured once across the whole selected range (not per
  // day) — a duplicate orderId only pays once no matter which day each
  // copy landed on, same as every other commission total in the app.
  // Only APPROVED requests are commission-eligible.
  const rangeCommissionCountedIds = useMemo(
    () => getCommissionCountedIds(rangeRequests.filter((r) => r.status === 'APPROVED')),
    [rangeRequests]
  );

  const dailyTotals = useMemo(() => {
    return groupLogsByDate(rangeRequests).map((group) => ({
      date: group.date,
      totalOrders: group.orders.length,
      totalQuantity: group.orders.reduce((sum, o) => sum + Number(o.quantity || 0), 0),
      commissionEarned: group.orders.reduce(
        (sum, o) =>
          o.status === 'APPROVED' && rangeCommissionCountedIds.has(o.id)
            ? sum + calculateOrderCommission(o.quantity, o.department)
            : sum,
        0
      ),
    }));
  }, [rangeRequests, rangeCommissionCountedIds]);

  const rangeTotals = useMemo(
    () =>
      dailyTotals.reduce(
        (acc, d) => ({
          totalOrders: acc.totalOrders + d.totalOrders,
          totalQuantity: acc.totalQuantity + d.totalQuantity,
          commissionEarned: acc.commissionEarned + d.commissionEarned,
        }),
        { totalOrders: 0, totalQuantity: 0, commissionEarned: 0 }
      ),
    [dailyTotals]
  );

  // Status/Split counts for the selected date range — lets a staff member
  // see at a glance how many of their own requests are still awaiting
  // review, same breakdown Sales/QC/Admin see on Pending Requests.
  const rangeStatusTotals = useMemo(
    () => ({
      totalPending: rangeRequests.filter((r) => r.status === 'PENDING').length,
      totalSplit: rangeRequests.filter((r) => r.isSplitOrder).length,
      totalReturn: rangeRequests.filter((r) => r.isReturn).length,
    }),
    [rangeRequests]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await API.post('/logs', { orderId, quantity, shift, isSplitOrder, isReturn });
      setOrderId('');
      setQuantity('');
      setIsSplitOrder(false);
      setIsReturn(false);
      setOrderLookup(null);
      fetchRequests();
    } catch (err) {
      setError(err.response?.data?.message || 'An error occurred while submitting your request');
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

  const dateRangeLabel = dateFrom && dateTo ? `${dateFrom} to ${dateTo}` : (dateFrom || dateTo || 'All dates');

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
          h2 { break-after: avoid; }
        }
      `}</style>

      <div className="no-print space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">My Logs</h1>
        <p className="text-sm text-gray-500 dark:text-ink-400">
          Submit your order as a request — it counts once Sales/QC approves it.
        </p>
      </div>

      {/* TODAY'S SUMMARY */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 to-emerald-600" />
          <div className="p-3 bg-gradient-to-br from-emerald-50 to-emerald-100 dark:from-emerald-900/40 dark:to-emerald-800/40 text-emerald-600 dark:text-emerald-400 rounded-xl border border-emerald-100 dark:border-emerald-800 group-hover:scale-105 transition-transform">
            <DollarSign size={26} />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Today&apos;s Commission</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">${todaysStats.commissionEarned.toFixed(2)}</h3>
          </div>
        </div>
        <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-400 to-brand-600" />
          <div className="p-3 bg-gradient-to-br from-brand-50 to-brand-100 dark:from-brand-900/40 dark:to-brand-800/40 text-brand-600 dark:text-brand-300 rounded-xl border border-brand-100 dark:border-brand-700 group-hover:scale-105 transition-transform">
            <TrendingUp size={26} />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Today&apos;s Orders</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{todaysStats.totalOrders}</h3>
          </div>
        </div>
        <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 to-amber-600" />
          <div className="p-3 bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-900/40 dark:to-amber-800/40 text-amber-600 dark:text-amber-400 rounded-xl border border-amber-100 dark:border-amber-800 group-hover:scale-105 transition-transform">
            <Package size={26} />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Today&apos;s Pieces</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{todaysStats.totalQuantity}</h3>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm">
        <h2 className="text-sm font-bold text-slate-700 dark:text-ink-200 mb-4">Submit New Order</h2>
        {error && (
          <div className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">{error}</div>
        )}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
            <label className="block text-xs font-semibold text-slate-600 dark:text-ink-300 mb-1">3. Shift</label>
            <select
              value={shift}
              onChange={(e) => setShift(e.target.value)}
              className="w-full border border-slate-200 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer"
            >
              <option value="SHIFT_1">SHIFT 1</option>
              <option value="SHIFT_2">SHIFT 2</option>
            </select>
          </div>
          {orderLookup?.exists && (
            <div className="sm:col-span-3 flex items-start gap-2 text-sm bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 rounded-xl p-3">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>
                Order #{orderId} was already entered{orderLookup.isSameEmployee ? ' by you' : ` by ${orderLookup.staffName}`} on {orderLookup.date} ({orderLookup.quantity} pcs){orderLookup.isReturn ? ' as a Return' : ''}.
                {orderLookup.isSameEmployee && orderLookup.status === 'PENDING'
                  ? ' You already have a pending request for this order.'
                  : orderLookup.isSameEmployee && orderLookup.status === 'APPROVED' && !orderLookup.isReturn
                  ? " If it's coming back for rework, check \"This is a Return\" below before submitting again."
                  : !orderLookup.isSameEmployee
                  ? " If this is the same order coming back for rework, check \"This is a Return\" below."
                  : ''}
              </span>
            </div>
          )}
          {orderLookup?.crossDepartmentReturn && (
            <div className="sm:col-span-3 flex items-start gap-2 text-sm bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 text-purple-800 dark:text-purple-300 rounded-xl p-3">
              <Undo2 size={16} className="mt-0.5 shrink-0" />
              <span>
                Order #{orderId} was marked as a Return in {orderLookup.crossDepartmentReturn.department === 'IRONING' ? 'Ironing' : 'Washing'}, by {orderLookup.crossDepartmentReturn.staffName} on {orderLookup.crossDepartmentReturn.date}.
              </span>
            </div>
          )}
          {user?.department !== 'WASHING' && (
            <div className="sm:col-span-3">
              <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-ink-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isSplitOrder}
                  onChange={(e) => setIsSplitOrder(e.target.checked)}
                  className="rounded border-slate-300 dark:border-ink-600 text-brand-600 focus:ring-brand-500"
                />
                This is a Split Order (shared with another staff member) — it won&apos;t earn commission
              </label>
            </div>
          )}
          <div className="sm:col-span-3">
            <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-ink-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isReturn}
                onChange={(e) => setIsReturn(e.target.checked)}
                className="rounded border-slate-300 dark:border-ink-600 text-brand-600 focus:ring-brand-500"
              />
              This is a Return (same order coming back for rework) — it won&apos;t earn commission
            </label>
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold transition disabled:opacity-50"
            >
              <Send size={16} />
              <span>{submitting ? 'Submitting...' : 'Submit Request'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* STATUS OVERVIEW — same breakdown Sales/QC/Admin see on Pending
          Requests, scoped to this staff member's own requests and the
          selected date range below. */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 to-amber-600" />
          <div className="p-3 bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-900/40 dark:to-amber-800/40 text-amber-600 dark:text-amber-400 rounded-xl border border-amber-100 dark:border-amber-800">
            <Hourglass size={26} />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Total Pending</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{rangeStatusTotals.totalPending}</h3>
          </div>
        </div>
        <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-400 to-blue-600" />
          <div className="p-3 bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/40 dark:to-blue-800/40 text-blue-600 dark:text-blue-400 rounded-xl border border-blue-100 dark:border-blue-800">
            <Split size={26} />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Total Split</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{rangeStatusTotals.totalSplit}</h3>
          </div>
        </div>
        <div className="group relative bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-purple-400 to-purple-600" />
          <div className="p-3 bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-900/40 dark:to-purple-800/40 text-purple-600 dark:text-purple-400 rounded-xl border border-purple-100 dark:border-purple-800">
            <Undo2 size={26} />
          </div>
          <div>
            <p className="text-xs uppercase font-semibold text-slate-400 dark:text-ink-500 tracking-wide">Total Return</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">{rangeStatusTotals.totalReturn}</h3>
          </div>
        </div>
      </div>

      {/* MY ORDER REPORT — Daily Totals, same format the Viewer's Washing
          Order page uses, scoped to this staff member's own requests and
          the selected date range. */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-ink-700 pb-4 mb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-white">My Order Report</h2>
            <p className="text-xs text-slate-500 dark:text-ink-400">Total orders and pieces per day, for the selected date range.</p>
          </div>
          <DateRangePicker
            from={dateFrom}
            to={dateTo}
            onChange={(f, t) => { setDateFrom(f); setDateTo(t); }}
          />
          {rangeRequests.length > 0 && (
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl px-4 py-2 text-sm font-medium transition"
            >
              <Printer size={16} /> Print / Save as PDF
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase">
                <th className="py-3 px-2">Date</th>
                <th className="py-3 px-2 text-right">Total Orders</th>
                <th className="py-3 px-2 text-right">Total Pcs</th>
                <th className="py-3 px-2 text-right">Commission</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="text-center py-6 text-slate-400 dark:text-ink-500">Loading...</td>
                </tr>
              ) : dailyTotals.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-6 text-slate-400 dark:text-ink-500">No orders found in this date range.</td>
                </tr>
              ) : (
                dailyTotals.map((day) => (
                  <tr key={day.date} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700/40">
                    <td className="py-3 px-2 font-semibold text-slate-800 dark:text-white">{day.date}</td>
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
                    <td className="py-3 px-2 text-right font-bold text-amber-700 dark:text-amber-400">
                      ${day.commissionEarned.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {dailyTotals.length > 0 && (
              <tfoot className="bg-slate-100/80 dark:bg-ink-700/60 font-bold border-t border-slate-300 dark:border-ink-600">
                <tr>
                  <td className="py-3 px-2 text-slate-800 dark:text-white">Total:</td>
                  <td className="py-3 px-2 text-right text-slate-900 dark:text-white">{rangeTotals.totalOrders} Orders</td>
                  <td className="py-3 px-2 text-right text-emerald-700 dark:text-emerald-400">{rangeTotals.totalQuantity} Pcs</td>
                  <td className="py-3 px-2 text-right text-amber-800 dark:text-amber-400">${rangeTotals.commissionEarned.toFixed(2)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-6 shadow-sm space-y-4">
        <h2 className="text-sm font-bold text-slate-700 dark:text-ink-200">My Orders</h2>
        {loading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-ink-500"><Loader2 size={28} className="animate-spin text-brand-500 dark:text-brand-400" /><span className="text-sm font-medium">Loading...</span></div>
        ) : rangeRequests.length === 0 ? (
          <div className="py-10 flex flex-col items-center gap-2 text-slate-400 dark:text-ink-500 text-sm">
            <Inbox size={28} className="text-slate-300 dark:text-ink-600" />
            No orders found in this date range.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-ink-700">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-ink-700 text-slate-500 dark:text-ink-400 text-xs uppercase bg-slate-50/70 dark:bg-ink-700/40">
                  <th className="py-3 px-3">Order ID</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3 text-right">Quantity</th>
                  <th className="py-3 px-3 text-right">Duration</th>
                  <th className="py-3 px-3 text-right">Commission</th>
                  <th className="py-3 px-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {rangeRequests.map((req) => (
                  <tr key={req.id} className="border-b border-slate-100 dark:border-ink-700">
                    <td className="py-3 px-3 font-extrabold text-slate-900 dark:text-white">
                      #{req.orderId}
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
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-ink-300">{req.date}</td>
                    <td className="py-3 px-3 text-right font-semibold text-emerald-700 dark:text-emerald-400">{req.quantity} Pcs</td>
                    <td className="py-3 px-3 text-right text-slate-600 dark:text-ink-300">
                      {req.durationMinutes != null ? `${req.durationMinutes} Min` : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-amber-700 dark:text-amber-400">
                      {req.status === 'APPROVED'
                        ? `$${(rangeCommissionCountedIds.has(req.id) ? calculateOrderCommission(req.quantity, req.department) : 0).toFixed(2)}`
                        : <span className="text-slate-400 dark:text-ink-500 italic font-normal">Not yet</span>}
                    </td>
                    <td className="py-3 px-3">
                      {req.status === 'PENDING' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                          <Hourglass size={12} /> Pending
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                          <CheckCircle2 size={12} /> Approved
                        </span>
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

      {/* PRINTABLE WEEKLY REPORT — hidden on screen, shown only via
          window.print() (the browser's own "Save as PDF" option), same
          pattern as the Admin Reports page (app/dashboard/reports/page.jsx). */}
      <div className="print-only print-page bg-white p-8 space-y-6 text-slate-800">
        <div>
          <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">Likenew Smart Laundry</p>
          <h1 className="text-2xl font-bold mt-1">{user?.fullName}</h1>
          <p className="text-sm text-slate-500 italic mt-1">
            {user?.department === 'IRONING' ? 'Ironing' : 'Washing'} Operator — My Order Report, {dateRangeLabel}
          </p>
        </div>

        <section>
          <h2 className="text-brand-700 font-bold text-lg mb-3">Summary</h2>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-100 text-left">
                <th className="p-2.5 border border-slate-200 font-semibold">Metric</th>
                <th className="p-2.5 border border-slate-200 font-semibold text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              <tr><td className="p-2.5 border border-slate-200">Total Orders</td><td className="p-2.5 border border-slate-200 text-right">{rangeTotals.totalOrders}</td></tr>
              <tr><td className="p-2.5 border border-slate-200">Total Pieces</td><td className="p-2.5 border border-slate-200 text-right">{rangeTotals.totalQuantity}</td></tr>
              <tr><td className="p-2.5 border border-slate-200">Total Commission</td><td className="p-2.5 border border-slate-200 text-right">${rangeTotals.commissionEarned.toFixed(2)}</td></tr>
              <tr><td className="p-2.5 border border-slate-200">Total Pending</td><td className="p-2.5 border border-slate-200 text-right">{rangeStatusTotals.totalPending}</td></tr>
              <tr><td className="p-2.5 border border-slate-200">Total Split</td><td className="p-2.5 border border-slate-200 text-right">{rangeStatusTotals.totalSplit}</td></tr>
              <tr><td className="p-2.5 border border-slate-200">Total Return</td><td className="p-2.5 border border-slate-200 text-right">{rangeStatusTotals.totalReturn}</td></tr>
            </tbody>
          </table>
        </section>

        <section>
          <h2 className="text-brand-700 font-bold text-lg mb-3">Daily Breakdown</h2>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-100 text-left">
                <th className="p-2.5 border border-slate-200 font-semibold">Date</th>
                <th className="p-2.5 border border-slate-200 font-semibold text-right">Orders</th>
                <th className="p-2.5 border border-slate-200 font-semibold text-right">Pieces</th>
                <th className="p-2.5 border border-slate-200 font-semibold text-right">Commission</th>
              </tr>
            </thead>
            <tbody>
              {dailyTotals.map((day) => (
                <tr key={day.date}>
                  <td className="p-2.5 border border-slate-200">{day.date}</td>
                  <td className="p-2.5 border border-slate-200 text-right">{day.totalOrders}</td>
                  <td className="p-2.5 border border-slate-200 text-right">{day.totalQuantity}</td>
                  <td className="p-2.5 border border-slate-200 text-right">${day.commissionEarned.toFixed(2)}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-bold">
                <td className="p-2.5 border border-slate-200">TOTAL</td>
                <td className="p-2.5 border border-slate-200 text-right">{rangeTotals.totalOrders}</td>
                <td className="p-2.5 border border-slate-200 text-right">{rangeTotals.totalQuantity}</td>
                <td className="p-2.5 border border-slate-200 text-right">${rangeTotals.commissionEarned.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section>
          <h2 className="text-brand-700 font-bold text-lg mb-3">Order Register</h2>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-100 text-left">
                <th className="p-2.5 border border-slate-200 font-semibold">Order ID</th>
                <th className="p-2.5 border border-slate-200 font-semibold">Date</th>
                <th className="p-2.5 border border-slate-200 font-semibold">Shift</th>
                <th className="p-2.5 border border-slate-200 font-semibold text-right">Qty</th>
                <th className="p-2.5 border border-slate-200 font-semibold">Status</th>
                <th className="p-2.5 border border-slate-200 font-semibold text-right">Commission</th>
              </tr>
            </thead>
            <tbody>
              {rangeRequests.map((req) => (
                <tr key={req.id}>
                  <td className="p-2.5 border border-slate-200">{req.orderId}</td>
                  <td className="p-2.5 border border-slate-200">{req.date}</td>
                  <td className="p-2.5 border border-slate-200">{req.shift === 'SHIFT_2' ? 'Shift 2' : 'Shift 1'}</td>
                  <td className="p-2.5 border border-slate-200 text-right">{req.quantity}</td>
                  <td className="p-2.5 border border-slate-200">{req.status === 'PENDING' ? 'Pending' : 'Approved'}</td>
                  <td className="p-2.5 border border-slate-200 text-right">
                    {req.status === 'APPROVED'
                      ? `$${(rangeCommissionCountedIds.has(req.id) ? calculateOrderCommission(req.quantity, req.department) : 0).toFixed(2)}`
                      : 'Not yet'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
