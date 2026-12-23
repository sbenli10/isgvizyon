import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Briefcase,
  Download,
  Gauge,
  Info,
  Plus,
  RefreshCcw,
  Search,
  ShieldBan,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { usePageDataTiming } from "@/hooks/usePageDataTiming";
import { usePersistentDraft } from "@/hooks/usePersistentDraft";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { readOsgbPageCache, writeOsgbPageCache } from "@/lib/osgbPageCache";
import { useOsgbAccess } from "@/hooks/useOsgbAccess";
import { downloadCsv } from "@/lib/csvExport";
import {
  getUserFacingErrorDescription,
  notifyUserFacingError,
} from "@/lib/userFacingError";
import {
  deleteOsgbAssignmentWorkspace,
  getOsgbWorkspaceAssignmentRecommendation,
  getOsgbWorkspaceCompanyAssignedMinutesTotal,
  getOsgbWorkspacePersonnelAssignedMinutesTotal,
  listOsgbWorkspaceCompanies,
  listOsgbWorkspaceAssignmentsPage,
  listOsgbWorkspacePersonnel,
  type OsgbWorkspaceAssignmentRecord,
  type OsgbWorkspaceCompanyOption,
  type OsgbWorkspacePersonnelRecord,
  upsertOsgbAssignmentWorkspace,
} from "@/lib/osgbPlatform";

type AssignmentFormState = {
  companyId: string;
  personnelId: string;
  assignedRole: OsgbWorkspaceAssignmentRecord["assigned_role"];
  assignedMinutes: string;
  startDate: string;
  endDate: string;
  status: OsgbWorkspaceAssignmentRecord["status"];
  notes: string;
};

type AssignmentDraft = {
  mode: "create" | "edit";
  editingId: string | null;
  form: AssignmentFormState;
};

const emptyForm: AssignmentFormState = {
  companyId: "",
  personnelId: "",
  assignedRole: "igu",
  assignedMinutes: "",
  startDate: "",
  endDate: "",
  status: "active",
  notes: "",
};

const buildFreshAssignmentForm = (): AssignmentFormState => ({
  ...emptyForm,
  startDate: new Date().toISOString().slice(0, 10),
});

const hasMeaningfulAssignmentForm = (form: AssignmentFormState | null | undefined) =>
  Boolean(
    form?.companyId ||
      form?.personnelId ||
      form?.assignedMinutes ||
      form?.endDate ||
      form?.notes.trim(),
  );

const hasMeaningfulAssignmentDraft = (draft: AssignmentDraft | null | undefined) =>
  Boolean(draft?.editingId || hasMeaningfulAssignmentForm(draft?.form));

const statusLabel: Record<OsgbWorkspaceAssignmentRecord["status"], string> = {
  active: "Aktif",
  passive: "Pasif",
  completed: "Tamamlandı",
  cancelled: "İptal",
};

const roleLabel: Record<OsgbWorkspaceAssignmentRecord["assigned_role"], string> = {
  igu: "İGU",
  hekim: "İşyeri Hekimi",
  dsp: "DSP",
};

const statusClass: Record<OsgbWorkspaceAssignmentRecord["status"], string> = {
  active: "bg-emerald-500/15 text-emerald-200 border-emerald-400/20",
  passive: "bg-slate-500/15 text-slate-200 border-slate-400/20",
  completed: "bg-cyan-500/15 text-cyan-200 border-cyan-400/20",
  cancelled: "bg-rose-500/15 text-rose-200 border-rose-400/20",
};

const formatDate = (value: string | null) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("tr-TR");
};

const CACHE_TTL_MS = 5 * 60 * 1000;
const getCacheKey = (organizationId: string) => `assignments:${organizationId}`;
const ASSIGNMENT_PAGE_SIZE = 20;
const roleMinutes = (
  minutesByRole: Partial<Record<AssignmentFormState["assignedRole"], number>> | null | undefined,
  role: AssignmentFormState["assignedRole"],
) => Number(minutesByRole?.[role] || 0);

