import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { ArrowLeft, ArrowUpRight, Eye, EyeOff, Mail, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { LANDING, ROLE_CARDS, ROLE_LABEL, SLUG_TO_ROLE, canAccess } from '../utils/roles.js';
import { LoggedInCard, ROLE_ICON, rise } from '../components/LoginParts.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// /login/:roleSlug – step 2: this role's own login form. The role is sent to the backend,
// which refuses accounts of any other role (CONTRACT 8.6).
export default function RoleLoginPage() {
  const { roleSlug } = useParams();
  const role = SLUG_TO_ROLE[roleSlug];
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!role) return <Navigate to="/login" replace />;
  if (user) return <LoggedInCard />;

  const card = ROLE_CARDS.find((c) => c.role === role);
  const Icon = ROLE_ICON[role];
  const label = ROLE_LABEL[role];
  const backTo = next ? `/login?next=${encodeURIComponent(next)}` : '/login';

  async function onSubmit(e) {
    e.preventDefault();
    const errs = {};
    if (!email.trim() || !EMAIL_RE.test(email.trim())) errs.email = 'Enter a valid email';
    if (!password) errs.password = 'Enter your password';
    setFieldErrors(errs);
    setApiError('');
    if (Object.keys(errs).length) return;

    setSubmitting(true);
    try {
      const u = await login(email.trim(), password, role);
      toast.success(`Welcome, ${u.name}`);
      navigate(next && canAccess(u.role, next) ? next : LANDING[u.role] || '/', { replace: true });
    } catch (err) {
      setApiError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <section className="page page--wide">
      <div className="login-grid">
        <motion.div className="card placeholder-card login-intro" {...rise()}>
          <span className="role-hero-icon"><Icon size={30} /></span>
          <h1 className="section-title">{label} <em>login</em></h1>
          <p className="section-lead">{card.line}.</p>
          <span className="chip chip--soft"><ShieldCheck size={13} /> Only {label} accounts can sign in here</span>
          <Link to={backTo} className="link-underline"><ArrowLeft size={15} /> Change role</Link>
        </motion.div>

        <motion.form className="card login-card" onSubmit={onSubmit} noValidate {...rise(0.12)}>
          <p className="eyebrow">{label} login</p>
          <h2 className="login-title">Your <em>account</em></h2>

          <label className="field">
            <span className="field-label">Email</span>
            <span className={`input-wrap ${fieldErrors.email ? 'has-error' : ''}`}>
              <Mail size={17} />
              <input
                type="email"
                className="input"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!fieldErrors.email}
              />
            </span>
            {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
          </label>

          <label className="field">
            <span className="field-label">Password</span>
            <span className={`input-wrap ${fieldErrors.password ? 'has-error' : ''}`}>
              <Lock size={17} />
              <input
                type={showPassword ? 'text' : 'password'}
                className="input"
                autoComplete="current-password"
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={!!fieldErrors.password}
              />
              <button
                type="button"
                className="input-icon-btn"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
            {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
          </label>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? <><span className="spinner spinner--sm" /> Logging in…</> : <>Log in as {label} <ArrowUpRight size={16} /></>}
          </button>

          {apiError && <p className="form-error" role="alert">{apiError}</p>}
        </motion.form>
      </div>
    </section>
  );
}
