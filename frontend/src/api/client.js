const TOKEN_KEY = 'software_hub_token';
const RAW_API_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

export function getApiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${RAW_API_URL}/api${normalizedPath}`;
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

function notifyUnauthorizedIfSession(path, status) {
  if (
    status === 401 &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/password') &&
    !/^\/folders\/[^/]+\/(unlock|access)/.test(path)
  ) {
    setStoredToken(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('sh:unauthorized'));
    }
  }
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(getApiUrl(path), {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    notifyUnauthorizedIfSession(path, response.status);
    const err = new Error(data?.error || `Request failed (${response.status})`);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

function computeSpeedBps(startedAt, loaded) {
  const elapsedSec = (Date.now() - startedAt) / 1000;
  return elapsedSec > 0.25 && loaded > 0 ? Math.round(loaded / elapsedSec) : 0;
}

/**
 * Multipart XHR upload with real-time upload progress callback.
 */
export function uploadWithProgress(path, method, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const startedAt = Date.now();
    xhr.open(method, getApiUrl(path), true);
    xhr.withCredentials = true;

    const token = getStoredToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        const loaded = event.loaded;
        const total = event.total;
        onProgress({
          loaded,
          total,
          remaining: Math.max(0, total - loaded),
          percent: Math.round((loaded / total) * 100),
          speedBps: computeSpeedBps(startedAt, loaded),
          stage: loaded >= total ? 'saving' : 'uploading',
        });
      }
    };

    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        notifyUnauthorizedIfSession(path, xhr.status);
        const fallbackMsg =
          xhr.status === 413
            ? 'Upload rejected (413 Payload Too Large).'
            : `Upload failed (${xhr.status})`;
        const err = new Error(data?.error || fallbackMsg);
        err.status = xhr.status;
        reject(err);
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.onabort = () => reject(new Error('Upload cancelled.'));
    xhr.send(formData);
  });
}

async function computeBrowserSha256(file) {
  if (!file || file.size > 150 * 1024 * 1024 || !window.crypto?.subtle) {
    return '';
  }
  try {
    const buffer = await file.arrayBuffer();
    const digest = await window.crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
}

function putFileWithProgress(uploadUrl, file, contentType, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const startedAt = Date.now();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', contentType || 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        const loaded = event.loaded;
        const total = event.total;
        onProgress({
          loaded,
          total,
          remaining: Math.max(0, total - loaded),
          percent: Math.round((loaded / total) * 100),
          speedBps: computeSpeedBps(startedAt, loaded),
          stage: loaded >= total ? 'saving' : 'uploading',
        });
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Direct storage upload failed (${xhr.status}). Check R2 bucket CORS settings.`));
      }
    };

    xhr.onerror = () =>
      reject(new Error('Direct storage upload blocked. Verify Cloudflare R2 CORS allows PUT from this origin.'));
    xhr.onabort = () => reject(new Error('Upload cancelled.'));
    xhr.send(file);
  });
}

function putChunkWithProgress(path, chunkBlob, onChunkProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', getApiUrl(path), true);
    xhr.withCredentials = true;
    xhr.timeout = 180000;
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');

    const token = getStoredToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onChunkProgress === 'function') {
        onChunkProgress(Math.min(chunkBlob.size, event.loaded));
      }
    };

    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        notifyUnauthorizedIfSession(path, xhr.status);
        const err = new Error(data?.error || `Chunk upload failed (${xhr.status})`);
        err.status = xhr.status;
        reject(err);
      }
    };

    xhr.onerror = () => {
      const err = new Error('Network error while uploading file chunk.');
      err.retryable = true;
      reject(err);
    };
    xhr.ontimeout = () => {
      const err = new Error('Chunk upload timed out.');
      err.retryable = true;
      reject(err);
    };
    xhr.onabort = () => reject(new Error('Upload cancelled.'));
    xhr.send(chunkBlob);
  });
}

async function uploadChunkWithRetry(path, chunkBlob, onChunkProgress, maxRetries = 4) {
  let attempt = 0;
  while (true) {
    try {
      return await putChunkWithProgress(path, chunkBlob, onChunkProgress);
    } catch (err) {
      const isRetryable =
        err.retryable ||
        err.status === 408 ||
        err.status === 429 ||
        (err.status >= 500 && err.status < 600);
      if (!isRetryable || attempt >= maxRetries) {
        throw err;
      }
      attempt += 1;
      if (typeof onChunkProgress === 'function') {
        onChunkProgress(0);
      }
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

async function uploadFileInChunks(file, presign, onProgress) {
  const { uploadId, chunkSize, totalChunks } = presign;
  const startedAt = Date.now();

  const emit = (loaded, stage, chunkIndex) => {
    if (typeof onProgress !== 'function') return;
    const clampedLoaded = Math.min(file.size, Math.max(0, loaded));
    const rawPercent = file.size > 0 ? Math.round((clampedLoaded / file.size) * 100) : 100;
    onProgress({
      loaded: clampedLoaded,
      total: file.size,
      remaining: Math.max(0, file.size - clampedLoaded),
      percent: stage === 'complete' ? 100 : Math.min(99, rawPercent),
      speedBps: computeSpeedBps(startedAt, clampedLoaded),
      chunkIndex,
      totalChunks,
      stage,
    });
  };

  try {
    emit(0, 'uploading', 1);

    for (let index = 0; index < totalChunks; index += 1) {
      const start = index * chunkSize;
      const end = Math.min(start + chunkSize, file.size);
      const chunkBlob = file.slice(start, end);

      await uploadChunkWithRetry(
        `/storage/chunked/${uploadId}/chunk/${index}`,
        chunkBlob,
        (chunkLoaded) => emit(start + chunkLoaded, 'uploading', index + 1)
      );

      emit(end, index === totalChunks - 1 ? 'assembling' : 'uploading', index + 1);
    }

    emit(file.size, 'assembling', totalChunks);
    const completed = await apiRequest(`/storage/chunked/${uploadId}/complete`, {
      method: 'POST',
    });

    emit(file.size, 'complete', totalChunks);
    return completed;
  } catch (err) {
    apiRequest(`/storage/chunked/${uploadId}`, { method: 'DELETE' }).catch(() => {});
    throw err;
  }
}

/**
 * Checks if backend uses presigned R2/S3 uploads or chunked local uploads;
 * returns metadata when pre-uploaded, or null when backend uses standard multipart upload.
 */
export async function maybeDirectUpload(file, meta, onProgress) {
  if (!file) return null;
  const contentType = file.type || 'application/octet-stream';
  const presign = await apiRequest('/storage/presign-upload', {
    method: 'POST',
    body: JSON.stringify({
      kind: meta.kind || 'release',
      filename: file.name,
      contentType,
      sizeBytes: file.size,
      softwareSlug: meta.softwareSlug || '',
      softwareName: meta.softwareName || '',
      versionNumber: meta.versionNumber || '',
    }),
  });

  if (presign.mode === 'chunked') {
    return uploadFileInChunks(file, presign, onProgress);
  }

  if (presign.mode !== 'presigned') {
    return null;
  }

  const [sha256] = await Promise.all([
    meta.kind === 'logo' ? Promise.resolve('') : computeBrowserSha256(file),
    putFileWithProgress(presign.uploadUrl, file, presign.contentType || contentType, onProgress),
  ]);

  return {
    storageKey: presign.storageKey,
    storageProvider: presign.storageProvider || 's3',
    originalName: file.name,
    mimeType: contentType,
    sizeBytes: file.size,
    sha256,
  };
}
