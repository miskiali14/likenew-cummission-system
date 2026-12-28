// Branch isolation boundary: non-admins can never see/write outside their own
// branch, regardless of what a client sends in the query/body. A Supervisor
// always covers both — like Admin/Reports Viewer, free to filter down to one
// branch on demand (see the Branch select on Pending Requests/Approval Log).
export const resolveBranch = (user, searchParams) => {
  if (user.role === 'ADMIN' || user.role === 'REPORTS_VIEWER' || user.role === 'SUPERVISOR') {
    const branch = searchParams.get('branch');
    return branch && branch !== 'All' ? branch : undefined;
  }
  return user.branch;
};

export const ROLE_DEPARTMENT_MAP = {
  SALES: 'WASHING',
  QUALITY_CONTROL: 'IRONING',
};
