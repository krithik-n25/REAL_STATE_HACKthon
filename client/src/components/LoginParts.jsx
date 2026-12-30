import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpRight, LogOut, Home, HardHat, Building2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { LANDING, ROLE_LABEL } from '../utils/roles.js';

// Shared pieces of the two login pages (role picker + role login form).
export const ROLE_ICON = { buyer: Home, site_engineer: HardHat, admin: Building2 };

export const rise = (delay = 0) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] },
});

// Shown on /login and /login/:role when this tab is already logged in. Never switches roles by itself.
export function LoggedInCard() {
  const { user, logout } = useAuth();
  return (
    <section className="page">
      <motion.div className="card placeholder-card" {...rise()}>
        <span className="chip chip--soft">{ROLE_LABEL[user.role]}</span>
        <h1 className="section-title">Welcome <em>back</em></h1>
        <p className="section-lead">
          You're logged in as <strong>{user.name}</strong> ({ROLE_LABEL[user.role]}). Log out to switch role.
        </p>
        <div className="login-actions">
          <Link to={LANDING[user.role] || '/'} className="btn btn-primary">Go to my desk <ArrowUpRight size={16} /></Link>
          <button type="button" className="btn btn-outline" onClick={logout}><LogOut size={16} /> Logout</button>
        </div>
      </motion.div>
    </section>
  );
}
