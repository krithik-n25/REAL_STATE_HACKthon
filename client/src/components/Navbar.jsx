import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Home, ArrowUpRight, LogOut, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { NAV_LINKS, ROLE_LABEL } from '../utils/roles.js';
import SeniorModeToggle from './SeniorModeToggle.jsx';

// overHero: on the home page the navbar floats over the photo (white text) until you scroll past it.
// Links come ONLY from the logged-in role (CONTRACT 8.1) – other roles' pages never appear.
export default function Navbar({ overHero = false }) {
  const { user, role, loading, logout } = useAuth();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight * 0.75);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const onDark = overHero && !scrolled;
  const links = NAV_LINKS[role] || NAV_LINKS.guest;

  return (
    <header className={`navbar ${onDark ? 'navbar--dark' : 'navbar--light'}`}>
      <Link to="/" className="nav-logo" aria-label="Aashray home">
        <span className="nav-logo-icon"><Home size={20} strokeWidth={2.2} /></span>
        <span className="nav-logo-text">
          <span className="nav-logo-name">Aashray</span>
          <span className="nav-logo-tagline">A Little help, A better Life</span>
        </span>
      </Link>

      <nav className="nav-links glass-pill" aria-label="Main">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            {l.label}
          </NavLink>
        ))}
      </nav>

      <div className="nav-actions">
        <SeniorModeToggle />
        <Link to="/#explore" className="btn btn-primary btn-sm nav-cta">
          Find a flat <ArrowUpRight size={16} />
        </Link>
        {!loading && !user && (
          <Link to="/login" className="btn btn-sm nav-login glass-pill">
            <LogIn size={15} /> Login
          </Link>
        )}
        {!loading && user && (
          <>
            <span className="nav-user glass-pill" title={`${user.name} · ${ROLE_LABEL[user.role]}`}>
              <span className="nav-user-name">{user.name}</span>
              <span className="chip chip--soft nav-role">{ROLE_LABEL[user.role] || user.role}</span>
            </span>
            <button type="button" className="btn btn-sm nav-logout glass-pill" onClick={logout}>
              <LogOut size={15} /> <span>Logout</span>
            </button>
          </>
        )}
      </div>
    </header>
  );
}
