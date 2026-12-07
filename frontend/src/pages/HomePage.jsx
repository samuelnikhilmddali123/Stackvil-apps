import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PackageOpen, Search, Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client';
import { CategoryPills } from '../components/CategoryPills';
import { SoftwareCard } from '../components/SoftwareCard';
import { PLATFORM_OPTIONS } from '../utils/format';
import { useAuth } from '../context/AuthContext';

export function HomePage({ categories, searchQuery, onSearchChange, refreshCategories }) {
  const { admin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCategory = searchParams.get('category') || 'all';
  const [platform, setPlatform] = useState('all');
  const [sort, setSort] = useState('updated');
  const [softwareList, setSoftwareList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Sync URL ?q= into header search state on initial load
  useEffect(() => {
    const urlQ = searchParams.get('q');
    if (urlQ && urlQ !== searchQuery) {
      onSearchChange(urlQ);
    }
  }, []);

  const fetchSoftware = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (activeCategory && activeCategory !== 'all') params.set('category', activeCategory);
      if (platform !== 'all') params.set('platform', platform);
      params.set('sort', sort);

      const data = await apiRequest(`/software?${params.toString()}`);
      setSoftwareList(data.software || []);
    } catch (err) {
      setError(err.message || 'Failed to load software catalog.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, activeCategory, platform, sort]);

  useEffect(() => {
    const timer = setTimeout(fetchSoftware, 120);
    return () => clearTimeout(timer);
  }, [fetchSoftware]);

  function handleSelectCategory(slug) {
    const next = new URLSearchParams(searchParams);
    if (slug === 'all') {
      next.delete('category');
    } else {
      next.set('category', slug);
    }
    setSearchParams(next);
  }

  return (
    <main className="container">
      <section className="hero">
        <div className="hero-eyebrow">
          <Sparkles size={12} />
          <span>Central Release Distribution</span>
        </div>
        <h1 className="hero-title">All Your Software. One Place.</h1>
        <p className="hero-subtitle">
          Find and download the latest applications, tools and updates.
        </p>

        {/* Mobile-friendly search input */}
        <div style={{ marginTop: '20px', maxWidth: '460px', position: 'relative' }}>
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
            placeholder="Filter by software name or description..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
      </section>

      <section className="controls-bar" aria-label="Browse filters">
        <CategoryPills
          categories={categories}
          activeCategory={activeCategory}
          onSelect={handleSelectCategory}
        />

        <div className="sub-filters">
          <div className="platform-tabs" role="group" aria-label="Filter by platform">
            <button
              type="button"
              className={`platform-tab ${platform === 'all' ? 'active' : ''}`}
              onClick={() => setPlatform('all')}
            >
              All Platforms
            </button>
            {PLATFORM_OPTIONS.map((p) => (
              <button
                key={p}
                type="button"
                className={`platform-tab ${platform === p ? 'active' : ''}`}
                onClick={() => setPlatform(p)}
              >
                {p}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
              {softwareList.length} {softwareList.length === 1 ? 'application' : 'applications'}
            </span>
            <select
              className="select-input"
              aria-label="Sort software"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="updated">Recently updated</option>
              <option value="downloads">Most downloaded</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </div>
        </div>
      </section>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: '20px' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="software-grid">
          {[1, 2, 3].map((n) => (
            <div key={n} className="card software-card" style={{ minHeight: '215px', opacity: 0.6 }}>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Loading software...</div>
            </div>
          ))}
        </div>
      ) : softwareList.length === 0 ? (
        <div className="empty-state">
          <PackageOpen size={36} color="var(--text-muted)" style={{ marginBottom: '12px' }} />
          <h2 style={{ margin: '0 0 6px', fontSize: '17px', fontWeight: 600 }}>
            No matching software found
          </h2>
          <p style={{ margin: '0 auto 18px', maxWidth: '420px', fontSize: '14px', color: 'var(--text-secondary)' }}>
            {searchQuery || activeCategory !== 'all' || platform !== 'all'
              ? 'Try clearing your search query or switching category and platform filters.'
              : 'No software packages have been published yet. Log in as Administrator to upload your first release.'}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {(searchQuery || activeCategory !== 'all' || platform !== 'all') && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  onSearchChange('');
                  setPlatform('all');
                  handleSelectCategory('all');
                }}
              >
                Reset filters
              </button>
            )}
            <Link to={admin ? '/admin' : '/admin/login'} className="btn btn-primary">
              {admin ? 'Open Admin Dashboard' : 'Admin Login to Publish'}
            </Link>
          </div>
        </div>
      ) : (
        <section aria-label="Recently updated software">
          <div className="software-grid">
            {softwareList.map((sw) => (
              <SoftwareCard
                key={sw._id}
                software={sw}
                onDownloadComplete={() => {
                  fetchSoftware();
                  refreshCategories?.();
                }}
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
