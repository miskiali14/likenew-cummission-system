'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  UserCog,
  ClipboardList,
  Wallet,
  Briefcase,
  Coins,
  Printer,
  MessageSquareWarning,
  BarChart3,
  Boxes,
  WashingMachine,
  Shirt,
  Eye,
  Headset,
  PhoneCall,
  ChevronDown,
  Settings2,
  Flame,
  PackagePlus,
  ClipboardCheck,
  Star,
  LogOut,
  FileText,
  Hourglass,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';

function NavLink({ href, icon: Icon, label, isActive, onClose, indent }) {
  return (
    <Link
      href={href}
      onClick={onClose}
      className={`flex items-center gap-2.5 pr-3 py-2.5 rounded-lg transition text-sm border-l-2 ${indent ? 'ml-2' : ''} ${
        isActive
          ? 'bg-gradient-to-r from-brand-600 to-brand-500 text-white font-medium border-l-white/80 pl-[10px] shadow-[0_4px_12px_-2px_rgba(109,70,152,0.6)]'
          : 'text-slate-300 border-l-transparent hover:bg-white/5 hover:text-white pl-3'
      }`}
    >
      <Icon size={16} className="shrink-0" />
      <span className="truncate">{label}</span>
    </Link>
  );
}

function NavGroup({ storageKey, label, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(`sidebar_${storageKey}`);
      if (stored !== null) setOpen(stored === '1');
    } catch (e) {
      // localStorage unavailable — keep default
    }
  }, [storageKey]);

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(`sidebar_${storageKey}`, next ? '1' : '0');
      } catch (e) {
        // ignore
      }
      return next;
    });
  };

  return (
    <div>
      <button
        onClick={toggle}
        className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 uppercase tracking-wide hover:text-slate-300 hover:bg-white/5 transition"
      >
        <span>{label}</span>
        <ChevronDown size={14} className={`transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && <div className="space-y-1 mt-0.5">{children}</div>}
    </div>
  );
}

export default function Sidebar({ user, isOpen = false, onClose = () => {} }) {
  const pathname = usePathname();
  const router = useRouter();
  const userRole = user?.role;

  const isActive = (path) => pathname === path;

  // Lives here (not on individual pages) so it's reachable from every page,
  // for every role — several roles (Customer Care, Call Center, Customer
  // Ops) have no nav link back to the one page that used to carry this.
  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/login');
  };

  return (
    <>
      {/* Backdrop — mobile only, closes the drawer on tap */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`w-64 bg-gradient-to-b from-brand-900 via-slate-900 to-slate-900 text-white min-h-screen p-4 flex flex-col justify-between
          fixed inset-y-0 left-0 z-50 transition-transform duration-200 ease-in-out
          md:static md:translate-x-0
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
      <div onClick={(e) => { if (e.target.closest('a')) onClose(); }}>
        <div className="mb-6 flex items-center gap-2.5 border-b border-white/10 pb-4">
          <img src="/likenew-logo.png" alt="" className="w-9 h-9 rounded-lg shadow-sm shrink-0" />
          <div className="font-bold text-base tracking-wide leading-tight">
            Likenew<br />Laundry
          </div>
        </div>

        <nav className="space-y-4 overflow-y-auto max-h-[calc(100vh-140px)] pr-1">
          {/* ================= ADMIN ONLY ================= */}
          {userRole === 'ADMIN' && (
            <>
              <NavLink href="/dashboard" icon={LayoutDashboard} label="Overview" isActive={isActive('/dashboard')} />

              <NavGroup storageKey="admin_team" label="Team">
                <NavLink href="/dashboard/users" icon={Users} label="Users Management" isActive={isActive('/dashboard/users')} indent />
                <NavLink href="/dashboard/employees" icon={UserCog} label="Employees & Commission" isActive={isActive('/dashboard/employees')} indent />
                <NavLink href="/dashboard/registrars" icon={ClipboardList} label="Assigned By List" isActive={isActive('/dashboard/registrars')} indent />
              </NavGroup>

              <NavGroup storageKey="admin_reports" label="Reports">
                <NavLink href="/dashboard/financial-report" icon={Wallet} label="Financial Report" isActive={isActive('/dashboard/financial-report')} indent />
                <NavLink href="/dashboard/reports" icon={Printer} label="Print Reports" isActive={isActive('/dashboard/reports')} indent />
                <NavLink href="/dashboard/pending-requests" icon={Hourglass} label="Pending Requests" isActive={isActive('/dashboard/pending-requests')} indent />
                <NavLink href="/dashboard/approval-log" icon={UserCheck} label="Approval Log" isActive={isActive('/dashboard/approval-log')} indent />
                <NavLink href="/dashboard/rejected-requests" icon={XCircle} label="Rejected Requests" isActive={isActive('/dashboard/rejected-requests')} indent />
                <NavLink href="/dashboard/deleted-logs" icon={Trash2} label="Deleted Orders" isActive={isActive('/dashboard/deleted-logs')} indent />
              </NavGroup>

              <NavGroup storageKey="admin_items" label="Customer Items">
                <NavLink href="/dashboard/customer-items" icon={Briefcase} label="Customer Items" isActive={isActive('/dashboard/customer-items')} indent />
                <NavLink href="/dashboard/customer-items/commission-report" icon={Coins} label="Item Commission Report" isActive={isActive('/dashboard/customer-items/commission-report')} indent />
              </NavGroup>

              <NavGroup storageKey="admin_complaints" label="Complaints">
                <NavLink href="/dashboard/complaints" icon={MessageSquareWarning} label="Complaints" isActive={isActive('/dashboard/complaints')} indent />
                <NavLink href="/dashboard/complaints/report" icon={BarChart3} label="Complaints Report" isActive={isActive('/dashboard/complaints/report')} indent />
                <NavLink href="/dashboard/damage-reports" icon={MessageSquareWarning} label="Damage Reports" isActive={isActive('/dashboard/damage-reports')} indent />
                <NavLink href="/dashboard/damage-reports/report" icon={BarChart3} label="Damage Reports Report" isActive={isActive('/dashboard/damage-reports/report')} indent />
              </NavGroup>

              <NavGroup storageKey="admin_deadstock" label="Dead Stock">
                <NavLink href="/dashboard/dead-stock" icon={Boxes} label="Dead Stock" isActive={isActive('/dashboard/dead-stock')} indent />
                <NavLink href="/dashboard/dead-stock/report" icon={BarChart3} label="Dead Stock Report" isActive={isActive('/dashboard/dead-stock/report')} indent />
                <NavLink href="/dashboard/new-dead-stock" icon={PackagePlus} label="New Dead Stock" isActive={isActive('/dashboard/new-dead-stock')} indent />
                <NavLink href="/dashboard/new-dead-stock/report" icon={BarChart3} label="New Dead Stock Report" isActive={isActive('/dashboard/new-dead-stock/report')} indent />
                <NavLink href="/dashboard/new-dead-stock/staff" icon={ClipboardList} label="New Dead Stock Staff" isActive={isActive('/dashboard/new-dead-stock/staff')} indent />
              </NavGroup>

              <NavLink href="/dashboard/streak-discounts" icon={Flame} label="Snapchat Streak Discount" isActive={isActive('/dashboard/streak-discounts')} />
              <NavLink href="/dashboard/customer-surveys" icon={ClipboardCheck} label="Customer Loyalty Calls" isActive={isActive('/dashboard/customer-surveys')} />
              <NavLink href="/dashboard/customer-surveys/report" icon={BarChart3} label="Loyalty Calls Report" isActive={isActive('/dashboard/customer-surveys/report')} />
              <NavLink href="/dashboard/feedback" icon={Star} label="Customer Feedback" isActive={isActive('/dashboard/feedback')} />
              <NavLink href="/dashboard/job-applications" icon={FileText} label="Job Applications" isActive={isActive('/dashboard/job-applications')} />

              <div className="border-t border-white/10 pt-1" />
            </>
          )}

          {/* ================= SALES ================= */}
          {userRole === 'SALES' && (
            <>
              <div className="text-xs font-semibold text-slate-500 uppercase px-3 py-1">Sales Section</div>
              <NavLink href="/dashboard" icon={WashingMachine} label="Washing Logs & Report" isActive={isActive('/dashboard')} />
              <NavLink href="/dashboard/complaints" icon={MessageSquareWarning} label="Complaints" isActive={isActive('/dashboard/complaints')} />
              <NavLink href="/dashboard/new-dead-stock" icon={PackagePlus} label="New Dead Stock" isActive={isActive('/dashboard/new-dead-stock')} />
              <NavLink href="/dashboard/streak-discounts" icon={Flame} label="Snapchat Streak Discount" isActive={isActive('/dashboard/streak-discounts')} />
            </>
          )}

          {/* ================= CUSTOMER CARE ================= */}
          {userRole === 'CUSTOMER_CARE' && (
            <>
              <div className="text-xs font-semibold text-slate-500 uppercase px-3 py-1 flex items-center gap-1.5">
                <Headset size={14} /> Customer Care
              </div>
              <NavLink href="/dashboard/complaints" icon={MessageSquareWarning} label="Complaints" isActive={isActive('/dashboard/complaints')} />
              <NavLink href="/dashboard/complaints/report" icon={BarChart3} label="Complaints Report" isActive={isActive('/dashboard/complaints/report')} />
              <NavLink href="/dashboard/damage-reports" icon={MessageSquareWarning} label="Damage Reports" isActive={isActive('/dashboard/damage-reports')} />
              <NavLink href="/dashboard/damage-reports/report" icon={BarChart3} label="Damage Reports Report" isActive={isActive('/dashboard/damage-reports/report')} />
              <NavLink href="/dashboard/dead-stock" icon={Boxes} label="Dead Stock" isActive={isActive('/dashboard/dead-stock')} />
              <NavLink href="/dashboard/dead-stock/report" icon={BarChart3} label="Dead Stock Report" isActive={isActive('/dashboard/dead-stock/report')} />
              <NavLink href="/dashboard/new-dead-stock" icon={PackagePlus} label="New Dead Stock" isActive={isActive('/dashboard/new-dead-stock')} />
              <NavLink href="/dashboard/new-dead-stock/report" icon={BarChart3} label="New Dead Stock Report" isActive={isActive('/dashboard/new-dead-stock/report')} />
              <NavLink href="/dashboard/new-dead-stock/staff" icon={ClipboardList} label="New Dead Stock Staff" isActive={isActive('/dashboard/new-dead-stock/staff')} />
              <NavLink href="/dashboard/streak-discounts" icon={Flame} label="Snapchat Streak Discount" isActive={isActive('/dashboard/streak-discounts')} />
              <NavLink href="/dashboard/customer-surveys" icon={ClipboardCheck} label="Customer Loyalty Calls" isActive={isActive('/dashboard/customer-surveys')} />
              <NavLink href="/dashboard/customer-surveys/report" icon={BarChart3} label="Loyalty Calls Report" isActive={isActive('/dashboard/customer-surveys/report')} />
              <NavLink href="/dashboard/feedback" icon={Star} label="Customer Feedback" isActive={isActive('/dashboard/feedback')} />
            </>
          )}

          {/* ================= CALL CENTER ================= */}
          {userRole === 'CALL_CENTER' && (
            <>
              <div className="text-xs font-semibold text-slate-500 uppercase px-3 py-1 flex items-center gap-1.5">
                <PhoneCall size={14} /> Call Center
              </div>
              <NavLink href="/dashboard/customer-items" icon={Briefcase} label="Customer Items" isActive={isActive('/dashboard/customer-items')} />
              <NavLink href="/dashboard/customer-items/commission-report" icon={Coins} label="My Commission Report" isActive={isActive('/dashboard/customer-items/commission-report')} />
              <NavLink href="/dashboard/complaints" icon={MessageSquareWarning} label="Complaints" isActive={isActive('/dashboard/complaints')} />
              <NavLink href="/dashboard/new-dead-stock" icon={PackagePlus} label="New Dead Stock" isActive={isActive('/dashboard/new-dead-stock')} />
            </>
          )}

          {/* ================= CUSTOMER OPS (bespoke: Items + Complaints + Dead Stock) ================= */}
          {userRole === 'CUSTOMER_OPS' && (
            <>
              <div className="text-xs font-semibold text-slate-500 uppercase px-3 py-1 flex items-center gap-1.5">
                <Settings2 size={14} /> Customer Ops
              </div>
              <NavLink href="/dashboard/customer-items" icon={Briefcase} label="Customer Items" isActive={isActive('/dashboard/customer-items')} />
              <NavLink href="/dashboard/customer-items/commission-report" icon={Coins} label="Item Commission Report" isActive={isActive('/dashboard/customer-items/commission-report')} />
              <NavLink href="/dashboard/complaints" icon={MessageSquareWarning} label="Complaints" isActive={isActive('/dashboard/complaints')} />
              <NavLink href="/dashboard/complaints/report" icon={BarChart3} label="Complaints Report" isActive={isActive('/dashboard/complaints/report')} />
              <NavLink href="/dashboard/dead-stock" icon={Boxes} label="Dead Stock" isActive={isActive('/dashboard/dead-stock')} />
              <NavLink href="/dashboard/dead-stock/report" icon={BarChart3} label="Dead Stock Report" isActive={isActive('/dashboard/dead-stock/report')} />
              <NavLink href="/dashboard/new-dead-stock" icon={PackagePlus} label="New Dead Stock" isActive={isActive('/dashboard/new-dead-stock')} />
              <NavLink href="/dashboard/new-dead-stock/report" icon={BarChart3} label="New Dead Stock Report" isActive={isActive('/dashboard/new-dead-stock/report')} />
              <NavLink href="/dashboard/new-dead-stock/staff" icon={ClipboardList} label="New Dead Stock Staff" isActive={isActive('/dashboard/new-dead-stock/staff')} />
              <NavLink href="/dashboard/streak-discounts" icon={Flame} label="Snapchat Streak Discount" isActive={isActive('/dashboard/streak-discounts')} />
              <NavLink href="/dashboard/customer-surveys" icon={ClipboardCheck} label="Customer Loyalty Calls" isActive={isActive('/dashboard/customer-surveys')} />
              <NavLink href="/dashboard/customer-surveys/report" icon={BarChart3} label="Loyalty Calls Report" isActive={isActive('/dashboard/customer-surveys/report')} />
              <NavLink href="/dashboard/feedback" icon={Star} label="Customer Feedback" isActive={isActive('/dashboard/feedback')} />
            </>
          )}

          {/* ================= RECRUITER (bespoke: Job Applications only) ================= */}
          {userRole === 'RECRUITER' && (
            <>
              <div className="text-xs font-semibold text-slate-500 uppercase px-3 py-1 flex items-center gap-1.5">
                <FileText size={14} /> Recruiting
              </div>
              <NavLink href="/dashboard/job-applications" icon={FileText} label="Job Applications" isActive={isActive('/dashboard/job-applications')} />
            </>
          )}

          {/* ================= REPORTS VIEWER (bespoke: Financial + Print Reports) ================= */}
          {userRole === 'REPORTS_VIEWER' && (
            <>
              <div className="text-xs font-semibold text-slate-500 uppercase px-3 py-1 flex items-center gap-1.5">
                <BarChart3 size={14} /> Reports
              </div>
              <NavLink href="/dashboard/financial-report" icon={Wallet} label="Financial Report" isActive={isActive('/dashboard/financial-report')} />
              <NavLink href="/dashboard/reports" icon={Printer} label="Print Reports" isActive={isActive('/dashboard/reports')} />
              <NavLink href="/dashboard/pending-requests" icon={Hourglass} label="Pending Requests" isActive={isActive('/dashboard/pending-requests')} />
              <NavLink href="/dashboard/approval-log" icon={UserCheck} label="Approval Log" isActive={isActive('/dashboard/approval-log')} />
              <NavLink href="/dashboard/deleted-logs" icon={Trash2} label="Deleted Orders" isActive={isActive('/dashboard/deleted-logs')} />
            </>
          )}

          {/* ================= STAFF (bespoke: submit own logs for approval) ================= */}
          {userRole === 'STAFF' && (
            <>
              <div className="text-xs font-semibold text-slate-500 uppercase px-3 py-1 flex items-center gap-1.5">
                <ClipboardList size={14} /> My Work
              </div>
              <NavLink href="/dashboard/my-logs" icon={ClipboardList} label="My Logs" isActive={isActive('/dashboard/my-logs')} />
            </>
          )}

          {/* ================= APPROVER (bespoke: review STAFF requests only) ================= */}
          {(userRole === 'APPROVER' || userRole === 'SUPERVISOR') && (
            <>
              <div className="text-xs font-semibold text-slate-500 uppercase px-3 py-1 flex items-center gap-1.5">
                <Hourglass size={14} /> Approvals
              </div>
              <NavLink href="/dashboard/pending-requests" icon={Hourglass} label="Pending Requests" isActive={isActive('/dashboard/pending-requests')} />
              <NavLink href="/dashboard/rejected-requests" icon={XCircle} label="Rejected Requests" isActive={isActive('/dashboard/rejected-requests')} />
              {/* SUPERVISOR only — oversight of every branch-level Approver
                  in their department; a plain APPROVER doesn't get this. */}
              {userRole === 'SUPERVISOR' && (
                <>
                  <NavLink href="/dashboard/approval-log" icon={UserCheck} label="Approval Log" isActive={isActive('/dashboard/approval-log')} />
                  <NavLink href="/dashboard/damage-reports" icon={MessageSquareWarning} label="Report Damage" isActive={isActive('/dashboard/damage-reports')} />
                  <NavLink href="/dashboard/damage-reports/report" icon={BarChart3} label="Damage Reports Report" isActive={isActive('/dashboard/damage-reports/report')} />
                  <NavLink href="/dashboard/complaints" icon={MessageSquareWarning} label="Complaints" isActive={isActive('/dashboard/complaints')} />
                </>
              )}
            </>
          )}

          {/* ================= QUALITY CONTROL ================= */}
          {userRole === 'QUALITY_CONTROL' && (
            <>
              <div className="text-xs font-semibold text-slate-500 uppercase px-3 py-1">QC Section</div>
              <NavLink href="/dashboard" icon={Shirt} label="Ironing Logs & Report" isActive={isActive('/dashboard')} />
            </>
          )}

          {/* ================= VIEWER (read-only) ================= */}
          {userRole === 'VIEWER' && (
            <>
              <div className="text-xs font-semibold text-slate-500 uppercase px-3 py-1">Viewer</div>
              <NavLink href="/dashboard" icon={Eye} label="Branch Overview" isActive={isActive('/dashboard')} />
              {user?.canManageLogs && (
                <NavLink
                  href="/dashboard/washing-order"
                  icon={WashingMachine}
                  label={`${user?.department === 'IRONING' ? 'Ironing' : 'Washing'} Order`}
                  isActive={isActive('/dashboard/washing-order')}
                />
              )}
            </>
          )}
        </nav>
      </div>

      {/* Profile Info */}
      <div className="border-t border-white/10 pt-4 flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center text-sm font-bold shrink-0 shadow-sm">
          {(user?.fullName || 'U').trim().charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold truncate">{user?.fullName || 'User'}</div>
          <div className="text-xs text-brand-300 capitalize truncate">{user?.role} — {user?.branch || 'HQ'}</div>
        </div>
        <button
          onClick={handleLogout}
          title="Logout"
          className="shrink-0 p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition"
        >
          <LogOut size={18} />
        </button>
      </div>
      </aside>
    </>
  );
}