export default function OSGBAssignments({ refreshKey = 0 }: { refreshKey?: number }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPersonnelId = searchParams.get("personnelId");
  const requestedCompanyId = searchParams.get("companyId");
  const { user, profile } = useAuth();
  const organizationId = profile?.organization_id || null;
  const osgbAccess = useOsgbAccess();
  const canManage = ["owner", "admin", "operations_manager", "secretary"].includes(osgbAccess.role);
  const [records, setRecords] = useState<OsgbWorkspaceAssignmentRecord[]>([]);
  const [companies, setCompanies] = useState<OsgbWorkspaceCompanyOption[]>([]);
  const [personnel, setPersonnel] = useState<OsgbWorkspacePersonnelRecord[]>([]);
  const [loading, setLoading] = useState(true);
  usePageDataTiming(loading);
  const [personnelLoading, setPersonnelLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<OsgbWorkspaceAssignmentRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [form, setForm] = useState<AssignmentFormState>(emptyForm);
  const [personnelAssignedMinutes, setPersonnelAssignedMinutes] = useState(0);
  const [companyAssignedMinutes, setCompanyAssignedMinutes] = useState(0);
  const [pendingRestoredEditingId, setPendingRestoredEditingId] = useState<string | null>(null);
  const draftScope = useMemo(
    () => ({
      userId: user?.id,
      orgId: organizationId,
    }),
    [organizationId, user?.id],
  );
  const {
    clearDraft: clearAssignmentDraft,
    restoreDraft: restoreAssignmentDraft,
  } = usePersistentDraft<AssignmentDraft>({
    key: "osgb-assignments:dialog",
    enabled: Boolean(
      user?.id &&
        dialogOpen &&
        (hasMeaningfulAssignmentForm(form) || Boolean(editing?.id)),
    ),
    autoRestore: false,
    version: 1,
    storage: "localStorage",
    ttlMs: 14 * 24 * 60 * 60 * 1000,
    debounceMs: 400,
    scope: draftScope,
    value: {
      mode: editing?.id ? "edit" : "create",
      editingId: editing?.id ?? null,
      form,
    },
  });

  useEffect(() => {
    if (!organizationId) {
      setCompanies([]);
      return;
    }

    let active = true;
    void listOsgbWorkspaceCompanies(organizationId)
      .then((rows) => {
        if (active) {
          setCompanies(rows);
        }
      })
      .catch((err) => {
        if (active) {
          setCompanies([]);
          notifyUserFacingError(err, {
            fallbackTitle: "Firma listesi yüklenemedi",
            fallbackDescription:
              "OSGB firmaları şu anda getirilemedi. Sayfayı yenileyip tekrar deneyin.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [organizationId]);

  useEffect(() => {
    if (!organizationId) {
      setPersonnel([]);
      return;
    }

    let active = true;
    setPersonnelLoading(true);
    void listOsgbWorkspacePersonnel(organizationId, true)
      .then((rows) => {
        if (active) {
          setPersonnel(rows);
        }
      })
      .catch((err) => {
        if (active) {
          setPersonnel([]);
          notifyUserFacingError(err, {
            fallbackTitle: "Personel listesi yüklenemedi",
            fallbackDescription:
              "Aktif personel listesi şu anda getirilemedi. Bilgileri kontrol edip tekrar deneyin.",
          });
        }
      })
      .finally(() => {
        if (active) {
          setPersonnelLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [organizationId]);

  const loadData = async (silent = false) => {
    if (!organizationId) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const cacheKey = `${getCacheKey(organizationId)}:${statusFilter}:${search}:${page}`;
      const assignmentResult = await listOsgbWorkspaceAssignmentsPage(organizationId, {
        page,
        pageSize: ASSIGNMENT_PAGE_SIZE,
        status: statusFilter,
        search,
      });
      setRecords(assignmentResult.rows);
      setTotalCount(assignmentResult.count);
      writeOsgbPageCache(cacheKey, {
        records: assignmentResult.rows,
        totalCount: assignmentResult.count,
      });
      setError(null);
    } catch (err) {
      setError(getUserFacingErrorDescription(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!organizationId) {
      setLoading(false);
      return;
    }
    const cached = readOsgbPageCache<{
      records: OsgbWorkspaceAssignmentRecord[];
      totalCount: number;
    }>(`${getCacheKey(organizationId)}:${statusFilter}:${search}:${page}`, CACHE_TTL_MS);
    if (cached) {
      setRecords(cached.records);
      setTotalCount(cached.totalCount);
      setLoading(false);
      void loadData(true);
      return;
    }
    void loadData();
  }, [organizationId, page, refreshKey, search, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(totalCount / ASSIGNMENT_PAGE_SIZE));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  useEffect(() => {
    if (!pendingRestoredEditingId || records.length === 0) return;

    const restoredRecord =
      records.find((record) => record.id === pendingRestoredEditingId) || null;
    setEditing(restoredRecord);
    if (!restoredRecord) {
      clearAssignmentDraft();
    }
    setPendingRestoredEditingId(null);
  }, [clearAssignmentDraft, pendingRestoredEditingId, records]);

  useEffect(() => {
    if (!requestedPersonnelId && !requestedCompanyId) return;
    const selectedPersonnel = requestedPersonnelId
      ? personnel.find((item) => item.id === requestedPersonnelId)
      : null;
    const selectedCompany = requestedCompanyId
      ? companies.find((item) => item.id === requestedCompanyId)
      : null;

    if ((requestedPersonnelId && !selectedPersonnel) || (requestedCompanyId && !selectedCompany)) {
      return;
    }

    setEditing(null);
    setForm((prev) => ({
      ...buildFreshAssignmentForm(),
      companyId: selectedCompany?.id || prev.companyId || "",
      personnelId: selectedPersonnel?.id || prev.personnelId || "",
      assignedRole: selectedPersonnel?.role || prev.assignedRole || "igu",
    }));
    setDialogOpen(true);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("personnelId");
      next.delete("companyId");
      return next;
    }, { replace: true });
  }, [companies, personnel, requestedCompanyId, requestedPersonnelId, setSearchParams]);

  const ensurePersonnelOptions = async () => {
    if (!organizationId || personnel.length > 0 || personnelLoading) return;
    setPersonnelLoading(true);
    try {
      const personnelRows = await listOsgbWorkspacePersonnel(organizationId, true);
      setPersonnel(personnelRows);
    } catch (err) {
      notifyUserFacingError(err, {
        fallbackTitle: "Personel listesi yüklenemedi",
        fallbackDescription:
          "Aktif personel listesi şu anda getirilemedi. Biraz sonra tekrar deneyin.",
      });
    } finally {
      setPersonnelLoading(false);
    }
  };

  useEffect(() => {
    if (!organizationId || !form.personnelId) {
      setPersonnelAssignedMinutes(0);
      return;
    }

    let active = true;
    void getOsgbWorkspacePersonnelAssignedMinutesTotal(organizationId, form.personnelId, editing?.id)
      .then((value) => {
        if (active) {
          setPersonnelAssignedMinutes(value);
        }
      })
      .catch(() => {
        if (active) {
          setPersonnelAssignedMinutes(0);
        }
      });

    return () => {
      active = false;
    };
  }, [editing?.id, form.personnelId, organizationId]);

  useEffect(() => {
    if (!organizationId || !form.companyId) {
      setCompanyAssignedMinutes(0);
      return;
    }

    let active = true;
    void getOsgbWorkspaceCompanyAssignedMinutesTotal(organizationId, form.companyId, form.assignedRole, editing?.id)
      .then((value) => {
        if (active) {
          setCompanyAssignedMinutes(value);
        }
      })
      .catch(() => {
        if (active) {
          setCompanyAssignedMinutes(0);
        }
      });

    return () => {
      active = false;
    };
  }, [editing?.id, form.companyId, form.assignedRole, organizationId]);

  const livePersonnelCapacity = useMemo(() => {
    if (!form.personnelId) return null;
    const selected = personnel.find((item) => item.id === form.personnelId);
    if (!selected) return null;

    const requested = Number(form.assignedMinutes || 0);
    const totalProjected = personnelAssignedMinutes + requested;
    const remaining = selected.monthly_capacity_minutes - totalProjected;
    const ratio = selected.monthly_capacity_minutes > 0
      ? Math.round((totalProjected / selected.monthly_capacity_minutes) * 100)
      : 0;

    return {
      selected,
      currentAssigned: personnelAssignedMinutes,
      totalProjected,
      remaining,
      ratio,
      exceeded: remaining < 0,
    };
  }, [form.assignedMinutes, form.personnelId, personnel, personnelAssignedMinutes]);

  const liveCompanyRequirement = useMemo(() => {
    if (!form.companyId) return null;
    const selected = companies.find((item) => item.id === form.companyId);
    if (!selected) return null;

    const requested = Number(form.assignedMinutes || 0);
    const totalProjected = companyAssignedMinutes + requested;
    const required = roleMinutes(selected.requiredMinutesByRole, form.assignedRole);
    const gap = Math.max(0, required - totalProjected);
    const ratio = required > 0 ? Math.round((totalProjected / required) * 100) : 0;

    return {
      selected,
      currentAssigned: companyAssignedMinutes,
      totalProjected,
      required,
      gap,
      ratio,
      stillInsufficient: gap > 0,
    };
  }, [companies, companyAssignedMinutes, form.assignedMinutes, form.companyId, form.assignedRole]);

  const regulationRecommendation = useMemo(() => {
    const selectedCompany = companies.find((item) => item.id === form.companyId);
    return getOsgbWorkspaceAssignmentRecommendation(
      selectedCompany,
      form.assignedRole,
      liveCompanyRequirement?.currentAssigned ?? 0,
    );
  }, [companies, form.assignedRole, form.companyId, liveCompanyRequirement?.currentAssigned]);

  const filteredRecords = useMemo(() => {
    return records;
  }, [records]);

  const personnelByRole = useMemo(
    () => ({
      igu: personnel.filter((item) => item.role === "igu"),
      hekim: personnel.filter((item) => item.role === "hekim"),
      dsp: personnel.filter((item) => item.role === "dsp"),
    }),
    [personnel],
  );

  const selectedPersonnel = useMemo(
    () => personnel.find((item) => item.id === form.personnelId) || null,
    [form.personnelId, personnel],
  );

  const selectedCompany = useMemo(
    () => companies.find((item) => item.id === form.companyId) || null,
    [companies, form.companyId],
  );

  const summary = useMemo(() => {
    const active = filteredRecords.filter((item) => item.status === "active").length;
    const passive = filteredRecords.filter((item) => item.status === "passive").length;
    const completedOrCancelled = filteredRecords.filter((item) => item.status === "completed" || item.status === "cancelled").length;
    return {
      active,
      passive,
      completedOrCancelled,
    };
  }, [filteredRecords]);

  const openCreate = async () => {
    if (!canManage) {
      toast.error("Bu işlem için düzenleme yetkisi gerekiyor.");
      return;
    }
    clearAssignmentDraft();
    setEditing(null);
    setPendingRestoredEditingId(null);
    setForm(buildFreshAssignmentForm());
    setCompanyAssignedMinutes(0);
    setPersonnelAssignedMinutes(0);
    setDialogOpen(true);
    void ensurePersonnelOptions();
  };

  const openEdit = async (record: OsgbWorkspaceAssignmentRecord) => {
    if (!canManage) {
      toast.error("Bu işlem için düzenleme yetkisi gerekiyor.");
      return;
    }
    await ensurePersonnelOptions();
    const restoredDraft = restoreAssignmentDraft();
    if (
      restoredDraft?.form &&
      restoredDraft.mode === "edit" &&
      restoredDraft.editingId === record.id &&
      hasMeaningfulAssignmentDraft(restoredDraft)
    ) {
      setEditing(record);
      setForm(restoredDraft.form);
      setDialogOpen(true);
      toast.info("Kaydedilmemiş düzenleme taslağı geri yüklendi.");
      return;
    }
    setEditing(record);
    setForm({
      companyId: record.company_id,
      personnelId: record.personnel_id,
      assignedRole: record.assigned_role,
      assignedMinutes: String(record.assigned_minutes || ""),
      startDate: record.start_date || "",
      endDate: record.end_date || "",
      status: record.status,
      notes: record.notes || "",
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!canManage) {
      toast.error("Bu işlem için düzenleme yetkisi gerekiyor.");
      return;
    }
    if (!user?.id || !organizationId || !form.companyId || !form.personnelId || !form.assignedMinutes) {
      toast.error("Firma, personel ve dakika alanları zorunludur.");
      return;
    }
    if (selectedPersonnel && selectedPersonnel.role !== form.assignedRole) {
      toast.error("Seçilen personelin rolü ile görevlendirme rolü aynı olmalıdır.");
      return;
    }
    if (Number(form.assignedMinutes) <= 0) {
      toast.error("Atanan dakika sıfırdan büyük olmalıdır.");
      return;
    }
    if (form.startDate && form.endDate && new Date(form.startDate) > new Date(form.endDate)) {
      toast.error("Bitiş tarihi başlangıç tarihinden önce olamaz.");
      return;
    }
    if (livePersonnelCapacity?.exceeded) {
      toast.error("Seçilen personelin kapasitesi aşılıyor.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        companyId: form.companyId,
        personnelId: form.personnelId,
        assignedRole: form.assignedRole,
        assignedMinutes: Number(form.assignedMinutes),
        startDate: form.startDate,
        endDate: form.endDate,
        status: form.status,
        notes: form.notes,
      };
      await upsertOsgbAssignmentWorkspace(user.id, organizationId, payload, editing?.id);
      await loadData(true);
      setDialogOpen(false);
      setEditing(null);
      setForm(buildFreshAssignmentForm());
      clearAssignmentDraft();
      toast.success(editing ? "Görevlendirme güncellendi." : "Personel firmaya atandı.");
    } catch (err) {
      notifyUserFacingError(err, {
        fallbackTitle: "Görevlendirme kaydedilemedi",
        fallbackDescription:
          "Görevlendirme bilgileri kaydedilemedi. Firma, personel ve yetki bilgilerini kontrol edip tekrar deneyin.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!canManage) {
      toast.error("Bu işlem için düzenleme yetkisi gerekiyor.");
      return;
    }
    if (!confirm("Bu görevlendirmeyi silmek istiyor musunuz?")) return;
    try {
      if (!organizationId) throw new Error("Organizasyon bilgisi bulunamadı.");
      await deleteOsgbAssignmentWorkspace(organizationId, id);
      await loadData(true);
      toast.success("Görevlendirme silindi.");
    } catch (err) {
      notifyUserFacingError(err, {
        fallbackTitle: "Görevlendirme silinemedi",
        fallbackDescription:
          "Kayıt silinemedi. Yetkinizi ve bağlantınızı kontrol edip tekrar deneyin.",
      });
    }
  };

  if (!organizationId) {
    return (
      <div className="w-full min-w-0 py-6">
        <Alert>
          <AlertTitle>Organizasyon bağlantısı gerekli</AlertTitle>
          <AlertDescription>
            Personel görevlendirme ekranı yeni organization-scope modeliyle çalışır. Önce profilinizden bir organizasyona bağlanın.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-6 py-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-500/20 bg-cyan-500/10 text-cyan-200">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-white">OSGB Personel Görevlendirme</h1>
              <p className="text-sm text-slate-400">
                Firma, personel ve rolü seçip önerilen dakikayı uygulayarak OSGB görevlendirmelerini hızlıca oluşturun.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                OSGB rolünüz: {osgbAccess.roleLabel} • {canManage ? "Kayıt oluşturma yetkiniz var." : "Bu ekranda yalnızca görüntüleme yapabilirsiniz."}
              </p>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv(
                "osgb-gorevlendirmeler.csv",
                ["Firma", "Personel", "Rol", "Atanan Dakika", "Baslangic", "Bitis", "Durum", "Not"],
                filteredRecords.map((record) => [
                  record.company?.company_name || "",
                  record.personnel?.full_name || "",
                  roleLabel[record.assigned_role],
                  record.assigned_minutes,
                  record.start_date || "",
                  record.end_date || "",
                  statusLabel[record.status],
                  record.notes || "",
                ]),
              )
            }
          >
            <Download className="mr-2 h-4 w-4" />
            Dışa Aktar
          </Button>
          <Button variant="outline" onClick={() => void loadData()}>
            <RefreshCcw className="mr-2 h-4 w-4" />
            Yenile
          </Button>
          <Button onClick={() => void openCreate()} disabled={!canManage}>
            <Plus className="mr-2 h-4 w-4" />
            Görevlendirme oluştur
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="border-slate-800 bg-slate-950/70"><CardHeader className="pb-2"><CardDescription>Aktif atama</CardDescription><CardTitle className="text-3xl text-white">{summary.active}</CardTitle></CardHeader><CardContent className="text-xs text-slate-400">Şu an aktif durumda olan firma atamaları.</CardContent></Card>
        <Card className="border-slate-800 bg-slate-950/70"><CardHeader className="pb-2"><CardDescription>Toplam kayıt</CardDescription><CardTitle className="text-3xl text-white">{totalCount}</CardTitle></CardHeader><CardContent className="text-xs text-slate-400">Sunucu tarafında filtrelenen toplam görevlendirme sayısı.</CardContent></Card>
        <Card className="border-slate-800 bg-slate-950/70"><CardHeader className="pb-2"><CardDescription>Bu sayfadaki pasif/tamamlanan</CardDescription><CardTitle className="text-3xl text-white">{summary.passive + summary.completedOrCancelled}</CardTitle></CardHeader><CardContent className="text-xs text-slate-400">Görüntülenen sayfadaki aktif dışı görevlendirmeler.</CardContent></Card>
      </div>

      <Card className="border-cyan-500/20 bg-cyan-500/5">
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-400/10 text-cyan-200">
              <Info className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-white">Firma Görevlendirme sistemi nasıl çalışır?</CardTitle>
              <CardDescription className="mt-1 text-slate-300">
                Bu ekran OSGB havuzundaki firmalara İGU, işyeri hekimi veya DSP personelini mevzuat dakikası ve personel kapasitesiyle eşleştirerek atama kaydı oluşturur.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm text-slate-300 md:grid-cols-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-cyan-200">1. Firma</div>
            <p>OSGB Firmaları veya İSG-KATİP senkronundan gelen firma seçilir; tehlike sınıfı ve çalışan sayısına göre ihtiyaç hesabı yapılır.</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-cyan-200">2. Personel</div>
            <p>Personel Havuzu’ndaki aktif İGU, hekim veya DSP seçilir. Seçilen personelin rolü görevlendirme rolüyle aynı olmalıdır.</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-cyan-200">3. Dakika</div>
            <p>Öner butonu, seçili rol için mevzuat hedefini, mevcut aktif atamayı ve kalan açığı gösterir; önerilen dakika tek tıkla uygulanabilir.</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-cyan-200">4. Kontrol</div>
            <p>Sistem aynı firma ve aynı rol için ikinci aktif görevlendirmeyi engeller, ayrıca personelin aylık kapasitesi aşılırsa kayıt yaptırmaz.</p>
          </div>
        </CardContent>
      </Card>

      <Alert>
        <ShieldBan className="h-4 w-4" />
        <AlertTitle>Mükerrer aktif rol engeli aktif</AlertTitle>
        <AlertDescription>
          Aynı firma ve aynı rol için ikinci aktif görevlendirme oluşturulamaz. İGU, hekim ve DSP atamaları ayrı ayrı yönetilir.
        </AlertDescription>
      </Alert>

      {!canManage ? (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>Görevlendirme yetkisi yok</AlertTitle>
          <AlertDescription>
            Kayıt oluşturmak için OSGB rolünüz owner, admin, operasyon sorumlusu veya sekreterya olmalıdır.
          </AlertDescription>
        </Alert>
      ) : null}

      {canManage && companies.length === 0 ? (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>Atanacak firma bulunamadı</AlertTitle>
          <AlertDescription>
            Önce OSGB Firmaları ekranından firma ekleyin veya İSG-KATİP firma listesini senkronize edin. Firma listesi dolduğunda burada seçilebilir olacak.
          </AlertDescription>
        </Alert>
      ) : null}

      {canManage && personnel.length === 0 ? (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>OSGB personeli bulunamadı</AlertTitle>
          <AlertDescription>
            Önce Personel Havuzu ekranında İGU, işyeri hekimi veya DSP kaydı oluşturun. Personel listesi dolduğunda görevlendirme oluşturabilirsiniz.
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Görevlendirme verisi yüklenemedi</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="border-slate-800 bg-slate-950/70">
        <CardHeader className="pb-4">
          <CardTitle className="text-white">Filtreler</CardTitle>
          <CardDescription>Firma görevlendirmelerini hızlıca bulun ve yönetin.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-[1fr_220px]">
          <div className="space-y-2">
            <Label>Arama</Label>
            <div className="relative">
              <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Firma, personel veya rol ara..." className="pl-9" />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Durum</Label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger><SelectValue placeholder="Tüm durumlar" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tüm durumlar</SelectItem>
                <SelectItem value="active">Aktif</SelectItem>
                <SelectItem value="passive">Pasif</SelectItem>
                <SelectItem value="completed">Tamamlandı</SelectItem>
                <SelectItem value="cancelled">İptal</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-800 bg-slate-950/70">
        <CardHeader>
          <CardTitle className="text-white">Atama listesi</CardTitle>
          <CardDescription>Firma başına tek aktif atama standardı ile yönetilen atamalar.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-400">Görevlendirme kayıtları yükleniyor...</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-slate-800">
                  <TableHead>Firma</TableHead>
                  <TableHead>Personel</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Atanan süre</TableHead>
                  <TableHead>Tarih aralığı</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead className="text-right">İşlem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRecords.length === 0 ? (
                  <TableRow className="border-slate-800">
                    <TableCell colSpan={7} className="py-12 text-center text-sm text-slate-400">
                      Görevlendirme bulunamadı.
                    </TableCell>
                  </TableRow>
                ) : filteredRecords.map((record) => (
                  <TableRow key={record.id} className="border-slate-800">
                    <TableCell className="font-medium text-white">{record.company?.company_name || "Firma"}</TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="text-white">{record.personnel?.full_name || "-"}</div>
                        <div className="text-xs text-slate-400">{record.notes || "-"}</div>
                      </div>
                    </TableCell>
                    <TableCell>{roleLabel[record.assigned_role]}</TableCell>
                    <TableCell>{record.assigned_minutes} dk</TableCell>
                    <TableCell>{formatDate(record.start_date)} - {formatDate(record.end_date)}</TableCell>
                    <TableCell><Badge className={statusClass[record.status]}>{statusLabel[record.status]}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => void openEdit(record)}>Düzenle</Button>
                        <Button size="sm" variant="ghost" className="text-rose-300 hover:text-rose-200" onClick={() => void handleDelete(record.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {totalCount > ASSIGNMENT_PAGE_SIZE ? (
            <div className="mt-4 flex items-center justify-between text-sm text-slate-400">
              <span>Sayfa {page} / {totalPages} • Toplam kayıt {totalCount}</span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={page === 1}
                >
                  Önceki
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                  disabled={page === totalPages}
                >
                  Sonraki
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setEditing(null);
            setPendingRestoredEditingId(null);
          }
        }}
      >
        <DialogContent
          overlayClassName="z-[140] bg-slate-950/80"
          className="z-[150] max-h-[86vh] overflow-hidden border-slate-700 bg-slate-950 p-0 text-slate-50 sm:max-w-xl"
        >
          <DialogHeader className="border-b border-slate-800 px-5 py-4">
            <DialogTitle className="text-base">{editing ? "Görevlendirme düzenle" : "Yeni görevlendirme oluştur"}</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Firma ve personeli seçin. Personelin rolü otomatik atanır; önerilen dakika ile mevzuat açığını hızlıca kapatabilirsiniz.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[calc(86vh-142px)] space-y-3 overflow-y-auto px-5 py-4">
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3 text-xs leading-relaxed text-cyan-100">
              {selectedCompany ? (
                <span>
                  {selectedCompany.companyName}: {roleLabel[form.assignedRole]} ihtiyacı {roleMinutes(selectedCompany.requiredMinutesByRole, form.assignedRole)} dk,
                  mevcut aktif atama {roleMinutes(selectedCompany.assignedMinutesByRole, form.assignedRole)} dk.
                </span>
              ) : (
                <span>Atama oluşturmak için önce firma ve personel seçin.</span>
              )}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Firma</Label>
              <Select value={form.companyId} onValueChange={(value) => setForm((prev) => ({ ...prev, companyId: value }))}>
                <SelectTrigger><SelectValue placeholder="Firma seçin" /></SelectTrigger>
                <SelectContent>
                  {companies.length === 0 ? (
                    <SelectItem value="__no_company" disabled>OSGB yönetimli firma yok</SelectItem>
                  ) : companies.map((company) => (
                    <SelectItem key={company.id} value={company.id}>
                      {company.companyName} • açık {company.deficitMinutes} dk
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Personel</Label>
              <Select
                value={form.personnelId}
                onValueChange={(value) => {
                  const person = personnel.find((item) => item.id === value);
                  setForm((prev) => ({
                    ...prev,
                    personnelId: value,
                    assignedRole: person?.role ?? prev.assignedRole,
                  }));
                }}
              >
                <SelectTrigger><SelectValue placeholder="Personel seçin" /></SelectTrigger>
                <SelectContent>
                  {personnelLoading ? (
                    <SelectItem value="__loading" disabled>Yükleniyor...</SelectItem>
                  ) : personnel.length === 0 ? (
                    <SelectItem value="__no_personnel" disabled>Aktif personel yok</SelectItem>
                  ) : (
                    <>
                      {(["igu", "hekim", "dsp"] as const).map((role) =>
                        personnelByRole[role].map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.full_name} • {roleLabel[item.role]} • kapasite {item.monthly_capacity_minutes} dk
                          </SelectItem>
                        )),
                      )}
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Görevlendirme rolü</Label>
              <Select value={form.assignedRole} onValueChange={(value) => setForm((prev) => ({ ...prev, assignedRole: value as AssignmentFormState["assignedRole"] }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="igu">İGU</SelectItem>
                  <SelectItem value="hekim">İşyeri Hekimi</SelectItem>
                  <SelectItem value="dsp">DSP</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Atanan süre (dk)</Label>
              <div className="flex gap-2">
                <Input type="number" min="0" value={form.assignedMinutes} onChange={(e) => setForm((prev) => ({ ...prev, assignedMinutes: e.target.value }))} />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const recommended =
                      regulationRecommendation?.remainingGapMinutes && regulationRecommendation.remainingGapMinutes > 0
                        ? regulationRecommendation.remainingGapMinutes
                        : regulationRecommendation?.recommendedMinutes || liveCompanyRequirement?.gap || liveCompanyRequirement?.required || 0;
                    if (recommended > 0) {
                      setForm((prev) => ({ ...prev, assignedMinutes: String(recommended) }));
                    } else {
                      toast.info("Bu rol için hesaplanmış açık bulunamadı.");
                    }
                  }}
                  disabled={!form.companyId}
                >
                  Öner
                </Button>
              </div>
            </div>
            {regulationRecommendation ? (
              <div className="space-y-1.5 md:col-span-2">
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Mevzuat öneri motoru</AlertTitle>
                  <AlertDescription className="space-y-2">
                    <div>{regulationRecommendation.summary}</div>
                    <div className="text-xs text-slate-400">
                      Rol bazlı hedef: {regulationRecommendation.recommendedMinutes} dk • Mevcut aktif toplam: {regulationRecommendation.currentAssignedMinutes} dk
                    </div>
                    <div className="text-xs text-slate-400">
                      Kalan mevzuat açığı: {regulationRecommendation.remainingGapMinutes} dk • Dayanak: {regulationRecommendation.legalReference}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          assignedMinutes: String(
                            regulationRecommendation.remainingGapMinutes > 0
                              ? regulationRecommendation.remainingGapMinutes
                              : regulationRecommendation.recommendedMinutes,
                          ),
                        }))
                      }
                    >
                      Önerilen dakikayı uygula
                    </Button>
                  </AlertDescription>
                </Alert>
              </div>
            ) : null}
            {liveCompanyRequirement ? (
              <div className="space-y-1.5 md:col-span-2">
                <Alert variant={liveCompanyRequirement.stillInsufficient ? "destructive" : "default"}>
                  <Gauge className="h-4 w-4" />
                  <AlertTitle>{liveCompanyRequirement.selected.companyName} için gerekli süre karşılaştırması</AlertTitle>
                  <AlertDescription>
                    Gerekli: {liveCompanyRequirement.required} dk • Mevcut aktif atama: {liveCompanyRequirement.currentAssigned} dk • Bu kayıtla toplam: {liveCompanyRequirement.totalProjected} dk • Kalan fark: {liveCompanyRequirement.gap} dk
                  </AlertDescription>
                </Alert>
              </div>
            ) : null}
            {livePersonnelCapacity ? (
              <div className="space-y-1.5 md:col-span-2">
                <Alert variant={livePersonnelCapacity.exceeded ? "destructive" : "default"}>
                  <Gauge className="h-4 w-4" />
                  <AlertTitle>{livePersonnelCapacity.selected.full_name} için canlı kapasite görünümü</AlertTitle>
                  <AlertDescription>
                    Mevcut yük: {livePersonnelCapacity.currentAssigned} dk • Bu atama ile toplam: {livePersonnelCapacity.totalProjected} dk / {livePersonnelCapacity.selected.monthly_capacity_minutes} dk • Kalan: {livePersonnelCapacity.remaining} dk
                  </AlertDescription>
                </Alert>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label>Başlangıç tarihi</Label>
              <Input type="date" value={form.startDate} onChange={(e) => setForm((prev) => ({ ...prev, startDate: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Bitiş tarihi</Label>
              <Input type="date" value={form.endDate} onChange={(e) => setForm((prev) => ({ ...prev, endDate: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Durum</Label>
              <Select value={form.status} onValueChange={(value) => setForm((prev) => ({ ...prev, status: value as AssignmentFormState["status"] }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Aktif</SelectItem>
                  <SelectItem value="passive">Pasif</SelectItem>
                  <SelectItem value="completed">Tamamlandı</SelectItem>
                  <SelectItem value="cancelled">İptal</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label>Notlar</Label>
              <Textarea value={form.notes} onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))} rows={2} />
            </div>
            </div>
          </div>
          <DialogFooter className="border-t border-slate-800 bg-slate-950 px-5 py-3">
            <Button
              variant="outline"
              onClick={() => {
                setDialogOpen(false);
                setEditing(null);
                setForm(buildFreshAssignmentForm());
                clearAssignmentDraft();
              }}
            >
              Vazgeç
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving || livePersonnelCapacity?.exceeded}>
              {saving ? "Kaydediliyor..." : editing ? "Güncelle" : "Kaydet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}



