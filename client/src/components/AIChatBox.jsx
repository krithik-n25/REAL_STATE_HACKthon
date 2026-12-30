import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Sparkles, X, Send, Volume2, Square, Eraser } from 'lucide-react';
import { askAI } from '../api/api.js';
import { capitalize, floorLabel } from '../utils/format.js';
import { findVoice, loadVoices } from './ReadAloudButton.jsx';
import '../styles/phase4.css';

const MAX = 300;
const KEEP = 10;
const EXAMPLES = [
  '2BHK ground floor 55 lakh ni andar?',
  '3 BHK under 80 lakh east facing',
  'बुजुर्गों के लिए आसान फ्लैट दिखाओ',
];
const VOICE = { en: 'en-IN', hi: 'hi-IN', gu: 'gu-IN' };
const VOICE_NAME = { en: 'English', hi: 'Hindi', gu: 'Gujarati' };
const speechOk = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

const lakh = (n) => `₹${Math.round(n / 10000) / 10} L`;

// "Filters understood" chips, built only from the SearchFilters the backend returned.
function filterChips(f) {
  if (!f) return [];
  const out = [];
  if (f.bhk) out.push(`${f.bhk} BHK`);
  if (f.min_price != null) out.push(`≥ ${lakh(f.min_price)}`);
  if (f.max_price != null) out.push(`≤ ${lakh(f.max_price)}`);
  if (f.floor_min === 0 && f.floor_max === 0) out.push('Ground floor');
  else {
    if (f.floor_min != null) out.push(`From ${floorLabel(f.floor_min).toLowerCase()}`);
    if (f.floor_max != null) out.push(`Up to ${floorLabel(f.floor_max).toLowerCase()}`);
  }
  if (f.facing) out.push(`${capitalize(f.facing)} facing`);
  if (f.senior_friendly) out.push('Senior friendly');
  if (f.available_only) out.push('Available now');
  return out;
}

let nextId = 1;

