import { useEffect, useRef, useState } from 'react';
import { ImagePlus, CheckCircle2, X } from 'lucide-react';
import '../styles/phase3.css';

const MAX_BYTES = 5 * 1024 * 1024;

// Same texts as the backend (CONTRACT 5 + 8.7). The backend checks again – this only saves a round trip.
export function checkPhoto(file) {
  if (!file) return 'Photo proof is required';
  const okType = ['image/jpeg', 'image/png'].includes(file.type) || /\.(jpe?g|png)$/i.test(file.name || '');
  if (!okType) return 'Only JPG or PNG photos are allowed';
  if (file.size > MAX_BYTES) return 'Photo must be smaller than 5 MB';
  return '';
}

// Choose or drag a JPG/PNG, preview it, then "Mark done with proof".
// onUpload(file) must return a promise; its error text is shown exactly.
export default function ProofUploader({ onUpload }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function pick(f) {
    setError('');
    if (!f) return;
    const msg = checkPhoto(f);
    if (msg) {
      setError(msg);
      setFile(null);
      setPreview('');
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  function clear() {
    setFile(null);
    setPreview('');
    setError('');
    if (inputRef.current) inputRef.current.value = '';
  }

  async function submit() {
    const msg = checkPhoto(file);
    if (msg) { setError(msg); return; }
    setBusy(true);
    setError('');
    try {
      await onUpload(file);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="uploader">
      <label
        className={`dropzone ${drag ? 'is-drag' : ''} ${file ? 'has-file' : ''} ${error ? 'has-error' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files && e.dataTransfer.files[0]); }}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,.jpg,.jpeg,.png"
          onChange={(e) => pick(e.target.files && e.target.files[0])}
        />
        {preview ? (
          <img src={preview} alt="Chosen proof photo" className="dropzone-preview" />
        ) : (
          <>
            <ImagePlus size={28} />
            <strong>Choose or drop a photo</strong>
            <span>JPG or PNG · max 5 MB</span>
          </>
        )}
      </label>

      {file && (
        <p className="uploader-file">
          <span>{file.name}</span>
          <button type="button" className="input-icon-btn" onClick={clear} aria-label="Remove photo"><X size={15} /></button>
        </p>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}

      <button type="button" className="btn btn-primary btn-block" onClick={submit} disabled={busy}>
        {busy ? <span className="spinner spinner--sm" /> : <CheckCircle2 size={17} />} Mark done with proof
      </button>
    </div>
  );
}
