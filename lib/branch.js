// Branch isolation boundary: non-admins can never see/write outside their own
// branch, regardless of what a client sends in the query/body. A Supervisor
// scoped to a single branch is locked to it just like anyone else — only one
// left unscoped (branch = null, covering both) gets to filter down to one on
// demand, same as Admin/Reports Viewer.
export const resolveBranch = (user, searchParams) => {
  if (user.role === 'ADMIN' || user.role === 'REPORTS_VIEWER' || (user.role === 'SUPERVISOR' && !user.branch)) {
    const branch = searchParams.get('branch');
    return branch && branch !== 'All' ? branch : undefined;
  }
  return user.branch;
};

export const ROLE_DEPARTMENT_MAP = {
  SALES: 'WASHING',
  QUALITY_CONTROL: 'IRONING',
};
