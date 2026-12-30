import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Building, CircleCheck, Timer, Lock, Wallet, Hourglass, Camera, Hammer } from 'lucide-react';
import { getAdminSummary } from '../api/api.js';
import { formatRupees } from '../utils/format.js';
import '../styles/phase4.css';

// 📊 Admin summary for one project. refreshKey changes → load again (e.g. after a demand is raised).
export default function SummaryCards({ projectId, refreshKey = 0 }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError('');
    getAdminSummary(projectId)
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [projectId, refreshKey, attempt]);

  if (error) {
    return (
      <div className="error-box">
        <p>{error}</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
      </div>
    );
  }
  if (!data) return <div className="center-state" style={{ minHeight: 140 }}><div className="spinner" /></div>;

  const cards = [
    { key: 'total', label: 'Total flats', value: data.total_units, Icon: Building },
    { key: 'available', label: 'Available', value: data.available_units, Icon: CircleCheck, tone: 'available' },
    { key: 'building', label: 'Under construction', value: data.under_construction_units, Icon: Hammer },
    { key: 'hold', label: 'On hold', value: data.on_hold_units, Icon: Timer, tone: 'on_hold' },
    { key: 'booked', label: 'Booked', value: data.booked_units, Icon: Lock, tone: 'booked' },
    { key: 'collected', label: 'Money collected', value: formatRupees(data.total_collected), Icon: Wallet, tone: 'money', wide: true },
    { key: 'pending', label: 'Pending', value: formatRupees(data.total_pending), Icon: Hourglass, tone: 'pending', wide: true },
    { key: 'proofs', label: 'Milestones waiting for proof', value: data.pending_proofs, Icon: Camera, tone: 'proof' },
  ];

  return (
    <div className="summary-grid">
      {cards.map(({ key, label, value, Icon, tone, wide }, i) => (
        <motion.div
          key={key}
          className={`summary-card ${tone ? `is-${tone}` : ''} ${wide ? 'is-wide' : ''}`}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: i * 0.04, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="summary-icon"><Icon size={17} /></span>
          <strong className="summary-value">{value}</strong>
          <span className="summary-label">{label}</span>
        </motion.div>
      ))}
    </div>
  );
}
