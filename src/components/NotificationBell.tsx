import { useMemo, useState } from "react";
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  ExternalLink,
  AlertTriangle,
  Info,
  ShieldCheck,
  Siren,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Notification } from "@/types/notification";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useNotifications } from "@/hooks/useNotifications";
import { formatDistanceToNow } from "date-fns";
import { tr } from "date-fns/locale";
import { cn } from "@/lib/utils";

type NotificationType = "error" | "warning" | "info" | "success";

function NotificationIcon({ type }: { type: string }) {
  const config: Record<
    NotificationType,
    {
      icon: React.ComponentType<{ className?: string }>;
      shell: string;
      iconClass: string;
    }
  > = {
    error: {
      icon: Siren,
      shell: "border-destructive/20 bg-destructive/10",
      iconClass: "text-destructive",
    },
    warning: {
      icon: AlertTriangle,
      shell: "border-amber-500/20 bg-amber-500/10 dark:border-amber-400/20 dark:bg-amber-400/10",
      iconClass: "text-amber-700 dark:text-amber-300",
    },
    info: {
      icon: Info,
      shell: "border-sky-500/20 bg-sky-500/10 dark:border-sky-400/20 dark:bg-sky-400/10",
      iconClass: "text-sky-700 dark:text-sky-300",
    },
    success: {
      icon: ShieldCheck,
      shell: "border-emerald-500/20 bg-emerald-500/10 dark:border-emerald-400/20 dark:bg-emerald-400/10",
      iconClass: "text-emerald-700 dark:text-emerald-300",
    },
  };

  const safeType = (["error", "warning", "info", "success"] as const).includes(
    type as NotificationType,
  )
    ? (type as NotificationType)
    : "info";

  const item = config[safeType];
  const Icon = item.icon;

  return (
    <div
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-md border",
        item.shell,
      )}
      aria-hidden="true"
    >
      <Icon className={cn("h-4 w-4", item.iconClass)} />
    </div>
  );
}

function PriorityBadge({ priority }: { priority: string }) {
  if (priority === "critical") {
    return (
      <Badge className="border border-destructive/20 bg-destructive/10 text-destructive shadow-none">
        Acil
      </Badge>
    );
  }

  if (priority === "high") {
    return (
      <Badge className="border border-amber-500/20 bg-amber-500/10 text-amber-700 shadow-none dark:text-amber-300">
        Önemli
      </Badge>
    );
  }

  return null;
}

export default function NotificationBell() {
  const navigate = useNavigate();
  const { notifications, loading, unreadCount, markAsRead, markAllAsRead, deleteNotification } =
    useNotifications();

  const [open, setOpen] = useState(false);

  const recentNotifications = useMemo(() => notifications.slice(0, 5), [notifications]);

  const handleNotificationClick = (notification: Notification) => {
    markAsRead(notification.id);
    if (notification.action_url) {
      navigate(notification.action_url);
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Bildirimler" title="Bildirimler"
          className="relative size-[36px] max-md:size-[44px]"
        >
          <Bell className="size-[20px] text-foreground" />

          {unreadCount > 0 && (
            <span
              className={cn(
                "absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1",
                "border border-destructive/20 bg-destructive text-destructive-foreground shadow-sm",
                "text-[10px] font-bold leading-none",
              )}
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" aria-label="Bildirim Merkezi"
        className="z-[var(--z-dropdown)] max-h-[var(--radix-popover-content-available-height)] w-[min(24rem,94vw)] overflow-y-auto p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
          <div>
            <h2 className="text-sm font-semibold">Bildirim Merkezi</h2>
            <p className="text-xs text-muted-foreground">{unreadCount} okunmamış · {notifications.length} kayıt</p>
          </div>
          {unreadCount > 0 && <Button variant="ghost" size="sm" onClick={markAllAsRead} className="max-md:min-h-[44px]">
            <CheckCheck />Tümünü oku
          </Button>}
        </div>
        {loading && !recentNotifications.length ? (
          <p role="status" className="p-6 text-center text-sm text-muted-foreground">Bildirimler yükleniyor…</p>
        ) : !recentNotifications.length ? (
          <div className="flex flex-col items-center gap-2 p-6 text-sm text-muted-foreground">
            <Bell className="size-[20px]" />Henüz bildirim yok
          </div>
        ) : (
          <ul className="divide-y">
            {recentNotifications.map(notification => (
              <li key={notification.id} className={cn("flex min-w-0 items-start gap-1 p-2", !notification.is_read && "bg-primary-subtle")}>
                <button type="button" onClick={() => handleNotificationClick(notification)}
                  className="flex min-w-0 flex-1 gap-2 rounded-md p-2 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
                  <NotificationIcon type={notification.type} />
                  <span className="min-w-0 flex-1 break-words text-sm">
                    <span className="block font-semibold">{notification.title}</span>
                    <PriorityBadge priority={notification.priority} />
                    <span className="my-1 block text-xs text-muted-foreground">{notification.message}</span>
                    <span className="block text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true, locale: tr })}
                    </span>
                    {notification.action_url && <span className="mt-1 inline-flex items-center gap-1 text-xs text-primary">
                      {notification.action_label || "Detaya git"}<ExternalLink className="size-3 shrink-0" />
                    </span>}
                  </span>
                </button>
                <div className="flex shrink-0 flex-col">
                  {!notification.is_read && <Button variant="ghost" size="icon" className="size-8 max-md:size-[44px]"
                    onClick={() => markAsRead(notification.id)} title="Okundu işaretle" aria-label="Okundu işaretle">
                    <Check />
                  </Button>}
                  <Button variant="ghost" size="icon" className="size-8 hover:text-destructive max-md:size-[44px]"
                    onClick={() => deleteNotification(notification.id)} title="Sil" aria-label="Bildirimi sil">
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Button variant="ghost" className="h-auto min-h-11 w-full whitespace-normal border-t text-sm"
          onClick={() => { navigate("/notifications"); setOpen(false); }}>
          Tüm Bildirimleri Görüntüle
        </Button>
      </PopoverContent>
    </Popover>
  );
}