// 🤖 Ask Aashray – floating chat on the live tower. The answer's unit_ids glow in 3D via onHighlight.
export default function AIChatBox({ projectId, units, onHighlight, onSelectUnit }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [speakingId, setSpeakingId] = useState(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const reqRef = useRef(0);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy, open]);

  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);

  // Stop speaking when the chat unmounts.
  useEffect(() => () => { if (speechOk) window.speechSynthesis.cancel(); }, []);

  const push = (...m) => setMessages((list) => [...list, ...m].slice(-KEEP));

  async function send(raw) {
    const q = String(raw ?? text);
    if (busy) return;
    setText('');
    if (q.trim()) push({ id: nextId++, from: 'user', text: q.trim() });
    const id = ++reqRef.current;
    setBusy(true);
    try {
      const res = await askAI(q, projectId);
      if (id !== reqRef.current) return;
      push({ id: nextId++, from: 'ai', answer: res });
      onHighlight(res.unit_ids);
    } catch (e) {
      if (id !== reqRef.current) return;
      push({ id: nextId++, from: 'ai', error: e.message });
    } finally {
      if (id === reqRef.current) setBusy(false);
    }
  }

  async function speak(m) {
    if (!speechOk) return;
    const synth = window.speechSynthesis;
    if (speakingId === m.id) { synth.cancel(); setSpeakingId(null); return; }
    synth.cancel();
    const lang = m.answer.language || 'en';
    const voices = await loadVoices();
    const voice = findVoice(voices, VOICE[lang] || 'en-IN');
    if (!voice && lang !== 'en') {
      toast(`${VOICE_NAME[lang]} voice not installed on this device`, { id: 'voice-fallback' });
    }
    const u = new SpeechSynthesisUtterance(m.answer.reply);
    u.lang = voice ? voice.lang : (VOICE[lang] || 'en-IN');
    if (voice) u.voice = voice;
    u.rate = 0.95;
    u.onend = () => setSpeakingId((cur) => (cur === m.id ? null : cur));
    u.onerror = u.onend;
    setSpeakingId(m.id);
    synth.speak(u);
  }

  const unitNo = (id) => units.find((u) => u.id === id)?.unit_no || `#${id}`;
  const over = text.length > MAX;

  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button
            key="launcher"
            type="button"
            className="ai-launcher"
            onClick={() => setOpen(true)}
            initial={{ opacity: 0, y: 12, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.9 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <Sparkles size={18} /> Ask Aashray
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.section
            key="panel"
            className="ai-panel"
            role="dialog"
            aria-label="Ask Aashray"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <header className="ai-head">
              <span className="ai-head-icon"><Sparkles size={18} /></span>
              <div className="ai-head-text">
                <strong>Ask <em>Aashray</em></strong>
                <span>Ask in Gujarati, Hindi or English</span>
              </div>
              <button type="button" className="icon-btn glass-circle" onClick={() => setOpen(false)} aria-label="Close Ask Aashray">
                <X size={17} />
              </button>
            </header>

            <div className="ai-list" ref={listRef} aria-live="polite">
              {messages.length === 0 && (
                <div className="ai-welcome">
                  <p>Tell me what home you need – budget, BHK, floor, facing. Matching flats light up on the tower.</p>
                  <div className="ai-examples">
                    {EXAMPLES.map((q) => (
                      <button key={q} type="button" className="ai-example" onClick={() => send(q)} disabled={busy}>{q}</button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m) => {
                if (m.from === 'user') return <div key={m.id} className="ai-bubble ai-bubble--user">{m.text}</div>;
                if (m.error) return <div key={m.id} className="ai-bubble ai-bubble--error" role="alert">{m.error}</div>;
                const a = m.answer;
                const chips = filterChips(a.filters);
                return (
                  <div key={m.id} className="ai-bubble ai-bubble--ai">
                    <div className="ai-answer-top">
                      <span className={`ai-source ${a.source === 'ai' ? 'is-ai' : ''}`}>
                        <Sparkles size={11} /> {a.source === 'ai' ? 'AI' : 'Smart search'}
                      </span>
                      {speechOk && (
                        <button type="button" className="ai-speak" onClick={() => speak(m)} aria-label={speakingId === m.id ? 'Stop reading' : 'Read the answer aloud'}>
                          {speakingId === m.id ? <Square size={13} /> : <Volume2 size={14} />}
                        </button>
                      )}
                    </div>
                    <p className="ai-reply" lang={a.language}>{a.reply}</p>
                    {chips.length > 0 && (
                      <div className="ai-filters">
                        <span className="ai-filters-label">Filters understood</span>
                        <div className="ai-chip-row">
                          {chips.map((c) => <span key={c} className="ai-filter-chip">{c}</span>)}
                        </div>
                      </div>
                    )}
                    {a.unit_ids.length > 0 && (
                      <div className="ai-units">
                        {a.unit_ids.map((uid) => (
                          <button key={uid} type="button" className="ai-unit" onClick={() => { onHighlight(a.unit_ids); onSelectUnit(uid); }}>
                            {unitNo(uid)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {busy && (
                <div className="ai-bubble ai-bubble--ai ai-typing" aria-label="Aashray is thinking">
                  <span /><span /><span />
                </div>
              )}
            </div>

            <form className="ai-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <div className={`ai-input-wrap ${over ? 'is-over' : ''}`}>
                <input
                  ref={inputRef}
                  className="ai-input"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="e.g. 2BHK near lift under 60 lakh"
                  aria-label="Your question"
                />
                <button type="submit" className="ai-send" disabled={busy} aria-label="Send">
                  {busy ? <span className="spinner spinner--sm" /> : <Send size={16} />}
                </button>
              </div>
              <div className="ai-form-foot">
                <button type="button" className="ai-clear" onClick={() => onHighlight(null)}>
                  <Eraser size={13} /> Clear highlight
                </button>
                <span className={`ai-counter ${over ? 'is-over' : ''}`}>{text.length}/{MAX}</span>
              </div>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
