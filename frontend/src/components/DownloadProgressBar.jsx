import { CheckCircle2, AlertCircle, Download, X } from 'lucide-react';
import { useDownloads } from '../context/DownloadContext';
import { formatBytes } from '../utils/format';

export function DownloadProgressBar() {
  const { downloads, dismissDownload } = useDownloads();
  if (!downloads.length) return null;

  return (
    <div className="download-tray" aria-live="polite">
      {downloads.map((item) => (
        <div key={item.id} className="download-toast">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              marginBottom: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
              {item.status === 'done' || item.status === 'browser' ? (
                <CheckCircle2 size={15} color="#059669" />
              ) : item.status === 'error' ? (
                <AlertCircle size={15} color="#dc2626" />
              ) : (
                <Download size={15} />
              )}
              <span
                style={{
                  fontSize: '13px',
                  fontWeight: 600,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {item.label}
              </span>
            </div>
            <button
              type="button"
              onClick={() => dismissDownload(item.id)}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                color: 'var(--text-muted)',
                padding: '2px',
              }}
              aria-label="Dismiss download notification"
            >
              <X size={14} />
            </button>
          </div>

          {item.status === 'error' ? (
            <div style={{ fontSize: '12px', color: 'var(--danger)' }}>{item.error}</div>
          ) : item.status === 'browser' ? (
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              Direct browser download started ({formatBytes(item.total)}).
            </div>
          ) : (
            <>
              <div className="progress-track" style={{ marginBottom: '6px' }}>
                <div className="progress-fill" style={{ width: `${item.percent}%` }} />
              </div>
              <div
                className="mono"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '11px',
                  color: 'var(--text-muted)',
                }}
              >
                <span>
                  {formatBytes(item.loaded)} / {formatBytes(item.total)}
                </span>
                <span>{item.status === 'done' ? 'Completed' : `${item.percent}%`}</span>
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
