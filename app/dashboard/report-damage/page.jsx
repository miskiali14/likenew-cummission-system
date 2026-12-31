'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import API from '@/lib/api';
import { Loader2, AlertTriangle, Send, CheckCircle2, X } from 'lucide-react';
import { todayStr } from '@/lib/date';

const STATUS_STYLE = {
  OPEN: 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800',
  IN_PROGRESS: 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800',
  PASSED: 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
  RESOLVED: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
};
const STATUS_LABEL = { OPEN: 'Open', IN_PROGRESS: 'In Progress', PASSED: 'Passed', RESOLVED: 'Resolved' };

const emptyForm = { customerName: '', phone: '', orderId: '', description: '', branch: '' };

export default function ReportDamagePage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [formData, setFormData] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [notification, setNotification] = useState(null);

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    if (!storedToken) {
      router.push('/login');
      return;
    }
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      if (parsedUser.role !== 'SUPERVISOR') {
        router.push('/dashboard');
        return;
      }
      setUser(parsedUser);
    }
    setAuthLoading(false);
  }, [router]);

  const showToast = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get('/complaints?status=All');
      setReports(res.data || []);
    } catch (err) {
      console.error('Failed to load damage reports:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) fetchReports();
  }, [user, fetchReports]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.branch) {
      showToast('error', 'Please select a branch');
      return;
    }
    setSubmitting(true);
    try {
      await API.post('/complaints', { ...formData, date: todayStr() });
      showToast('success', 'Reported to Customer Care');
      setFormData({ ...emptyForm, branch: formData.branch });
      fetchReports();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to send report');
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="p-10 flex items-center justify-center">
        <Loader2 size={28} className="animate-spin text-brand-500" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-3xl">
      {notification && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium border transition-all ${
            notification.type === 'error'
              ? 'bg-red-50 text-red-800 border-red-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
          }`}
        >
          {notification.type === 'error' ? (
            <AlertTriangle className="text-red-600" size={20} />
          ) : (
            <CheckCircle2 className="text-emerald-600" size={20} />
          )}
          <span>{notification.message}</span>
          <button onClick={() => setNotification(null)} className="ml-2 text-gray-400 dark:text-ink-500 hover:text-gray-600 dark:hover:text-ink-300">
            <X size={16} />
          </button>
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Report Damage</h1>
        <p className="text-sm text-gray-500 dark:text-ink-400">
          Spotted damage during {user.department === 'WASHING' ? 'washing' : 'ironing'}? Report it here — it goes straight to Customer Care to resolve and call the customer.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Customer Name</label>
            <input
              type="text"
              required
              value={formData.customerName}
              onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
              className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Phone Number</label>
            <input
              type="tel"
              placeholder="E.g. 0615xxxxxx"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Order ID (optional)</label>
            <input
              type="text"
              placeholder="E.g. 11250"
              value={formData.orderId}
              onChange={(e) => setFormData({ ...formData, orderId: e.target.value })}
              className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Branch</label>
            <select
              required
              value={formData.branch}
              onChange={(e) => setFormData({ ...formData, branch: e.target.value })}
              className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="" disabled>Select branch</option>
              <option value="HQ">HQ</option>
              <option value="KM5">KM5</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">What happened to the item?</label>
          <textarea
            required
            rows={3}
            placeholder="E.g. Shirt came out with a tear on the sleeve"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-medium transition shadow-sm"
          >
            {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Send to Customer Care
          </button>
        </div>
      </form>

      <div>
        <h2 className="text-sm font-semibold text-gray-600 dark:text-ink-300 mb-2">Your reports</h2>
        <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl overflow-hidden shadow-sm">
          {loading ? (
            <div className="p-8 flex items-center justify-center text-slate-400 dark:text-ink-500">
              <Loader2 size={24} className="animate-spin text-brand-500" />
            </div>
          ) : reports.length === 0 ? (
            <div className="p-8 text-center text-slate-400 dark:text-ink-500 text-sm">No damage reports yet.</div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-ink-700">
              {reports.map((r) => (
                <div key={r.id} className="p-3.5 flex items-start justify-between gap-3">
                  <div className="text-sm">
                    <div className="font-medium text-gray-900 dark:text-white">{r.customerName}</div>
                    <div className="text-gray-500 dark:text-ink-400 text-xs mt-0.5">
                      {r.branch}{r.orderId ? ` · Order #${r.orderId}` : ''} · {r.date}
                    </div>
                    <div className="text-gray-600 dark:text-ink-300 mt-1">{r.description}</div>
                    {r.resolutionNotes && (
                      <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">Resolved: {r.resolutionNotes}</div>
                    )}
                  </div>
                  <span className={`shrink-0 inline-block px-2.5 py-1 text-xs font-semibold rounded-full border ${STATUS_STYLE[r.status]}`}>
                    {STATUS_LABEL[r.status]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
