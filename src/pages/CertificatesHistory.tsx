import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarDays, Download, Eye, Filter, Loader2, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getCertificateDownload } from "@/lib/certificateApi";
import type { CertificateJobRecord, CertificateRecord } from "@/types/certificates";
import { getUserFacingErrorDescription } from "@/lib/userFacingError";
import { ListPagination } from "@/components/ListPagination";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { DEFAULT_LIST_PAGE_SIZE, fetchAllRows, slicePage } from "@/lib/serverPagination";

type CertificateHistoryRow = CertificateRecord & {
  latestJob: CertificateJobRecord | null;
  participantCount: number;
};

function getHistoryStatusMeta(job: CertificateJobRecord | null) {
  if (!job || job.status === "draft") {
    return {
      label: "Henüz iş başlatılmadı",
      description: "Kayıt oluşturulmuş ancak toplu üretim henüz tetiklenmemiş.",
      tone: "bg-slate-500/10 text-slate-700 dark:text-slate-200",
    };
  }

  if (job.status === "queued") {
    return {
      label: "Kuyrukta",
      description: "Worker sırası bekleniyor.",
      tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    };
  }

  if (job.status === "processing") {
    return {
      label: "Üretiliyor",
      description: "PDF dosyaları hazırlanıyor.",
      tone: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
    };
  }

  if (job.status === "processing_with_errors") {
    return {
      label: "Üretiliyor, hata var",
      description: "Bazı katılımcılar işlenemedi.",
      tone: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
    };
  }

  if (job.status === "completed") {
    return {
      label: job.zip_path ? "ZIP hazır" : "Üretim tamamlandı",
      description: job.zip_path ? "Toplu indirme dosyası hazır." : "PDF üretimi bitti, ZIP hazırlanıyor olabilir.",
      tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    };
  }

  if (job.status === "completed_with_errors") {
    return {
      label: job.zip_path ? "Kısmen tamamlandı, ZIP hazır" : "Kısmen tamamlandı",
      description: "Bazı kayıtlar başarısız olsa da indirilebilir dosyalar mevcut olabilir.",
      tone: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
    };
  }

  return {
    label: "Başarısız",
    description: job.error_message || "Üretim tamamlanamadı.",
    tone: "bg-red-500/10 text-red-700 dark:text-red-300",
  };
}

