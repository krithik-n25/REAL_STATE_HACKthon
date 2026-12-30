import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';

// Shared look for pages that arrive in later phases.
export default function PlaceholderPage({ word, italic, phase, children }) {
  return (
    <section className="page">
      <motion.div
        className="card placeholder-card"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className="chip chip--soft">Coming in Phase {phase}</span>
        <h1 className="section-title">{word} <em>{italic}</em></h1>
        <p className="section-lead">{children}</p>
        <Link to="/#explore" className="link-underline">Back to the live tower <ArrowUpRight size={15} /></Link>
      </motion.div>
    </section>
  );
}
