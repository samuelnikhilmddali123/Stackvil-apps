import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  FolderLock,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  LayoutDashboard,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Header({ categories = [], searchQuery = '', onSearchChange }) {
  const { admin, logout } = useAuth();
  const [catMenuOpen, setCatMenuOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const searchInputRef = useRef(null);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setCatMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  function handleSearchInput(value) {
    setLocalSearch(value);
    if (onSearchChange && location.pathname === '/') {
      onSearchChange(value);
    }
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    if (location.pathname !== '/') {
      navigate(`/?q=${encodeURIComponent(localSearch.trim())}`);
    } else if (onSearchChange) {
      onSearchChange(localSearch);
    }
  }

  function selectCategory(slug) {
    setCatMenuOpen(false);
    if (slug === 'all') {
      navigate('/');
    } else {
      navigate(`/?category=${encodeURIComponent(slug)}`);
    }
  }

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand-link" onClick={() => onSearchChange?.('')}>
          <span className="brand-mark" aria-hidden="true">
            <Layers size={16} strokeWidth={2.2} />
          </span>
          <span>Software Hub</span>
        </Link>

        <form className="header-search" onSubmit={handleSearchSubmit}>
          <Search size={15} className="header-search-icon" />
          <input
            ref={searchInputRef}
            type="search"
            className="header-search-input"
            placeholder="Search software by name..."
            aria-label="Search software by name"
            value={localSearch}
            onChange={(e) => handleSearchInput(e.target.value)}
          />
          {!localSearch && <span className="header-kbd">/</span>}
        </form>

        <nav className="header-nav" aria-label="Primary navigation">
          <div className="dropdown" ref={dropdownRef}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setCatMenuOpen((v) => !v)}
              aria-expanded={catMenuOpen}
            >
              Categories
              <ChevronDown size={14} />
            </button>

            {catMenuOpen && (
              <div className="dropdown-menu" role="menu">
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => selectCategory('all')}
                >
                  <span>All Software</span>
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat._id}
                    type="button"
                    className="dropdown-item"
                    onClick={() => selectCategory(cat.slug)}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {cat.name}
                    </span>
                    <span className="dropdown-item-count">{cat.softwareCount ?? 0}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <Link to="/folders" className="btn btn-ghost btn-sm">
            <FolderLock size={14} />
            Folders
          </Link>

          {admin ? (
            <>
              <Link to="/admin" className="btn btn-secondary btn-sm">
                <LayoutDashboard size={14} />
                Dashboard
              </Link>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={logout}
                title="Sign out"
              >
                <LogOut size={14} />
              </button>
            </>
          ) : (
            <Link to="/admin/login" className="btn btn-secondary btn-sm">
              <Lock size={13} />
              Admin Login
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
