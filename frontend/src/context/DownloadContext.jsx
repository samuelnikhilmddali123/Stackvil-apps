import { createContext, useCallback, useContext, useState } from 'react';

const DownloadContext = createContext(null);

// Files larger than 350 MB use native browser download stream to avoid Blob RAM spikes
const STREAM_PROGRESS_MAX_BYTES = 350 * 1024 * 1024;

function parseFilename(contentDisposition, fallbackName) {
  if (!contentDisposition) return fallbackName;
  const match = /filename="?([^";\r\n]+)"?/i.exec(contentDisposition);
  return match?.[1] || fallbackName;
}

export function DownloadProvider({ children }) {
  const [downloads, setDownloads] = useState([]);

  const dismissDownload = useCallback((id) => {
    setDownloads((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const updateDownload = useCallback((id, patch) => {
    setDownloads((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const startDownload = useCallback(
    async ({ url, label, filename, expectedSizeBytes = 0, onComplete }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      // Native browser download for very large installers
      if (expectedSizeBytes > STREAM_PROGRESS_MAX_BYTES) {
        setDownloads((prev) => [
          ...prev,
          {
            id,
            label,
            filename,
            loaded: expectedSizeBytes,
            total: expectedSizeBytes,
            percent: 100,
            status: 'browser',
          },
        ]);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename || '';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => dismissDownload(id), 4500);
        if (onComplete) setTimeout(onComplete, 800);
        return;
      }

      setDownloads((prev) => [
        ...prev,
        {
          id,
          label,
          filename: filename || 'installer',
          loaded: 0,
          total: expectedSizeBytes || 0,
          percent: 0,
          status: 'downloading',
        },
      ]);

      try {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`Download failed (${res.status})`);
        }

        const totalHeader = Number(res.headers.get('content-length') || expectedSizeBytes || 0);
        const resolvedFilename = parseFilename(
          res.headers.get('content-disposition'),
          filename || 'download.bin'
        );

        if (!res.body || typeof res.body.getReader !== 'function') {
          const blob = await res.blob();
          const blobUrl = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = blobUrl;
          anchor.download = resolvedFilename;
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
          updateDownload(id, { status: 'done', percent: 100, loaded: blob.size, total: blob.size });
          setTimeout(() => dismissDownload(id), 3500);
          if (onComplete) onComplete();
          return;
        }

        const reader = res.body.getReader();
        const chunks = [];
        let loaded = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          loaded += value.byteLength;
          const total = totalHeader || loaded;
          const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
          updateDownload(id, { loaded, total, percent, filename: resolvedFilename });
        }

        const blob = new Blob(chunks, {
          type: res.headers.get('content-type') || 'application/octet-stream',
        });
        const blobUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = resolvedFilename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);

        updateDownload(id, {
          loaded,
          total: totalHeader || loaded,
          percent: 100,
          status: 'done',
          filename: resolvedFilename,
        });
        setTimeout(() => dismissDownload(id), 3500);
        if (onComplete) onComplete();
      } catch (err) {
        // Fallback to native browser download if a presigned storage redirect lacks fetch CORS
        if (err instanceof TypeError) {
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = filename || '';
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          updateDownload(id, {
            loaded: expectedSizeBytes || 0,
            total: expectedSizeBytes || 0,
            percent: 100,
            status: 'browser',
          });
          setTimeout(() => dismissDownload(id), 4500);
          if (onComplete) setTimeout(onComplete, 800);
          return;
        }
        updateDownload(id, {
          status: 'error',
          error: err.message || 'Download failed',
        });
      }
    },
    [dismissDownload, updateDownload]
  );

  return (
    <DownloadContext.Provider value={{ downloads, startDownload, dismissDownload }}>
      {children}
    </DownloadContext.Provider>
  );
}

export function useDownloads() {
  const ctx = useContext(DownloadContext);
  if (!ctx) throw new Error('useDownloads must be used inside DownloadProvider');
  return ctx;
}
