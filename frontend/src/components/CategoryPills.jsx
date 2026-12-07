import {
  Briefcase,
  Code2,
  Cpu,
  FolderKanban,
  Monitor,
  Package,
  Smartphone,
  Store,
  Utensils,
  Wrench,
} from 'lucide-react';

const ICON_MAP = {
  smartphone: Smartphone,
  monitor: Monitor,
  store: Store,
  utensils: Utensils,
  briefcase: Briefcase,
  code: Code2,
  wrench: Wrench,
  package: Package,
  cpu: Cpu,
  folder: FolderKanban,
};

export function CategoryIcon({ name = 'package', size = 14 }) {
  const Icon = ICON_MAP[name] || Package;
  return <Icon size={size} />;
}

export function CategoryPills({ categories, activeCategory, onSelect }) {
  const totalCount = categories.reduce((sum, c) => sum + (c.softwareCount || 0), 0);

  return (
    <div className="category-pills" role="tablist" aria-label="Software categories">
      <button
        type="button"
        role="tab"
        aria-selected={activeCategory === 'all'}
        className={`pill ${activeCategory === 'all' ? 'active' : ''}`}
        onClick={() => onSelect('all')}
      >
        <Package size={14} />
        <span>All Software</span>
        <span className="pill-count">{totalCount}</span>
      </button>

      {categories.map((cat) => {
        const isActive = activeCategory === cat.slug || activeCategory === cat._id;
        return (
          <button
            key={cat._id}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`pill ${isActive ? 'active' : ''}`}
            onClick={() => onSelect(cat.slug)}
          >
            <CategoryIcon name={cat.icon} size={14} />
            <span>{cat.name}</span>
            <span className="pill-count">{cat.softwareCount ?? 0}</span>
          </button>
        );
      })}
    </div>
  );
}
