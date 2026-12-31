import { useEffect, useState, useMemo } from "react";
import { ListPagination } from "@/components/ListPagination";
import { DEFAULT_LIST_PAGE_SIZE, pageRange } from "@/lib/serverPagination";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Notification } from "@/types/notification";
import { Bell, Filter, Check, CheckCheck, Trash2, ExternalLink, AlertCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useNotifications } from "@/hooks/useNotifications";
import { usePageDataTiming } from "@/hooks/usePageDataTiming";
import { formatDistanceToNow } from "date-fns";
import { tr } from "date-fns/locale";
import { cn } from "@/lib/utils";
import type { NotificationCategory } from "@/types/notification";
import { PageHeader, KpiCard } from "@/components/ui/industrial";
import { EmptyState, LoadingState } from "@/components/ui/state";
import { StatusTabs } from "@/components/ui/phase2-layout";

const CATEGORY_CONFIG: Record<NotificationCategory, { label: string; icon: string; color: string }> = {
  risk: { label: "Risk Takibi", icon: "🎯", color: "text-red-600" },
  finding: { label: "Saha Bulguları", icon: "🔍", color: "text-orange-600" },
  plan: { label: "Plan & Prosedür", icon: "📋", color: "text-blue-600" },
  employee: { label: "Personel İşlemleri", icon: "👤", color: "text-purple-600" },
  training: { label: "Eğitim & Sertifika", icon: "🎓", color: "text-green-600" },
  legal: { label: "Yasal Terminler", icon: "⚖️", color: "text-indigo-600" },
  general: { label: "Genel", icon: "ℹ️", color: "text-muted-foreground" },
};

const NotificationIcon = ({ type }: { type: string }) => {
  const config = {
    error: { icon: "🚨", className: "bg-red-100 text-red-700 border-red-300" },
    warning: { icon: "⚠️", className: "bg-orange-100 text-orange-700 border-orange-300" },
    info: { icon: "ℹ️", className: "bg-blue-100 text-blue-700 border-blue-300" },
    success: { icon: "✅", className: "bg-green-100 text-green-700 border-green-300" },
  };

  const { icon, className } = config[type as keyof typeof config] || config.info;

  return (
    <div className={cn("w-10 h-10 rounded-full flex items-center justify-center text-lg border-2", className)}>
      {icon}
    </div>
  );
};

