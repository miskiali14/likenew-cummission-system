'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import API from '@/lib/api';
import { Loader2, AlertTriangle, Send, CheckCircle2, X, Clock, CheckCheck, Trash2, MessageSquareWarning, Edit2 } from 'lucide-react';

const STATUS_STYLE = {
  OPEN: 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800',
  IN_PROGRESS: 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800',
  RESOLVED: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
};
const STATUS_LABEL = { OPEN: 'Open', IN_PROGRESS: 'In Progress', RESOLVED: 'Resolved' };

const emptyForm = { customerName: '', phone: '', orderId: '', description: '', branch: '', department: '' };

export default function DamageReportsPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [formData, setFormData] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [notification, setNotification] = useState(null);

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [resolveTarget, setResolveTarget] = useState(null);
  const [resolveNotes, setResolveNotes] = useState('');
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState(emptyForm);

  const canManage = ['ADMIN', 'CUSTOMER_CARE'].includes(user?.role);

  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    if (!storedToken) {
      router.push('/login');
      return;
    }
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      if (!['SUPERVISOR', 'ADMIN', 'CUSTOMER_CARE'].includes(parsedUser.role)) {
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
      const res = await API.get(`/damage-reports?branch=${branchFilter}&status=${statusTab}`);
      setReports(res.data || []);
    } catch (err) {
      console.error('Failed to load damage reports:', err);
    } finally {
      setLoading(false);
    }
  }, [branchFilter, statusTab]);

  useEffect(() => {
    if (user) fetchReports();
  }, [user, fetchReports]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.branch || !formData.department) {
      showToast('error', 'Please select a branch and department');
      return;
    }
    setSubmitting(true);
    try {
      await API.post('/damage-reports', formData);
      showToast('success', 'Reported to Customer Care');
      setFormData({ ...emptyForm, branch: formData.branch, department: formData.department });
      fetchReports();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to send report');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkInProgress = async (id) => {
    try {
      await API.patch(`/damage-reports/${id}`, { status: 'IN_PROGRESS' });
      showToast('success', 'Marked as in progress');
      fetchReports();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to update');
    }
  };

  const handleResolveSubmit = async (e) => {
    e.preventDefault();
    if (!resolveTarget) return;
    try {
      await API.patch(`/damage-reports/${resolveTarget.id}`, { status: 'RESOLVED', resolutionNotes: resolveNotes });
      showToast('success', 'Marked as resolved');
      setResolveTarget(null);
      setResolveNotes('');
      fetchReports();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to resolve');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this damage report permanently?')) return;
    try {
      await API.delete(`/damage-reports/${id}`);
      showToast('success', 'Damage report deleted');
      fetchReports();
    } catch (err) {
      showToast('error', 'Failed to delete damage report');
    }
  };

  const openEditModal = (r) => {
    setEditTarget(r);
    setEditForm({
      customerName: r.customerName,
      phone: r.phone || '',
      orderId: r.orderId || '',
      description: r.description,
      branch: r.branch,
      department: r.department,
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    try {
      await API.patch(`/damage-reports/${editTarget.id}`, editForm);
      showToast('success', 'Damage report updated');
      setEditTarget(null);
      fetchReports();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to update damage report');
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
    <div className="p-6 space-y-6 max-w-4xl">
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
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Damage Reports</h1>
        <p className="text-sm text-gray-500 dark:text-ink-400">
          {user.role === 'SUPERVISOR'
            ? `Spotted damage during ${user.department === 'WASHING' ? 'washing' : 'ironing'}? Report it here — it goes straight to Customer Care to resolve and call the customer.`
            : 'Items damaged in production, reported by Supervisors — resolve them and call the customer.'}
        </p>
      </div>

      {user.role === 'SUPERVISOR' && (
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
            <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Department</label>
            <select
              required
              value={formData.department}
              onChange={(e) => setFormData({ ...formData, department: e.target.value })}
              className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="" disabled>Select department</option>
              <option value="WASHING">Washing</option>
              <option value="IRONING">Ironing</option>
            </select>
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
      )}

      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl p-4 shadow-sm flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center bg-slate-100 dark:bg-ink-700 rounded-xl p-1">
          {['All', 'OPEN', 'IN_PROGRESS', 'RESOLVED'].map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusTab(tab)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition whitespace-nowrap ${
                statusTab === tab ? 'bg-white dark:bg-ink-800 text-brand-700 dark:text-brand-300 shadow-sm' : 'text-slate-500 dark:text-ink-400 hover:text-slate-700 dark:hover:text-ink-200'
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
      </div>

      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-700 rounded-2xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-10 flex items-center justify-center text-slate-400 dark:text-ink-500">
            <Loader2 size={28} className="animate-spin text-brand-500" />
          </div>
        ) : reports.length === 0 ? (
          <div className="p-10 text-center text-slate-400 dark:text-ink-500 text-sm flex flex-col items-center gap-2">
            <MessageSquareWarning size={28} className="text-slate-300 dark:text-ink-600" />
            No damage reports found.
          </div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-ink-700">
            {reports.map((r) => (
              <div key={r.id} className="p-3.5 flex items-start justify-between gap-3">
                <div className="text-sm">
                  <div className="font-medium text-gray-900 dark:text-white">{r.customerName}</div>
                  <div className="text-gray-500 dark:text-ink-400 text-xs mt-0.5">
                    {r.branch} · {r.department === 'WASHING' ? 'Washing' : 'Ironing'}
                    {r.orderId ? ` · Order #${r.orderId}` : ''}
                    {r.phone ? ` · ${r.phone}` : ''} · {r.date}
                  </div>
                  {r.createdByName && <div className="text-gray-400 dark:text-ink-500 text-xs">Reported by {r.createdByName}</div>}
                  <div className="text-gray-600 dark:text-ink-300 mt-1">{r.description}</div>
                  {r.resolutionNotes && (
                    <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
                      Resolved: {r.resolutionNotes}{r.resolvedByName ? ` — ${r.resolvedByName}` : ''}
                    </div>
                  )}
                </div>
                <div className="shrink-0 flex items-center gap-1">
                  <span className={`inline-block px-2.5 py-1 text-xs font-semibold rounded-full border ${STATUS_STYLE[r.status]}`}>
                    {STATUS_LABEL[r.status]}
                  </span>
                  {canManage && r.status === 'OPEN' && (
                    <button
                      onClick={() => handleMarkInProgress(r.id)}
                      className="text-amber-500 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 p-1 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-900/30 transition"
                      title="Mark as In Progress"
                    >
                      <Clock size={18} />
                    </button>
                  )}
                  {canManage && r.status !== 'RESOLVED' && (
                    <button
                      onClick={() => { setResolveTarget(r); setResolveNotes(''); }}
                      className="text-emerald-500 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 p-1 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition"
                      title="Resolve"
                    >
                      <CheckCheck size={18} />
                    </button>
                  )}
                  {canManage && (
                    <button
                      onClick={() => handleDelete(r.id)}
                      className="text-red-500 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 transition"
                      title="Delete"
                    >
                      <Trash2 size={18} />
                    </button>
                  )}
                  {user.role === 'SUPERVISOR' && r.createdById === user.id && (
                    <>
                      <button
                        onClick={() => openEditModal(r)}
                        className="text-slate-400 dark:text-ink-500 hover:text-brand-600 dark:hover:text-brand-400 p-1 rounded-lg hover:bg-brand-50 dark:hover:bg-brand-900/30 transition"
                        title="Edit — only you can edit what you logged"
                      >
                        <Edit2 size={18} />
                      </button>
                      <button
                        onClick={() => handleDelete(r.id)}
                        className="text-red-500 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 transition"
                        title="Delete — only you can delete what you logged"
                      >
                        <Trash2 size={18} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {resolveTarget && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="bg-white dark:bg-ink-800 rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div>
              <h2 className="text-xl font-bold text-gray-800 dark:text-white">Resolve Damage Report</h2>
              <p className="text-sm text-gray-500 dark:text-ink-400 mt-1">
                {resolveTarget.customerName}
                {resolveTarget.orderId ? ` — Order ${resolveTarget.orderId}` : ''}
              </p>
              <p className="text-sm text-gray-600 dark:text-ink-300 mt-2 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-lg p-2.5">
                {resolveTarget.description}
              </p>
            </div>
            <form onSubmit={handleResolveSubmit} className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-ink-400 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-lg p-2.5">
                Will be recorded as resolved by <span className="font-semibold text-slate-700 dark:text-ink-200">{user?.fullName}</span> (you&apos;re logged in as them).
              </p>
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">How was this resolved?</label>
                <textarea
                  required
                  autoFocus
                  rows={3}
                  placeholder="E.g. Called the customer, offered a discount on the next order"
                  value={resolveNotes}
                  onChange={(e) => setResolveNotes(e.target.value)}
                  className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setResolveTarget(null); setResolveNotes(''); }}
                  className="px-4 py-2 border border-slate-300 dark:border-ink-600 rounded-lg text-sm font-medium text-gray-600 dark:text-ink-300 hover:bg-gray-50 dark:hover:bg-ink-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 flex items-center gap-1.5"
                >
                  <CheckCheck size={16} /> Mark as Resolved
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editTarget && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="bg-white dark:bg-ink-800 rounded-xl shadow-xl w-full max-w-md p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold text-gray-800 dark:text-white">Edit Damage Report</h2>
            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Customer Name</label>
                <input
                  type="text"
                  required
                  value={editForm.customerName}
                  onChange={(e) => setEditForm({ ...editForm, customerName: e.target.value })}
                  className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Order ID</label>
                  <input
                    type="text"
                    value={editForm.orderId}
                    onChange={(e) => setEditForm({ ...editForm, orderId: e.target.value })}
                    className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Branch</label>
                <select
                  required
                  value={editForm.branch}
                  onChange={(e) => setEditForm({ ...editForm, branch: e.target.value })}
                  className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="HQ">HQ</option>
                  <option value="KM5">KM5</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Department</label>
                <select
                  required
                  value={editForm.department}
                  onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                  className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="WASHING">Washing</option>
                  <option value="IRONING">Ironing</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">What happened to the item?</label>
                <textarea
                  required
                  rows={3}
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 border border-slate-300 dark:border-ink-600 rounded-lg text-sm font-medium text-gray-600 dark:text-ink-300 hover:bg-gray-50 dark:hover:bg-ink-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
