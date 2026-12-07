import { FolderLock, Globe } from 'lucide-react';

const ICON_BG = [
  '#F4F4F5',
  '#EFF6FF',
  '#ECFDF5',
  '#FFFBEB',
  '#F5F3FF',
  '#FDF2F8',
];

export function FolderIcon({ name = 'Folder', size = 'md', variant = 'folder' }) {
  const colorIdx =
    String(name || '')
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % ICON_BG.length;

  const Icon = variant === 'url' ? Globe : FolderLock;

  return (
    <div
      className={`app-icon-box ${size === 'lg' ? 'app-icon-box-lg' : ''}`}
      style={{ background: ICON_BG[colorIdx] }}
    >
      <Icon size={size === 'lg' ? 24 : 19} color="var(--text-secondary)" />
    </div>
  );
}
