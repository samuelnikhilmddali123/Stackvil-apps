import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  BarChart3,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FolderLock,
  FolderPlus,
  History,
  KeyRound,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, maybeDirectUpload, uploadWithProgress } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { SoftwareIcon } from '../components/SoftwareIcon';
import { PlatformBadge } from '../components/PlatformBadge';
import { CategoryIcon } from '../components/CategoryPills';
import { AdminFoldersSection } from '../components/AdminFoldersSection';
import { formatBytes, formatDate, formatDateTime, PLATFORM_OPTIONS } from '../utils/format';

const CATEGORY_ICON_CHOICES = [
  { value: 'smartphone', label: 'Smartphone (APK)' },
  { value: 'monitor', label: 'Monitor (Desktop)' },
  { value: 'store', label: 'Store (POS)' },
  { value: 'utensils', label: 'Utensils (KOT)' },
  { value: 'briefcase', label: 'Briefcase (Business)' },
  { value: 'code', label: 'Code (Dev Tools)' },
  { value: 'wrench', label: 'Wrench (Utilities)' },
  { value: 'cpu', label: 'CPU (Firmware/IoT)' },
  { value: 'folder', label: 'Folder' },
  { value: 'package', label: 'Package (Other)' },
];

function PlatformCheckboxes({ selected, onChange }) {
  function toggle(platform) {
    if (selected.includes(platform)) {
      if (selected.length === 1) return; // keep at least one
      onChange(selected.filter((p) => p !== platform));
    } else {
      onChange([...selected, platform]);
    }
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
      {PLATFORM_OPTIONS.map((p) => {
        const active = selected.includes(p);
        return (
          <button
            key={p}
            type="button"
            className={`pill ${active ? 'active' : ''}`}
            style={{ padding: '5px 11px', fontSize: '12.5px' }}
            onClick={() => toggle(p)}
          >
            {p}
          </button>
        );
      })}
    </div>
  );
}

