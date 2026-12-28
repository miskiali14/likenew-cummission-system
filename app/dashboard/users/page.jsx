'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import API from '@/lib/api';
import { Loader2, UserPlus, Trash2, Shield, Building, AlertCircle, CheckCircle2, X, KeyRound, Search, Pencil } from 'lucide-react';

// Roles that can be scoped to a single branch OR left unscoped ("All
// Branches" -> branch = null), working/viewing both KM5 and HQ combined.
// SUPERVISOR is always unscoped (no branch picker at all — see the Branch
// select below) but still belongs here so its "All Branches" label renders.
const CROSS_BRANCH_ROLES = ['VIEWER', 'SALES', 'QUALITY_CONTROL', 'REPORTS_VIEWER', 'APPROVER', 'SUPERVISOR'];

export default function UsersPage() {
  const router = useRouter();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [notification, setNotification] = useState(null);
  const [passwordTarget, setPasswordTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [search, setSearch] = useState('');

  // The user currently open in the Edit Branch/Department modal — null
  // when closed. Role itself isn't editable here, only branch/department.
  const [editTarget, setEditTarget] = useState(null);
  const [editBranch, setEditBranch] = useState('HQ');
  const [editDepartment, setEditDepartment] = useState('');
  const [editEmployeeId, setEditEmployeeId] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'SALES',
    branch: 'HQ',
    department: '',
    canManageLogs: false,
    employeeId: '',
  });
  // Every employee, unfiltered — used only to pick which one a new STAFF
  // login belongs to.
  const [employees, setEmployees] = useState([]);

  const showToast = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (!storedUser) {
      router.push('/login');
      return;
    }

    const parsedUser = JSON.parse(storedUser);

    if (parsedUser.role !== 'ADMIN') {
      router.push('/dashboard');
      return;
    }

    fetchUsers();
    API.get('/employees')
      .then((res) => setEmployees(res.data || []))
      .catch((err) => console.error('Failed to load employees:', err));
  }, [router]);

  const fetchUsers = async () => {
    try {
      const res = await API.get('/users');
      setUsers(res.data);
    } catch (err) {
      if (err.response?.status === 403) {
        showToast('error', 'You do not have access to this page!');
        setTimeout(() => router.push('/dashboard'), 1500);
      } else {
        showToast('error', 'Failed to load user data');
      }
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => (u.fullName || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q)
    );
  }, [users, search]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await API.post('/users', formData);
      setShowModal(false);
      setFormData({ name: '', email: '', password: '', role: 'SALES', branch: 'HQ', department: '', canManageLogs: false, employeeId: '' });
      showToast('success', 'New user created successfully!');
      fetchUsers();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'An error occurred while saving the user');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    try {
      await API.patch(`/users/${passwordTarget.id}`, { password: newPassword });
      showToast('success', `Password updated for ${passwordTarget.fullName}`);
      setPasswordTarget(null);
      setNewPassword('');
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to update password');
    }
  };

  const openEditModal = (u) => {
    setEditTarget(u);
    setEditBranch(u.branch || (CROSS_BRANCH_ROLES.includes(u.role) ? 'All' : 'HQ'));
    setEditDepartment(u.department || '');
    setEditEmployeeId(u.employeeId || '');
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    try {
      const payload = {};
      if (editTarget.role === 'STAFF') {
        payload.employeeId = editEmployeeId;
        payload.branch = editBranch;
        payload.department = editDepartment;
      } else {
        if (editTarget.role !== 'SUPERVISOR') payload.branch = editBranch;
        if (editTarget.role === 'VIEWER' || editTarget.role === 'APPROVER' || editTarget.role === 'SUPERVISOR') {
          payload.department = editDepartment;
        }
      }
      await API.patch(`/users/${editTarget.id}`, payload);
      showToast('success', `${editTarget.fullName} updated successfully`);
      setEditTarget(null);
      fetchUsers();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to update user');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this user?')) return;
    try {
      await API.delete(`/users/${id}`);
      showToast('success', 'User deleted successfully');
      fetchUsers();
    } catch (err) {
      showToast('error', 'Failed to delete user');
    }
  };

  return (
    <div className="p-6 space-y-6 relative">
      {/* Dynamic Browser UI Notification Banner */}
      {notification && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium border transition-all animate-toast-in ${
            notification.type === 'error'
              ? 'bg-red-50 text-red-800 border-red-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
          }`}
        >
          {notification.type === 'error' ? (
            <AlertCircle className="text-red-600" size={20} />
          ) : (
            <CheckCircle2 className="text-emerald-600" size={20} />
          )}
          <span>{notification.message}</span>
          <button
            onClick={() => setNotification(null)}
            className="ml-2 text-gray-400 dark:text-ink-500 hover:text-gray-600 dark:hover:text-ink-300"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-white">System Users Management</h1>
          <p className="text-sm text-gray-500 dark:text-ink-400">Add, view, or remove accounts that access the system</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-medium transition shadow-sm"
        >
          <UserPlus size={18} /> Add New User
        </button>
      </div>

      {!loading && users.length > 0 && (
        <div className="flex items-center gap-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2 max-w-sm">
          <Search size={15} className="text-slate-400 dark:text-ink-500 shrink-0" />
          <input
            type="text"
            placeholder="Search by name or email..."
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

      <div className="bg-white dark:bg-ink-800 rounded-xl shadow-sm border border-gray-100 dark:border-ink-700 overflow-hidden">
        {loading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-ink-500"><Loader2 size={28} className="animate-spin text-brand-500 dark:text-brand-400" /><span className="text-sm font-medium">Loading data...</span></div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 dark:bg-ink-700/40 border-b border-gray-100 dark:border-ink-700 text-xs text-gray-500 dark:text-ink-400 uppercase tracking-wider">
                <th className="p-4">Name</th>
                <th className="p-4">Email</th>
                <th className="p-4">Role</th>
                <th className="p-4">Branch</th>
                <th className="p-4">Department</th>
                <th className="p-4">Created By</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-ink-700 text-sm text-gray-700 dark:text-ink-300">
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-gray-400 dark:text-ink-500 text-sm">
                    No users match &quot;{search}&quot;.
                  </td>
                </tr>
              )}
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50/50 dark:hover:bg-ink-700/40 transition">
                  <td className="p-4 font-medium text-gray-900 dark:text-white">{u.fullName}</td>
                  <td className="p-4 text-gray-500 dark:text-ink-400">{u.email}</td>
                  <td className="p-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        u.role === 'ADMIN' ? 'bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300' : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400'
                      }`}
                    >
                      <Shield size={12} /> {u.role}
                    </span>
                  </td>
                  <td className="p-4">
                    <span className="inline-flex items-center gap-1 text-gray-600 dark:text-ink-300">
                      <Building size={14} /> {u.branch || (CROSS_BRANCH_ROLES.includes(u.role) ? 'All Branches' : '—')}
                    </span>
                  </td>
                  <td className="p-4 text-gray-500 dark:text-ink-400">
                    {u.role === 'VIEWER'
                      ? (u.department || 'Both')
                      : u.role === 'STAFF' || u.role === 'APPROVER' || u.role === 'SUPERVISOR'
                      ? (u.department === 'IRONING' ? 'Ironing' : 'Washing')
                      : '—'}
                    {u.role === 'VIEWER' && u.canManageLogs && (
                      <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        Full access
                      </span>
                    )}
                    {u.role === 'STAFF' && u.employee?.name && (
                      <span className="block text-[11px] text-slate-400 dark:text-ink-500 mt-0.5">Linked to: {u.employee.name}</span>
                    )}
                  </td>
                  <td className="p-4 text-gray-500 dark:text-ink-400">
                    {u.createdByName || <span className="text-slate-300 dark:text-ink-600">Unknown</span>}
                  </td>
                  <td className="p-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {u.role !== 'ADMIN' && (
                        <button
                          onClick={() => openEditModal(u)}
                          className="text-slate-400 dark:text-ink-500 hover:text-brand-600 dark:hover:text-brand-400 p-1.5 rounded-lg hover:bg-brand-50 dark:hover:bg-brand-900/30 transition"
                          title={u.role === 'STAFF' ? 'Change Linked Employee' : 'Edit Branch/Department'}
                        >
                          <Pencil size={18} />
                        </button>
                      )}
                      <button
                        onClick={() => { setPasswordTarget(u); setNewPassword(''); }}
                        className="text-slate-400 dark:text-ink-500 hover:text-brand-600 dark:hover:text-brand-400 p-1.5 rounded-lg hover:bg-brand-50 dark:hover:bg-brand-900/30 transition"
                        title="Change Password"
                      >
                        <KeyRound size={18} />
                      </button>
                      <button
                        onClick={() => handleDelete(u.id)}
                        className="text-red-500 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 transition"
                        title="Delete"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal - Create User */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="bg-white dark:bg-ink-800 rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-xl font-bold text-gray-800 dark:text-white">Add New User</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Role</label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value, branch: CROSS_BRANCH_ROLES.includes(e.target.value) ? formData.branch : (formData.branch === 'All' ? 'HQ' : formData.branch) })}
                    className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="SALES">SALES</option>
                    <option value="ADMIN">ADMIN</option>
                    <option value="QUALITY_CONTROL">QUALITY CONTROL</option>
                    <option value="CUSTOMER_CARE">CUSTOMER CARE</option>
                    <option value="CALL_CENTER">CALL CENTER</option>
                    <option value="CUSTOMER_OPS">CUSTOMER OPS (Items + Complaints + Dead Stock)</option>
                    <option value="RECRUITER">RECRUITER (Job Applications)</option>
                    <option value="REPORTS_VIEWER">REPORTS VIEWER (Financial + Print Reports)</option>
                    <option value="STAFF">STAFF (submits own logs for approval)</option>
                    <option value="APPROVER">APPROVER (reviews staff requests)</option>
                    <option value="SUPERVISOR">SUPERVISOR (oversees Approvers, both branches)</option>
                    <option value="VIEWER">VIEWER (read-only)</option>
                  </select>
                </div>

                {formData.role !== 'ADMIN' && formData.role !== 'STAFF' && formData.role !== 'SUPERVISOR' && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Branch</label>
                    <select
                      value={formData.branch}
                      onChange={(e) => setFormData({ ...formData, branch: e.target.value })}
                      className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      <option value="HQ">HQ</option>
                      <option value="KM5">KM5</option>
                      {CROSS_BRANCH_ROLES.includes(formData.role) && (
                        <option value="All">All Branches (KM5 + HQ)</option>
                      )}
                    </select>
                  </div>
                )}
              </div>

              {formData.role === 'STAFF' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Which employee is this?</label>
                  <select
                    required
                    value={formData.employeeId}
                    onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                    className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="">Select an employee...</option>
                    {employees
                      .filter((emp) => !users.some((u) => u.role === 'STAFF' && u.employeeId === emp.id))
                      .map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} — {emp.branch} · {emp.department === 'IRONING' ? 'Ironing' : 'Washing'}
                        </option>
                      ))}
                  </select>
                  <p className="text-xs text-slate-400 dark:text-ink-500 mt-1">Branch and department are taken from this employee — not chosen directly.</p>
                </div>
              )}

              {formData.role === 'VIEWER' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Department Access</label>
                  <select
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="">Both (Washing &amp; Ironing)</option>
                    <option value="WASHING">Washing only</option>
                    <option value="IRONING">Ironing only</option>
                  </select>
                </div>
              )}

              {(formData.role === 'APPROVER' || formData.role === 'SUPERVISOR') && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">
                    {formData.role === 'SUPERVISOR' ? 'Which department does this supervise?' : "Which department's requests?"}
                  </label>
                  <select
                    required
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="">Select a department...</option>
                    <option value="WASHING">Washing</option>
                    <option value="IRONING">Ironing</option>
                  </select>
                </div>
              )}

              {formData.role === 'VIEWER' && (
                <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-ink-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.canManageLogs}
                    onChange={(e) => setFormData({ ...formData, canManageLogs: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="font-semibold">Full access</span> — this Viewer can also register, edit and delete logs (not just view them)
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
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

      {/* Modal - Change Password */}
      {passwordTarget && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="bg-white dark:bg-ink-800 rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-xl font-bold text-gray-800 dark:text-white">Change Password</h2>
            <p className="text-sm text-gray-500 dark:text-ink-400">
              Setting a new password for <span className="font-semibold text-gray-700 dark:text-ink-200">{passwordTarget.fullName}</span> ({passwordTarget.email})
            </p>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">New Password</label>
                <input
                  type="text"
                  required
                  minLength={6}
                  autoFocus
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPasswordTarget(null)}
                  className="px-4 py-2 border border-slate-300 dark:border-ink-600 rounded-lg text-sm font-medium text-gray-600 dark:text-ink-300 hover:bg-gray-50 dark:hover:bg-ink-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal - Edit Branch/Department (or, for STAFF, the linked Employee) */}
      {editTarget && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="bg-white dark:bg-ink-800 rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-xl font-bold text-gray-800 dark:text-white">
              {editTarget.role === 'STAFF' ? 'Change Linked Employee' : 'Edit Branch/Department'}
            </h2>
            <p className="text-sm text-gray-500 dark:text-ink-400">
              <span className="font-semibold text-gray-700 dark:text-ink-200">{editTarget.fullName}</span> ({editTarget.email}) — {editTarget.role}
            </p>
            <form onSubmit={handleEditSave} className="space-y-4">
              {editTarget.role === 'STAFF' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Which employee is this?</label>
                  <select
                    required
                    value={editEmployeeId}
                    onChange={(e) => setEditEmployeeId(e.target.value)}
                    className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="">Select an employee...</option>
                    {employees
                      .filter((emp) => emp.id === editTarget.employeeId || !users.some((u) => u.role === 'STAFF' && u.employeeId === emp.id))
                      .map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} — {emp.branch} · {emp.department === 'IRONING' ? 'Ironing' : 'Washing'}
                        </option>
                      ))}
                  </select>
                  <p className="text-xs text-slate-400 dark:text-ink-500 mt-1">Changing the employee moves Branch/Department below to match — unless you set them directly too.</p>
                </div>
              )}

              {editTarget.role !== 'SUPERVISOR' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Branch</label>
                  <select
                    value={editBranch}
                    onChange={(e) => setEditBranch(e.target.value)}
                    className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="HQ">HQ</option>
                    <option value="KM5">KM5</option>
                    {CROSS_BRANCH_ROLES.includes(editTarget.role) && (
                      <option value="All">All Branches (KM5 + HQ)</option>
                    )}
                  </select>
                </div>
              )}

              {editTarget.role === 'VIEWER' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">Department Access</label>
                  <select
                    value={editDepartment}
                    onChange={(e) => setEditDepartment(e.target.value)}
                    className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="">Both (Washing &amp; Ironing)</option>
                    <option value="WASHING">Washing only</option>
                    <option value="IRONING">Ironing only</option>
                  </select>
                </div>
              )}

              {(editTarget.role === 'APPROVER' || editTarget.role === 'SUPERVISOR' || editTarget.role === 'STAFF') && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-ink-300 mb-1">
                    {editTarget.role === 'SUPERVISOR'
                      ? 'Which department does this supervise?'
                      : editTarget.role === 'STAFF'
                      ? 'Department'
                      : "Which department's requests?"}
                  </label>
                  <select
                    required
                    value={editDepartment}
                    onChange={(e) => setEditDepartment(e.target.value)}
                    className="w-full border border-slate-300 dark:border-ink-600 dark:bg-ink-700 dark:text-white rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="">Select a department...</option>
                    <option value="WASHING">Washing</option>
                    <option value="IRONING">Ironing</option>
                  </select>
                </div>
              )}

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
