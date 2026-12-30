import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpRight, Building2, Plus } from 'lucide-react';

// Same look as the shared placeholder card, plus the Phase 2 "Add a building" action.
export default function AdminPage() {
  return (
    <section className="page">
      <motion.div
        className="card placeholder-card"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className="chip chip--soft">Coming in Phase 3</span>
        <h1 className="section-title">Admin <em>Desk</em></h1>
        <p className="section-lead">All bookings, milestones and payment demands in one calm place.</p>
        <Link to="/#explore" className="link-underline">Back to the live tower <ArrowUpRight size={15} /></Link>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
      >
        <Link to="/admin/add-building" className="card admin-action">
          <span className="admin-action-icon"><Building2 size={26} /></span>
          <span className="admin-action-text">
            <span className="admin-action-title">Add a <em>building</em></span>
            <span className="muted">Towers, floors and flat types – we draw it in 3D and create every flat for you.</span>
          </span>
          <span className="btn btn-primary admin-action-btn"><Plus size={18} /> Add a building <ArrowUpRight size={16} /></span>
        </Link>
      </motion.div>
    </section>
  );
}
