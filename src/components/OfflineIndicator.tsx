import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="animate-toast-in fixed bottom-24 lg:bottom-6 left-4 right-4 sm:right-auto z-40 inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-500/85 backdrop-blur-xl text-white px-4 py-2 text-xs font-semibold shadow-[0_12px_28px_-8px_rgba(217,119,6,0.5),inset_0_1px_0_rgba(255,255,255,0.35)]"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Offline mode — local clipping and exports still work</span>
    </div>
  );
};
