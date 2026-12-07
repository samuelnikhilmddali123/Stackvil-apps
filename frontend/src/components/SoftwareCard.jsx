import { Link } from 'react-router-dom';
import { Calendar, Download, HardDrive, History } from 'lucide-react';
import { SoftwareIcon } from './SoftwareIcon';
import { PlatformBadge } from './PlatformBadge';
import { formatBytes, formatDate } from '../utils/format';
import { useDownloads } from '../context/DownloadContext';
import { getApiUrl } from '../api/client';

export function SoftwareCard({ software, onDownloadComplete }) {
  const { startDownload } = useDownloads();
  const latest = software.latestVersion;
  const platforms = latest?.platforms?.length ? latest.platforms : software.platforms || [];

  function handleDownload() {
    if (!latest) return;
    startDownload({
      url: getApiUrl(`/downloads/latest/${software.slug}`),
      label: `${software.name} v${latest.versionNumber}`,
      filename: latest.file?.originalName,
      expectedSizeBytes: latest.file?.sizeBytes || 0,
      onComplete: onDownloadComplete,
    });
  }

  return (
    <article className="card software-card">
      <div className="card-top">
        <Link to={`/software/${software.slug}`} aria-label={software.name}>
          <SoftwareIcon software={software} />
        </Link>

        <div className="card-title-group">
          <h2 className="card-title">
            <Link to={`/software/${software.slug}`} className="card-title-link">
              {software.name}
            </Link>
            {latest && (
              <span className="badge badge-version">v{latest.versionNumber}</span>
            )}
          </h2>
          <div className="card-category">
            {software.category?.name || 'Uncategorized'}
          </div>
        </div>
      </div>

      <p className="card-desc">{software.description}</p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
        {platforms.map((platform) => (
          <PlatformBadge key={platform} platform={platform} />
        ))}
        {latest?.file?.extension && (
          <span className="badge badge-format">{latest.file.extension}</span>
        )}
      </div>

      <div className="card-meta-grid">
        <span className="meta-item mono" title="File size">
          <HardDrive size={12} />
          {formatBytes(latest?.file?.sizeBytes)}
        </span>
        <span className="meta-item" title="Last updated">
          <Calendar size={12} />
          {formatDate(software.lastUpdatedAt)}
        </span>
        <span className="meta-item tabular" title="Total downloads">
          <Download size={12} />
          {software.totalDownloads ?? 0}
        </span>
      </div>

      <div className="card-actions">
        <Link to={`/software/${software.slug}#versions`} className="version-history-link">
          <History size={13} />
          <span>Version history ({software.versionCount || 0})</span>
        </Link>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!latest}
          onClick={handleDownload}
        >
          <Download size={13} />
          <span>Download</span>
        </button>
      </div>
    </article>
  );
}
