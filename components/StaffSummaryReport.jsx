'use client';

import { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Users, Calendar, Download, X, Search } from 'lucide-react';
import { getInitials, exportToCSV } from '@/lib/logsDisplay';

// Reusable Staff Work Summary / Leaderboard Report.
// Used by ADMIN (all staff, filterable), SALES / QUALITY_CONTROL and
// APPROVER (scoped to their own branch & department) so everyone can see
// the report.
export default function StaffSummaryReport({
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
  const [search, setSearch] = useState('');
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

  // Only narrows the full ranked table below — the podium cards, chart, and
  // totals stay scoped to everyone so a search doesn't make "Team Total"
  // look wrong.
  const filteredStaffSummary = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rankedStaffSummary;
    return rankedStaffSummary.filter((s) => (s.staffName || '').toLowerCase().includes(q));
  }, [rankedStaffSummary, search]);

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
        {staffSummary.length > 3 && (
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2 min-w-[180px]">
            <Search size={15} className="text-slate-400 dark:text-ink-500 shrink-0" />
            <input
              type="text"
              placeholder="Search staff name..."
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
                {filteredStaffSummary.length === 0 && (
                  <tr>
                    <td colSpan={showBranchColumn ? (showCommission ? 9 : 8) : (showCommission ? 8 : 7)} className="py-6 text-center text-slate-400 dark:text-ink-500">
                      No staff match &quot;{search}&quot;.
                    </td>
                  </tr>
                )}
                {filteredStaffSummary.map((staff) => (
                  <tr key={staff.staffName + staff.branch + staff.department} className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50/80 dark:hover:bg-ink-700/40 transition">
                    <td className="py-3 px-3 text-slate-400 dark:text-ink-500 font-semibold">{rankedStaffSummary.indexOf(staff) + 1}</td>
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
