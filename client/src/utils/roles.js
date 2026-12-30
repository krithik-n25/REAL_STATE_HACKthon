// Role rules for the frontend (CONTRACT 8.1). The backend checks the role too –
// hiding links here is only for a clean UI, never the security itself.

export const LANDING = { buyer: '/', site_engineer: '/engineer', admin: '/admin' };

export const ROLE_LABEL = { buyer: 'Buyer', site_engineer: 'Site Engineer', admin: 'Admin' };

// Login doors (CONTRACT 8.6): /login/buyer · /login/engineer · /login/admin.
export const SLUG_TO_ROLE = { buyer: 'buyer', engineer: 'site_engineer', admin: 'admin' };
export const ROLE_TO_SLUG = { buyer: 'buyer', site_engineer: 'engineer', admin: 'admin' };

// Text for the role cards + role login pages (icons live in the components).
export const ROLE_CARDS = [
  { role: 'buyer', title: 'Buyer', line: 'Find, book and track your home' },
  { role: 'site_engineer', title: 'Site Engineer', line: 'Upload photo proof of construction' },
  { role: 'admin', title: 'Admin (Builder)', line: 'Manage buildings, bookings and payments' },
];

export const NAV_LINKS = {
  guest:         [{ to: '/', label: 'Explore' }, { to: '/company', label: 'Company' }],
  buyer:         [{ to: '/', label: 'Explore' }, { to: '/company', label: 'Company' }, { to: '/my-payments', label: 'My Payments' }],
  site_engineer: [{ to: '/', label: 'Explore' }, { to: '/company', label: 'Company' }, { to: '/engineer', label: 'Engineer Desk' }],
  admin:         [{ to: '/', label: 'Explore' }, { to: '/company', label: 'Company' }, { to: '/admin', label: 'Admin Desk' }],
};

// Protected pages → roles allowed (public pages are not listed).
const PROTECTED = [
  { match: /^\/book\/[^/]+\/?$/, roles: ['buyer'] },
  { match: /^\/my-payments\/?$/, roles: ['buyer'] },
  { match: /^\/engineer\/?$/, roles: ['site_engineer'] },
  { match: /^\/admin(\/add-building)?\/?$/, roles: ['admin'] },
];

// Can this role open this path? Used to decide where to go after login.
export function canAccess(role, path) {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return false;
  const pathname = path.split(/[?#]/)[0];
  if (pathname === '/login' || pathname.startsWith('/login/')) return false;
  const rule = PROTECTED.find((r) => r.match.test(pathname));
  return rule ? rule.roles.includes(role) : true;
}
