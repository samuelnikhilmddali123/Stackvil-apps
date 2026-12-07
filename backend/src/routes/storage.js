import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { requireAdmin } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { getStorageAdapter } from '../storage/index.js';
import { slugify } from '../utils/slugify.js';

const router = express.Router();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INDEX_RE = /^\d+$/;
export const LOCAL_CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2 MiB (fast per-request completion over Cloudflare)
const STALE_CHUNK_TTL_MS = 24 * 60 * 60 * 1000;

function getChunkRootDir() {
  return path.join(env.storageLocalDir, 'tmp', 'chunks');
}

function getChunkSessionDir(uploadId) {
  if (!UUID_RE.test(String(uploadId || ''))) {
    const err = new Error('Invalid upload session ID.');
    err.statusCode = 400;
    throw err;
  }
  return path.join(getChunkRootDir(), uploadId);
}

async function readChunkMeta(sessionDir) {
  try {
    const raw = await fsp.readFile(path.join(sessionDir, 'meta.json'), 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT') {
      const notFound = new Error('Upload session not found or expired.');
      notFound.statusCode = 404;
      throw notFound;
    }
    throw err;
  }
}

async function cleanupStaleChunkSessions() {
  try {
    const root = getChunkRootDir();
    const entries = await fsp.readdir(root, { withFileTypes: true });
    const cutoff = Date.now() - STALE_CHUNK_TTL_MS;
    await Promise.all(
      entries
        .filter((e) => e.isDirectory())
        .map(async (e) => {
          const dirPath = path.join(root, e.name);
          const st = await fsp.stat(dirPath).catch(() => null);
          if (st && st.mtimeMs < cutoff) {
            await fsp.rm(dirPath, { recursive: true, force: true }).catch(() => {});
          }
        })
    );
  } catch {
    // Best-effort cleanup
  }
}

async function assembleChunksAndHash(sessionDir, meta, assembledPath) {
  const hash = crypto.createHash('sha256');
  const writeStream = fs.createWriteStream(assembledPath);

  try {
    for (let i = 0; i < meta.totalChunks; i += 1) {
      const partPath = path.join(sessionDir, `chunk-${i}.part`);
      await new Promise((resolve, reject) => {
        const readStream = fs.createReadStream(partPath);
        readStream.on('data', (chunk) => {
          hash.update(chunk);
          if (!writeStream.write(chunk)) {
            readStream.pause();
            writeStream.once('drain', () => readStream.resume());
          }
        });
        readStream.on('end', resolve);
        readStream.on('error', reject);
        writeStream.once('error', reject);
      });
    }

    await new Promise((resolve, reject) => {
      writeStream.once('error', reject);
      writeStream.end(resolve);
    });

    return hash.digest('hex');
  } catch (err) {
    writeStream.destroy();
    await fsp.unlink(assembledPath).catch(() => {});
    throw err;
  }
}

function buildDestKey(req) {
  const kind = req.body.kind === 'logo' ? 'logo' : 'release';
  const filename = String(req.body.filename || 'package.bin');
  const contentType = String(req.body.contentType || 'application/octet-stream');
  const ext = path.extname(filename).toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 20);
  const safeSlug = slugify(req.body.softwareSlug || req.body.softwareName || 'software') || 'software';
  const safeVersion = String(req.body.versionNumber || '1.0.0').replace(/[^a-zA-Z0-9._-]/g, '_');

  const destKey =
    kind === 'logo'
      ? `logos/${safeSlug}-${crypto.randomUUID().slice(0, 8)}${ext || '.png'}`
      : `releases/${safeSlug}/${safeVersion}-${crypto.randomUUID().slice(0, 8)}${ext}`;

  return { kind, filename, contentType, destKey };
}

