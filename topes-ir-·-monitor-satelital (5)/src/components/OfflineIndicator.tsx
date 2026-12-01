import React from 'react';
import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="mx-4 mt-2 px-3 py-2 rounded-xl bg-amber-950/80 border border-amber-700/60 text-amber-200 text-xs font-medium flex items-center gap-2"
    >
      <WifiOff className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
      <span>Sin conexión a internet. Se muestran datos en caché local cuando están disponibles.</span>
    </div>
  );
};
