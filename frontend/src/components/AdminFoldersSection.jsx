import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FolderLock,
  FolderPlus,
  Globe,
  KeyRound,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { Modal } from './Modal';
import { FolderIcon } from './FolderIcon';
import { formatDate } from '../utils/format';

function PasswordInput({ id, value, onChange, placeholder, required = false }) {
  const [visible, setVisible] = useState(false);
  return (
    <div style={{ position: 'relative', flex: 1 }}>
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        required={required}
        className="text-input"
        style={{ paddingRight: '40px' }}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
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
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

function emptyDraftEntry() {
  return { label: '', url: '', adminEmail: '', passwords: [''], notes: '' };
}

function PasswordListEditor({ passwords, onChange, required = true, placeholder = 'Password' }) {
  function updateAt(idx, val) {
    const next = [...passwords];
    next[idx] = val;
    onChange(next);
  }

  function addField() {
    onChange([...passwords, '']);
  }

  function removeAt(idx) {
    if (passwords.length <= 1) return;
    onChange(passwords.filter((_, i) => i !== idx));
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <label className="field-label" style={{ marginBottom: 0 }}>
          Password{passwords.length > 1 ? 's' : ''}
        </label>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={addField}
          style={{ height: '24px', padding: '0 8px', fontSize: '12px' }}
        >
          <Plus size={12} />
          Add password
        </button>
      </div>
      {passwords.map((pwd, idx) => (
        <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <PasswordInput
            required={required && idx === 0}
            placeholder={passwords.length > 1 ? `Password #${idx + 1}` : placeholder}
            value={pwd}
            onChange={(e) => updateAt(idx, e.target.value)}
          />
          {passwords.length > 1 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => removeAt(idx)}
              title="Remove password"
              style={{ height: '36px', padding: '0 8px' }}
            >
              <X size={14} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function FolderFormModal({ open, mode, folder, onClose, onSaved }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [folderPassword, setFolderPassword] = useState('');
  const [entries, setEntries] = useState([emptyDraftEntry()]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setFolderPassword('');
    if (mode === 'edit' && folder) {
      setName(folder.name || '');
      setDescription(folder.description || '');
    } else {
      setName('');
      setDescription('');
      setEntries([emptyDraftEntry()]);
    }
  }, [open, mode, folder]);

  function updateEntry(idx, patch) {
    setEntries((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  }

  function addEntryBlock() {
    setEntries((prev) => [...prev, emptyDraftEntry()]);
  }

  function removeEntryBlock(idx) {
    setEntries((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Folder name is required.');
      return;
    }
    if (mode === 'create' && !folderPassword) {
      setError('Enter a folder password so users can open this folder.');
      return;
    }

    if (mode === 'create') {
      const prepared = [];
      for (let i = 0; i < entries.length; i += 1) {
        const item = entries[i];
        const cleanPwds = item.passwords.map((p) => p.trim()).filter(Boolean);
        const hasAny = Boolean(
          item.label.trim() || item.url.trim() || item.adminEmail.trim() || cleanPwds.length > 0
        );
        if (!hasAny) continue;
        if (!item.url.trim() || !item.adminEmail.trim() || cleanPwds.length === 0) {
          setError(`URL #${i + 1}: URL, Admin Email, and at least one Password are required.`);
          return;
        }
        prepared.push({
          name: item.label.trim(),
          label: item.label.trim(),
          url: item.url.trim(),
          adminEmail: item.adminEmail.trim(),
          passwords: cleanPwds,
          notes: item.notes.trim(),
        });
      }

      setSubmitting(true);
      try {
        await apiRequest('/folders', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim(),
            folderPassword,
            entries: prepared,
          }),
        });
        onSaved(`Created protected folder "${name.trim()}".`);
      } catch (err) {
        setError(err.message || 'Failed to create folder.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
      };
      if (folderPassword) payload.folderPassword = folderPassword;
      await apiRequest(`/folders/${folder._id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      onSaved(`Updated folder "${name.trim()}".`);
    } catch (err) {
      setError(err.message || 'Failed to update folder.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      title={mode === 'edit' ? `Edit Folder — ${folder?.name || ''}` : 'Create Protected Folder'}
      maxWidth={680}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {error && <div className="alert alert-error">{error}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <div>
            <label className="field-label">Folder Name</label>
            <input
              type="text"
              required
              className="text-input"
              placeholder="e.g. Client POS Portals"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">
              Folder Open Password {mode === 'edit' ? '(optional)' : ''}
            </label>
            <PasswordInput
              id="folder-open-password"
              required={mode === 'create'}
              placeholder={mode === 'edit' ? 'Leave blank to keep current' : 'Password to open folder'}
              value={folderPassword}
              onChange={(e) => setFolderPassword(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="field-label">Description (optional)</label>
          <input
            type="text"
            className="text-input"
            placeholder="Short note about this folder..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {mode === 'create' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: '13px', fontWeight: 600 }}>
                URLs &amp; Credentials Inside Folder
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={addEntryBlock}
              >
                <Plus size={13} />
                Add Another URL
              </button>
            </div>

            {entries.map((item, idx) => (
              <div
                key={idx}
                style={{
                  padding: '12px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    URL #{idx + 1}
                  </span>
                  {entries.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => removeEntryBlock(idx)}
                      style={{ height: '24px', padding: '0 6px' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '10px' }}>
                  <div>
                    <label className="field-label">URL Name</label>
                    <input
                      type="text"
                      className="text-input"
                      placeholder="e.g. Store Admin"
                      value={item.label}
                      onChange={(e) => updateEntry(idx, { label: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="field-label">URL</label>
                    <input
                      type="text"
                      className="text-input mono"
                      placeholder="https://admin.example.com"
                      value={item.url}
                      onChange={(e) => updateEntry(idx, { url: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="field-label">Admin Email</label>
                  <input
                    type="text"
                    className="text-input mono"
                    placeholder="admin@example.com"
                    value={item.adminEmail}
                    onChange={(e) => updateEntry(idx, { adminEmail: e.target.value })}
                  />
                </div>

                <PasswordListEditor
                  passwords={item.passwords}
                  required={false}
                  placeholder="Account password"
                  onChange={(pwds) => updateEntry(idx, { passwords: pwds })}
                />
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : mode === 'edit' ? 'Save Changes' : 'Create Folder'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function FolderEntryFormModal({ open, mode, folder, entry, onClose, onSaved }) {
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [passwords, setPasswords] = useState(['']);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (mode === 'edit' && entry) {
      setLabel(entry.label || '');
      setUrl(entry.url || '');
      setAdminEmail(entry.adminEmail || '');
      const existing = Array.isArray(entry.passwords) && entry.passwords.length
        ? entry.passwords
        : entry.password
          ? [entry.password]
          : [''];
      setPasswords(existing);
      setNotes(entry.notes || '');
    } else {
      setLabel('');
      setUrl('');
      setAdminEmail('');
      setPasswords(['']);
      setNotes('');
    }
  }, [open, mode, entry]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const cleanPwds = passwords.map((p) => p.trim()).filter(Boolean);
    if (!url.trim() || !adminEmail.trim() || cleanPwds.length === 0) {
      setError('URL, Admin Email, and at least one Password are required.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: label.trim(),
        label: label.trim(),
        url: url.trim(),
        adminEmail: adminEmail.trim(),
        password: cleanPwds[0],
        passwords: cleanPwds,
        notes: notes.trim(),
      };
      const res =
        mode === 'edit' && entry
          ? await apiRequest(`/folders/${folder._id}/entries/${entry._id}`, {
              method: 'PUT',
              body: JSON.stringify(payload),
            })
          : await apiRequest(`/folders/${folder._id}/entries`, {
              method: 'POST',
              body: JSON.stringify(payload),
            });
      onSaved(res.folder, mode === 'edit' ? 'Updated URL credentials.' : 'Added URL to folder.');
    } catch (err) {
      setError(err.message || 'Failed to save URL item.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      title={mode === 'edit' ? 'Edit URL & Credentials' : `Add URL — ${folder?.name || ''}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {error && <div className="alert alert-error">{error}</div>}

        <div>
          <label className="field-label">URL Name</label>
          <input
            type="text"
            required
            className="text-input"
            placeholder="e.g. Store Admin Portal"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>

        <div>
          <label className="field-label">URL</label>
          <input
            type="text"
            required
            className="text-input mono"
            placeholder="https://admin.example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </div>

        <div>
          <label className="field-label">Admin Email</label>
          <input
            type="text"
            required
            className="text-input mono"
            placeholder="admin@example.com"
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
          />
        </div>

        <PasswordListEditor
          passwords={passwords}
          required
          placeholder="Account password"
          onChange={setPasswords}
        />

        <div>
          <label className="field-label">Notes (optional)</label>
          <input
            type="text"
            className="text-input"
            placeholder="Optional note..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : mode === 'edit' ? 'Save Changes' : 'Add URL'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function AdminFoldersSection({
  folders = [],
  onRefresh,
  onBanner,
  openCreate = false,
  onCreateHandled,
}) {
  const [folderModal, setFolderModal] = useState({ open: false, mode: 'create', item: null });
  const [itemsModal, setItemsModal] = useState({ open: false, folder: null });
  const [entryModal, setEntryModal] = useState({ open: false, mode: 'create', folder: null, entry: null });
  const [visiblePasswords, setVisiblePasswords] = useState({});
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    if (openCreate) {
      setFolderModal({ open: true, mode: 'create', item: null });
      onCreateHandled?.();
    }
  }, [openCreate, onCreateHandled]);

  async function handleCopy(text, key) {
    try {
      await navigator.clipboard.writeText(String(text || ''));
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1500);
    } catch {
      // Clipboard unavailable
    }
  }

  async function handleDeleteFolder(folder) {
    if (!window.confirm(`Delete protected folder "${folder.name}" and all its URLs?`)) return;
    try {
      await apiRequest(`/folders/${folder._id}`, { method: 'DELETE' });
      onBanner({ type: 'success', text: `Deleted folder "${folder.name}".` });
      await onRefresh();
    } catch (err) {
      onBanner({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteEntry(folder, entry) {
    if (!window.confirm(`Remove "${entry.url}" from "${folder.name}"?`)) return;
    try {
      const res = await apiRequest(`/folders/${folder._id}/entries/${entry._id}`, {
        method: 'DELETE',
      });
      setItemsModal({ open: true, folder: res.folder });
      onBanner({ type: 'success', text: 'Removed URL from folder.' });
      await onRefresh();
    } catch (err) {
      onBanner({ type: 'error', text: err.message });
    }
  }

  return (
    <section className="card" style={{ padding: '20px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '16px',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Protected Folders</h2>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
            Keep multiple URLs, admin emails, and passwords inside password-protected folders. Users with the folder password can open them at{' '}
            <a href="/folders" target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>
              /folders
            </a>.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setFolderModal({ open: true, mode: 'create', item: null })}
        >
          <FolderPlus size={14} />
          New Folder
        </button>
      </div>

      {folders.length === 0 ? (
        <div className="empty-state">
          <FolderLock size={28} strokeWidth={1.6} style={{ marginBottom: '8px', color: 'var(--text-muted)' }} />
          <div>No protected folders created yet.</div>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Folder</th>
                <th>URLs</th>
                <th>User Link</th>
                <th>Updated</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {folders.map((folder) => {
                const shareUrl = `${window.location.origin}/folders/${folder.slug}`;
                const copyKey = `link-${folder._id}`;
                return (
                  <tr key={folder._id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <FolderIcon name={folder.name} />
                        <div>
                          <div style={{ fontWeight: 600 }}>{folder.name}</div>
                          {folder.description && (
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                              {folder.description}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="tabular">
                      <span className="badge">
                        <Globe size={11} />
                        {folder.entries?.length || 0} {(folder.entries?.length || 0) === 1 ? 'URL' : 'URLs'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <a
                          href={`/folders/${folder.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mono"
                          style={{ fontSize: '12px', textDecoration: 'underline' }}
                        >
                          /folders/{folder.slug}
                        </a>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleCopy(shareUrl, copyKey)}
                          title="Copy folder link"
                          style={{ height: '26px', padding: '0 6px' }}
                        >
                          {copiedKey === copyKey ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
                        </button>
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{formatDate(folder.updatedAt)}</td>
                    <td>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setItemsModal({ open: true, folder })}
                        >
                          <KeyRound size={13} />
                          URLs ({folder.entries?.length || 0})
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setFolderModal({ open: true, mode: 'edit', item: folder })}
                          title="Edit folder name or open password"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDeleteFolder(folder)}
                          title="Delete folder"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Create / Edit Folder */}
      <FolderFormModal
        open={folderModal.open}
        mode={folderModal.mode}
        folder={folderModal.item}
        onClose={() => setFolderModal({ open: false, mode: 'create', item: null })}
        onSaved={async (msg) => {
          setFolderModal({ open: false, mode: 'create', item: null });
          onBanner({ type: 'success', text: msg });
          await onRefresh();
        }}
      />

      {/* Modal: Manage URLs Inside Folder */}
      <Modal
        open={itemsModal.open}
        title={itemsModal.folder ? `Folder Contents — ${itemsModal.folder.name}` : 'Folder Contents'}
        maxWidth={880}
        onClose={() => setItemsModal({ open: false, folder: null })}
      >
        {itemsModal.folder && (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '14px',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                Each URL inside this folder keeps its admin email and password(s).
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  setEntryModal({
                    open: true,
                    mode: 'create',
                    folder: itemsModal.folder,
                    entry: null,
                  })
                }
              >
                <Plus size={14} />
                Add URL
              </button>
            </div>

            {!itemsModal.folder.entries?.length ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                No URLs in this folder yet. Click &ldquo;Add URL&rdquo; to add one.
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name &amp; URL</th>
                      <th>Admin Email</th>
                      <th>Password(s)</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itemsModal.folder.entries.map((entry) => {
                      const pwds =
                        Array.isArray(entry.passwords) && entry.passwords.length
                          ? entry.passwords
                          : entry.password
                            ? [entry.password]
                            : [];
                      return (
                        <tr key={entry._id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <FolderIcon name={entry.label || entry.url} variant="url" />
                              <div style={{ minWidth: 0 }}>
                                {entry.label && (
                                  <div style={{ fontWeight: 600, fontSize: '13px' }}>{entry.label}</div>
                                )}
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', maxWidth: '240px' }}>
                                  <span
                                    className="mono"
                                    style={{
                                      fontSize: '12px',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                    title={entry.url}
                                  >
                                    {entry.url}
                                  </span>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    style={{ height: '24px', padding: '0 5px' }}
                                    onClick={() => handleCopy(entry.url, `url-${entry._id}`)}
                                    title="Copy URL"
                                  >
                                    {copiedKey === `url-${entry._id}` ? (
                                      <Check size={12} color="var(--success)" />
                                    ) : (
                                      <Copy size={12} />
                                    )}
                                  </button>
                                </div>
                                {entry.notes && (
                                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                                    {entry.notes}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <span className="mono" style={{ fontSize: '12px' }}>
                                {entry.adminEmail}
                              </span>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ height: '24px', padding: '0 5px' }}
                                onClick={() => handleCopy(entry.adminEmail, `email-${entry._id}`)}
                                title="Copy email"
                              >
                                {copiedKey === `email-${entry._id}` ? (
                                  <Check size={12} color="var(--success)" />
                                ) : (
                                  <Copy size={12} />
                                )}
                              </button>
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              {pwds.map((pwd, pIdx) => {
                                const visKey = `${entry._id}-${pIdx}`;
                                const showPwd = Boolean(visiblePasswords[visKey]);
                                const copyId = `pwd-${visKey}`;
                                return (
                                  <div key={visKey} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <span className="mono" style={{ fontSize: '12px' }}>
                                      {showPwd ? pwd : '••••••••'}
                                    </span>
                                    <button
                                      type="button"
                                      className="btn btn-ghost btn-sm"
                                      style={{ height: '24px', padding: '0 5px' }}
                                      onClick={() =>
                                        setVisiblePasswords((prev) => ({
                                          ...prev,
                                          [visKey]: !prev[visKey],
                                        }))
                                      }
                                      title={showPwd ? 'Hide' : 'Show'}
                                    >
                                      {showPwd ? <EyeOff size={12} /> : <Eye size={12} />}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-ghost btn-sm"
                                      style={{ height: '24px', padding: '0 5px' }}
                                      onClick={() => handleCopy(pwd, copyId)}
                                      title="Copy password"
                                    >
                                      {copiedKey === copyId ? (
                                        <Check size={12} color="var(--success)" />
                                      ) : (
                                        <Copy size={12} />
                                      )}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() =>
                                  setEntryModal({
                                    open: true,
                                    mode: 'edit',
                                    folder: itemsModal.folder,
                                    entry,
                                  })
                                }
                                title="Edit URL credentials"
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => handleDeleteEntry(itemsModal.folder, entry)}
                                title="Delete URL"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal: Add / Edit URL Entry */}
      <FolderEntryFormModal
        open={entryModal.open}
        mode={entryModal.mode}
        folder={entryModal.folder}
        entry={entryModal.entry}
        onClose={() => setEntryModal({ open: false, mode: 'create', folder: null, entry: null })}
        onSaved={async (updatedFolder, msg) => {
          setEntryModal({ open: false, mode: 'create', folder: null, entry: null });
          setItemsModal({ open: true, folder: updatedFolder });
          onBanner({ type: 'success', text: msg });
          await onRefresh();
        }}
      />
    </section>
  );
}