export default function NotificationCenter() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { unreadCount, markAsRead, markAllAsRead, deleteNotification } = useNotifications();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [criticalCount, setCriticalCount] = useState(0);
  const [highCount, setHighCount] = useState(0);
  usePageDataTiming(loading);
  const [filter, setFilter] = useState<"all" | "unread" | "important">("all");
  const [selectedCategory, setSelectedCategory] = useState<NotificationCategory | "all">("all");
  const [sort, setSort] = useState<"created_at" | "priority">("created_at");

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!user?.id) {
        setLoading(false);
        return;
      }
      setLoading(true);
      const range = pageRange(page, DEFAULT_LIST_PAGE_SIZE);
      let query = supabase
        .from("notifications")
        .select("*", { count: "exact" })
        .eq("user_id", user.id)
        .or("expires_at.is.null,expires_at.gt.now()");
      if (filter === "unread") query = query.eq("is_read", false);
      if (filter === "important") query = query.in("priority", ["high", "critical"]);
      if (selectedCategory !== "all") query = query.eq("category", selectedCategory);
      const [{ data, error, count }, critical, high] = await Promise.all([
        query.order(sort, { ascending: false }).range(range.from, range.to),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("priority", "critical")
          .or("expires_at.is.null,expires_at.gt.now()"),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("priority", "high")
          .or("expires_at.is.null,expires_at.gt.now()"),
      ]);
      if (!active) return;
      if (error) {
        setNotifications([]);
        setTotalCount(0);
      } else {
        setNotifications((data || []) as Notification[]);
        setTotalCount(count || 0);
        setCriticalCount(critical.count || 0);
        setHighCount(high.count || 0);
      }
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [filter, page, selectedCategory, sort, user?.id, unreadCount]);

  useEffect(() => {
    setPage(1);
  }, [filter, selectedCategory, sort]);

  const filteredNotifications = notifications;

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: totalCount };
    notifications.forEach(n => {
      counts[n.category] = (counts[n.category] || 0) + 1;
    });
    return counts;
  }, [notifications, totalCount]);

  const handleNotificationClick = (notification: any) => {
    markAsRead(notification.id);
    if (notification.action_url) {
      navigate(notification.action_url);
    }
  };

  return (
    <div className="ii-module space-y-6">
      <PageHeader
        icon={Bell}
        title="Bildirimler"
        description="Risk, bulgu, plan, çalışan, eğitim ve mevzuat uyarıları."
        actions={
          unreadCount > 0 ? (
            <Button onClick={markAllAsRead} variant="outline" className="gap-2">
              <CheckCheck className="h-4 w-4" />
              Tümünü Okundu İşaretle
            </Button>
          ) : null
        }
      />

      <div className="ui-metrics">
        <KpiCard title="Toplam bildirim" value={totalCount} icon={Bell} />
        <KpiCard title="Okunmamış" value={unreadCount} icon={Bell} tone="warning" />
        <KpiCard title="Acil" value={criticalCount} icon={AlertCircle} tone="danger" />
        <KpiCard title="Önemli" value={highCount} icon={AlertCircle} tone="warning" />
      </div>

      <StatusTabs
        label="Bildirim durumu"
        value={filter}
        onChange={(id) => setFilter(id as "all" | "unread" | "important")}
        tabs={[
          { id: "all", label: "Tümü", count: totalCount },
          { id: "unread", label: "Okunmamış", count: unreadCount },
          { id: "important", label: "Önemli" },
        ]}
      />

      {/* Filters */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Filtreler</CardTitle>
              <CardDescription>Bildirimleri kategoriye göre görüntüle</CardDescription>
            </div>

            <p className="text-sm text-muted-foreground">Kategoriye göre süzün</p>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={selectedCategory === "all" ? "default" : "outline"}
              size="sm"
              onClick={() => setSelectedCategory("all")}
              className="gap-2"
            >
              Tümü
              <Badge variant="secondary">{categoryCounts.all || 0}</Badge>
            </Button>

            {Object.entries(CATEGORY_CONFIG).map(([key, config]) => (
              <Button
                key={key}
                variant={selectedCategory === key ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedCategory(key as NotificationCategory)}
                className="gap-2"
              >
                <span>{config.icon}</span>
                {config.label}
                {categoryCounts[key] > 0 && (
                  <Badge variant="secondary">{categoryCounts[key]}</Badge>
                )}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Notification List */}
      <Card>
        <CardHeader>
          <CardTitle>
            Bildirimler ({totalCount})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading && notifications.length === 0 ? (
            <LoadingState title="Bildirimler yükleniyor" />
          ) : filteredNotifications.length === 0 ? (
            <EmptyState title="Bu filtrede bildirim bulunamadı" description="Kategori veya okunma durumunu değiştirerek yeniden bakın." />
          ) : (
            <div className="space-y-4">
              {(["unread", "read"] as const).map((group) => {
                const rows = filteredNotifications.filter((notification) => group === "unread" ? !notification.is_read : notification.is_read);
                if (!rows.length) return null;
                return (
                  <section key={group} className="space-y-2">
                    <h2 className="text-sm font-semibold text-foreground">{group === "unread" ? "Okunmamış" : "Okunmuş"}</h2>
                    {rows.map((notification) => (
                <div
                  key={notification.id}
                  className={cn(
                    "p-4 rounded-lg border-2 transition-all cursor-pointer hover:shadow-md relative",
                    !notification.is_read
                      ? "bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900"
                      : "bg-secondary dark:bg-card border-border dark:border-border"
                  )}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div className="flex gap-4">
                    {/* Icon */}
                    <NotificationIcon type={notification.type} />

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex items-center gap-2 flex-1">
                          <p className={cn(
                            "text-base font-semibold",
                            !notification.is_read && "text-foreground"
                          )}>
                            {notification.title}
                          </p>

                          {/* Category badge */}
                          <Badge variant="outline" className="text-xs">
                            {CATEGORY_CONFIG[notification.category].icon}{" "}
                            {CATEGORY_CONFIG[notification.category].label}
                          </Badge>
                        </div>

                        {/* Priority badge */}
                        {notification.priority === "critical" && (
                          <Badge className="bg-red-600 text-foreground">Acil</Badge>
                        )}
                        {notification.priority === "high" && (
                          <Badge className="bg-orange-600 text-foreground">Önemli</Badge>
                        )}
                      </div>

                      <p className="text-sm text-muted-foreground mb-3">
                        {notification.message}
                      </p>

                      {/* Footer */}
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">
                          {formatDistanceToNow(new Date(notification.created_at), {
                            addSuffix: true,
                            locale: tr,
                          })}
                        </span>

                        <div className="flex items-center gap-2">
                          {notification.action_url && (
                            <Button
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleNotificationClick(notification);
                              }}
                              className="gap-2"
                            >
                              {notification.action_label}
                              <ExternalLink className="h-3 w-3" />
                            </Button>
                          )}

                          {!notification.is_read && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                markAsRead(notification.id);
                              }}
                              className="gap-2"
                            >
                              <Check className="h-3 w-3" />
                              Okundu
                            </Button>
                          )}

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteNotification(notification.id);
                            }}
                            className="text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                    ))}
                  </section>
                );
              })}
            </div>
          )}
          <ListPagination page={page} pageSize={DEFAULT_LIST_PAGE_SIZE} totalCount={totalCount} onPageChange={setPage} disabled={loading} />
        </CardContent>
      </Card>
    </div>
  );
}
