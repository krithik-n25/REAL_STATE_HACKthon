import { motion } from 'framer-motion';
import { ArrowUpRight, Languages, HeartHandshake, Camera, ShieldCheck } from 'lucide-react';

const NOTES = [
  { id: 'area', text: 'We show the real carpet area – the space you can actually use, not the inflated "super" area.', className: 'hero-note--a' },
  { id: 'price', text: 'One honest total: GST, stamp duty, parking and deposits added in, before you pay anything.', className: 'hero-note--b' },
  { id: 'proof', text: 'Pay each instalment only after the builder uploads photo proof of the work.', className: 'hero-note--c' },
];

const FEATURES = [
  { icon: Languages, label: 'Gujarati · Hindi · English' },
  { icon: HeartHandshake, label: 'Senior Citizen Mode' },
  { icon: Camera, label: 'Photo proof before payment' },
  { icon: ShieldCheck, label: 'No double booking' },
];

const rise = (delay = 0) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.9, delay, ease: [0.22, 1, 0.36, 1] },
});

export default function Hero({ project }) {
  return (
    <section className="hero" aria-label="Aashray">
      <div className="hero-frame">
        <img className="hero-img" src="/images/courtyard.jpg" alt="Traditional courtyard with carved wooden pillars and terracotta roof tiles" />
        <div className="hero-overlay" />

        <motion.h1 className="hero-title" {...rise(0.1)}>AASHRAY</motion.h1>

        <motion.div className="hero-intro" {...rise(0.35)}>
          <p className="hero-lead">
            A Little help, A better Life. Honest homes{project ? ` at ${project.name}, ${project.location}` : ' in Ahmedabad'}: real area, true price, no surprises.
          </p>
          <a href="#explore" className="link-underline link-underline--light">
            Explore the tower <ArrowUpRight size={16} />
          </a>
        </motion.div>

        {NOTES.map((n, i) => (
          <motion.div key={n.id} className={`hero-note ${n.className}`} {...rise(0.6 + i * 0.15)}>
            <p className="glass-panel hero-note-text">{n.text}</p>
            <span className="hero-note-line" />
            <span className="hero-note-dot" />
          </motion.div>
        ))}

        <motion.p className="hero-corner" {...rise(0.8)}>
          Honest homes<br />built around<br />courtyards<br />in Gujarat
        </motion.p>

        <motion.ul className="hero-features" {...rise(0.9)}>
          {FEATURES.map(({ icon: Icon, label }) => (
            <li key={label} className="icon-btn glass-circle" title={label} aria-label={label}>
              <Icon size={17} />
            </li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}