function UploadProgressStatus({ progress }) {
  if (!progress) return null;
  const loaded = Number(progress.loaded || 0);
  const total = Number(progress.total || 0);
  const remaining =
    progress.remaining !== undefined ? progress.remaining : Math.max(0, total - loaded);
  const stageLabel =
    progress.stage === 'assembling'
      ? 'Finalizing file on server'
      : progress.stage === 'saving' || progress.stage === 'complete'
        ? 'Uploaded'
        : 'Uploading';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${progress.percent || 0}%` }} />
      </div>
      <div
        className="mono"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '8px',
          fontSize: '12px',
          color: 'var(--text-secondary)',
        }}
      >
        <span>
          {stageLabel}: <strong>{progress.percent || 0}%</strong> ({formatBytes(loaded)} / {formatBytes(total)})
        </span>
        <span>
          {progress.totalChunks > 1 && progress.chunkIndex
            ? `Part ${progress.chunkIndex}/${progress.totalChunks} · `
            : ''}
          {remaining > 0 ? `${formatBytes(remaining)} left` : 'Complete'}
          {progress.speedBps > 0 && remaining > 0 ? ` · ${formatBytes(progress.speedBps)}/s` : ''}
        </span>
      </div>
    </div>
  );
}

export function AdminDashboardPage({ refreshPublicCategories }) {
  const { admin, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState('software');
  const [softwareList, setSoftwareList] = useState([]);
  const [categories, setCategories] = useState([]);
  const [folders, setFolders] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [createFolderRequested, setCreateFolderRequested] = useState(false);

  // Modals state
  const [softwareModal, setSoftwareModal] = useState({ open: false, mode: 'create', item: null });
  const [publishModal, setPublishModal] = useState({ open: false, software: null });
  const [versionsModal, setVersionsModal] = useState({ open: false, software: null, versions: [] });
  const [replaceModal, setReplaceModal] = useState({ open: false, software: null, version: null });
  const [categoryModal, setCategoryModal] = useState({ open: false, mode: 'create', item: null });
  const [deleteCatModal, setDeleteCatModal] = useState({ open: false, item: null, reassignTo: '' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [swRes, catRes, statsRes, foldersRes] = await Promise.all([
        apiRequest('/software?includeAll=true&sort=updated'),
        apiRequest('/categories'),
        apiRequest('/stats'),
        apiRequest('/folders/admin/list'),
      ]);
      setSoftwareList(swRes.software || []);
      setCategories(catRes.categories || []);
      setStats(statsRes);
      setFolders(foldersRes.folders || []);
      refreshPublicCategories?.();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to load dashboard data.' });
    } finally {
      setLoading(false);
    }
  }, [refreshPublicCategories]);

  useEffect(() => {
    if (admin) loadAll();
  }, [admin, loadAll]);

  if (!authLoading && !admin) {
    return <Navigate to="/admin/login" replace />;
  }

  async function openVersionsManager(software) {
    try {
      const data = await apiRequest(`/software/${software._id}?includeArchived=true`);
      setVersionsModal({ open: true, software: data.software, versions: data.versions || [] });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteSoftware(sw) {
    if (!window.confirm(`Delete "${sw.name}" and ALL its uploaded versions permanently?`)) return;
    try {
      await apiRequest(`/software/${sw._id}`, { method: 'DELETE' });
      setBanner({ type: 'success', text: `Deleted "${sw.name}" and its files.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  async function handleToggleArchive(softwareId, version) {
    const nextStatus = version.status === 'active' ? 'archived' : 'active';
    try {
      await apiRequest(`/software/${softwareId}/versions/${version._id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadAll();
      await openVersionsManager({ _id: softwareId });
      setBanner({
        type: 'success',
        text: `Version v${version.versionNumber} ${nextStatus === 'archived' ? 'archived' : 'restored'}.`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  async function handlePromoteLatest(softwareId, version) {
    try {
      await apiRequest(`/software/${softwareId}/versions/${version._id}`, {
        method: 'PUT',
        body: JSON.stringify({ isLatest: true, status: 'active' }),
      });
      await loadAll();
      await openVersionsManager({ _id: softwareId });
      setBanner({ type: 'success', text: `v${version.versionNumber} is now the latest version.` });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteVersion(softwareId, version) {
    if (!window.confirm(`Delete version v${version.versionNumber} permanently?`)) return;
    try {
      await apiRequest(`/software/${softwareId}/versions/${version._id}`, { method: 'DELETE' });
      await loadAll();
      await openVersionsManager({ _id: softwareId });
      setBanner({ type: 'success', text: `Deleted version v${version.versionNumber}.` });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteCategory(cat) {
    if ((cat.totalSoftwareCount || 0) > 0) {
      const other = categories.find((c) => c._id !== cat._id);
      setDeleteCatModal({ open: true, item: cat, reassignTo: other?._id || '' });
      return;
    }
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    try {
      await apiRequest(`/categories/${cat._id}`, { method: 'DELETE' });
      setBanner({ type: 'success', text: `Deleted category "${cat.name}".` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  const overview = stats?.overview;

  return (
    <main className="container" style={{ paddingTop: '28px' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '14px',
          marginBottom: '22px',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, letterSpacing: '-0.025em' }}>
            Admin Dashboard
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '13.5px', color: 'var(--text-secondary)' }}>
            Upload software packages, manage version history, categories, and download analytics.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setActiveTab('folders');
              setCreateFolderRequested(true);
            }}
          >
            <FolderLock size={15} />
            New Folder
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setCategoryModal({ open: true, mode: 'create', item: null })}
          >
            <FolderPlus size={15} />
            New Category
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setSoftwareModal({ open: true, mode: 'create', item: null })}
          >
            <Plus size={15} />
            Add Software
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`alert ${banner.type === 'error' ? 'alert-error' : 'alert-success'}`}
          style={{
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 600 }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Overview Stats */}
      <section className="stat-grid" style={{ marginBottom: '24px' }}>
        <div className="card stat-card">
          <div className="stat-label">Total Software</div>
          <div className="stat-value">{overview?.totalSoftware ?? '—'}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Published Versions</div>
          <div className="stat-value">
            {overview?.activeVersions ?? '—'}
            {overview?.archivedVersions ? (
              <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-muted)', marginLeft: '6px' }}>
                ({overview.archivedVersions} archived)
              </span>
            ) : null}
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Total Downloads</div>
          <div className="stat-value">{overview?.totalDownloads ?? '—'}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Storage Used ({overview?.storage?.provider || 'local'})</div>
          <div className="stat-value">{formatBytes(overview?.storage?.totalBytes)}</div>
        </div>
      </section>

      {/* Tabs */}
      <div className="tab-bar" role="tablist">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'software' ? 'active' : ''}`}
          onClick={() => setActiveTab('software')}
        >
          Software & Releases ({softwareList.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'categories' ? 'active' : ''}`}
          onClick={() => setActiveTab('categories')}
        >
          Categories ({categories.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'folders' ? 'active' : ''}`}
          onClick={() => setActiveTab('folders')}
        >
          Protected Folders ({folders.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'stats' ? 'active' : ''}`}
          onClick={() => setActiveTab('stats')}
        >
          Download Statistics
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'security' ? 'active' : ''}`}
          onClick={() => setActiveTab('security')}
        >
          Account Security
        </button>
      </div>

      {activeTab === 'software' && (
        <section className="card" style={{ overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: '32px', color: 'var(--text-muted)' }}>Loading software...</div>
          ) : softwareList.length === 0 ? (
            <div style={{ padding: '44px 20px', textAlign: 'center' }}>
              <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)' }}>
                No software added yet. Click &ldquo;Add Software&rdquo; to upload your first application.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setSoftwareModal({ open: true, mode: 'create', item: null })}
              >
                <Plus size={15} />
                Add Software
              </button>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Application</th>
                    <th>Category</th>
                    <th>Latest Version</th>
                    <th>Platforms</th>
                    <th>Downloads</th>
                    <th>Updated</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {softwareList.map((sw) => (
                    <tr key={sw._id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <SoftwareIcon software={sw} />
                          <div>
                            <div style={{ fontWeight: 600 }}>
                              <Link to={`/software/${sw.slug}`} className="card-title-link">
                                {sw.name}
                              </Link>
                            </div>
                            <div className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                              /{sw.slug}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{sw.category?.name || '—'}</td>
                      <td>
                        {sw.latestVersion ? (
                          <div>
                            <span className="badge badge-version">
                              v{sw.latestVersion.versionNumber}
                            </span>
                            <div className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
                              {formatBytes(sw.latestVersion.file?.sizeBytes)} · {sw.latestVersion.file?.extension || 'FILE'}
                            </div>
                          </div>
                        ) : (
                          <span className="badge badge-archived">No active release</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                          {(sw.platforms || []).map((p) => (
                            <PlatformBadge key={p} platform={p} />
                          ))}
                        </div>
                      </td>
                      <td className="tabular">{sw.totalDownloads ?? 0}</td>
                      <td style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                        {formatDate(sw.lastUpdatedAt)}
                      </td>
                      <td>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', flexWrap: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => setPublishModal({ open: true, software: sw })}
                            title="Publish new version"
                          >
                            <Upload size={13} />
                            New Version
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openVersionsManager(sw)}
                            title="Manage versions"
                          >
                            <History size={13} />
                            Versions ({sw.versionCount || 0})
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setSoftwareModal({ open: true, mode: 'edit', item: sw })}
                            title="Edit software"
                          >
                            <Edit3 size={14} />
                          </button>
                          <Link
                            to={`/software/${sw.slug}`}
                            className="btn btn-ghost btn-sm"
                            title="View public page"
                          >
                            <ExternalLink size={14} />
                          </Link>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteSoftware(sw)}
                            title="Delete software"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'categories' && (
        <section className="card" style={{ overflow: 'hidden' }}>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Slug</th>
                  <th>Apps</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat._id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                        <CategoryIcon name={cat.icon} size={15} />
                        <span>{cat.name}</span>
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', maxWidth: '340px' }}>
                      {cat.description || '—'}
                    </td>
                    <td className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {cat.slug}
                    </td>
                    <td className="tabular">{cat.totalSoftwareCount ?? 0}</td>
                    <td>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setCategoryModal({ open: true, mode: 'edit', item: cat })}
                        >
                          <Edit3 size={13} />
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDeleteCategory(cat)}
                        >
                          <Trash2 size={13} />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'stats' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          <section className="card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
              <BarChart3 size={16} />
              <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>Top Downloaded Software</h2>
            </div>
            {!stats?.topSoftware?.length ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '13.5px' }}>No downloads recorded yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {stats.topSoftware.map((item) => (
                  <div
                    key={item._id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingBottom: '10px',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '13.5px' }}>{item.name}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {item.category?.name} · {item.latestVersion ? `v${item.latestVersion.versionNumber}` : 'No release'}
                      </div>
                    </div>
                    <span className="badge mono">{item.totalDownloads} downloads</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card" style={{ padding: '20px' }}>
            <h2 style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: 600 }}>Downloads by Category</h2>
            {!stats?.categoryStats?.length ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '13.5px' }}>No category data yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {stats.categoryStats.map((cat) => (
                  <div
                    key={cat.categoryId || cat.name}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingBottom: '10px',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 500, fontSize: '13.5px' }}>{cat.name}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {cat.softwareCount} application(s)
                      </div>
                    </div>
                    <span className="badge mono">{cat.downloads} downloads</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card" style={{ padding: '20px', gridColumn: '1 / -1' }}>
            <h2 style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: 600 }}>Recent Download Activity</h2>
            {!stats?.recentDownloads?.length ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '13.5px' }}>No recent downloads yet.</div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Software</th>
                      <th>Version</th>
                      <th>File</th>
                      <th>Platform</th>
                      <th>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.recentDownloads.map((log) => (
                      <tr key={log._id}>
                        <td style={{ fontWeight: 500 }}>{log.software?.name || 'Deleted software'}</td>
                        <td className="mono">
                          {log.version?.versionNumber ? `v${log.version.versionNumber}` : '—'}
                        </td>
                        <td className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {log.version?.file?.originalName || '—'}
                        </td>
                        <td>
                          <PlatformBadge platform={log.platform || 'Other'} />
                        </td>
                        <td style={{ color: 'var(--text-muted)' }}>{formatDateTime(log.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'folders' && (
        <AdminFoldersSection
          folders={folders}
          onRefresh={loadAll}
          onBanner={setBanner}
          openCreate={createFolderRequested}
          onCreateHandled={() => setCreateFolderRequested(false)}
        />
      )}

      {activeTab === 'security' && (
        <PasswordChangeCard onSuccess={(msg) => setBanner({ type: 'success', text: msg })} />
      )}

      {/* Modal: Create / Edit Software */}
      <SoftwareFormModal
        open={softwareModal.open}
        mode={softwareModal.mode}
        software={softwareModal.item}
        categories={categories}
        onClose={() => setSoftwareModal({ open: false, mode: 'create', item: null })}
        onSaved={async (msg) => {
          setSoftwareModal({ open: false, mode: 'create', item: null });
          setBanner({ type: 'success', text: msg });
          await loadAll();
        }}
      />

      {/* Modal: Publish New Version */}
      <PublishVersionModal
        open={publishModal.open}
        software={publishModal.software}
        onClose={() => setPublishModal({ open: false, software: null })}
        onSaved={async (msg) => {
          setPublishModal({ open: false, software: null });
          setBanner({ type: 'success', text: msg });
          await loadAll();
        }}
      />

      {/* Modal: Manage Version History */}
      <Modal
        open={versionsModal.open}
        title={
          versionsModal.software
            ? `Version History — ${versionsModal.software.name}`
            : 'Version History'
        }
        maxWidth={820}
        onClose={() => setVersionsModal({ open: false, software: null, versions: [] })}
      >
        {versionsModal.software && (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '14px',
                gap: '12px',
              }}
            >
              <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                Publishing a new version automatically sets it as Latest while retaining previous versions.
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  const target = versionsModal.software;
                  setVersionsModal({ open: false, software: null, versions: [] });
                  setPublishModal({ open: true, software: target });
                }}
              >
                <Upload size={13} />
                Publish New Version
              </button>
            </div>

            {!versionsModal.versions.length ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                No versions uploaded for this software yet.
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Version</th>
                      <th>File</th>
                      <th>Status</th>
                      <th>Downloads</th>
                      <th style={{ textAlign: 'right' }}>Manage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {versionsModal.versions.map((ver) => (
                      <tr key={ver._id}>
                        <td>
                          <div className="mono" style={{ fontWeight: 600 }}>
                            v{ver.versionNumber}
                          </div>
                          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                            {formatDate(ver.publishedAt)}
                          </div>
                        </td>
                        <td>
                          <div className="mono" style={{ fontSize: '12px' }}>
                            {ver.file?.originalName}
                          </div>
                          <div className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                            {formatBytes(ver.file?.sizeBytes)}
                          </div>
                        </td>
                        <td>
                          {ver.isLatest ? (
                            <span className="badge badge-version">Latest</span>
                          ) : ver.status === 'archived' ? (
                            <span className="badge badge-archived">Archived</span>
                          ) : (
                            <span className="badge">Active</span>
                          )}
                        </td>
                        <td className="tabular">{ver.downloadCount ?? 0}</td>
                        <td>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                            {!ver.isLatest && ver.status === 'active' && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handlePromoteLatest(versionsModal.software._id, ver)}
                                title="Set as Latest version"
                              >
                                <Star size={13} />
                                Make Latest
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                setReplaceModal({
                                  open: true,
                                  software: versionsModal.software,
                                  version: ver,
                                })
                              }
                              title="Replace installer file or edit release notes"
                            >
                              <RefreshCw size={13} />
                              Replace / Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleToggleArchive(versionsModal.software._id, ver)}
                              title={ver.status === 'active' ? 'Archive version' : 'Restore version'}
                            >
                              {ver.status === 'active' ? (
                                <Archive size={14} />
                              ) : (
                                <ArchiveRestore size={14} />
                              )}
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleDeleteVersion(versionsModal.software._id, ver)}
                              title="Delete version"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal: Replace / Edit Version */}
      <ReplaceVersionModal
        open={replaceModal.open}
        software={replaceModal.software}
        version={replaceModal.version}
        onClose={() => setReplaceModal({ open: false, software: null, version: null })}
        onSaved={async (msg) => {
          const sw = replaceModal.software;
          setReplaceModal({ open: false, software: null, version: null });
          setBanner({ type: 'success', text: msg });
          await loadAll();
          if (sw) await openVersionsManager(sw);
        }}
      />

      {/* Modal: Create / Edit Category */}
      <CategoryFormModal
        open={categoryModal.open}
        mode={categoryModal.mode}
        category={categoryModal.item}
        onClose={() => setCategoryModal({ open: false, mode: 'create', item: null })}
        onSaved={async (msg) => {
          setCategoryModal({ open: false, mode: 'create', item: null });
          setBanner({ type: 'success', text: msg });
          await loadAll();
        }}
      />

      {/* Modal: Reassign & Delete Category */}
      <Modal
        open={deleteCatModal.open}
        title="Reassign Software Before Deleting Category"
        maxWidth={460}
        onClose={() => setDeleteCatModal({ open: false, item: null, reassignTo: '' })}
      >
        {deleteCatModal.item && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)' }}>
              <strong>{deleteCatModal.item.name}</strong> has{' '}
              <strong>{deleteCatModal.item.totalSoftwareCount}</strong> software item(s). Choose a
              category to move them to before deleting:
            </p>
            <div>
              <label className="field-label">Move software to</label>
              <select
                className="text-input"
                value={deleteCatModal.reassignTo}
                onChange={(e) =>
                  setDeleteCatModal((prev) => ({ ...prev, reassignTo: e.target.value }))
                }
              >
                {categories
                  .filter((c) => c._id !== deleteCatModal.item._id)
                  .map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeleteCatModal({ open: false, item: null, reassignTo: '' })}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={!deleteCatModal.reassignTo}
                onClick={async () => {
                  try {
                    await apiRequest(
                      `/categories/${deleteCatModal.item._id}?reassignTo=${deleteCatModal.reassignTo}`,
                      { method: 'DELETE' }
                    );
                    setDeleteCatModal({ open: false, item: null, reassignTo: '' });
                    setBanner({ type: 'success', text: 'Category deleted and software reassigned.' });
                    await loadAll();
                  } catch (err) {
                    setBanner({ type: 'error', text: err.message });
                  }
                }}
              >
                Reassign & Delete
              </button>
            </div>
          </div>
        )}
      </Modal>
    </main>
  );
}

