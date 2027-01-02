import { ErrorState } from "@/components/ui/state";
import { StatusIndicator } from "@/components/ui/industrial";
import { useEffect, useState } from "react";
import { ListPagination } from "@/components/ListPagination";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { DEFAULT_LIST_PAGE_SIZE, ilikePattern, pageRange } from "@/lib/serverPagination";
import { Input } from "@/components/ui/input";
import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Search, Plus, ArrowLeft, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

type FindingRow = {
  id: string;
  description: string;
  priority: string | null;
  is_resolved: boolean | null;
  due_date: string | null;
  created_at: string | null;
  inspection_id: string;
  action_required: string | null;
};

export default function Findings() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [rows, setRows] = useState<FindingRow[]>([]);
  const [detail, setDetail] = useState<FindingRow | null>(null);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "resolved">("all");
  const [sort, setSort] = useState<"created_at" | "due_date">("created_at");

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!user?.id) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setLoadFailed(false);
      try {
        if (id) {
          const { data, error } = await supabase
            .from("findings")
            .select("id, description, priority, is_resolved, due_date, created_at, inspection_id, action_required")
            .eq("id", id)
            .eq("user_id", user.id)
            .maybeSingle();
          if (error) throw error;
          if (active) setDetail((data as FindingRow | null) ?? null);
        } else {
          const range = pageRange(page, DEFAULT_LIST_PAGE_SIZE);
          let query = supabase
            .from("findings")
            .select("id, description, priority, is_resolved, due_date, created_at, inspection_id, action_required", { count: "exact" })
            .eq("user_id", user.id);
          const pattern = ilikePattern(debouncedSearch);
          if (pattern) query = query.ilike("description", pattern);
          if (statusFilter === "open") query = query.eq("is_resolved", false);
          if (statusFilter === "resolved") query = query.eq("is_resolved", true);
          const { data, error, count } = await query
            .order(sort, { ascending: sort === "due_date" })
            .range(range.from, range.to);
          if (error) throw error;
          if (active) {
            setRows((data || []) as FindingRow[]);
            setTotalCount(count || 0);
          }
        }
      } catch (error) {
        console.error(error);
        toast.error("Bulgular yüklenemedi.");
        if (active) {
          setLoadFailed(true);
          setRows([]);
          setDetail(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [debouncedSearch, id, page, sort, statusFilter, user?.id, retry]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, sort, statusFilter]);

  return (
    <div className="ohs-page theme-page-readable ohs-list min-w-0 space-y-4 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {id && (
            <Button variant="ghost" size="icon" aria-label="Bulgulara dön" onClick={() => navigate("/findings")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          <Search className="h-8 w-8 text-blue-500" />
          <div>
            <h1 className="ui-heading text-foreground break-words">{id ? "Bulgu Detayı" : "Saha Bulguları"}</h1>
            <p className="text-sm text-muted-foreground">{!id && !loading && !loadFailed ? `${totalCount} bulgu` : "Denetimlerden gelen uygunsuzluklar ve düzeltici faaliyetler"}</p>
          </div>
        </div>

        {!id && (
          <Button onClick={() => navigate("/inspections")} className="gap-2">
            <Plus className="h-4 w-4" />
            Yeni Denetim
          </Button>
        )}
      </div>

      {!id && (
        <div className="ohs-filter grid gap-3 md:grid-cols-3">
          <Input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Bulgu ara" placeholder="Bulgu açıklamasında ara" />
          <select aria-label="Durum" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "all" | "open" | "resolved")} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
            <option value="all">Tüm durumlar</option>
            <option value="open">Açık</option>
            <option value="resolved">Çözüldü</option>
          </select>
          <select aria-label="Sıralama" value={sort} onChange={(event) => setSort(event.target.value as "created_at" | "due_date")} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
            <option value="created_at">En yeni</option>
            <option value="due_date">Termine göre</option>
          </select>
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[240px] items-center justify-center text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Bulgular yükleniyor...
        </div>
      ) : loadFailed ? <ErrorState title="Bulgular yüklenemedi" onRetry={() => setRetry(value => value + 1)} /> : id ? (
        <Card>
          <CardHeader>
            <CardTitle>{detail ? detail.description : "Bulgu bulunamadı"}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            {detail ? (
              <>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Durum</p>
                  <StatusIndicator tone={detail.is_resolved ? "success" : "warning"}>{detail.is_resolved ? "Çözüldü" : "Açık"}</StatusIndicator>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Öncelik</p>
                  <p>{detail.priority || "Belirtilmedi"}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Termin</p>
                  <p>{detail.due_date || "Belirtilmedi"}</p>
                </div>
                <div className="sm:col-span-3 border-t pt-3">
                  <p className="text-sm font-medium text-muted-foreground">Gerekli aksiyon</p>
                  <p>{detail.action_required || detail.description}</p>
                </div>
              </>
            ) : (
              <p className="sm:col-span-3">Bu bulgu kaydı bulunamadı veya görüntüleme yetkiniz yok.</p>
            )}
            <div className="flex flex-wrap gap-2 sm:col-span-3">
              <Button onClick={() => navigate("/capa")}>DÖF Kayıtlarına Git</Button>
              <Button variant="outline" onClick={() => navigate("/inspections")}>
                Denetimlere Git
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Tüm Saha Bulguları</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="py-12 text-center text-muted-foreground">
              <Search className="mx-auto mb-4 h-16 w-16 opacity-20" />
              <p className="mb-2 text-lg">Henüz bulgu yok</p>
              <p className="mb-6 text-sm">Denetimlerden gelen bulgular burada listelenir.</p>
              <Button onClick={() => navigate("/inspections")} className="gap-2">
                <Plus className="h-4 w-4" />
                Yeni Denetim Başlat
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => navigate(`/findings/${row.id}`)}
              className="w-full rounded-lg border bg-card p-4 text-left hover:border-primary"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{row.description}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {row.priority || "Öncelik yok"} · {row.is_resolved ? "Çözüldü" : "Açık"}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">{row.due_date || "Termin yok"}</span>
              </div>
            </button>
          ))}
          <ListPagination page={page} pageSize={DEFAULT_LIST_PAGE_SIZE} totalCount={totalCount} onPageChange={setPage} disabled={loading} />
        </div>
      )}
    </div>
  );
}
