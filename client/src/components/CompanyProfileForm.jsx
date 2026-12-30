import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowUpRight, ImagePlus } from 'lucide-react';
import { getCompany, updateCompany, uploadCompanyLogo } from '../api/api.js';
import { useLoad } from '../utils/useLoad.js';
import CompanyLogo from './CompanyLogo.jsx';
import LoadState from './LoadState.jsx';
import { checkPhoto } from './ProofUploader.jsx';

const FIELDS = ['name', 'tagline', 'about', 'headquarters', 'founded_year'];
const toForm = (company) => Object.fromEntries(FIELDS.map((k) => [k, String(company[k] ?? '')]));

// Admin Desk → "Company profile": edit the public company page.
export default function CompanyProfileForm() {
  const loaded = useLoad(getCompany);
  const [company, setCompany] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const fileRef = useRef(null);

  useEffect(() => {
    if (!loaded.data) return;
    setCompany(loaded.data);
    setForm(toForm(loaded.data));
  }, [loaded.data]);

  if (!form) return <LoadState {...loaded} data={null} text="Loading company profile…" />;

  const field = (name) => ({ className: 'input input--box', value: form[name], onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })) });

  async function save(e) {
    e.preventDefault();
    const year = form.founded_year.trim();
    if (!form.name.trim()) { setError('name is required'); return; }
    if (year && !(Number.isInteger(Number(year)) && Number(year) >= 1800 && Number(year) <= new Date().getFullYear())) {
      setError(`Founded year must be 1800 to ${new Date().getFullYear()}`);
      return;
    }
    setError('');
    setBusy('save');
    try {
      const updated = await updateCompany({ ...form, founded_year: year ? Number(year) : null });
      setCompany(updated);
      setForm(toForm(updated));
      toast.success('Company profile saved');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function pickLogo(file) {
    fileRef.current.value = '';   // the same file can be chosen again after an error
    if (!file) return;
    const message = checkPhoto(file);
    if (message) { toast.error(message); return; }
    setBusy('logo');
    try {
      setCompany(await uploadCompanyLogo(file));   // unsaved text in the form stays
      toast.success('Logo updated');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <form className="card form-card company-form" onSubmit={save} noValidate>
      <div className="company-form-logo">
        <CompanyLogo company={company} />
        <div>
          <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png" onChange={(e) => pickLogo(e.target.files[0])} />
          <button type="button" className="btn btn-outline btn-sm" disabled={busy !== ''} onClick={() => fileRef.current.click()}>
            <ImagePlus size={16} /> {busy === 'logo' ? 'Uploading…' : 'Upload logo'}
          </button>
          <p className="muted small">JPG or PNG, under 5 MB</p>
        </div>
        <Link to="/company" className="link-underline">See public page <ArrowUpRight size={15} /></Link>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-grid">
        <label className="field"><span className="field-label">Company name</span><input {...field('name')} /></label>
        <label className="field"><span className="field-label">Tagline</span><input {...field('tagline')} /></label>
        <label className="field"><span className="field-label">Headquarters</span><input {...field('headquarters')} /></label>
        <label className="field"><span className="field-label">Founded year</span><input {...field('founded_year')} inputMode="numeric" /></label>
        <label className="field field--wide"><span className="field-label">About</span><textarea {...field('about')} rows={4} /></label>
      </div>
      <button type="submit" className="btn btn-primary" disabled={busy !== ''}>
        {busy === 'save' ? 'Saving…' : 'Save profile'} <ArrowUpRight size={16} />
      </button>
    </form>
  );
}