router.post('/presign-upload', requireAdmin, async (req, res, next) => {
  try {
    const { filename, contentType, destKey } = buildDestKey(req);

    if (env.storageProvider !== 's3') {
      const sizeBytes = Number(req.body.sizeBytes || 0);
      const maxBytes = env.maxFileSizeMb * 1024 * 1024;
      if (Number.isFinite(sizeBytes) && sizeBytes > maxBytes) {
        return res.status(413).json({
          error: `Uploaded file exceeds maximum allowed size (${env.maxFileSizeMb} MB).`,
        });
      }

      const chunkSize = Number(req.body.chunkSizeOverride) > 0
        ? Math.min(Number(req.body.chunkSizeOverride), LOCAL_CHUNK_SIZE_BYTES)
        : LOCAL_CHUNK_SIZE_BYTES;

      if (Number.isFinite(sizeBytes) && sizeBytes > chunkSize) {
        cleanupStaleChunkSessions();
        const totalChunks = Math.ceil(sizeBytes / chunkSize);
        const uploadId = crypto.randomUUID();
        const sessionDir = getChunkSessionDir(uploadId);
        await fsp.mkdir(sessionDir, { recursive: true });
        await fsp.writeFile(
          path.join(sessionDir, 'meta.json'),
          JSON.stringify({
            uploadId,
            destKey,
            originalName: filename,
            contentType,
            totalSize: sizeBytes,
            chunkSize,
            totalChunks,
            createdAt: Date.now(),
          })
        );

        return res.json({
          mode: 'chunked',
          uploadId,
          chunkSize,
          totalChunks,
          storageKey: destKey,
          storageProvider: 'local',
          contentType,
        });
      }

      return res.json({ mode: 'multipart', storageProvider: 'local' });
    }

    const storage = getStorageAdapter('s3');
    const signed = await storage.getPresignedUploadUrl(destKey, contentType, 900);

    return res.json({
      mode: 'presigned',
      uploadUrl: signed.uploadUrl,
      storageKey: signed.storageKey,
      storageProvider: 's3',
      contentType,
    });
  } catch (err) {
    return next(err);
  }
});

router.put(
  '/chunked/:uploadId/chunk/:index',
  requireAdmin,
  express.raw({ type: 'application/octet-stream', limit: '5mb' }),
  async (req, res, next) => {
    try {
      const sessionDir = getChunkSessionDir(req.params.uploadId);
      const indexStr = String(req.params.index || '');
      if (!INDEX_RE.test(indexStr)) {
        return res.status(400).json({ error: 'Invalid chunk index.' });
      }
      const index = Number.parseInt(indexStr, 10);
      const meta = await readChunkMeta(sessionDir);

      if (index < 0 || index >= meta.totalChunks) {
        return res.status(400).json({ error: `Chunk index out of range (0-${meta.totalChunks - 1}).` });
      }
      if (!Buffer.isBuffer(req.body)) {
        return res.status(400).json({ error: 'Binary chunk payload is required.' });
      }

      const expectedSize =
        index === meta.totalChunks - 1
          ? meta.totalSize - index * meta.chunkSize
          : meta.chunkSize;

      if (req.body.length !== expectedSize) {
        return res.status(400).json({
          error: `Chunk ${index} size mismatch (expected ${expectedSize} bytes, received ${req.body.length}).`,
        });
      }

      const partPath = path.join(sessionDir, `chunk-${index}.part`);
      const tempPartPath = `${partPath}.tmp-${crypto.randomUUID().slice(0, 8)}`;
      await fsp.writeFile(tempPartPath, req.body);
      await fsp.rename(tempPartPath, partPath);

      return res.json({ ok: true, index, receivedBytes: req.body.length });
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/chunked/:uploadId/complete', requireAdmin, async (req, res, next) => {
  try {
    const sessionDir = getChunkSessionDir(req.params.uploadId);
    const meta = await readChunkMeta(sessionDir);

    let totalActualSize = 0;
    for (let i = 0; i < meta.totalChunks; i += 1) {
      const partPath = path.join(sessionDir, `chunk-${i}.part`);
      const st = await fsp.stat(partPath).catch(() => null);
      if (!st || !st.isFile()) {
        return res.status(400).json({ error: `Missing uploaded chunk ${i + 1} of ${meta.totalChunks}.` });
      }
      totalActualSize += st.size;
    }

    if (totalActualSize !== meta.totalSize) {
      return res.status(400).json({
        error: `Assembled file size mismatch (expected ${meta.totalSize} bytes, got ${totalActualSize}).`,
      });
    }

    const assembledPath = path.join(env.storageLocalDir, 'tmp', `assembled-${meta.uploadId}`);
    await fsp.mkdir(path.dirname(assembledPath), { recursive: true });

    const sha256 = await assembleChunksAndHash(sessionDir, meta, assembledPath);
    const storage = getStorageAdapter('local');
    const stored = await storage.saveFromTempFile(assembledPath, meta.destKey, meta.contentType);

    await fsp.rm(sessionDir, { recursive: true, force: true }).catch(() => {});

    return res.json({
      storageKey: stored.storageKey,
      storageProvider: stored.storageProvider,
      originalName: meta.originalName,
      mimeType: meta.contentType,
      sizeBytes: meta.totalSize,
      sha256,
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/chunked/:uploadId', requireAdmin, async (req, res, next) => {
  try {
    const sessionDir = getChunkSessionDir(req.params.uploadId);
    await fsp.rm(sessionDir, { recursive: true, force: true });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
