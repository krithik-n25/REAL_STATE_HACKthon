import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, X, Send, Volume2, Square, Eraser, Mic, Play, Pause } from 'lucide-react';
import { askAI } from '../api/api.js';
import { filterWords } from '../utils/filterText.js';
import { useReplyVoice } from '../utils/useReplyVoice.js';
import { useVoiceInput } from '../utils/useVoiceInput.js';
import '../styles/phase4.css';

const MAX = 300;
const KEEP = 10;
const EXAMPLES = [
  '2BHK ground floor 55 lakh ni andar?',
  '3 BHK under 80 lakh east facing',
  'बुजुर्गों के लिए आसान फ्लैट दिखाओ',
];
const MIC_LABEL = { idle: 'Speak your question', starting: 'Starting the microphone', recording: 'Stop recording', transcribing: 'Writing down what you said' };
const MIC_HINT = { starting: 'Allow the microphone…', recording: 'Listening… press again when done', transcribing: 'Writing down what you said…' };

let nextId = 1;

// 🔊 below an answer: play, then pause / play and stop.
function VoiceControls({ state, onPlay, onPause, onResume, onStop }) {
  if (!state) {
    return (
      <div className="ai-voice">
        <button type="button" className="ai-speak" onClick={onPlay} aria-label="Read the answer aloud" title="Read aloud"><Volume2 size={14} /></button>
      </div>
    );
  }
  return (
    <div className="ai-voice">
      {state === 'loading' && <span className="ai-speak" role="status" aria-label="Getting the audio"><span className="spinner spinner--sm" /></span>}
      {state === 'playing' && <button type="button" className="ai-speak" onClick={onPause} aria-label="Pause" title="Pause"><Pause size={14} /></button>}
      {state === 'paused' && <button type="button" className="ai-speak" onClick={onResume} aria-label="Play" title="Play"><Play size={14} /></button>}
      <button type="button" className="ai-speak" onClick={onStop} aria-label="Stop reading" title="Stop"><Square size={13} /></button>
    </div>
  );
}

// 🤖 Ask Aashray – floating chat on the live tower. onMatch({ ids, filters }) shows the answer in 3D.
export default function AIChatBox({ projectId, units, onMatch, onSelectUnit }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const reqRef = useRef(0);
  const spokenRef = useRef(null); // the language of the spoken text in the input
  const voice = useReplyVoice();
  const mic = useVoiceInput(({ text: heard, language }) => {
    setText((t) => (t.trim() ? `${t.trim()} ${heard}` : heard));
    spokenRef.current = language;
    inputRef.current?.focus();
  });
  const micOn = mic.status !== 'idle';

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy, open]);

  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);

  const push = (...m) => setMessages((list) => [...list, ...m].slice(-KEEP));

  async function send(raw) {
    const q = String(raw ?? text);
    if (busy || micOn) return;
    const language = raw === undefined ? spokenRef.current : null;
    spokenRef.current = null;
    voice.stop();
    setText('');
    if (q.trim()) push({ id: nextId++, from: 'user', text: q.trim() });
    const id = ++reqRef.current;
    setBusy(true);
    try {
      const res = await askAI(q, projectId, language);
      if (id !== reqRef.current) return;
      push({ id: nextId++, from: 'ai', answer: res });
      onMatch({ ids: res.unit_ids, filters: res.filters });
    } catch (e) {
      if (id !== reqRef.current) return;
      push({ id: nextId++, from: 'ai', error: e.message });
    } finally {
      if (id === reqRef.current) setBusy(false);
    }
  }

  function close() {
    voice.stop();
    mic.cancel();
    setOpen(false);
  }

  function type(value) {
    if (value.length <= 1) spokenRef.current = null; // cleared or typed over: no longer the spoken text
    setText(value);
  }

  function toggleMic() {
    if (mic.status === 'recording') { mic.finish(); return; }
    voice.stop(); // or the microphone would hear the answer
    mic.start();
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
              <button type="button" className="icon-btn glass-circle" onClick={close} aria-label="Close Ask Aashray">
                <X size={17} />
              </button>
            </header>

            <div className="ai-list" ref={listRef} aria-live="polite">
              {messages.length === 0 && (
                <div className="ai-welcome">
                  <p>Tell me what home you need – budget, BHK, floor, facing. The tower shows only the matching flats.</p>
                  <div className="ai-examples">
                    {EXAMPLES.map((q) => (
                      <button key={q} type="button" className="ai-example" onClick={() => send(q)} disabled={busy || micOn}>{q}</button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m) => {
                if (m.from === 'user') return <div key={m.id} className="ai-bubble ai-bubble--user">{m.text}</div>;
                if (m.error) return <div key={m.id} className="ai-bubble ai-bubble--error" role="alert">{m.error}</div>;
                const a = m.answer;
                const chips = [...filterWords(a.filters), ...(a.filters?.available_only ? ['Available now'] : [])];
                return (
                  <div key={m.id} className="ai-bubble ai-bubble--ai">
                    <div className="ai-answer-top">
                      <span className={`ai-source ${a.source === 'ai' ? 'is-ai' : ''}`}>
                        <Sparkles size={11} /> {a.source === 'ai' ? 'AI' : 'Smart search'}
                      </span>
                    </div>
                    <p className="ai-reply" lang={a.language}>{a.reply}</p>
                    <VoiceControls
                      state={voice.playing?.id === m.id ? voice.playing.state : null}
                      onPlay={() => voice.play(m.id, a.reply, a.language)}
                      onPause={voice.pause}
                      onResume={voice.resume}
                      onStop={voice.stop}
                    />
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
                          <button key={uid} type="button" className="ai-unit" onClick={() => { onMatch({ ids: a.unit_ids, filters: a.filters }); onSelectUnit(uid); }}>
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
                  onChange={(e) => type(e.target.value)}
                  placeholder={MIC_HINT[mic.status] || 'e.g. 2BHK near lift under 60 lakh'}
                  aria-label="Your question"
                />
                <button
                  type="button"
                  className={`ai-mic ${mic.status === 'recording' ? 'is-recording' : ''}`}
                  onClick={toggleMic}
                  disabled={mic.status === 'starting' || mic.status === 'transcribing'}
                  aria-label={MIC_LABEL[mic.status]}
                  title={MIC_LABEL[mic.status]}
                >
                  {mic.status === 'recording' && <Square size={14} />}
                  {mic.status === 'idle' && <Mic size={17} />}
                  {(mic.status === 'starting' || mic.status === 'transcribing') && <span className="spinner spinner--sm" />}
                </button>
                <button type="submit" className="ai-send" disabled={busy || micOn} aria-label="Send">
                  {busy ? <span className="spinner spinner--sm" /> : <Send size={16} />}
                </button>
              </div>
              <div className="ai-form-foot">
                <button type="button" className="ai-clear" onClick={() => onMatch(null)}>
                  <Eraser size={13} /> Clear results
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
