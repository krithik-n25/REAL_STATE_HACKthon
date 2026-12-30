import { useNavigate } from 'react-router-dom';
import { Building2, CalendarDays, MapPin } from 'lucide-react';
import { getCompany, getProjects } from '../api/api.js';
import { useLoad } from '../utils/useLoad.js';
import CompanyLogo from '../components/CompanyLogo.jsx';
import LoadState from '../components/LoadState.jsx';
import BuildingInfo from '../components/map/BuildingInfo.jsx';
import IndiaMap from '../components/map/IndiaMap.jsx';
import '../styles/phase5.css';

const load = () => Promise.all([getCompany(), getProjects()]);

// Public company page: who Aashray is + every building on the map and as a card.
export default function CompanyPage() {
  const page = useLoad(load);
  const navigate = useNavigate();
  if (!page.data) return <section className="section"><LoadState {...page} /></section>;

  const [company, projects] = page.data;
  const cities = new Set(projects.map((p) => p.city)).size;
  const open = (p) => navigate(`/?project=${p.id}#explore`);
  return (
    <section className="section">
      <div className="card company-head">
        <CompanyLogo company={company} />
        <div>
          <h1 className="section-title">{company.name}</h1>
          {company.tagline && <p className="company-tagline">{company.tagline}</p>}
          {company.about && <p className="company-about">{company.about}</p>}
          <div className="company-facts">
            {company.headquarters && <span className="chip"><MapPin size={14} /> {company.headquarters}</span>}
            {company.founded_year && <span className="chip"><CalendarDays size={14} /> Since {company.founded_year}</span>}
            <span className="chip"><Building2 size={14} /> {projects.length} buildings in {cities} cities</span>
          </div>
        </div>
      </div>

      <h2 className="section-title company-buildings-title">Our buildings <em>across India</em></h2>
      <IndiaMap projects={projects} onView={open} />
      <div className="building-cards">
        {projects.map((p) => <article key={p.id} className="card building-card"><BuildingInfo project={p} onView={open} /></article>)}
      </div>
    </section>
  );
}
