import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { transcribeAudio } from '../api/api.js';

const MAX_MS = 28000; // Sarvam accepts 30 seconds at most
const TYPES = ['audio/webm', 'audio/ogg', 'audio/mp4']; // Chrome · Firefox · Safari

const canRecord = typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia;

function micError(e) {
  if (e?.name === 'NotAllowedError') return 'Please allow the microphone in your browser to speak';
  if (e?.name === 'NotFoundError') return 'No microphone was found on this device';
  return 'Could not start the microphone';
}

// Records the buyer and gives onText({ text, language }).
// status: idle → starting → recording → transcribing → idle
export function useVoiceInput(onText) {
  const [status, setStatus] = useState('idle');
  const runRef = useRef(0); // a new number makes every older recording worthless
  const recRef = useRef(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const release = useCallback(() => {
    const rec = recRef.current;
    recRef.current = null;
    if (!rec) return;
    clearTimeout(rec.timer);
    if (rec.recorder.state !== 'inactive') rec.recorder.stop();
    rec.stream.getTracks().forEach((t) => t.stop()); // turns the browser's mic light off
  }, []);

  const cancel = useCallback(() => {
    runRef.current += 1;
    release();
    setStatus('idle');
  }, [release]);

  useEffect(() => () => { runRef.current += 1; release(); }, [release]);

  async function start() {
    if (!canRecord) { toast.error('This browser cannot record your voice'); return; }
    const run = ++runRef.current;
    const current = () => run === runRef.current;
    setStatus('starting');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!current()) { stream.getTracks().forEach((t) => t.stop()); return; }
      const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const parts = [];
      recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      recorder.onstop = async () => {
        if (!current()) return;
        release();
        setStatus('transcribing');
        try {
          const heard = await transcribeAudio(new Blob(parts, { type: recorder.mimeType }));
          if (current()) onTextRef.current(heard);
        } catch (e) {
          if (current()) toast.error(e.message);
        } finally {
          if (current()) setStatus('idle');
        }
      };
      recorder.start();
      recRef.current = { recorder, stream, timer: setTimeout(finish, MAX_MS) };
      setStatus('recording');
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      if (!current()) return;
      setStatus('idle');
      toast.error(micError(e));
    }
  }

  function finish() {
    const recorder = recRef.current?.recorder;
    if (recorder?.state === 'recording') recorder.stop();
  }

  return { status, start, finish, cancel };
}
