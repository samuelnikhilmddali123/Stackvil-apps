import { useState } from 'react';
import { getApiUrl } from '../api/client';

const MONOGRAM_BG = [
  '#F4F4F5',
  '#EFF6FF',
  '#ECFDF5',
  '#FFFBEB',
  '#F5F3FF',
  '#FDF2F8',
];

function getInitials(name) {
  const words = String(name || 'SW')
    .trim()
    .split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return String(name || 'SW').slice(0, 2).toUpperCase();
}

export function SoftwareIcon({ software, size = 'md' }) {
  const [imgError, setImgError] = useState(false);
  const hasLogo = Boolean(software?.logo?.storageKey) && !imgError;
  const colorIdx =
    String(software?.name || '')
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % MONOGRAM_BG.length;

  return (
    <div
      className={`app-icon-box ${size === 'lg' ? 'app-icon-box-lg' : ''}`}
      style={hasLogo ? undefined : { background: MONOGRAM_BG[colorIdx] }}
    >
      {hasLogo ? (
        <img
          src={getApiUrl(`/software/${software.slug || software._id}/logo`)}
          alt={`${software.name} logo`}
          className="app-icon-img"
          onError={() => setImgError(true)}
        />
      ) : (
        <span className="app-monogram" style={size === 'lg' ? { fontSize: '24px' } : undefined}>
          {getInitials(software?.name)}
        </span>
      )}
    </div>
  );
}
