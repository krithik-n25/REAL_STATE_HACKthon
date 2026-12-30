import { useEffect, useState } from 'react';
import { ChevronDown, Building2 } from 'lucide-react';
import { getProjects } from '../api/api.js';

// Switch between buildings on the live tower. value = selected project id.
export default function ProjectPicker({ value, onChange }) {
  const [projects, setProjects] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getProjects()
      .then((list) => { if (!cancelled) setProjects(list); })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, []);

  if (error) return <p className="field-error">{error}</p>;
  if (projects.length === 0) return null;

  return (
    <label className="project-picker">
      <span className="eyebrow">Building</span>
      <span className="select-wrap">
        <Building2 size={16} />
        <select className="select" value={value} onChange={(e) => onChange(Number(e.target.value))}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <ChevronDown size={16} className="select-chevron" />
      </span>
    </label>
  );
}
