import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Folder } from '../models/Folder.js';
import { Admin } from '../models/Admin.js';
import { env } from '../config/env.js';
import { requireAdmin } from '../middleware/auth.js';
import { generateUniqueSlug } from '../utils/slugify.js';
import { encryptSecret, decryptSecret } from '../utils/secretBox.js';

const router = express.Router();

async function resolveFolder(slugOrId, includePasswordHash = false) {
  let query = null;
  if (mongoose.Types.ObjectId.isValid(slugOrId)) {
    query = Folder.findById(slugOrId);
    if (includePasswordHash) query = query.select('+folderPasswordHash');
    const byId = await query;
    if (byId) return byId;
  }
  query = Folder.findOne({ slug: String(slugOrId || '').toLowerCase() });
  if (includePasswordHash) query = query.select('+folderPasswordHash');
  return query;
}

function normalizePasswordsInput(rawPasswords, rawSinglePassword) {
  const list = Array.isArray(rawPasswords)
    ? rawPasswords
    : rawSinglePassword !== undefined
      ? [rawSinglePassword]
      : [];
  return list.map((p) => String(p ?? '')).filter((p) => p.length > 0);
}

function decryptEntryPasswords(entry) {
  if (Array.isArray(entry.passwordsEncrypted) && entry.passwordsEncrypted.length > 0) {
    return entry.passwordsEncrypted.map((enc) => decryptSecret(enc)).filter(Boolean);
  }
  if (entry.passwordEncrypted) {
    const single = decryptSecret(entry.passwordEncrypted);
    return single ? [single] : [];
  }
  return [];
}

function serializePublicFolder(folder) {
  return {
    _id: folder._id,
    name: folder.name,
    slug: folder.slug,
    description: folder.description || '',
    entryCount: Array.isArray(folder.entries) ? folder.entries.length : 0,
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
  };
}

function serializeUnlockedFolder(folder) {
  return {
    ...serializePublicFolder(folder),
    entries: (folder.entries || []).map((entry) => {
      const passwords = decryptEntryPasswords(entry);
      const entryName = entry.label || '';
      return {
        _id: entry._id,
        name: entryName,
        label: entryName,
        url: entry.url,
        adminEmail: entry.adminEmail,
        password: passwords[0] || '',
        passwords,
        notes: entry.notes || '',
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
      };
    }),
  };
}

function buildEntryDoc(raw) {
  const label = String(raw.name ?? raw.label ?? '').trim();
  const url = String(raw.url || '').trim();
  const adminEmail = String(raw.adminEmail || '').trim();
  const notes = String(raw.notes || '').trim();
  const passwords = normalizePasswordsInput(raw.passwords, raw.password ?? raw.entryPassword);

  if (!url || !adminEmail || passwords.length === 0) {
    const err = new Error('Each URL item requires a URL, an admin email, and at least one password.');
    err.statusCode = 400;
    throw err;
  }

  return {
    label,
    url,
    adminEmail,
    passwordsEncrypted: passwords.map((p) => encryptSecret(p)),
    notes,
  };
}

function issueFolderAccessToken(folder) {
  return jwt.sign(
    { type: 'folder_unlock', folderId: String(folder._id) },
    env.jwtSecret,
    { expiresIn: '2h' }
  );
}

async function isAuthorizedForFolder(req, folder) {
  const candidates = [];
  const folderHeader = req.headers['x-folder-token'];
  if (folderHeader) candidates.push(String(folderHeader).trim());
  if (req.query.token) candidates.push(String(req.query.token).trim());
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    candidates.push(authHeader.slice(7).trim());
  }
  if (req.cookies?.sh_token) {
    candidates.push(String(req.cookies.sh_token));
  }

  for (const token of candidates) {
    if (!token) continue;
    try {
      const payload = jwt.verify(token, env.jwtSecret);
      if (payload.type === 'folder_unlock' && payload.folderId === String(folder._id)) {
        return true;
      }
      if (payload.sub && !payload.type) {
        const admin = await Admin.findById(payload.sub).lean();
        if (admin) return true;
      }
    } catch {
      // Ignore invalid token candidate
    }
  }
  return false;
}

