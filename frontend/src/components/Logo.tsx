import { Link } from 'react-router-dom';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="logo" aria-label="Документ.ru — на главную">
      <span className="logo-mark" aria-hidden="true">
        <svg viewBox="0 0 40 40" width="36" height="36" fill="none">
          <rect width="40" height="40" rx="12" fill="url(#lg)" />
          <path d="M13 10.5h9.2L27 15.2V29.5H13V10.5Z" fill="#fff" fillOpacity="0.96" />
          <path d="M22 10.5V15.4H27" stroke="#5c7a45" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M16.4 19.4h7.2M16.4 22.6h7.2M16.4 25.6h4.6" stroke="#6f8b5a" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="29.5" cy="11" r="3.2" fill="#c4ddb4" />
          <defs>
            <linearGradient id="lg" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
              <stop stopColor="#5f7f48" />
              <stop offset="1" stopColor="#3c5630" />
            </linearGradient>
          </defs>
        </svg>
      </span>
      {!compact && (
        <span className="logo-text">
          Документ<span>.ru</span>
        </span>
      )}
    </Link>
  );
}
