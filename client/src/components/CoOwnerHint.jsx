import { AnimatePresence, motion } from 'framer-motion';
import { Lightbulb } from 'lucide-react';
import '../styles/phase4.css';

// 👩 Soft hint, shown only when a co-owner name is typed. No numbers, no promises – rules differ by state.
export default function CoOwnerHint({ name }) {
  const show = !!(name && name.trim());
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          key="hint"
          className="coowner-hint"
          role="note"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="coowner-hint-inner">
            <span className="coowner-hint-icon"><Lightbulb size={16} /></span>
            <p>
              Adding a woman as co-owner may reduce stamp duty in some states and can help with home-loan and
              housing-scheme benefits. Please check the current rules for your state.
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
