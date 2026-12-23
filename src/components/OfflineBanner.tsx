import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export function OfflineBanner() {
  const [offline, setOffline] = useState(() => (typeof navigator !== "undefined" ? !navigator.onLine : false));

  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div className="fixed inset-x-0 top-0 z-[130] border-b border-amber-400/30 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-amber-950" role="status">
      <span className="inline-flex items-center gap-2">
        <WifiOff className="h-4 w-4" />
        İnternet bağlantısı yok. Bazı kayıtlar güncellenemeyebilir.
      </span>
    </div>
  );
}