// Admin: list all folders with decrypted credentials
router.get('/admin/list', requireAdmin, async (_req, res, next) => {
  try {
    const folders = await Folder.find().sort({ updatedAt: -1, createdAt: -1 }).lean();
    return res.json({ folders: folders.map(serializeUnlockedFolder) });
  } catch (err) {
    return next(err);
  }
});

// Public: list folders (metadata only, no secrets)
router.get('/', async (_req, res, next) => {
  try {
    const folders = await Folder.find().sort({ updatedAt: -1, createdAt: -1 }).lean();
    return res.json({ folders: folders.map(serializePublicFolder) });
  } catch (err) {
    return next(err);
  }
});

// Public: get single folder summary (metadata only)
router.get('/:slugOrId', async (req, res, next) => {
  try {
    const folder = await resolveFolder(req.params.slugOrId);
    if (!folder) {
      return res.status(404).json({ error: 'Folder not found.' });
    }
    return res.json({ folder: serializePublicFolder(folder) });
  } catch (err) {
    return next(err);
  }
});

// Public: unlock folder with folder password
router.post('/:slugOrId/unlock', async (req, res, next) => {
  try {
    const password = String(req.body.password || '');
    if (!password) {
      return res.status(400).json({ error: 'Folder password is required.' });
    }

    const folder = await resolveFolder(req.params.slugOrId, true);
    if (!folder) {
      return res.status(404).json({ error: 'Folder not found.' });
    }

    const valid = await folder.verifyFolderPassword(password);
    if (!valid) {
      return res.status(401).json({ error: 'Incorrect folder password.' });
    }

    const accessToken = issueFolderAccessToken(folder);
    return res.json({
      accessToken,
      folder: serializeUnlockedFolder(folder),
    });
  } catch (err) {
    return next(err);
  }
});

// Protected: retrieve unlocked folder contents using folder access token (or admin token)
router.get('/:slugOrId/access', async (req, res, next) => {
  try {
    const folder = await resolveFolder(req.params.slugOrId);
    if (!folder) {
      return res.status(404).json({ error: 'Folder not found.' });
    }
    const allowed = await isAuthorizedForFolder(req, folder);
    if (!allowed) {
      return res.status(401).json({ error: 'Folder is locked. Enter the folder password to open it.' });
    }
    return res.json({ folder: serializeUnlockedFolder(folder) });
  } catch (err) {
    return next(err);
  }
});

// Admin: create folder (with optional array of URL entries)
router.post('/', requireAdmin, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const description = String(req.body.description || '').trim();
    const folderPassword = String(req.body.folderPassword || '');

    if (!name || !folderPassword) {
      return res.status(400).json({ error: 'Folder name and folder password are required.' });
    }

    const rawEntries = Array.isArray(req.body.entries) ? req.body.entries : [];
    const entries = rawEntries
      .filter((item) => {
        if (!item || typeof item !== 'object') return false;
        const hasPwds = normalizePasswordsInput(item.passwords, item.password).length > 0;
        return Boolean(String(item.url || '').trim() || String(item.adminEmail || '').trim() || hasPwds);
      })
      .map(buildEntryDoc);

    // Also support flat single-entry fields if provided directly
    if (entries.length === 0 && (req.body.url || req.body.adminEmail || req.body.entryPassword || req.body.password)) {
      entries.push(
        buildEntryDoc({
          label: req.body.entryLabel || req.body.label,
          url: req.body.url,
          adminEmail: req.body.adminEmail,
          passwords: req.body.passwords,
          password: req.body.entryPassword ?? req.body.password,
          notes: req.body.entryNotes || req.body.notes,
        })
      );
    }

    const slug = await generateUniqueSlug(Folder, name);
    const folderPasswordHash = await Folder.hashFolderPassword(folderPassword);

    const folder = await Folder.create({
      name,
      slug,
      description,
      folderPasswordHash,
      entries,
    });

    return res.status(201).json({ folder: serializeUnlockedFolder(folder) });
  } catch (err) {
    return next(err);
  }
});

