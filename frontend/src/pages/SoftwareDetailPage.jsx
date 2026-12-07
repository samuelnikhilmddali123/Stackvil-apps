import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  Download,
  FileArchive,
  HardDrive,
  History,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest, getApiUrl } from '../api/client';
import { SoftwareIcon } from '../components/SoftwareIcon';
import { PlatformBadge } from '../components/PlatformBadge';
import { formatBytes, formatDate } from '../utils/format';
import { useDownloads } from '../context/DownloadContext';

export function SoftwareDetailPage() {
  const { slug } = useParams();
  const { startDownload } = useDownloads();
  const [software, setSoftware] = useState(null);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/software/${encodeURIComponent(slug)}`);
      setSoftware(data.software);
      setVersions(data.versions || []);
    } catch (err) {
      setError(err.message || 'Software could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  function copyHash(id, hash) {
    if (!hash || !navigator.clipboard) return;
    navigator.clipboard.writeText(hash);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  function triggerVersionDownload(version) {
    if (!software || !version) return;
    startDownload({
      url: getApiUrl(`/downloads/version/${version._id}`),
      label: `${software.name} v${version.versionNumber}`,
      filename: version.file?.originalName,
      expectedSizeBytes: version.file?.sizeBytes || 0,
      onComplete: loadDetails,
    });
  }

  if (loading) {
    return (
      <main className="container" style={{ paddingTop: '36px' }}>
        <div className="card" style={{ padding: '40px', color: 'var(--text-muted)' }}>
          Loading application details...
        </div>
      </main>
    );
  }

  if (error || !software) {
    return (
      <main className="container" style={{ paddingTop: '36px' }}>
        <div className="empty-state">
          <h1 style={{ margin: '0 0 8px', fontSize: '20px' }}>Software not found</h1>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '18px' }}>
            {error || 'This application does not exist or has been removed.'}
          </p>
          <Link to="/" className="btn btn-primary">
            <ArrowLeft size={14} />
            Back to Software Hub
          </Link>
        </div>
      </main>
    );
  }

  const latest = software.latestVersion || versions[0] || null;
  const previousVersions = versions.filter((v) => !latest || v._id !== latest._id);
  const platforms = latest?.platforms?.length ? latest.platforms : software.platforms || [];

  return (
    <main className="container" style={{ paddingTop: '28px' }}>
      <div style={{ marginBottom: '18px' }}>
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '13.5px',
            color: 'var(--text-secondary)',
            fontWeight: 500,
          }}
        >
          <ArrowLeft size={14} />
          All Software
        </Link>
      </div>

      {/* Main Overview Card */}
      <section className="card" style={{ padding: '28px', marginBottom: '20px' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '20px',
          }}
        >
          <div style={{ display: 'flex', gap: '18px', alignItems: 'flex-start', flex: '1 1 360px' }}>
            <SoftwareIcon software={software} size="lg" />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '26px', fontWeight: 700, letterSpacing: '-0.025em' }}>
                  {software.name}
                </h1>
                {latest && (
                  <span className="badge badge-version">Latest v{latest.versionNumber}</span>
                )}
              </div>

              <div style={{ marginTop: '6px', fontSize: '13.5px', color: 'var(--text-muted)' }}>
                {software.category?.name || 'Uncategorized'}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '12px' }}>
                {platforms.map((p) => (
                  <PlatformBadge key={p} platform={p} />
                ))}
                {latest?.file?.extension && (
                  <span className="badge badge-format">{latest.file.extension}</span>
                )}
              </div>
            </div>
          </div>

          {latest && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => triggerVersionDownload(latest)}
              >
                <Download size={16} />
                <span>Download v{latest.versionNumber}</span>
              </button>
              <div className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                {latest.file?.originalName} · {formatBytes(latest.file?.sizeBytes)}
              </div>
            </div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '16px 28px',
            marginTop: '22px',
            paddingTop: '18px',
            borderTop: '1px solid var(--border)',
            fontSize: '13px',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="meta-item">
            <HardDrive size={14} color="var(--text-muted)" />
            File size: <strong className="mono">{formatBytes(latest?.file?.sizeBytes)}</strong>
          </span>
          <span className="meta-item">
            <Calendar size={14} color="var(--text-muted)" />
            Last updated: <strong>{formatDate(software.lastUpdatedAt)}</strong>
          </span>
          <span className="meta-item">
            <Download size={14} color="var(--text-muted)" />
            Total downloads: <strong className="tabular">{software.totalDownloads ?? 0}</strong>
          </span>
          {latest?.file?.sha256 && (
            <button
              type="button"
              onClick={() => copyHash('latest', latest.file.sha256)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                border: 'none',
                background: 'transparent',
                padding: 0,
                cursor: 'pointer',
                color: 'var(--text-secondary)',
                fontSize: '12.5px',
              }}
              title="Copy SHA-256 checksum"
            >
              <ShieldCheck size={14} color="var(--success)" />
              <span className="mono">SHA-256: {latest.file.sha256.slice(0, 12)}...</span>
              {copiedId === 'latest' ? <Check size={13} color="var(--success)" /> : <Copy size={12} />}
            </button>
          )}
        </div>

        <div style={{ marginTop: '22px' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Description
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: '14.5px',
              color: 'var(--text-secondary)',
              whiteSpace: 'pre-line',
              lineHeight: 1.65,
            }}
          >
            {software.description}
          </p>
        </div>

        {latest?.releaseNotes && (
          <div
            style={{
              marginTop: '22px',
              padding: '16px 18px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border)',
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
              Release Notes — v{latest.versionNumber}
            </div>
            <div
              style={{
                fontSize: '13.5px',
                color: 'var(--text-secondary)',
                whiteSpace: 'pre-line',
                lineHeight: 1.6,
              }}
            >
              {latest.releaseNotes}
            </div>
          </div>
        )}
      </section>

      {/* Version History Section */}
      <section id="versions" className="card" style={{ overflow: 'hidden' }}>
        <div
          style={{
            padding: '18px 22px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <History size={16} />
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>
              Version History ({versions.length})
            </h2>
          </div>
          <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
            {previousVersions.length > 0
              ? `${previousVersions.length} previous release(s) available`
              : 'Initial release'}
          </span>
        </div>

        {versions.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '14px' }}>
            No published versions yet.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Package</th>
                  <th>Platforms</th>
                  <th>Size</th>
                  <th>Released</th>
                  <th>Downloads</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {versions.map((ver) => (
                  <tr key={ver._id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className="mono" style={{ fontWeight: 600 }}>
                          v{ver.versionNumber}
                        </span>
                        {ver.isLatest && <span className="badge badge-version">Latest</span>}
                      </div>
                      {ver.releaseNotes && (
                        <div
                          style={{
                            marginTop: '4px',
                            fontSize: '12.5px',
                            color: 'var(--text-secondary)',
                            maxWidth: '340px',
                            whiteSpace: 'pre-line',
                          }}
                        >
                          {ver.releaseNotes}
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <FileArchive size={14} color="var(--text-muted)" />
                        <span className="mono" style={{ fontSize: '12.5px' }}>
                          {ver.file?.originalName}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        {(ver.platforms?.length ? ver.platforms : software.platforms || []).map((p) => (
                          <PlatformBadge key={p} platform={p} />
                        ))}
                      </div>
                    </td>
                    <td className="mono">{formatBytes(ver.file?.sizeBytes)}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{formatDate(ver.publishedAt)}</td>
                    <td className="tabular">{ver.downloadCount ?? 0}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${ver.isLatest ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => triggerVersionDownload(ver)}
                      >
                        <Download size={13} />
                        Download
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
