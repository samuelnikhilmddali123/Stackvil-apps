import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FolderLock,
  FolderOpen,
  Globe,
  KeyRound,
  Lock,
  Plus,
  Search,
  Unlock,
} from 'lucide-react';
import { apiRequest, getStoredToken } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { FolderIcon } from '../components/FolderIcon';
import { FolderEntryFormModal } from '../components/AdminFoldersSection';
import { formatDate } from '../utils/format';

function getSessionKey(folderId) {
  return `sh_folder_token_${folderId}`;
}

function getStoredFolderToken(folderId) {
  try {
    return sessionStorage.getItem(getSessionKey(folderId)) || '';
  } catch {
    return '';
  }
}

function setStoredFolderToken(folderId, token) {
  try {
    if (token) {
      sessionStorage.setItem(getSessionKey(folderId), token);
    } else {
      sessionStorage.removeItem(getSessionKey(folderId));
    }
  } catch {
    // Ignore storage errors
  }
}

function normalizeSafeUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(value)) return `https://${value}`;
  return '';
}

function CopyButton({ value, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(String(value || ''));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <button
      type="button"
      className="btn btn-secondary btn-sm"
      onClick={handleCopy}
      title={label}
      style={{ height: '30px', padding: '0 10px', fontSize: '12px' }}
    >
      {copied ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

function PasswordRow({ pwd, label }) {
  const [visible, setVisible] = useState(false);
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
      <span
        className="mono"
        style={{
          fontSize: '12.5px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
        title={label}
      >
        {visible ? pwd : '••••••••••••'}
      </span>
      <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setVisible((v) => !v)}
          style={{ height: '30px', padding: '0 8px' }}
          title={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
        <CopyButton value={pwd} />
      </div>
    </div>
  );
}

function EntryCredentialCard({ entry }) {
  const safeHref = normalizeSafeUrl(entry.url);
  const entryTitle = entry.name || entry.label || entry.url;
  const passwords =
    Array.isArray(entry.passwords) && entry.passwords.length
      ? entry.passwords
      : entry.password
        ? [entry.password]
        : [];

  return (
    <div className="card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <FolderIcon name={entryTitle} variant="url" />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: '15px', letterSpacing: '-0.01em' }}>
            {entryTitle}
          </div>
          {entry.notes ? (
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {entry.notes}
            </div>
          ) : null}
        </div>
        {safeHref && (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary btn-sm"
          >
            <ExternalLink size={13} />
            Open URL
          </a>
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '10px',
          paddingTop: '10px',
          borderTop: '1px solid var(--border)',
        }}
      >
        {/* URL */}
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-canvas)',
            border: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <span style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            URL
          </span>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span
              className="mono"
              style={{
                fontSize: '12.5px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={entry.url}
            >
              {entry.url}
            </span>
            <CopyButton value={entry.url} />
          </div>
        </div>

        {/* Admin Email */}
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-canvas)',
            border: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <span style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Admin Email
          </span>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span
              className="mono"
              style={{
                fontSize: '12.5px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={entry.adminEmail}
            >
              {entry.adminEmail}
            </span>
            <CopyButton value={entry.adminEmail} />
          </div>
        </div>

        {/* Password(s) */}
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-canvas)',
            border: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <span style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Password{passwords.length > 1 ? 's' : ''}
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {passwords.map((pwd, idx) => (
              <PasswordRow
                key={idx}
                pwd={pwd}
                label={passwords.length > 1 ? `Password #${idx + 1}` : 'Password'}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function FoldersPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { admin } = useAuth();

  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  // Active folder detail / unlock state
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [unlockedFolder, setUnlockedFolder] = useState(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [showFolderPwd, setShowFolderPwd] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [addUrlOpen, setAddUrlOpen] = useState(false);

  const loadFolders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/folders');
      setFolders(data.folders || []);
    } catch (err) {
      setError(err.message || 'Failed to load folders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFolders();
  }, [loadFolders]);

  useEffect(() => {
    if (!slug) {
      setSelectedFolder(null);
      setUnlockedFolder(null);
      setPasswordInput('');
      setUnlockError('');
      return;
    }

    let cancelled = false;
    async function loadSelected() {
      setUnlockError('');
      setPasswordInput('');
      try {
        const res = await apiRequest(`/folders/${encodeURIComponent(slug)}`);
        if (cancelled) return;
        const summary = res.folder;
        setSelectedFolder(summary);

        const savedToken = getStoredFolderToken(summary._id);
        const adminToken = getStoredToken();
        const tokenToTry = savedToken || adminToken;

        if (tokenToTry) {
          try {
            const accessRes = await apiRequest(
              `/folders/${encodeURIComponent(summary.slug)}/access`,
              {
                headers: savedToken ? { 'X-Folder-Token': savedToken } : {},
              }
            );
            if (cancelled) return;
            setUnlockedFolder(accessRes.folder);
            return;
          } catch {
            if (savedToken) setStoredFolderToken(summary._id, '');
          }
        }

        setUnlockedFolder(null);
      } catch (err) {
        if (!cancelled) {
          setSelectedFolder(null);
          setUnlockedFolder(null);
          setUnlockError(err.message || 'Folder not found.');
        }
      }
    }

    loadSelected();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  async function handleUnlockSubmit(e) {
    e.preventDefault();
    if (!selectedFolder) return;
    setUnlockError('');
    setUnlocking(true);
    try {
      const data = await apiRequest(
        `/folders/${encodeURIComponent(selectedFolder.slug || selectedFolder._id)}/unlock`,
        {
          method: 'POST',
          body: JSON.stringify({ password: passwordInput }),
        }
      );
      setStoredFolderToken(selectedFolder._id, data.accessToken);
      setUnlockedFolder(data.folder);
      setPasswordInput('');
    } catch (err) {
      setUnlockError(err.message || 'Incorrect folder password.');
    } finally {
      setUnlocking(false);
    }
  }

  function handleLockFolder() {
    if (selectedFolder) {
      setStoredFolderToken(selectedFolder._id, '');
    }
    setUnlockedFolder(null);
    setPasswordInput('');
    setUnlockError('');
  }

  const filteredFolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return folders;
    return folders.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.description || '').toLowerCase().includes(q)
    );
  }, [folders, search]);

  if (slug) {
    return (
      <main className="container" style={{ paddingTop: '28px', paddingBottom: '48px' }}>
        <div style={{ marginBottom: '18px' }}>
          <Link to="/folders" className="btn btn-ghost btn-sm" style={{ paddingLeft: '8px' }}>
            <ArrowLeft size={14} />
            All Folders
          </Link>
        </div>

        {!selectedFolder && unlockError && (
          <div className="alert alert-error">{unlockError}</div>
        )}

        {selectedFolder && !unlockedFolder && (
          <div className="card" style={{ maxWidth: '460px', margin: '24px auto', padding: '28px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '18px' }}>
              <FolderIcon name={selectedFolder.name} size="lg" />
              <div>
                <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700, letterSpacing: '-0.02em' }}>
                  {selectedFolder.name}
                </h1>
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {selectedFolder.entryCount} {selectedFolder.entryCount === 1 ? 'URL' : 'URLs'} · Password required
                </div>
              </div>
            </div>

            {selectedFolder.description && (
              <p style={{ margin: '0 0 18px', fontSize: '13.5px', color: 'var(--text-secondary)' }}>
                {selectedFolder.description}
              </p>
            )}

            {unlockError && (
              <div className="alert alert-error" style={{ marginBottom: '14px' }}>
                {unlockError}
              </div>
            )}

            <form onSubmit={handleUnlockSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label className="field-label" htmlFor="folder-unlock-password">
                  Folder Password
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="folder-unlock-password"
                    type={showFolderPwd ? 'text' : 'password'}
                    required
                    autoFocus
                    className="text-input"
                    style={{ paddingRight: '40px' }}
                    placeholder="Enter folder password to open..."
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowFolderPwd((v) => !v)}
                    style={{
                      position: 'absolute',
                      right: '8px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      color: 'var(--text-muted)',
                      padding: '4px',
                    }}
                    aria-label={showFolderPwd ? 'Hide password' : 'Show password'}
                  >
                    {showFolderPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn btn-primary btn-lg" disabled={unlocking}>
                <Unlock size={15} />
                {unlocking ? 'Opening...' : 'Open Folder'}
              </button>
            </form>
          </div>
        )}

        {unlockedFolder && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div
              className="card"
              style={{
                padding: '20px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '14px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <FolderIcon name={unlockedFolder.name} size="lg" />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 700, letterSpacing: '-0.02em' }}>
                      {unlockedFolder.name}
                    </h1>
                    <span className="badge badge-success">
                      <Unlock size={11} />
                      Unlocked
                    </span>
                  </div>
                  {unlockedFolder.description && (
                    <p style={{ margin: '4px 0 0', fontSize: '13.5px', color: 'var(--text-secondary)' }}>
                      {unlockedFolder.description}
                    </p>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {admin && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setAddUrlOpen(true)}
                  >
                    <Plus size={14} />
                    Add URL
                  </button>
                )}
                <button type="button" className="btn btn-secondary" onClick={handleLockFolder}>
                  <Lock size={14} />
                  Lock Folder
                </button>
              </div>
            </div>

            {unlockedFolder.entries?.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {unlockedFolder.entries.map((entry) => (
                  <EntryCredentialCard key={entry._id} entry={entry} />
                ))}
              </div>
            ) : (
              <div className="empty-state card">
                <FolderOpen size={28} strokeWidth={1.6} style={{ marginBottom: '8px', color: 'var(--text-muted)' }} />
                <div style={{ fontWeight: 600, marginBottom: admin ? '12px' : '0' }}>
                  This folder has no saved URLs yet.
                </div>
                {admin && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setAddUrlOpen(true)}
                  >
                    <Plus size={14} />
                    Add URL
                  </button>
                )}
              </div>
            )}

            {admin && (
              <FolderEntryFormModal
                open={addUrlOpen}
                mode="create"
                folder={unlockedFolder}
                entry={null}
                onClose={() => setAddUrlOpen(false)}
                onSaved={(updatedFolder) => {
                  setAddUrlOpen(false);
                  setUnlockedFolder(updatedFolder);
                  loadFolders();
                }}
              />
            )}
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="container" style={{ paddingTop: '28px', paddingBottom: '48px' }}>
      <section className="hero" style={{ paddingTop: '12px', paddingBottom: '20px' }}>
        <div className="hero-eyebrow">
          <FolderLock size={12} />
          <span>Password-Protected Vault</span>
        </div>
        <h1 className="hero-title">Protected Folders</h1>
        <p className="hero-subtitle">
          Select a folder and enter its password to view saved URLs, admin emails, and passwords.
        </p>

        <div style={{ marginTop: '18px', maxWidth: '420px', position: 'relative' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="search"
            className="text-input"
            style={{ paddingLeft: '36px' }}
            placeholder="Search folders..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </section>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: '18px' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="software-grid">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="card skeleton-card" style={{ height: '160px' }} />
          ))}
        </div>
      ) : filteredFolders.length === 0 ? (
        <div className="empty-state card">
          <FolderLock size={30} strokeWidth={1.6} style={{ marginBottom: '10px', color: 'var(--text-muted)' }} />
          <div style={{ fontWeight: 600, marginBottom: '4px' }}>No folders available</div>
          <div style={{ fontSize: '13.5px', color: 'var(--text-secondary)' }}>
            {search ? 'Try clearing your search filter.' : 'Folders created by the administrator will appear here.'}
          </div>
        </div>
      ) : (
        <section className="software-grid" aria-label="Protected folders">
          {filteredFolders.map((folder) => (
            <div
              key={folder._id}
              className="card software-card"
              style={{ cursor: 'pointer' }}
              onClick={() => navigate(`/folders/${folder.slug}`)}
            >
              <div className="software-card-top">
                <FolderIcon name={folder.name} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="software-card-title">{folder.name}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
                    <span className="badge">
                      <KeyRound size={11} />
                      Protected
                    </span>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      <Globe size={11} style={{ verticalAlign: 'middle', marginRight: '3px' }} />
                      {folder.entryCount} {folder.entryCount === 1 ? 'URL' : 'URLs'}
                    </span>
                  </div>
                </div>
              </div>

              {folder.description && (
                <p className="software-card-desc">{folder.description}</p>
              )}

              <div className="software-card-footer">
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Updated {formatDate(folder.updatedAt)}
                </span>
                <span className="btn btn-secondary btn-sm">
                  <Lock size={12} />
                  Open Folder
                </span>
              </div>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