export default function CertificatesHistory() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [rows, setRows] = useState<CertificateHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<"created_at" | "training_date" | "training_name">("created_at");
  const [statusFilter, setStatusFilter] = useState("all");
  const [templateFilter, setTemplateFilter] = useState("all");
  const [companyFilter, setCompanyFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const activeCompanyId = searchParams.get("companyId") || "";
  const activeCompanyName = searchParams.get("companyName") || "";

  useEffect(() => {
    void loadHistory();
  }, []);

  useEffect(() => {
    if (!activeCompanyName || companyFilter !== "all") return;
    setCompanyFilter(activeCompanyName);
  }, [activeCompanyName, companyFilter]);

  async function loadHistory() {
    setLoading(true);
    try {
      const certificates = await fetchAllRows<any>((from, to) =>
        (supabase as any).from("certificates").select("*").order("created_at", { ascending: false }).range(from, to),
      );
      const ids = certificates.map((certificate) => certificate.id).filter(Boolean);
      const jobs = ids.length
        ? await fetchAllRows<any>((from, to) =>
            (supabase as any).from("certificate_jobs").select("*").in("certificate_id", ids).order("created_at", { ascending: false }).range(from, to),
          )
        : [];
      const latestJobByCertificate = new Map<string, any>();
      jobs.forEach((job) => {
        if (!latestJobByCertificate.has(job.certificate_id)) latestJobByCertificate.set(job.certificate_id, job);
      });

      setRows(certificates.map((certificate: any) => ({
        ...certificate,
        latestJob: latestJobByCertificate.get(certificate.id) || null,
        participantCount: 0,
      })) as CertificateHistoryRow[]);
    } finally {
      setLoading(false);
    }
  }

  async function handleDownload(certificateId: string) {
    try {
      const payload = await getCertificateDownload(certificateId);
      if (!payload.downloadUrl) {
        toast.info("Bu iş için indirilebilir ZIP henüz hazır değil.");
        return;
      }
      window.open(payload.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (error: unknown) {
      toast.error(getUserFacingErrorDescription(error));
    }
  }

  const companyOptions = useMemo(() => Array.from(new Set(rows.map((row) => row.company_name).filter(Boolean))), [rows]);

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      const matchesSearch = [row.training_name, row.company_name, row.certificate_type]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(debouncedSearch.toLowerCase()));
      const matchesStatus = statusFilter === "all" || (row.latestJob?.status || "draft") === statusFilter;
      const matchesTemplate = templateFilter === "all" || row.template_type === templateFilter;
      const matchesCompany = companyFilter === "all" || row.company_name === companyFilter;
      const matchesDateFrom = !dateFrom || row.training_date >= dateFrom;
      const matchesDateTo = !dateTo || row.training_date <= dateTo;
      return matchesSearch && matchesStatus && matchesTemplate && matchesCompany && matchesDateFrom && matchesDateTo;
    }).sort((left, right) => {
      if (sort === "training_name") return String(left.training_name || "").localeCompare(String(right.training_name || ""), "tr");
      if (sort === "training_date") return String(right.training_date || "").localeCompare(String(left.training_date || ""));
      return String(right.created_at || "").localeCompare(String(left.created_at || ""));
    });
  }, [rows, debouncedSearch, statusFilter, templateFilter, companyFilter, dateFrom, dateTo, sort]);

  const pagedRows = useMemo(() => slicePage(filteredRows, page, DEFAULT_LIST_PAGE_SIZE), [filteredRows, page]);
  const [pagedCounts, setPagedCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    let active = true;
    const loadCounts = async () => {
      const entries = await Promise.all(
        pagedRows.map(async (row) => {
          const { count } = await (supabase as any)
            .from("certificate_participants")
            .select("id", { count: "exact", head: true })
            .eq("certificate_id", row.id);
          return [row.id, count || 0] as const;
        }),
      );
      if (active) setPagedCounts(Object.fromEntries(entries));
    };
    if (pagedRows.length) void loadCounts();
    return () => {
      active = false;
    };
  }, [pagedRows]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter, templateFilter, companyFilter, dateFrom, dateTo, sort]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <div className="h-8 w-56 animate-pulse rounded bg-slate-800" />
            <div className="h-4 w-80 animate-pulse rounded bg-slate-900" />
          </div>
          <div className="h-10 w-28 animate-pulse rounded-lg bg-slate-900" />
        </div>

        <div className="h-28 animate-pulse rounded-xl border border-slate-800 bg-slate-900/70" />
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-xl border border-slate-800 bg-slate-900/70" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {activeCompanyId || activeCompanyName ? (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">Firma baglami aktif</p>
              <p className="text-sm text-muted-foreground">
                {activeCompanyName || "Secili firma"} icin sertifika gecmisi oncelikli olarak filtreleniyor.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.delete("companyId");
                next.delete("companyName");
                setSearchParams(next);
                setCompanyFilter("all");
              }}
            >
              Tum firmalari goster
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Sertifika Geçmişi</h1>
          <p className="text-sm text-muted-foreground mt-1">Tarih aralığı, firma ve durum bazlı filtreleme ile geçmiş işleri yönetin.</p>
        </div>
        <Button onClick={() => void loadHistory()} variant="outline" className="gap-2"><RefreshCw className="h-4 w-4" /> Yenile</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Filter className="h-5 w-5 text-primary" /> Gelişmiş Filtreler</CardTitle>
          <CardDescription>Geçmiş işleri durum, tema, firma ve tarih aralığına göre daraltın.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
          <div className="relative xl:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Eğitim veya firma ara" />
          </div>
          <Select value={companyFilter} onValueChange={setCompanyFilter}>
            <SelectTrigger><SelectValue placeholder="Firma" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tüm firmalar</SelectItem>
              {companyOptions.map((company) => (
                <SelectItem key={company} value={company!}>{company}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger><SelectValue placeholder="Durum" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tüm durumlar</SelectItem>
              <SelectItem value="draft">Henüz iş başlatılmadı</SelectItem>
              <SelectItem value="queued">Kuyrukta</SelectItem>
              <SelectItem value="processing">Üretiliyor</SelectItem>
              <SelectItem value="processing_with_errors">Üretiliyor, hata var</SelectItem>
              <SelectItem value="completed">Tamamlandı</SelectItem>
              <SelectItem value="completed_with_errors">Kısmen tamamlandı</SelectItem>
              <SelectItem value="failed">Başarısız</SelectItem>
            </SelectContent>
          </Select>
          <Select value={templateFilter} onValueChange={setTemplateFilter}>
            <SelectTrigger><SelectValue placeholder="Tema" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tüm temalar</SelectItem>
              <SelectItem value="classic">Klasik</SelectItem>
              <SelectItem value="academy">Akademi Mavi</SelectItem>
              <SelectItem value="executive">Yönetici Altın</SelectItem>
              <SelectItem value="compliance">Mevzuat Uyum</SelectItem>
              <SelectItem value="modern">Modern</SelectItem>
              <SelectItem value="minimal">Minimal</SelectItem>
            </SelectContent>
          </Select>
          <select value={sort} onChange={(event) => setSort(event.target.value as "created_at" | "training_date" | "training_name")} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
            <option value="created_at">En yeni</option>
            <option value="training_date">Eğitim tarihine göre</option>
            <option value="training_name">Eğitim adına göre</option>
          </select>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </CardContent>
      </Card>

      <div className="grid gap-4">
        {filteredRows.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center">
              <p className="text-base font-medium">Filtrelere uygun sertifika bulunamadı.</p>
              <p className="mt-2 text-sm text-muted-foreground">Tarih aralığını genişletebilir veya durum filtresini temizleyebilirsiniz.</p>
            </CardContent>
          </Card>
        ) : pagedRows.map((row) => {
          const statusMeta = getHistoryStatusMeta(row.latestJob);
          return (
            <Card key={row.id} className="border-border/70">
              <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-lg font-semibold">{row.training_name}</p>
                    <Badge variant="secondary">{row.template_type}</Badge>
                    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${statusMeta.tone}`}>{statusMeta.label}</span>
                  </div>
                  <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                    <span>{row.company_name || "Firma girilmedi"}</span>
                    <span className="inline-flex items-center gap-1"><CalendarDays className="h-4 w-4" /> {row.training_date}</span>
                    <span>{pagedCounts[row.id] ?? row.participantCount} katılımcı</span>
                    <span>%{Math.round(row.latestJob?.progress || 0)} ilerleme</span>
                  </div>
                  <div className="rounded-xl border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                    <p className="font-medium text-foreground">Durum Özeti</p>
                    <p className="mt-1">{statusMeta.description}</p>
                    {!row.latestJob?.zip_path && (row.latestJob?.status === "completed" || row.latestJob?.status === "completed_with_errors") && (
                      <p className="mt-2 text-xs">ZIP paketi henüz hazır değil. Sistem arka planda paketleme yapıyor olabilir.</p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" asChild className="gap-2"><Link to={`/dashboard/certificates/${row.id}${activeCompanyId || activeCompanyName ? `?${new URLSearchParams({ ...(activeCompanyId ? { companyId: activeCompanyId } : {}), ...(activeCompanyName ? { companyName: activeCompanyName } : {}) }).toString()}` : ""}`}><Eye className="h-4 w-4" /> Detay</Link></Button>
                  <Button variant="outline" className="gap-2" onClick={() => row.id && void handleDownload(row.id)} disabled={!row.latestJob?.zip_path}><Download className="h-4 w-4" /> ZIP</Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <ListPagination page={page} pageSize={DEFAULT_LIST_PAGE_SIZE} totalCount={filteredRows.length} onPageChange={setPage} />
    </div>
  );
}
