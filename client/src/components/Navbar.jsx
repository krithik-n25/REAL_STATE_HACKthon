import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Home, ArrowUpRight } from 'lucide-react';

const LINKS = [
  { to: '/', label: 'Explore', end: true },
  { to: '/my-payments', label: 'My Payments' },
  { to: '/engineer', label: 'Engineer' },
  { to: '/admin', label: 'Admin' },
];

// overHero: on the home page the navbar floats over the photo (white text) until you scroll past it.
export default function Navbar({ overHero = false }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight * 0.75);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const onDark = overHero && !scrolled;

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
        {LINKS.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            {l.label}
          </NavLink>
        ))}
      </nav>

      <div className="nav-actions">
        <Link to="/#explore" className="btn btn-primary btn-sm nav-cta">
          Find a flat <ArrowUpRight size={16} />
        </Link>
        {/* Phase 2: login + Senior Mode toggle go here */}
        <div id="nav-right" />
      </div>
    </header>
  );
}
