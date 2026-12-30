import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, Camera } from 'lucide-react';
import '../styles/phase3.css';

// Full-size proof photo. Click outside / Esc / ✕ closes it.
// Use inside <AnimatePresence> for the fade-out.
export default function PhotoLightbox({ src, caption, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal(
    <motion.div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={caption || 'Proof photo'}
      onClick={onClose}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      <button type="button" className="icon-btn glass-circle lightbox-close" onClick={onClose} aria-label="Close photo">
        <X size={20} />
      </button>
      <motion.figure
        className="lightbox-figure"
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.94, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.96, y: 8 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <img src={src} alt={caption || 'Construction proof photo'} />
        {caption && (
          <figcaption className="lightbox-caption glass-pill">
            <Camera size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />
            {caption}
          </figcaption>
        )}
      </motion.figure>
    </motion.div>,
    document.body,
  );
}
