import { useCallback, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import FloorPlan2D from './flat/FloorPlan2D.jsx';
import FlatInterior3D from './flat/FlatInterior3D.jsx';
import { flatPlan } from './flat/floorPlans.js';
import { formatLakh, shownStatus } from '../utils/format.js';

// "Flat Types" cards: one per BHK, built from the live unit list (no extra API).
export default function FlatTypes({ units, builtFloors = null, floorPlans = null }) {
  const [open, setOpen] = useState(null);
  const close = useCallback(() => setOpen(null), []);

  const types = useMemo(() => {
    const map = new Map();
    for (const u of units) {
      const t = map.get(u.bhk) || { bhk: u.bhk, carpet_area: u.carpet_area, super_area: u.super_area, facing: u.facing, from: Infinity, available: 0, under_construction: 0 };
      t.from = Math.min(t.from, u.total_price);
      const status = shownStatus(u, builtFloors);
      if (status === 'available' || status === 'under_construction') t[status] += 1;
      map.set(u.bhk, t);
    }
    return [...map.values()].sort((a, b) => a.bhk - b.bhk);
  }, [units, builtFloors]);

  // One layout per BHK, kept between polls so the drawings and the 3D view stay still.
  const plans = useMemo(() => Object.fromEntries([1, 2, 3].map((bhk) => [bhk, flatPlan(floorPlans, bhk)])), [floorPlans]);

  if (types.length === 0) return null;

  return (
    <section className="section" id="flat-types">
      <div className="section-head">
        <motion.h2 className="section-title" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.7 }}>
          Flat <em>Types</em>
        </motion.h2>
        <p className="section-lead">
          Every layout, drawn honestly. Open one to walk through the rooms in 3D – sizes are shown in feet, and the price is the full price.
        </p>
      </div>
      <div className="type-grid">
        {types.map((t, i) => (
          <motion.article
            key={t.bhk}
            className="card type-card"
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.7, delay: i * 0.1 }}
          >
            <button type="button" className="type-card-media" onClick={() => setOpen(t)} aria-label={`Walk inside a ${t.bhk} BHK in 3D`}>
              <FloorPlan2D plan={plans[t.bhk]} facing="north" compact />
            </button>
            <div className="type-card-body">
              <div className="type-card-row">
                <h3>{t.bhk} BHK</h3>
                <span className="chip chip--soft">{t.available} available</span>
              </div>
              <p className="muted small">{t.carpet_area} sq ft carpet · {t.super_area} sq ft advertised</p>
              {t.under_construction > 0 && <p className="muted small">+ {t.under_construction} under construction</p>}
              <p className="type-card-price">from <strong>{formatLakh(t.from)}</strong> <span className="muted small">all-in</span></p>
              <button type="button" className="link-underline" onClick={() => setOpen(t)}>
                Walk inside in 3D <ArrowUpRight size={15} />
              </button>
            </div>
          </motion.article>
        ))}
      </div>

      <AnimatePresence>
        {open && (
          <FlatInterior3D
            plan={plans[open.bhk]}
            facing={open.facing}
            title={`${open.bhk} BHK layout`}
            subtitle={`${open.carpet_area} sq ft carpet area`}
            carpetArea={open.carpet_area}
            onClose={close}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
