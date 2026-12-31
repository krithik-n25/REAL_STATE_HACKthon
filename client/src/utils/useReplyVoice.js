import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { speakText } from '../api/api.js';
import { findVoice, loadVoices } from '../components/ReadAloudButton.jsx';

const VOICE = { en: 'en-IN', hi: 'hi-IN', gu: 'gu-IN' };
const VOICE_NAME = { en: 'English', hi: 'Hindi', gu: 'Gujarati' };
const deviceVoiceOk = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

// Both players have the same { play, pause, stop }. onState gets 'playing', 'paused' or null (finished).
function sarvamPlayer(src, onState) {
  const audio = new Audio(src);
  audio.onplaying = () => onState('playing');
  audio.onpause = () => { if (!audio.ended) onState('paused'); };
  audio.onended = () => onState(null);
  audio.onerror = () => onState(null);
  return { play: () => audio.play(), pause: () => audio.pause(), stop: () => audio.pause() };
}

async function devicePlayer(text, lang, onState) {
  const synth = window.speechSynthesis;
  const voice = findVoice(await loadVoices(), VOICE[lang]);
  if (!voice && lang !== 'en') {
    toast(`${VOICE_NAME[lang]} voice not installed on this device`, { id: 'voice-fallback' });
  }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice ? voice.lang : VOICE[lang];
  if (voice) u.voice = voice;
  u.rate = 0.95;
  u.onend = () => onState(null);
  u.onerror = u.onend;
  let started = false;
  return {
    play: async () => {
      if (started) synth.resume();
      else { started = true; synth.cancel(); synth.speak(u); }
      onState('playing');
    },
    pause: () => { synth.pause(); onState('paused'); },
    stop: () => { synth.cancel(); synth.resume(); }, // a paused engine would keep the next reply silent
  };
}

// Reads one answer at a time: Sarvam's voice, or the device's own voice when Sarvam cannot be used.
// playing = { id, state: 'loading' | 'playing' | 'paused' } or null
export function useReplyVoice() {
  const [playing, setPlaying] = useState(null);
  const runRef = useRef(0);
  const playerRef = useRef(null);
  const audioRef = useRef(new Map()); // "language|text" → audio we already have

  const halt = useCallback(() => {
    runRef.current += 1; // events of the old player no longer count
    playerRef.current?.stop();
    playerRef.current = null;
  }, []);

  const stop = useCallback(() => { halt(); setPlaying(null); }, [halt]);

  useEffect(() => halt, [halt]);

  async function getAudio(text, lang) {
    const key = `${lang}|${text}`;
    if (!audioRef.current.has(key)) {
      const { audio, mime } = await speakText(text, lang);
      audioRef.current.set(key, `data:${mime};base64,${audio}`);
    }
    return audioRef.current.get(key);
  }

  async function play(id, text, language) {
    halt();
    const run = runRef.current;
    const current = () => run === runRef.current;
    const lang = VOICE[language] ? language : 'en';
    const onState = (state) => { if (current()) setPlaying(state && { id, state }); };
    setPlaying({ id, state: 'loading' });
    let player;
    try {
      player = sarvamPlayer(await getAudio(text, lang), onState);
    } catch (e) {
      if (!current()) return;
      if (!deviceVoiceOk) { setPlaying(null); toast.error(e.message); return; }
      toast(`${e.message}. Using this device's voice`, { id: 'device-voice' });
      player = await devicePlayer(text, lang, onState);
    }
    if (!current()) return;
    playerRef.current = player;
    try {
      await player.play();
    } catch (e) {
      if (!current()) return;
      stop();
      // Safari can refuse to play when the audio took a while to arrive. It is saved now, so a second press works.
      toast(e?.name === 'NotAllowedError' ? 'The audio is ready. Press the speaker again' : 'Could not play the audio', { id: 'play-again' });
    }
  }

  const pause = () => playerRef.current?.pause();
  const resume = () => playerRef.current?.play().catch(() => stop());

  return { playing, play, pause, resume, stop };
}
