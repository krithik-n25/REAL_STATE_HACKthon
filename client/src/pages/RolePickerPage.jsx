import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, ShieldCheck, Camera, HeartHandshake } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLE_CARDS, ROLE_TO_SLUG } from '../utils/roles.js';
import { LoggedInCard, ROLE_ICON, rise } from '../components/LoginParts.jsx';

const POINTS = [
  { icon: ShieldCheck, text: 'Buyers book a flat – no double booking, ever.' },
  { icon: Camera, text: 'Site engineers upload photo proof of the work.' },
  { icon: HeartHandshake, text: 'Admins raise payments only after that proof.' },
];

// /login – step 1: choose who you are. Each role has its own door (CONTRACT 8.6).
export default function RolePickerPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const next = params.get('next');

  if (user) return <LoggedInCard />;

  const nextQuery = next ? `?next=${encodeURIComponent(next)}` : '';

  return (
    <section className="page page--wide">
      <div className="login-grid">
        <motion.div className="card placeholder-card login-intro" {...rise()}>
          <span className="chip chip--soft">Buyer · Site Engineer · Admin</span>
          <h1 className="section-title">Welcome <em>home</em></h1>
          <p className="section-lead">
            Every role has its own door. Pick yours – you will only see the pages that belong to it.
          </p>
          <ul className="login-points">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text}><span className="login-point-icon"><Icon size={16} /></span>{text}</li>
            ))}
          </ul>
        </motion.div>

        <motion.div className="card login-card" {...rise(0.12)}>
          <p className="eyebrow">Log in</p>
          <h2 className="login-title">Who are <em>you?</em></h2>

          <nav className="role-cards" aria-label="Choose your role">
            {ROLE_CARDS.map(({ role, title, line }) => {
              const Icon = ROLE_ICON[role];
              return (
                <Link key={role} to={`/login/${ROLE_TO_SLUG[role]}${nextQuery}`} className="role-card">
                  <span className="role-card-icon"><Icon size={22} /></span>
                  <span className="role-card-text">
                    <span className="role-card-title">{title}</span>
                    <span className="role-card-line">{line}</span>
                  </span>
                  <span className="role-card-arrow" aria-hidden="true"><ArrowRight size={18} /></span>
                </Link>
              );
            })}
          </nav>

          <Link to="/#explore" className="link-underline role-guest">
            Continue as guest <ArrowUpRight size={15} />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
