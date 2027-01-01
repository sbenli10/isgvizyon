import { PageHeader, KpiCard } from "@/components/ui/industrial";
import { ErrorState } from "@/components/ui/state";
import { getErrorMessage } from "@/lib/formatters";
//src\pages\Inspections.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Plus,
  Download,
  Loader2,
  AlertCircle,
  Clock,
  Zap,
  Activity,
  ChevronRight,
  Eye,
  FileText,
  MapPin,
  Calendar,
  AlertTriangle,
  Share2,
  Trash2,
  MessageCircle,
  Image as ImageIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FineKinneyWizard } from "@/components/FineKinneyWizard";
import { ImageUpload } from "@/components/ImageUpload";
import { SendReportModal } from "@/components/SendReportModal";
import { supabase } from "@/integrations/supabase/client";
import { runWithIdempotentRetry } from "@/lib/ai/idempotency";
import { useAuth } from "@/contexts/AuthContext";
import { usePageDataTiming } from "@/hooks/usePageDataTiming";
import {
  getInspectionDetail,
  getInspectionSummary,
  listInspectionsPage,
  type InspectionDetail,
  type InspectionListItem,
  type InspectionStatus,
  type RiskLevel,
  type InspectionSummary,
} from "@/lib/inspectionOperations";
import { readPageSessionCache, writePageSessionCache } from "@/lib/pageSessionCache";
import { uploadInspectionPhoto } from "@/lib/storage";
import { generateInspectionsPDF } from "@/lib/inspectionPdfExport";
import { toast } from "sonner";
import { useLocation } from "react-router-dom";
import jsPDF from "jspdf";
import { withTemporaryBodyChild } from "@/lib/safeDom";
import { uploadFileOptimized } from "@/lib/storageHelper";
import {
  buildStorageObjectRef,
  parseStorageObjectRef,
  resolveStorageObjectUrl,
  resolveStorageObjectUrls,
} from "@/lib/storageObject";

interface InspectionReportEvent {
  id: string;
  title: string;
  created_at: string;
  export_format?: string | null;
  file_url?: string | null;
  report_kind?: "dof" | "inspection";
}

type DetailTab = "summary" | "media" | "report" | "activity";

const statusFilters = ["all", "completed", "in_progress", "draft", "cancelled"] as const;
const PAGE_SIZE = 24;
const INSPECTIONS_CACHE_TTL = 5 * 60 * 1000;

const fileToDataUrl = async (file: File) => {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Fotoğraf yapay zeka analizi için okunamadı."));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(file);
  });
};

const statusConfig = {
  completed: { label: "Tamamlandı", color: "bg-success/10 text-success border-success/30", icon: "✅" },
  in_progress: { label: "Devam Ediyor", color: "bg-blue-500/10 text-blue-600 border-blue-500/30", icon: "⏳" },
  draft: { label: "Taslak", color: "bg-gray-500/10 text-gray-600 border-gray-500/30", icon: "📝" },
  cancelled: { label: "İptal", color: "bg-destructive/10 text-destructive border-destructive/30", icon: "❌" },
} satisfies Record<InspectionStatus, { label: string; color: string; icon: string }>;

const riskConfig = {
  low: { label: "Düşük Risk", color: "bg-success/10 text-success border-success/30", icon: "🟢" },
  medium: { label: "Orta Risk", color: "bg-warning/10 text-warning border-warning/30", icon: "🟡" },
  high: { label: "Yüksek Risk", color: "bg-orange-500/10 text-orange-600 border-orange-500/30", icon: "🔶" },
  critical: { label: "Kritik Risk", color: "bg-destructive/10 text-destructive border-destructive/30", icon: "🔴" },
} satisfies Record<RiskLevel, { label: string; color: string; icon: string }>;

