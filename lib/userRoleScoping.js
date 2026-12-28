// Shared branch/department resolution rules for a User account — used by
// both creating (app/api/users/route.js) and editing (app/api/users/[id]/
// route.js) a login, so the two can never drift apart.

// Roles that can be scoped to a single branch OR left unscoped (branch =
// null, working/viewing both KM5 and HQ combined). ADMIN and SUPERVISOR
// aren't listed — their branch is always null, never chosen (every
// Supervisor sees and acts on both branches, no exceptions — see the
// Branch filter on Pending Requests/Approval Log instead). STAFF isn't
// listed either — its branch always comes from its linked Employee.
export const CROSS_BRANCH_CAPABLE_ROLES = ['VIEWER', 'SALES', 'QUALITY_CONTROL', 'REPORTS_VIEWER', 'APPROVER'];

export function resolveUserBranch(role, branch) {
  if (role === 'ADMIN' || role === 'SUPERVISOR') return null;
  if (CROSS_BRANCH_CAPABLE_ROLES.includes(role) && (!branch || branch === 'All')) return null;
  return branch || 'HQ';
}

// Department is only ever stored for VIEWER (optional — null = both) and
// APPROVER/SUPERVISOR (required — the caller validates that separately).
// STAFF's department comes from its linked Employee, handled by the
// caller. Every other role has no department.
export function resolveUserDepartment(role, department) {
  if (role === 'VIEWER' || role === 'APPROVER' || role === 'SUPERVISOR') return department || null;
  return null;
}
