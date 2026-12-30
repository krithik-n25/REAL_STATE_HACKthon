import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext.jsx';
import { LANDING } from '../utils/roles.js';

// <ProtectedRoute roles={['admin']}>…</ProtectedRoute>
// Guest → login (and come back after). Wrong role → own landing page + toast.
export default function ProtectedRoute({ roles, children }) {
  const { user, role, loading } = useAuth();
  const location = useLocation();
  const wrongRole = !loading && user && !roles.includes(role);

  useEffect(() => {
    if (wrongRole) toast.error("You don't have access to this page", { id: 'no-access' });
  }, [wrongRole]);

  if (loading) {
    return (
      <div className="center-state">
        <div className="spinner" />
      </div>
    );
  }
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (wrongRole) return <Navigate to={LANDING[role] || '/'} replace />;
  return children;
}
