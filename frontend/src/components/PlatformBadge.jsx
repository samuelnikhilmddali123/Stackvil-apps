import { Globe, Laptop, Monitor, Smartphone, Terminal } from 'lucide-react';

function getPlatformIcon(platform) {
  const lower = String(platform || '').toLowerCase();
  if (lower.includes('android')) return Smartphone;
  if (lower.includes('win')) return Monitor;
  if (lower.includes('mac')) return Laptop;
  if (lower.includes('linux')) return Terminal;
  return Globe;
}

export function PlatformBadge({ platform }) {
  const Icon = getPlatformIcon(platform);
  return (
    <span className="badge">
      <Icon size={11} />
      {platform}
    </span>
  );
}
