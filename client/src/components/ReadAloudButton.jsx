import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Volume2, Square } from 'lucide-react';
import { ordinal } from '../utils/format.js';

// Reads the honest flat card aloud with the browser's own free speech engine (Web Speech API).
const LANGS = [
  { code: 'en', label: 'English', voice: 'en-IN', name: 'English' },
  { code: 'hi', label: 'हिंदी', voice: 'hi-IN', name: 'Hindi' },
  { code: 'gu', label: 'ગુજરાતી', voice: 'gu-IN', name: 'Gujarati' },
];

const HI_FLOOR = ['भूतल', 'पहली', 'दूसरी', 'तीसरी', 'चौथी', 'पाँचवीं', 'छठी', 'सातवीं', 'आठवीं', 'नौवीं', 'दसवीं',
  'ग्यारहवीं', 'बारहवीं', 'तेरहवीं', 'चौदहवीं', 'पंद्रहवीं', 'सोलहवीं', 'सत्रहवीं', 'अठारहवीं', 'उन्नीसवीं'];
const GU_FLOOR = ['ગ્રાઉન્ડ ફ્લોર', 'પહેલા', 'બીજા', 'ત્રીજા', 'ચોથા', 'પાંચમા', 'છઠ્ઠા', 'સાતમા', 'આઠમા', 'નવમા', 'દસમા',
  'અગિયારમા', 'બારમા', 'તેરમા', 'ચૌદમા', 'પંદરમા', 'સોળમા', 'સત્તરમા', 'અઢારમા', 'ઓગણીસમા'];
const HI_DIR = { north: 'उत्तर', south: 'दक्षिण', east: 'पूर्व', west: 'पश्चिम' };
const GU_DIR = { north: 'ઉત્તર', south: 'દક્ષિણ', east: 'પૂર્વ', west: 'પશ્ચિમ' };

const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

function lakh(total) {
  return (Math.round((total / 100000) * 10) / 10).toString();
}

export function flatSpeech(unit, total, lang) {
  const no = unit.unit_no.replace('-', ' ');
  const L = lakh(total);
  if (lang === 'hi') {
    const floor = unit.floor === 0 ? 'भूतल पर' : `${HI_FLOOR[unit.floor] || unit.floor} मंज़िल पर`;
    return [
      `फ्लैट ${no}.`,
      `${floor} ${unit.bhk} BHK, ${HI_DIR[unit.facing]} दिशा.`,
      `उपयोगी क्षेत्र ${unit.carpet_area} वर्ग फुट.`,
      `सभी शुल्क मिलाकर कुल कीमत ${L} लाख रुपये.`,
      unit.near_lift ? 'लिफ्ट के पास.' : '',
      unit.senior_friendly ? 'वरिष्ठ नागरिकों के लिए सुविधाजनक.' : '',
    ].filter(Boolean).join(' ');
  }
  if (lang === 'gu') {
    const floor = unit.floor === 0 ? 'ગ્રાઉન્ડ ફ્લોર પર' : `${GU_FLOOR[unit.floor] || unit.floor} માળે`;
    return [
      `ફ્લેટ ${no}.`,
      `${floor} ${unit.bhk} BHK, ${GU_DIR[unit.facing]} દિશા.`,
      `ઉપયોગી વિસ્તાર ${unit.carpet_area} ચોરસ ફૂટ.`,
      `બધા ચાર્જ સાથે કુલ કિંમત ${L} લાખ રૂપિયા.`,
      unit.near_lift ? 'લિફ્ટની પાસે.' : '',
      unit.senior_friendly ? 'વડીલો માટે અનુકૂળ.' : '',
    ].filter(Boolean).join(' ');
  }
  const floor = unit.floor === 0 ? 'on the ground floor' : `on the ${ordinal(unit.floor)} floor`;
  return [
    `Flat ${no}.`,
    `${unit.bhk} BHK ${floor}, ${unit.facing} facing.`,
    `Usable carpet area ${unit.carpet_area} square feet.`,
    `Total price ${L} lakh rupees, including all charges.`,
    unit.near_lift ? 'Near the lift.' : '',
    unit.senior_friendly ? 'Senior friendly.' : '',
  ].filter(Boolean).join(' ');
}

// Voices load late in some browsers – wait a moment for them.
export function loadVoices() {
  const now = window.speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(window.speechSynthesis.getVoices());
    window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1200);
  });
}

export function findVoice(voices, tag) {
  const norm = (s) => (s || '').replace('_', '-').toLowerCase();
  const lang = tag.slice(0, 2);
  return voices.find((v) => norm(v.lang) === tag.toLowerCase()) || voices.find((v) => norm(v.lang).startsWith(lang));
}

export default function ReadAloudButton({ unit, total, big = false }) {
  const [lang, setLang] = useState('en');
  const [speaking, setSpeaking] = useState(false);
  const utterRef = useRef(null);

  // Stop when the flat changes or the panel closes.
  useEffect(() => {
    if (!supported) return undefined;
    window.speechSynthesis.cancel();
    setSpeaking(false);
    return () => {
      utterRef.current = null;
      window.speechSynthesis.cancel();
    };
  }, [unit.id]);

  if (!supported) return null;

  function stop() {
    utterRef.current = null;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }

  async function play() {
    const synth = window.speechSynthesis;
    synth.cancel();
    const voices = await loadVoices();
    const chosen = LANGS.find((l) => l.code === lang);
    let useLang = chosen.code;
    let voice = findVoice(voices, chosen.voice);
    if (!voice && chosen.code !== 'en') {
      toast(`${chosen.name} voice not installed on this device – reading in English`, { id: 'voice-fallback' });
      useLang = 'en';
      voice = findVoice(voices, 'en-IN');
    }
    const u = new SpeechSynthesisUtterance(flatSpeech(unit, total, useLang));
    u.lang = voice ? voice.lang : 'en-IN';
    if (voice) u.voice = voice;
    u.rate = big ? 0.85 : 0.95;
    u.onend = () => { if (utterRef.current === u) { utterRef.current = null; setSpeaking(false); } };
    u.onerror = u.onend;
    utterRef.current = u;
    setSpeaking(true);
    synth.speak(u);
  }

  return (
    <div className={`read-aloud ${big ? 'read-aloud--big' : ''}`}>
      <div className="segmented glass-pill read-aloud-langs" role="radiogroup" aria-label="Reading language">
        {LANGS.map((l) => (
          <button
            key={l.code}
            type="button"
            role="radio"
            aria-checked={lang === l.code}
            className={lang === l.code ? 'active' : ''}
            onClick={() => { if (speaking) stop(); setLang(l.code); }}
          >
            {l.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={`btn ${speaking ? 'btn-outline' : 'btn-primary'} ${big ? 'btn-block' : 'btn-sm'} read-aloud-btn`}
        onClick={speaking ? stop : play}
        aria-pressed={speaking}
      >
        {speaking ? <><Square size={16} /> Stop</> : <><Volume2 size={big ? 20 : 16} /> Read aloud</>}
      </button>
    </div>
  );
}
