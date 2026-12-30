import { Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import Navbar from './Navbar.jsx';

export default function Layout() {
  const { pathname, hash } = useLocation();

  // New page → start at the top (unless we jump to a section like /#explore).
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  const isHome = pathname === '/';
  return (
    <div className={`app-shell ${isHome ? 'is-home' : ''}`}>
      <Navbar overHero={isHome} />
      <main className="app-main">
        <Outlet />
      </main>
      <footer className="app-footer">
        <span className="footer-brand">Aashray</span>
        <span className="muted">A Little help, A better Life · Honest homes across India</span>
      </footer>
    </div>
  );
}