// Admin: update folder name, description, or open password
router.put('/:id', requireAdmin, async (req, res, next) => {
  try {
    const folder = await Folder.findById(req.params.id).select('+folderPasswordHash');
    if (!folder) {
      return res.status(404).json({ error: 'Folder not found.' });
    }

    if (req.body.name !== undefined) {
      const nextName = String(req.body.name || '').trim();
      if (!nextName) {
        return res.status(400).json({ error: 'Folder name cannot be empty.' });
      }
      if (nextName !== folder.name) {
        folder.name = nextName;
        folder.slug = await generateUniqueSlug(Folder, nextName, folder._id);
      }
    }

    if (req.body.description !== undefined) {
      folder.description = String(req.body.description || '').trim();
    }

    if (req.body.folderPassword !== undefined && String(req.body.folderPassword) !== '') {
      folder.folderPasswordHash = await Folder.hashFolderPassword(String(req.body.folderPassword));
    }

    await folder.save();
    return res.json({ folder: serializeUnlockedFolder(folder) });
  } catch (err) {
    return next(err);
  }
});

// Admin: delete folder
router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const folder = await Folder.findById(req.params.id);
    if (!folder) {
      return res.status(404).json({ error: 'Folder not found.' });
    }
    await folder.deleteOne();
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Admin: add URL entry inside folder
router.post('/:id/entries', requireAdmin, async (req, res, next) => {
  try {
    const folder = await Folder.findById(req.params.id);
    if (!folder) {
      return res.status(404).json({ error: 'Folder not found.' });
    }

    const entryDoc = buildEntryDoc(req.body);
    folder.entries.push(entryDoc);
    await folder.save();

    return res.status(201).json({ folder: serializeUnlockedFolder(folder) });
  } catch (err) {
    return next(err);
  }
});

// Admin: update URL entry inside folder
router.put('/:id/entries/:entryId', requireAdmin, async (req, res, next) => {
  try {
    const folder = await Folder.findById(req.params.id);
    if (!folder) {
      return res.status(404).json({ error: 'Folder not found.' });
    }

    const entry = folder.entries.id(req.params.entryId);
    if (!entry) {
      return res.status(404).json({ error: 'Folder item not found.' });
    }

    if (req.body.name !== undefined || req.body.label !== undefined) {
      entry.label = String(req.body.name ?? req.body.label ?? '').trim();
    }
    if (req.body.notes !== undefined) entry.notes = String(req.body.notes || '').trim();

    if (req.body.url !== undefined) {
      const nextUrl = String(req.body.url || '').trim();
      if (!nextUrl) {
        return res.status(400).json({ error: 'URL cannot be empty.' });
      }
      entry.url = nextUrl;
    }

    if (req.body.adminEmail !== undefined) {
      const nextEmail = String(req.body.adminEmail || '').trim();
      if (!nextEmail) {
        return res.status(400).json({ error: 'Admin email cannot be empty.' });
      }
      entry.adminEmail = nextEmail;
    }

    const incomingPasswords = normalizePasswordsInput(req.body.passwords, req.body.password);
    if (incomingPasswords.length > 0) {
      entry.passwordsEncrypted = incomingPasswords.map((p) => encryptSecret(p));
      entry.passwordEncrypted = '';
    }

    await folder.save();
    return res.json({ folder: serializeUnlockedFolder(folder) });
  } catch (err) {
    return next(err);
  }
});

// Admin: delete URL entry inside folder
router.delete('/:id/entries/:entryId', requireAdmin, async (req, res, next) => {
  try {
    const folder = await Folder.findById(req.params.id);
    if (!folder) {
      return res.status(404).json({ error: 'Folder not found.' });
    }

    const entry = folder.entries.id(req.params.entryId);
    if (!entry) {
      return res.status(404).json({ error: 'Folder item not found.' });
    }

    entry.deleteOne();
    await folder.save();

    return res.json({ folder: serializeUnlockedFolder(folder) });
  } catch (err) {
    return next(err);
  }
});

export default router;