function DetailTabButton({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
        active
          ? "bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400 text-slate-950"
          : "border border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]"
      }`}
    >
      {label}
    </button>
  );
}

function MiniMetric({
  label,
  value,
  tone = "text-slate-100",
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">{label}</p>
      <p className={`mt-2 text-sm font-semibold ${tone}`}>{value}</p>
    </div>
  );
}

export default function Inspections() {
  const { user } = useAuth();
  const activeUserId = user?.id ?? null;
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<(typeof statusFilters)[number]>("all");
  const [inspections, setInspections] = useState<InspectionListItem[]>([]);
  const [summary, setSummary] = useState<InspectionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const newInspectionRef = useRef<HTMLButtonElement>(null);
  usePageDataTiming(loading);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selectedInspection, setSelectedInspection] = useState<InspectionListItem | null>(null);
  const [inspectionDetail, setInspectionDetail] = useState<InspectionDetail | null>(null);
  const [resolvedInspectionMediaUrls, setResolvedInspectionMediaUrls] = useState<string[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [sharePreparing, setSharePreparing] = useState(false);
  const [whatsAppPreparing, setWhatsAppPreparing] = useState(false);
  const [currentReportUrl, setCurrentReportUrl] = useState("");
  const [currentReportFilename, setCurrentReportFilename] = useState("");
  const [linkedReport, setLinkedReport] = useState<{ id: string; url: string; filename: string; kind: "dof" | "inspection" } | null>(null);
  const [reportEvents, setReportEvents] = useState<InspectionReportEvent[]>([]);
  const [loadingLinkedReport, setLoadingLinkedReport] = useState(false);
  const [deletingLinkedReport, setDeletingLinkedReport] = useState(false);
  const [inspectionReportIds, setInspectionReportIds] = useState<Record<string, boolean>>({});
  const [highlightedInspectionId, setHighlightedInspectionId] = useState<string | null>(null);
  const [activeDetailTab, setActiveDetailTab] = useState<DetailTab>("summary");

  const [locationName, setLocationName] = useState("");
  const [equipmentCategory, setEquipmentCategory] = useState("");
  const [notes, setNotes] = useState("");
  const [riskLevel, setRiskLevel] = useState<RiskLevel>("low");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [exporting, setExporting] = useState(false);
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const location = useLocation();
  const [focusInspectionHandled, setFocusInspectionHandled] = useState<string | null>(null);
  const listCacheKey = activeUserId
    ? `inspections:list:${activeUserId}:${activeFilter}:${debouncedSearch}:${page}`
    : null;
  const summaryCacheKey = activeUserId ? `inspections:summary:${activeUserId}` : null;
  const activeInspection = inspectionDetail ?? selectedInspection;

  useEffect(() => {
    if (location.state?.prefilledNotes) {
      setNotes(location.state.prefilledNotes);
    }
  }, [location.state]);

  useEffect(() => {
    document.body.style.overflow = detailsOpen ? "hidden" : "unset";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [detailsOpen]);

  useEffect(() => {
    const focusInspectionId = location.state?.focusInspectionId as string | undefined;
    if (!focusInspectionId || loading || focusInspectionHandled === focusInspectionId || inspections.length === 0) {
      return;
    }

    const matchedInspection = inspections.find((inspection) => inspection.id === focusInspectionId);
    if (!matchedInspection) return;

    setFocusInspectionHandled(focusInspectionId);
    setHighlightedInspectionId(focusInspectionId);
    void openInspectionDetails(matchedInspection);
  }, [focusInspectionHandled, inspections, loading, location.state]);

  useEffect(() => {
    if (!highlightedInspectionId) return;
    const timer = window.setTimeout(() => setHighlightedInspectionId(null), 5000);
    return () => window.clearTimeout(timer);
  }, [highlightedInspectionId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);

    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(0);
  }, [debouncedSearch, activeFilter]);

  const fetchInspections = useCallback(async () => {
    if (!activeUserId) return;

    setLoading(true);
    setLoadFailed(false);
    try {
      const pageData = await listInspectionsPage(activeUserId, {
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch,
        status: activeFilter === "all" ? null : activeFilter,
      });

      setInspections(pageData.items);
      setHasNextPage(pageData.hasNextPage);
      const inspectionIds = pageData.items.map((item) => item.id).filter(Boolean);

      if (inspectionIds.length > 0) {
        const { data: reportRows, error: reportLookupError } = await supabase
          .from("reports")
          .select("content")
          .eq("user_id", activeUserId)
          .in("content->>inspection_id", inspectionIds);

        if (reportLookupError) {
          console.error("Inspection report lookup error:", reportLookupError);
          setInspectionReportIds({});
        } else {
          const reportMap = ((reportRows as any[]) ?? []).reduce<Record<string, boolean>>((acc, row) => {
            const inspectionId = row?.content?.inspection_id;
            if (typeof inspectionId === "string" && inspectionId.length > 0) {
              acc[inspectionId] = true;
            }
            return acc;
          }, {});
          setInspectionReportIds(reportMap);
        }
      } else {
        setInspectionReportIds({});
      }

      if (listCacheKey) {
        writePageSessionCache(listCacheKey, pageData);
      }
    } catch (error: unknown) {
      setLoadFailed(true);
      toast.error("Denetimler yüklenirken hata oluştu");
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [activeFilter, activeUserId, debouncedSearch, page, listCacheKey]);

  const fetchSummary = useCallback(async () => {
    if (!activeUserId) {
      setSummaryLoading(false);
      return;
    }

    setSummaryLoading(true);
    try {
      const nextSummary = await getInspectionSummary(activeUserId);
      setSummary(nextSummary);
      if (summaryCacheKey) {
        writePageSessionCache(summaryCacheKey, nextSummary);
      }
    } catch (error) {
      setSummary(null);
      console.error("Inspection summary load error:", error);
    } finally {
      setSummaryLoading(false);
    }
  }, [activeUserId, summaryCacheKey]);

  useEffect(() => {
    if (!activeUserId) return;
    if (listCacheKey) {
      const cachedPage = readPageSessionCache<{ items: InspectionListItem[]; hasNextPage: boolean }>(
        listCacheKey,
        INSPECTIONS_CACHE_TTL,
      );
      if (cachedPage) {
        setInspections(cachedPage.items);
        setHasNextPage(cachedPage.hasNextPage);
        setLoading(false);
      }
    }
    void fetchInspections();
  }, [activeUserId, fetchInspections, listCacheKey]);

  useEffect(() => {
    if (!activeUserId) return;
    if (summaryCacheKey) {
      const cachedSummary = readPageSessionCache<InspectionSummary>(
        summaryCacheKey,
        INSPECTIONS_CACHE_TTL,
      );
      if (cachedSummary) {
        setSummary(cachedSummary);
        setSummaryLoading(false);
      }
    }
    void fetchSummary();
  }, [activeUserId, fetchSummary, summaryCacheKey]);

  const refreshInspectionData = useCallback(async () => {
    await Promise.all([fetchInspections(), fetchSummary()]);
  }, [fetchInspections, fetchSummary]);

  const handleAIAnalysis = async () => {
    if (!notes.trim() && !selectedFile) {
      toast.error("AI analiz için not veya fotoğraf ekleyin");
      return;
    }

    setAiAnalyzing(true);
    try {
      const images = selectedFile ? [await fileToDataUrl(selectedFile)] : [];
      const { result: hazardResult } = await runWithIdempotentRetry(
        "analyze-hazard",
        async (idempotencyKey) => {
          const response = await supabase.functions.invoke("analyze-hazard", {
            body: {
              hazardDescription: notes.trim(),
              images,
            },
            headers: { "x-idempotency-key": idempotencyKey },
          });
          if (response.error) throw response.error;
          return response;
        },
      );
      const { data, error } = hazardResult;

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const primaryAnalysis =
        Array.isArray(data?.photoAnalyses) && data.photoAnalyses.length > 0
          ? data.photoAnalyses.sort((a: any, b: any) => (b?.riskScore || 0) - (a?.riskScore || 0))[0]
          : data;

      const aiRisk = primaryAnalysis?.riskLevel?.toLowerCase?.() || primaryAnalysis?.riskScore?.toLowerCase?.();
      if (aiRisk === "low" || aiRisk === "düşük") setRiskLevel("low");
      else if (aiRisk === "medium" || aiRisk === "orta") setRiskLevel("medium");
      else if (aiRisk === "high" || aiRisk === "yüksek") setRiskLevel("high");
      else if (aiRisk === "critical" || aiRisk === "kritik") setRiskLevel("critical");

      if (primaryAnalysis?.hazardDescription && !notes.trim()) {
        setNotes(primaryAnalysis.hazardDescription);
      }

      toast.success(
        Array.isArray(data?.photoAnalyses) && data.photoAnalyses.length > 0
          ? `✅ ${data.photoAnalyses.length} fotoğraf analiz edildi`
          : `✅ AI Analizi: Risk = ${primaryAnalysis?.riskScore || primaryAnalysis?.riskLevel || "hesaplandı"}`,
      );
    } catch (e: unknown) {
      const message = String(getErrorMessage(e, "") || "");
      if (message.toLowerCase().includes("unauthorized")) {
        toast.error("AI analiz servisine erişim doğrulanamadı. Oturumu yenileyip tekrar deneyin.");
      } else {
        toast.error(message || "AI analizi başarısız");
      }
    } finally {
      setAiAnalyzing(false);
    }
  };

  const handleSubmit = async () => {
    if (!user || !locationName) {
      toast.error("Lütfen tüm zorunlu alanları doldurun");
      return;
    }

    setSubmitting(true);
    try {
      let photoUrl = null;
      if (selectedFile) {
        photoUrl = await uploadInspectionPhoto(selectedFile, user.id);
        if (!photoUrl) throw new Error("Fotoğraf yüklenemedi");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user.id)
        .single();

      if (profileError || !profile?.organization_id) {
        throw new Error("Kuruluş bilgisi bulunamadı");
      }

      const newInspectionData = {
        org_id: profile.organization_id,
        user_id: user.id,
        location_name: locationName,
        equipment_category: equipmentCategory || null,
        status: "draft" as InspectionStatus,
        risk_level: riskLevel as RiskLevel,
        notes: notes || null,
        answers: {},
        media_urls: photoUrl ? [photoUrl] : [],
      };

      const { error: insertError } = await supabase.from("inspections").insert(newInspectionData).select("id").single();
      if (insertError) throw insertError;

      toast.success("✅ Denetim başarıyla oluşturuldu");
      setLocationName("");
      setEquipmentCategory("");
      setNotes("");
      setRiskLevel("low");
      setSelectedFile(null);
      setDialogOpen(false);
      setPage(0);
      await refreshInspectionData();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "") || "Denetim oluşturulurken hata oluştu");
      console.error(error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteInspection = async (id: string) => {
    if (!confirm("Bu denetimi silmek istediğinize emin misiniz?")) return;
    try {
      const { error } = await supabase.from("inspections").delete().eq("id", id);
      if (error) throw error;
      setDetailsOpen(false);
      setSelectedInspection(null);
      await refreshInspectionData();
      toast.success("✅ Denetim silindi");
    } catch (error) {
      toast.error("❌ Denetim silinemedi");
    }
  };

  const loadLinkedReport = async (inspectionId: string) => {
    if (!user) return;

    setLoadingLinkedReport(true);
    setLinkedReport(null);
    setReportEvents([]);
    try {
      const { data, error } = await supabase
        .from("reports")
        .select("id, file_url, title, export_format, content, created_at")
        .eq("user_id", user.id)
        .contains("content", { inspection_id: inspectionId })
        .order("created_at", { ascending: false })
        .limit(5);

      if (error) throw error;
      const rows = (data as any[]) ?? [];
      if (!rows.length) return;

      const events = rows.map((row) => ({
        id: row.id,
        title: row.title || "Rapor",
        created_at: row.created_at,
        export_format: row.export_format,
        file_url: row.file_url,
        report_kind: row?.content?.report_kind === "dof" || row.export_format === "docx" ? "dof" : "inspection",
      })) as InspectionReportEvent[];
      setReportEvents(events);

      const latest = events[0];
      if (!latest?.file_url) return;
      const fallbackExt = latest.export_format === "docx" ? "docx" : "pdf";
      const title = latest.title.includes(".") ? latest.title : `${latest.title}.${fallbackExt}`;

      setLinkedReport({
        id: latest.id,
        url: latest.file_url,
        filename: title,
        kind: latest.report_kind || "inspection",
      });
    } catch (error) {
      console.error("Linked report load error:", error);
    } finally {
      setLoadingLinkedReport(false);
    }
  };

  const openInspectionDetails = async (inspection: InspectionListItem) => {
    setSelectedInspection(inspection);
    setInspectionDetail(null);
    setLinkedReport(null);
    setDetailsOpen(true);
    setActiveDetailTab("summary");
    setDetailsLoading(true);
    try {
      if (!user) return;
      const [detail] = await Promise.all([getInspectionDetail(user.id, inspection.id), loadLinkedReport(inspection.id)]);
      setInspectionDetail(detail);
    } catch (error) {
      console.error("Inspection detail load error:", error);
      toast.error("Denetim detayları yüklenemedi");
    } finally {
      setDetailsLoading(false);
    }
  };

  const resolveLinkedReportUrl = async (rawUrl: string) => {
    return (await resolveStorageObjectUrl(rawUrl)) || rawUrl;
  };

  const openLinkedReport = () => {
    void (async () => {
      if (!linkedReport?.url) return;
      try {
        const accessUrl = await resolveLinkedReportUrl(linkedReport.url);
        if (linkedReport.kind === "dof") {
          const officePreviewUrl = `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(accessUrl)}`;
          window.open(officePreviewUrl, "_blank", "noopener,noreferrer");
          return;
        }
        window.open(accessUrl, "_blank", "noopener,noreferrer");
      } catch (error: unknown) {
        toast.error(getErrorMessage(error, "") || "Rapor açılamadı");
      }
    })();
  };

  const downloadLinkedReport = async () => {
    if (!linkedReport?.url) return;
    try {
      const accessUrl = await resolveLinkedReportUrl(linkedReport.url);
      const response = await fetch(accessUrl);
      if (!response.ok) throw new Error("Rapor indirilemedi");
      const blob = await response.blob();
      const ext = linkedReport.kind === "dof" ? "docx" : "pdf";
      const filename = linkedReport.filename.includes(".") ? linkedReport.filename : `${linkedReport.filename}.${ext}`;
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      withTemporaryBodyChild(link, () => link.click());
      URL.revokeObjectURL(objectUrl);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "") || "Rapor indirilemedi");
    }
  };

  const handleDeleteLinkedReport = async () => {
    if (!user || !linkedReport?.id) return;
    if (!window.confirm("Bu raporu silmek istediğinize emin misiniz?")) return;

    setDeletingLinkedReport(true);
    try {
      const storageRef = parseStorageObjectRef(linkedReport.url);
      if (storageRef) {
        const { error: storageError } = await supabase.storage.from(storageRef.bucket).remove([storageRef.path]);
        if (storageError) console.warn("Linked report storage delete error:", storageError);
      }

      const { error: reportDeleteError } = await supabase.from("reports").delete().eq("id", linkedReport.id).eq("user_id", user.id);
      if (reportDeleteError) throw reportDeleteError;

      setLinkedReport(null);
      setReportEvents((prev) => prev.filter((event) => event.id !== linkedReport.id));
      setInspectionReportIds((prev) => {
        const inspectionId = selectedInspection?.id ?? inspectionDetail?.id;
        if (!inspectionId) return prev;
        return { ...prev, [inspectionId]: false };
      });
      setCurrentReportUrl("");
      setCurrentReportFilename("");
      toast.success("Rapor silindi");
    } catch (error: unknown) {
      console.error("Linked report delete error:", error);
      toast.error(getErrorMessage(error, "") || "Rapor silinemedi");
    } finally {
      setDeletingLinkedReport(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const resolveMediaUrls = async () => {
      const urls = await resolveStorageObjectUrls(inspectionDetail?.media_urls || []);
      if (!cancelled) {
        setResolvedInspectionMediaUrls(urls.filter((url): url is string => Boolean(url)));
      }
    };
    void resolveMediaUrls();
    return () => {
      cancelled = true;
    };
  }, [inspectionDetail?.media_urls]);

  const handleOpenShareModal = async () => {
    if (!user || !activeInspection) return;

    if (linkedReport?.url) {
      const accessUrl = await resolveLinkedReportUrl(linkedReport.url);
      setCurrentReportUrl(accessUrl);
      setCurrentReportFilename(linkedReport.filename);
      setSendModalOpen(true);
      return;
    }

    setSharePreparing(true);
    try {
      const doc = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(16);
      doc.text("Denetim Raporu", 14, 18);

      doc.setFontSize(11);
      let y = 30;
      const line = (label: string, value?: string) => {
        doc.text(`${label}: ${value || "-"}`, 14, y);
        y += 8;
      };

      line("Konum", activeInspection.location_name);
      line("Tarih", new Date(activeInspection.created_at).toLocaleDateString("tr-TR"));
      line("Durum", statusConfig[activeInspection.status].label);
      line("Risk Seviyesi", riskConfig[activeInspection.risk_level].label);
      line("Ekipman", activeInspection.equipment_category || "-");
      line("Fotoğraf Sayısı", String(activeInspection.media_urls?.length || 0));

      if (activeInspection.notes) {
        y += 2;
        doc.setFontSize(12);
        doc.text("Notlar", 14, y);
        y += 7;
        doc.setFontSize(10);
        const notesLines = doc.splitTextToSize(activeInspection.notes, 180);
        doc.text(notesLines, 14, y);
      }

      const pdfBlob = doc.output("blob");
      const fileName = `inspection-${activeInspection.id}.pdf`;
      const storagePath = `inspection-reports/${user.id}/${fileName}`;
      const pdfFile = new File([pdfBlob], fileName, { type: "application/pdf" });
      await uploadFileOptimized("reports", storagePath, pdfFile);

      setCurrentReportUrl(buildStorageObjectRef("reports", storagePath));
      setCurrentReportFilename(fileName);
      setSendModalOpen(true);
    } catch (error: unknown) {
      console.error("Inspection report share error:", error);
      toast.error(getErrorMessage(error, "") || "E-posta gönderimi için rapor hazırlanamadı");
    } finally {
      setSharePreparing(false);
    }
  };

  const handleShareReportViaWhatsApp = async () => {
    if (!selectedInspection || !linkedReport?.url) {
      toast.error("WhatsApp ile paylaşım için önce rapor oluşturulmalı.");
      return;
    }

    setWhatsAppPreparing(true);
    try {
      const reportUrl = await resolveLinkedReportUrl(linkedReport.url);
      if (!reportUrl) {
        toast.error("WhatsApp ile paylaşım için önce raporun paylaşılabilir bağlantısı oluşturulmalıdır.");
        return;
      }

      const reportKind = linkedReport.kind === "dof" ? "DÖF" : "denetim";
      const message = `Merhaba, ${selectedInspection.location_name} için oluşturulan ${reportKind} raporunu paylaşıyorum.\n\nRapor: ${reportUrl}\n\nİSGVizyon üzerinden oluşturulmuştur.`;
      const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
      window.open(whatsappUrl, "_blank", "noopener,noreferrer");
    } catch (error: unknown) {
      console.error("WhatsApp share error:", error);
      toast.error(getErrorMessage(error, "") || "WhatsApp paylaşımı başlatılamadı");
    } finally {
      setWhatsAppPreparing(false);
    }
  };

  const handleExport = async () => {
    if (inspections.length === 0) {
      toast.error("Dışa aktarılacak denetim bulunamadı");
      return;
    }

    setExporting(true);
    try {
      const exportData = inspections.map((i) => ({
        id: i.id,
        site_name: i.location_name,
        inspector_name: i.equipment_category || "N/A",
        inspection_date: i.created_at,
        status: i.status,
        risk_level: i.risk_level,
        observations: i.notes,
        photo_url: i.media_urls?.[0] || null,
      }));

      await generateInspectionsPDF(exportData);
      toast.success("✅ PDF raporu başarıyla oluşturuldu");
    } catch (error) {
      toast.error("❌ PDF oluşturulurken hata oluştu");
      console.error(error);
    } finally {
      setExporting(false);
    }
  };

  const currentPageLabel = page + 1;
  const visibleCount = inspections.length;

  const getNextActionLabel = (inspection: InspectionListItem) => {
    if (inspection.status === "draft") return "Kaydı tamamla ve rapor akışını başlat";
    if (inspection.status === "in_progress") return "Saha notlarını netleştir ve raporu gözden geçir";
    if (inspection.status === "completed") return "Raporu paylaş veya arşiv bağlantısını aç";
    if (inspection.status === "cancelled") return "İptal gerekçesini kontrol et";
    return "Detayı aç ve sonraki aksiyonu netleştir";
  };

  const getDetailSuggestedAction = () => {
    if (!activeInspection) {
      return {
        title: "Detayı açarak sonraki adımı belirleyin",
        description: "Bu panel, aktif denetim için önerilen sonraki operasyon adımını gösterir.",
        buttonLabel: "Detayı Gör",
        onClick: undefined as (() => void) | undefined,
        disabled: true,
      };
    }

    if (activeInspection.status === "draft") {
      return {
        title: "Taslak kaydı tamamlayın",
        description: "Notları ve risk seviyesini netleştirip bu denetimi operasyon akışına alın.",
        buttonLabel: "Saha Notlarını Gözden Geçir",
        onClick: undefined,
        disabled: true,
      };
    }

    if (linkedReport?.url) {
      return {
        title: "Rapor hazır, paylaşım aşamasına geçin",
        description: "Kayıt için oluşturulan raporu açabilir, indirebilir veya paylaşabilirsiniz.",
        buttonLabel: "Raporu Aç",
        onClick: openLinkedReport,
        disabled: false,
      };
    }

    return {
      title: "Rapor akışını başlatın",
      description: "Bu kaydı paylaşılabilir hale getirmek için rapor bağlantısını hazırlayın veya e-posta akışını tetikleyin.",
      buttonLabel: sharePreparing ? "Hazırlanıyor..." : "E-posta Akışını Başlat",
      onClick: () => {
        void handleOpenShareModal();
      },
      disabled: sharePreparing,
    };
  };

  const applyQuickStatusFilter = (status: InspectionStatus) => {
    setActiveFilter(status);
    setPage(0);
  };

  const applyQuickSearchFilter = (term: string) => {
    const nextTerm = term.trim();
    setSearch(nextTerm);
    setDebouncedSearch(nextTerm);
    setPage(0);
  };

  const detailMetrics = activeInspection
    ? [
        {
          label: "Risk",
          value: riskConfig[activeInspection.risk_level].label,
          tone: activeInspection.risk_level === "critical" || activeInspection.risk_level === "high" ? "text-rose-300" : "text-emerald-300",
        },
        {
          label: "Kayıt",
          value: activeInspection.notes ? "Notlu kayıt" : "Standart kayıt",
          tone: "text-slate-100",
        },
        {
          label: "Rapor",
          value: linkedReport?.filename ? "Hazır" : "Yok",
          tone: linkedReport?.filename ? "text-cyan-300" : "text-slate-400",
        },
        {
          label: "Fotoğraf",
          value: detailsLoading ? "..." : `${inspectionDetail?.media_urls?.length || 0} adet`,
          tone: "text-slate-100",
        },
      ]
    : [];

  const activityFeed = activeInspection
    ? [
        {
          id: "created",
          title: "Kayıt oluşturuldu",
          detail: `${new Date(activeInspection.created_at).toLocaleDateString("tr-TR")} tarihinde sisteme alındı`,
          tone: "border-cyan-400/20 bg-cyan-500/10 text-cyan-100",
        },
        ...(activeInspection.media_urls && activeInspection.media_urls.length > 0
          ? [
              {
                id: "media",
                title: "Medya eklendi",
                detail: `${activeInspection.media_urls.length} fotoğraf kayıtla ilişkilendirildi`,
                tone: "border-violet-400/20 bg-violet-500/10 text-violet-100",
              },
            ]
          : []),
        {
          id: "risk",
          title: "Risk seviyesi belirlendi",
          detail: `${riskConfig[activeInspection.risk_level].label} seviyesinde işlem önceliği tanımlandı`,
          tone:
            activeInspection.risk_level === "critical" || activeInspection.risk_level === "high"
              ? "border-rose-400/20 bg-rose-500/10 text-rose-100"
              : "border-emerald-400/20 bg-emerald-500/10 text-emerald-100",
        },
        ...(activeInspection.completed_at
          ? [
              {
                id: "completed",
                title: "Denetim tamamlandı",
                detail: `${new Date(activeInspection.completed_at).toLocaleDateString("tr-TR")} tarihinde tamamlandı`,
                tone: "border-emerald-400/20 bg-emerald-500/10 text-emerald-100",
              },
            ]
          : []),
        ...reportEvents.map((event, index) => ({
          id: `report-${event.id}-${index}`,
          title: `${event.report_kind === "dof" ? "DÖF" : "Denetim"} raporu oluşturuldu`,
          detail: `${new Date(event.created_at).toLocaleDateString("tr-TR")} tarihinde ${event.title || "rapor"} üretildi`,
          tone: "border-white/10 bg-white/[0.04] text-slate-100",
        })),
      ]
    : [];

  const detailTabs = useMemo<Array<{ id: DetailTab; label: string }>>(
    () => [
      { id: "summary", label: "Özet" },
      { id: "media", label: "Fotoğraflar" },
      { id: "report", label: "Rapor" },
      { id: "activity", label: "Aktivite" },
    ],
    [],
  );

  return (
    <div className="ohs-page theme-page-readable ohs-list min-w-0 space-y-4 pb-6">
      <PageHeader title="Saha denetimleri" description={loading ? "Yükleniyor…" : loadFailed ? "Kayıtlar alınamadı" : `Sayfa ${currentPageLabel} · ${visibleCount} kayıt`} actions={
        <div className="flex flex-wrap gap-2">
          <Button ref={newInspectionRef} onClick={() => setDialogOpen(true)}>
            <Plus />Yeni Denetim
          </Button>
          <Button variant="outline" onClick={handleExport} disabled={exporting || loading || !inspections.length}>
            {exporting ? <Loader2 className="animate-spin" /> : <Download />}PDF İndir
          </Button>
        </div>
      } />
      {summaryLoading && !summary ? <p role="status">Özet yükleniyor…</p> : !summary ? (
        <ErrorState title="Denetim özeti alınamadı" onRetry={() => void fetchSummary()} />
      ) : (
        <section aria-label="Denetim özeti" className="ohs-metrics">
          <KpiCard title="Toplam denetim" value={summary.totalCount} icon={Activity} />
          <KpiCard title="Kritik veya yüksek risk" value={summary.criticalOrHighCount} icon={AlertTriangle} tone="danger" />
          <KpiCard title="Taslak ve devam eden" value={summary.openCount} icon={Clock} tone="warning" />
        </section>
      )}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent returnFocusRef={newInspectionRef} className="ohs-dialog theme-page-readable sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader className="border-b pb-3">
            <DialogTitle className="text-lg font-semibold text-foreground">Yeni Denetim Oluştur</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-md border bg-info-subtle p-3 text-sm text-info">
              <div className="flex gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-info" />
                <p>
                  <strong>İpucu:</strong> Notları yazıp <span className="font-semibold">AI Analiz</span> ile risk seviyesini hızlıca netleştirebilir, denetimi daha tutarlı bir kayıtla başlatabilirsiniz.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="locationName">📍 Konum Adı *</Label>
                <Input id="locationName" placeholder="Örn: İnşaat Sahası Gamma" value={locationName} onChange={(e) => setLocationName(e.target.value)} className="h-11" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="equipmentCategory">🔧 Ekipman Kategorisi</Label>
                <Input id="equipmentCategory" placeholder="Örn: Vinç, Asansör" value={equipmentCategory} onChange={(e) => setEquipmentCategory(e.target.value)} className="h-11" />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="riskLevel">⚠️ Risk Seviyesi</Label>
                <Select value={riskLevel} onValueChange={(value) => setRiskLevel(value as RiskLevel)}>
                  <SelectTrigger className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">🟢 Düşük</SelectItem>
                    <SelectItem value="medium">🟡 Orta</SelectItem>
                    <SelectItem value="high">🔶 Yüksek</SelectItem>
                    <SelectItem value="critical">🔴 Kritik</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Label htmlFor="notes">📝 Notlar</Label>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={handleAIAnalysis} disabled={aiAnalyzing || !notes.trim()}>
                  {aiAnalyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                  AI Analiz
                </Button>
              </div>
              <Textarea id="notes" placeholder="Denetim sırasında yapılan gözlemleri buraya yazın... (AI analiz edebilir)" value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} className="resize-none" />
              {notes.length > 0 ? <p className="text-xs text-slate-400">{notes.length} karakter • AI analizi risk seviyesini otomatik güncelleyebilir.</p> : null}
            </div>

            <div className="space-y-2">
              <Label>📷 Fotoğraf</Label>
              <ImageUpload onImageSelected={(file) => setSelectedFile(file)} onRemoveImage={() => setSelectedFile(null)} disabled={submitting} />
            </div>

            <Button onClick={handleSubmit} disabled={submitting} className="w-full gap-2">
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Kaydediliyor...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Denetim Oluştur
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <FineKinneyWizard />

      <section aria-label="Denetimleri filtrele" className="ohs-filter">
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Denetim ara" placeholder="Konum, ekipman veya not içinde arayın..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {statusFilters.map((f) => (
              <button
                key={f} aria-pressed={activeFilter === f}
                onClick={() => setActiveFilter(f)}
                className={`rounded-md px-3 py-2 text-sm font-medium ${
                  activeFilter === f
                    ? "bg-primary text-primary-foreground"
                    : "border bg-card text-foreground hover:bg-secondary"
                }`}
              >
                {f === "all"
                  ? "Tümü"
                  : f === "completed"
                    ? "Tamamlandı"
                    : f === "in_progress"
                      ? "Devam ediyor"
                      : f === "draft"
                        ? "Taslak"
                        : "İptal"}
              </button>
            ))}
          </div>
        </div>
      </section>

      {loading ? (
        <div className="rounded-[24px] border border-white/10 bg-slate-950/45 py-14 text-center">
          <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-cyan-300" />
          <p className="text-sm text-slate-300">Denetimler yükleniyor...</p>
        </div>
      ) : loadFailed ? <ErrorState title="Denetimler yüklenemedi" onRetry={() => void fetchInspections()} /> : inspections.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {inspections.map((inspection) => {
            const hasLinkedReport = Boolean(inspectionReportIds[inspection.id]);

            return (
              <div
                key={inspection.id}
                onClick={() => {
                  void openInspectionDetails(inspection);
                }}
                className={`group relative rounded-lg border bg-card p-4 transition-colors ${
                  highlightedInspectionId === inspection.id
                    ? "border-success ring-1 ring-success"
                    : "border-border hover:border-primary"
                }`}
              >
                <div className="relative space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="inline-flex rounded-full border border-white/10 bg-white/[0.06] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
                          Denetim
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2 py-1 text-[10px] font-medium text-slate-400">
                          <Calendar className="h-3.5 w-3.5" />
                          {new Date(inspection.created_at).toLocaleDateString("tr-TR")}
                        </span>
                      </div>
                      <h3 className="break-words text-sm font-semibold leading-6 text-foreground group-hover:text-primary sm:text-base">
                        {inspection.location_name}
                      </h3>
                      <p className="mt-1 flex items-start gap-2 text-xs text-slate-400 sm:text-sm">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                        <span className="min-w-0 line-clamp-2">
                          {inspection.equipment_category || "Ekipman / kategori bilgisi eklenmemiş"}
                        </span>
                      </p>
                      {highlightedInspectionId === inspection.id ? (
                        <span className="mt-3 inline-flex rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                          Tekli DÖF’ten geldi
                        </span>
                      ) : null}
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.05] p-2 text-slate-300 transition-colors group-hover:border-cyan-400/30 group-hover:text-cyan-200">
                      <ChevronRight className="h-5 w-5" />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${statusConfig[inspection.status].color}`}>
                      {statusConfig[inspection.status].icon} {statusConfig[inspection.status].label}
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${riskConfig[inspection.risk_level].color}`}>
                      {riskConfig[inspection.risk_level].icon} {riskConfig[inspection.risk_level].label}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="inline-flex items-center rounded-full border border-cyan-400/20 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/20"
                      onClick={(e) => {
                        e.stopPropagation();
                        applyQuickStatusFilter(inspection.status);
                      }}
                    >
                      Bu durumu filtrele
                    </button>
                    <button
                      type="button"
                      className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-medium text-slate-200 transition-colors hover:bg-white/[0.08]"
                      onClick={(e) => {
                        e.stopPropagation();
                        applyQuickSearchFilter(inspection.location_name || "");
                      }}
                    >
                      Bu konumu göster
                    </button>
                    {inspection.equipment_category ? (
                      <button
                        type="button"
                        className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-medium text-slate-200 transition-colors hover:bg-white/[0.08]"
                        onClick={(e) => {
                          e.stopPropagation();
                          applyQuickSearchFilter(inspection.equipment_category || "");
                        }}
                      >
                        Benzer ekipmanlar
                      </button>
                    ) : null}
                  </div>

                  <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5 text-xs leading-6 text-slate-300">
                    <span className="font-medium text-slate-200">Kart tipi:</span> {inspection.notes ? "Notlu kayıt" : "Standart kayıt"}
                    <span className="mx-2 text-slate-600">·</span>
                    <span className="font-medium text-slate-200">Fotoğraf:</span> {inspection.media_urls?.length || 0}
                    <span className="mx-2 text-slate-600">·</span>
                    <span className="font-medium text-slate-200">Öncelik:</span> {inspection.risk_level === "critical" || inspection.risk_level === "high" ? "Yüksek" : "Normal"}
                    <span className="mx-2 text-slate-600">·</span>
                    <span className="font-medium text-slate-200">Rapor:</span> {hasLinkedReport ? "Arşivlendi" : "Rapor yok"}
                  </div>

                  <div className="rounded-xl border border-cyan-400/15 bg-cyan-500/[0.05] px-3 py-2 text-xs text-cyan-100">
                    <span className="font-semibold">Öneri:</span> {getNextActionLabel(inspection)}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {hasLinkedReport ? (
                      <Button
                        className="w-full"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openInspectionDetails(inspection);
                          setActiveDetailTab("report");
                        }}
                      >
                        Raporu Aç
                      </Button>
                    ) : (
                      <Button
                        disabled
                        variant="outline"
                        className="h-9 w-full rounded-xl border-white/10 bg-white/[0.03] text-xs text-slate-500"
                      >
                        Rapor Yok
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      className="h-9 w-full gap-2 rounded-xl border-white/10 bg-white/[0.04] text-xs font-semibold text-slate-100 hover:bg-white/[0.08]"
                      onClick={(e) => {
                        e.stopPropagation();
                        void openInspectionDetails(inspection);
                      }}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Detaylar
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-lg border bg-card p-6 text-center">
          <FileText className="mx-auto h-12 w-12 text-slate-500 opacity-70" />
          <div>
            <p className="text-lg font-semibold text-white">Denetim Bulunamadı</p>
            <p className="mt-2 text-sm text-slate-400">Seçili kriterlere uygun kayıt görünmüyor. Yeni bir denetim oluşturarak akışı başlatabilirsiniz.</p>
          </div>
        </div>
      )}

      {!loading ? (
        <div className="flex flex-col gap-3 rounded-[24px] border border-white/10 bg-slate-950/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-slate-300">
            Sayfa {currentPageLabel} • {visibleCount} kayıt
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))} className="rounded-xl border-white/10 bg-white/[0.03] text-slate-100 hover:bg-white/[0.08]">
              Önceki Sayfa
            </Button>
            <Button variant="outline" size="sm" disabled={!hasNextPage} onClick={() => setPage((current) => current + 1)} className="rounded-xl border-white/10 bg-white/[0.03] text-slate-100 hover:bg-white/[0.08]">
              Sonraki Sayfa
            </Button>
          </div>
        </div>
      ) : null}

      <Dialog
        open={detailsOpen}
        onOpenChange={(open) => {
          setDetailsOpen(open);
          if (!open) {
            setSelectedInspection(null);
            setInspectionDetail(null);
            setResolvedInspectionMediaUrls([]);
          }
        }}
      >
        {selectedInspection ? (
          <DialogContent className="ohs-dialog theme-page-readable max-w-4xl overflow-y-auto p-0">
            <DialogHeader className="border-b bg-card px-4 py-4 text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex rounded-full border border-cyan-400/20 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-200">
                      Denetim detayları
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusConfig[selectedInspection.status].color}`}>
                      {statusConfig[selectedInspection.status].icon} {statusConfig[selectedInspection.status].label}
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${riskConfig[selectedInspection.risk_level].color}`}>
                      {riskConfig[selectedInspection.risk_level].icon} {riskConfig[selectedInspection.risk_level].label}
                    </span>
                  </div>
                  <DialogTitle className="text-lg font-semibold text-foreground">
                    {selectedInspection.location_name}
                  </DialogTitle>
                  <p className="text-xs text-slate-300 sm:text-sm">
                    {new Date(selectedInspection.created_at).toLocaleDateString("tr-TR")} • rapor, medya ve aktivite görünümü
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
                {detailMetrics.map((metric) => (
                  <MiniMetric key={metric.label} label={metric.label} value={metric.value} tone={metric.tone} />
                ))}
              </div>
            </DialogHeader>

            <div className="max-h-[calc(100dvh-7rem)] overflow-y-auto p-4 sm:max-h-[calc(100dvh-8rem)] sm:p-5">
              <div className="flex gap-2 overflow-x-auto pb-1">
                {detailTabs.map((tab) => (
                  <DetailTabButton
                    key={tab.id}
                    active={activeDetailTab === tab.id}
                    label={tab.label}
                    onClick={() => setActiveDetailTab(tab.id)}
                  />
                ))}
              </div>

              {activeDetailTab === "summary" ? (
                <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <MiniMetric label="Konum" value={selectedInspection.location_name} />
                      <MiniMetric label="Tarih" value={new Date(selectedInspection.created_at).toLocaleDateString("tr-TR")} />
                      <div className="sm:col-span-2">
                        <MiniMetric label="Ekipman / kategori" value={selectedInspection.equipment_category || "Kategori eklenmemiş"} />
                      </div>
                    </div>

                    {detailsLoading ? (
                      <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
                        <div className="h-4 w-24 animate-pulse rounded bg-slate-800" />
                        <div className="h-3 w-full animate-pulse rounded bg-slate-900" />
                        <div className="h-3 w-4/5 animate-pulse rounded bg-slate-900" />
                      </div>
                    ) : inspectionDetail?.notes ? (
                      <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                          <FileText className="h-4 w-4 text-cyan-200" /> Saha notları
                        </div>
                        <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">{inspectionDetail.notes}</p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.03] p-4 text-sm text-slate-400">
                        Bu kayıt için ek saha notu bulunmuyor.
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-xl border border-violet-400/20 bg-violet-500/10 p-4">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-violet-200">Önerilen sonraki adım</p>
                      <p className="mt-2 text-sm font-semibold text-slate-100">{getDetailSuggestedAction().title}</p>
                      <p className="mt-2 text-xs leading-6 text-slate-300">{getDetailSuggestedAction().description}</p>
                      <Button
                        className="mt-3 h-9 w-full "
                        onClick={getDetailSuggestedAction().onClick}
                        disabled={getDetailSuggestedAction().disabled}
                      >
                        {getDetailSuggestedAction().buttonLabel}
                      </Button>
                    </div>

                    <div className="rounded-xl border border-blue-400/20 bg-blue-500/10 p-4">
                      <div className="flex gap-3">
                        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-blue-200" />
                        <div className="text-sm text-slate-200">
                          <p className="font-semibold">Operasyon notu</p>
                          <p className="mt-2 leading-6 text-slate-300">
                            Rapor ve medya akışını bu panelden yönetebilir, gerekli olduğunda denetimi paylaşım veya arşiv sürecine taşıyabilirsiniz.
                          </p>
                        </div>
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      className="h-9 w-full rounded-xl border-destructive/30 bg-destructive/10 text-sm text-destructive hover:bg-destructive/20 hover:text-destructive"
                      onClick={() => handleDeleteInspection(selectedInspection.id)}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Denetimi Sil
                    </Button>
                  </div>
                </div>
              ) : null}

              {activeDetailTab === "media" ? (
                <div className="mt-4">
                  {!detailsLoading && inspectionDetail?.media_urls && inspectionDetail.media_urls.length > 0 ? (
                    <div className="space-y-3">
                      <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                        <ImageIcon className="h-4 w-4 text-cyan-200" /> Fotoğraflar
                      </p>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {resolvedInspectionMediaUrls.map((url, idx) => (
                          <div key={idx} className="overflow-hidden rounded-xl border border-white/10 aspect-video bg-slate-950/40">
                            <img src={url} alt={`Fotoğraf ${idx + 1}`} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.03] p-4 text-sm text-slate-400">
                      Bu kayıtta görüntülenecek fotoğraf bulunmuyor.
                    </div>
                  )}
                </div>
              ) : null}

              {activeDetailTab === "report" ? (
                <div className="mt-4 rounded-lg border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-200">Rapor Merkezi</p>
                      <p className="mt-2 text-base font-semibold text-white">Rapor işlemleri</p>
                    </div>
                    <span className="rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-1 text-[10px] font-medium text-cyan-100">
                      {linkedReport?.url ? "Hazır" : "Beklemede"}
                    </span>
                  </div>
                  {loadingLinkedReport ? (
                    <p className="mt-3 text-sm text-slate-300">Rapor bağlantısı kontrol ediliyor...</p>
                  ) : linkedReport?.url ? (
                    <>
                      <p className="mt-3 text-sm font-semibold text-white">{linkedReport.filename}</p>
                      <p className="mt-2 text-sm leading-6 text-slate-300">
                        Bu denetime bağlı rapor arşivde hazır. Aynı yerden açabilir, indirebilir, e-posta veya WhatsApp ile paylaşabilir ve gerektiğinde arşivden kaldırabilirsiniz.
                      </p>
                      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <Button size="sm" variant="outline" onClick={openLinkedReport} className="h-9 justify-start rounded-xl border-white/10 bg-white/[0.04] text-xs text-slate-100 hover:bg-white/[0.08]">
                          <Eye className="mr-2 h-4 w-4" />
                          Raporu Aç
                        </Button>
                        <Button size="sm" onClick={downloadLinkedReport} className="h-9 justify-start ">
                          <Download className="mr-2 h-4 w-4" />
                          Word Dosyasını İndir
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 justify-start rounded-xl border-white/10 bg-white/[0.04] text-xs text-slate-100 hover:bg-white/[0.08]"
                          onClick={handleOpenShareModal}
                          disabled={sharePreparing}
                        >
                          {sharePreparing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Share2 className="mr-2 h-4 w-4" />}
                          E-posta ile Paylaş
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 justify-start rounded-xl border-emerald-400/30 bg-emerald-500/15 text-xs text-emerald-200 hover:bg-emerald-500/25"
                          onClick={handleShareReportViaWhatsApp}
                          disabled={whatsAppPreparing || !linkedReport?.url}
                        >
                          {whatsAppPreparing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MessageCircle className="mr-2 h-4 w-4" />}
                          WhatsApp ile Paylaş
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleDeleteLinkedReport}
                          disabled={deletingLinkedReport}
                          className="h-9 justify-start rounded-xl border-destructive/30 bg-destructive/10 text-xs text-destructive hover:bg-destructive/20 hover:text-destructive sm:col-span-2"
                        >
                          {deletingLinkedReport ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                          Raporu Arşivden Kaldır
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="mt-4 rounded-xl border border-dashed border-white/10 bg-white/[0.03] p-4 text-sm text-slate-400">
                      Rapor oluşturulmamış. WhatsApp paylaşımı için önce paylaşılabilir bir rapor bağlantısı gerekli.
                    </div>
                  )}
                </div>
              ) : null}

              {activeDetailTab === "activity" ? (
                <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-100">Zaman çizelgesi</p>
                    <span className="text-[10px] font-medium text-slate-500">Activity feed</span>
                  </div>
                  <div className="mt-3 space-y-3">
                    {activityFeed.map((item, index) => (
                      <div key={`${item.title}-${index}`} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div className={`mt-1 h-3 w-3 rounded-full border ${item.tone}`} />
                          {index < activityFeed.length - 1 ? <div className="mt-2 h-full min-h-[28px] w-px bg-white/10" /> : null}
                        </div>
                        <div className={`flex-1 rounded-xl border p-3 ${item.tone}`}>
                          <p className="text-sm font-semibold">{item.title}</p>
                          <p className="mt-2 text-xs leading-6 text-slate-300">{item.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </DialogContent>
        ) : null}
      </Dialog>

      <SendReportModal
        open={sendModalOpen}
        onOpenChange={setSendModalOpen}
        reportType={linkedReport?.kind === "dof" ? "dof" : "inspection"}
        reportUrl={currentReportUrl}
        reportFilename={currentReportFilename}
        companyName={selectedInspection?.location_name || "Denetim"}
      />
    </div>
  );
}