function SoftwareFormModal({ open, mode, software, categories, onClose, onSaved }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [platforms, setPlatforms] = useState(['Windows']);
  const [logoFile, setLogoFile] = useState(null);
  const [removeLogo, setRemoveLogo] = useState(false);

  // Initial release fields (create mode)
  const [versionNumber, setVersionNumber] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [binaryFile, setBinaryFile] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setProgress(null);
    setLogoFile(null);
    setBinaryFile(null);
    setRemoveLogo(false);
    if (mode === 'edit' && software) {
      setName(software.name || '');
      setDescription(software.description || '');
      setCategory(software.category?._id || software.category || categories[0]?._id || '');
      setPlatforms(software.platforms?.length ? software.platforms : ['Windows']);
      setVersionNumber('');
      setReleaseNotes('');
    } else {
      setName('');
      setDescription('');
      setCategory(categories[0]?._id || '');
      setPlatforms(['Windows']);
      setVersionNumber('1.0.0');
      setReleaseNotes('');
    }
  }, [open, mode, software, categories]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (mode === 'create' && binaryFile && !versionNumber.trim()) {
      setError('Enter a version number for the installation file.');
      return;
    }

    const fd = new FormData();
    fd.append('name', name.trim());
    fd.append('description', description.trim());
    fd.append('category', category);
    fd.append('platforms', JSON.stringify(platforms));
    if (mode === 'edit' && removeLogo) fd.append('removeLogo', 'true');

    setSubmitting(true);
    try {
      if (logoFile) {
        const uploadedLogo = await maybeDirectUpload(logoFile, {
          kind: 'logo',
          softwareSlug: software?.slug || '',
          softwareName: name.trim(),
        });
        if (uploadedLogo) {
          fd.append('uploadedLogo', JSON.stringify(uploadedLogo));
        } else {
          fd.append('logo', logoFile);
        }
      }

      let binaryPreuploaded = false;
      if (mode === 'create' && binaryFile) {
        fd.append('versionNumber', versionNumber.trim());
        fd.append('releaseNotes', releaseNotes.trim());
        const uploadedFile = await maybeDirectUpload(
          binaryFile,
          {
            kind: 'release',
            softwareName: name.trim(),
            versionNumber: versionNumber.trim(),
          },
          setProgress
        );
        if (uploadedFile) {
          binaryPreuploaded = true;
          fd.append('uploadedFile', JSON.stringify(uploadedFile));
        } else {
          fd.append('file', binaryFile);
        }
      }

      if (mode === 'edit' && software) {
        await uploadWithProgress(`/software/${software._id}`, 'PUT', fd, setProgress);
        onSaved(`Updated "${name.trim()}".`);
      } else {
        await uploadWithProgress('/software', 'POST', fd, binaryPreuploaded ? undefined : setProgress);
        onSaved(`Created "${name.trim()}".`);
      }
    } catch (err) {
      setError(err.message || 'Failed to save software.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      title={mode === 'edit' ? `Edit ${software?.name || 'Software'}` : 'Add New Software'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {error && <div className="alert alert-error">{error}</div>}

        <div>
          <label className="field-label">Software Name</label>
          <input
            type="text"
            required
            className="text-input"
            placeholder="e.g. Universal POS Client"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <label className="field-label">Category</label>
          <select
            required
            className="text-input"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="field-label">Supported Platforms</label>
          <PlatformCheckboxes selected={platforms} onChange={setPlatforms} />
        </div>

        <div>
          <label className="field-label">Description</label>
          <textarea
            required
            className="textarea-input"
            placeholder="Describe what this software does, system requirements, or installation guidance..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div>
          <label className="field-label">Software Logo / Icon (optional)</label>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon"
            onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
          />
          {mode === 'edit' && software?.logo && !logoFile && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '12.5px' }}>
              <input
                type="checkbox"
                checked={removeLogo}
                onChange={(e) => setRemoveLogo(e.target.checked)}
              />
              Remove existing logo
            </label>
          )}
        </div>

        {mode === 'create' && (
          <div
            style={{
              padding: '14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 600 }}>
              Initial Release File (Upload APK, EXE, MSI, ZIP, DMG, etc.)
            </div>

            <div>
              <label className="field-label">Installer / Package File</label>
              <input
                type="file"
                onChange={(e) => setBinaryFile(e.target.files?.[0] || null)}
              />
              {binaryFile && (
                <div className="field-hint mono">
                  Selected: {binaryFile.name} ({formatBytes(binaryFile.size)})
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '10px' }}>
              <div>
                <label className="field-label">Version Number</label>
                <input
                  type="text"
                  className="text-input mono"
                  placeholder="1.0.0"
                  value={versionNumber}
                  onChange={(e) => setVersionNumber(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Release Notes (optional)</label>
                <input
                  type="text"
                  className="text-input"
                  placeholder="Initial public release"
                  value={releaseNotes}
                  onChange={(e) => setReleaseNotes(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {submitting && progress && <UploadProgressStatus progress={progress} />}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : mode === 'edit' ? 'Save Changes' : 'Create Software'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function PublishVersionModal({ open, software, onClose, onSaved }) {
  const [versionNumber, setVersionNumber] = useState('');
  const [platforms, setPlatforms] = useState(['Windows']);
  const [releaseNotes, setReleaseNotes] = useState('');
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !software) return;
    setVersionNumber('');
    setPlatforms(software.platforms?.length ? software.platforms : ['Windows']);
    setReleaseNotes('');
    setFile(null);
    setProgress(null);
    setError('');
  }, [open, software]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!file) {
      setError('Please select an installation file to upload.');
      return;
    }

    const fd = new FormData();
    fd.append('versionNumber', versionNumber.trim());
    fd.append('platforms', JSON.stringify(platforms));
    fd.append('releaseNotes', releaseNotes.trim());
    fd.append('makeLatest', 'true');

    setError('');
    setSubmitting(true);
    try {
      const uploadedFile = await maybeDirectUpload(
        file,
        {
          kind: 'release',
          softwareSlug: software.slug,
          softwareName: software.name,
          versionNumber: versionNumber.trim(),
        },
        setProgress
      );
      if (uploadedFile) {
        fd.append('uploadedFile', JSON.stringify(uploadedFile));
      } else {
        fd.append('file', file);
      }

      await uploadWithProgress(
        `/software/${software._id}/versions`,
        'POST',
        fd,
        uploadedFile ? undefined : setProgress
      );
      onSaved(`Published ${software.name} v${versionNumber.trim()} as the latest version.`);
    } catch (err) {
      setError(err.message || 'Upload failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      title={software ? `Publish New Version — ${software.name}` : 'Publish Version'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {error && <div className="alert alert-error">{error}</div>}

        <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
          The new version will automatically become the <strong>Latest</strong> download while retaining
          all previous versions in version history.
        </div>

        <div>
          <label className="field-label">Version Number</label>
          <input
            type="text"
            required
            className="text-input mono"
            placeholder="e.g. 2.1.0"
            value={versionNumber}
            onChange={(e) => setVersionNumber(e.target.value)}
          />
        </div>

        <div>
          <label className="field-label">Supported Platforms for this Release</label>
          <PlatformCheckboxes selected={platforms} onChange={setPlatforms} />
        </div>

        <div>
          <label className="field-label">Installation File (APK, EXE, MSI, ZIP, etc.)</label>
          <input
            type="file"
            required
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          {file && (
            <div className="field-hint mono">
              {file.name} · {formatBytes(file.size)}
            </div>
          )}
        </div>

        <div>
          <label className="field-label">Release Notes</label>
          <textarea
            className="textarea-input"
            placeholder="What's new, bug fixes, or upgrade instructions..."
            value={releaseNotes}
            onChange={(e) => setReleaseNotes(e.target.value)}
          />
        </div>

        {submitting && progress && <UploadProgressStatus progress={progress} />}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <Upload size={14} />
            {submitting ? 'Publishing...' : 'Publish Version'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ReplaceVersionModal({ open, software, version, onClose, onSaved }) {
  const [versionNumber, setVersionNumber] = useState('');
  const [platforms, setPlatforms] = useState(['Windows']);
  const [releaseNotes, setReleaseNotes] = useState('');
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !version) return;
    setVersionNumber(version.versionNumber || '');
    setPlatforms(version.platforms?.length ? version.platforms : software?.platforms || ['Windows']);
    setReleaseNotes(version.releaseNotes || '');
    setFile(null);
    setProgress(null);
    setError('');
  }, [open, version, software]);

  async function handleSubmit(e) {
    e.preventDefault();
    const fd = new FormData();
    fd.append('versionNumber', versionNumber.trim());
    fd.append('platforms', JSON.stringify(platforms));
    fd.append('releaseNotes', releaseNotes.trim());

    setError('');
    setSubmitting(true);
    try {
      let binaryPreuploaded = false;
      if (file) {
        const uploadedFile = await maybeDirectUpload(
          file,
          {
            kind: 'release',
            softwareSlug: software.slug,
            softwareName: software.name,
            versionNumber: versionNumber.trim(),
          },
          setProgress
        );
        if (uploadedFile) {
          binaryPreuploaded = true;
          fd.append('uploadedFile', JSON.stringify(uploadedFile));
        } else {
          fd.append('file', file);
        }
      }

      await uploadWithProgress(
        `/software/${software._id}/versions/${version._id}`,
        'PUT',
        fd,
        binaryPreuploaded ? undefined : setProgress
      );
      onSaved(`Updated version v${versionNumber.trim()}.`);
    } catch (err) {
      setError(err.message || 'Update failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      title={version ? `Replace / Edit v${version.versionNumber}` : 'Edit Version'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {error && <div className="alert alert-error">{error}</div>}

        <div>
          <label className="field-label">Version Number</label>
          <input
            type="text"
            required
            className="text-input mono"
            value={versionNumber}
            onChange={(e) => setVersionNumber(e.target.value)}
          />
        </div>

        <div>
          <label className="field-label">Platforms</label>
          <PlatformCheckboxes selected={platforms} onChange={setPlatforms} />
        </div>

        <div>
          <label className="field-label">Replace Binary File (optional)</label>
          <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <div className="field-hint mono">
            Current file: {version?.file?.originalName} ({formatBytes(version?.file?.sizeBytes)})
          </div>
        </div>

        <div>
          <label className="field-label">Release Notes</label>
          <textarea
            className="textarea-input"
            value={releaseNotes}
            onChange={(e) => setReleaseNotes(e.target.value)}
          />
        </div>

        {submitting && progress && file && <UploadProgressStatus progress={progress} />}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CategoryFormModal({ open, mode, category, onClose, onSaved }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('package');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (mode === 'edit' && category) {
      setName(category.name || '');
      setDescription(category.description || '');
      setIcon(category.icon || 'package');
    } else {
      setName('');
      setDescription('');
      setIcon('package');
    }
  }, [open, mode, category]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'edit' && category) {
        await apiRequest(`/categories/${category._id}`, {
          method: 'PUT',
          body: JSON.stringify({ name: name.trim(), description: description.trim(), icon }),
        });
        onSaved(`Updated category "${name.trim()}".`);
      } else {
        await apiRequest('/categories', {
          method: 'POST',
          body: JSON.stringify({ name: name.trim(), description: description.trim(), icon }),
        });
        onSaved(`Created category "${name.trim()}".`);
      }
    } catch (err) {
      setError(err.message || 'Failed to save category.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      title={mode === 'edit' ? 'Edit Category' : 'Create New Category'}
      maxWidth={480}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {error && <div className="alert alert-error">{error}</div>}
        <div>
          <label className="field-label">Category Name</label>
          <input
            type="text"
            required
            className="text-input"
            placeholder="e.g. Cloud Sync Agents"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Icon</label>
          <select className="text-input" value={icon} onChange={(e) => setIcon(e.target.value)}>
            {CATEGORY_ICON_CHOICES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label">Description (optional)</label>
          <textarea
            className="textarea-input"
            placeholder="Short summary of software in this category..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : mode === 'edit' ? 'Save Category' : 'Create Category'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function PasswordChangeCard({ onSuccess }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      onSuccess(res.message || 'Password updated.');
    } catch (err) {
      setError(err.message || 'Could not update password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card" style={{ padding: '24px', maxWidth: '480px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
        <KeyRound size={16} />
        <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Change Administrator Password</h2>
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: '14px' }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <label className="field-label">Current Password</label>
          <input
            type="password"
            required
            className="text-input"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">New Password (min 8 characters)</label>
          <input
            type="password"
            required
            minLength={8}
            className="text-input"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={submitting} style={{ alignSelf: 'flex-start' }}>
          <CheckCircle2 size={14} />
          {submitting ? 'Updating...' : 'Update Password'}
        </button>
      </form>
    </section>
  );
}
