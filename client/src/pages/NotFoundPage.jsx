import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <section className="page">
      <div className="card placeholder-card">
        <span className="chip chip--soft">404</span>
        <h1 className="section-title">Page not <em>found</em></h1>
        <p className="section-lead">This page does not exist. The tower is still standing, though.</p>
        <Link to="/" className="btn btn-primary">Go home <ArrowUpRight size={16} /></Link>
      </div>
    </section>
  );
}
