import { Home } from 'lucide-react';
import { fileUrl } from '../api/api.js';

export default function CompanyLogo({ company }) {
  return (
    <span className="company-logo">
      {company.logo_url ? <img src={fileUrl(company.logo_url)} alt={`${company.name} logo`} /> : <Home size={38} strokeWidth={2} aria-hidden="true" />}
    </span>
  );
}
