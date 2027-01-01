import { KpiCard, PageHeader } from "@/components/ui/industrial";
import { ErrorState } from "@/components/ui/state";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Activity, Download, FileUp, HeartPulse, Plus, RefreshCcw, Search, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  createHealthSurveillanceTasks,
  deleteHealthSurveillanceFile,
  deleteHealthSurveillanceRecord,
  getHealthSurveillanceFileDownloadUrl,
  listHealthEmployeeOptions,
  listHealthSurveillanceFiles,
  listHealthSurveillanceRecords,
  listHealthSurveillanceRecordsPage,
  type HealthEmployeeOption,
  type HealthExamType,
  type HealthResultStatus,
  type HealthSurveillanceFileRecord,
  type HealthSurveillanceInput,
  type HealthSurveillanceRecord,
  type HealthWorkflowStatus,
  upsertHealthSurveillanceRecord,
  uploadHealthSurveillanceFile,
} from "@/lib/healthSurveillanceOperations";
import { useRouteOverlayCleanup } from "@/hooks/useRouteOverlayCleanup";
import { readPageSessionCache, writePageSessionCache } from "@/lib/pageSessionCache";
import Ek2MedicalExamForm from "@/pages/Ek2MedicalExamForm";

type FormState = {
  employeeId: string;
  companyId: string;
  examType: HealthExamType;
  examDate: string;
  nextExamDate: string;
  physicianName: string;
  resultStatus: HealthResultStatus;
  status: HealthWorkflowStatus;
  restrictions: string;
  summary: string;
  notes: string;
};

type FileFormState = {
  reportDate: string;
  fileSummary: string;
  file: File | null;
};

const emptyForm: FormState = {
  employeeId: "",
  companyId: "",
  examType: "periodic",
  examDate: new Date().toISOString().slice(0, 10),
  nextExamDate: "",
  physicianName: "",
  resultStatus: "pending",
  status: "active",
  restrictions: "",
  summary: "",
  notes: "",
};

const emptyFileForm: FileFormState = {
  reportDate: new Date().toISOString().slice(0, 10),
  fileSummary: "",
  file: null,
};
const HEALTH_CACHE_TTL = 5 * 60 * 1000;
const HEALTH_RECORDS_PAGE_SIZE = 10;

const examTypeLabel: Record<HealthExamType, string> = {
  pre_employment: "İşe giriş",
  periodic: "Periyodik",
  return_to_work: "İşe dönüş",
  special: "Özel durum",
};

const resultLabel: Record<HealthResultStatus, string> = {
  fit: "Uygun",
  conditional_fit: "Şartlı uygun",
  unfit: "Uygun değil",
  pending: "Beklemede",
};

const statusLabel: Record<HealthWorkflowStatus, string> = {
  active: "Aktif",
  warning: "Yaklaşıyor",
  overdue: "Gecikti",
  completed: "Tamamlandı",
  archived: "Arşiv",
};

const statusClass: Record<HealthWorkflowStatus, string> = {
  active: "border-sky-400/20 bg-sky-500/15 text-sky-200",
  warning: "border-amber-400/20 bg-amber-500/15 text-amber-200",
  overdue: "border-red-400/20 bg-red-500/15 text-red-200",
  completed: "border-emerald-400/20 bg-emerald-500/15 text-emerald-200",
  archived: "border-slate-400/20 bg-slate-500/15 text-slate-200",
};

const resultClass: Record<HealthResultStatus, string> = {
  fit: "border-emerald-400/20 bg-emerald-500/15 text-emerald-200",
  conditional_fit: "border-amber-400/20 bg-amber-500/15 text-amber-200",
  unfit: "border-red-400/20 bg-red-500/15 text-red-200",
  pending: "border-slate-400/20 bg-slate-500/15 text-slate-200",
};

const formatDate = (value: string | null) => (value ? new Date(value).toLocaleDateString("tr-TR") : "-");

function HealthSurveillanceList() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const employeeParam = searchParams.get("employeeId") || "ALL";

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [taskRefreshing, setTaskRefreshing] = useState(false);
  const [records, setRecords] = useState<HealthSurveillanceRecord[]>([]);
  const [employees, setEmployees] = useState<HealthEmployeeOption[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [fileDialogOpen, setFileDialogOpen] = useState(false);
  const [editing, setEditing] = useState<HealthSurveillanceRecord | null>(null);
  const [fileTarget, setFileTarget] = useState<HealthSurveillanceRecord | null>(null);
  const [fileRows, setFileRows] = useState<HealthSurveillanceFileRecord[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [fileForm, setFileForm] = useState<FileFormState>(emptyFileForm);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<HealthWorkflowStatus | "ALL">("ALL");
  const [employeeFilter, setEmployeeFilter] = useState<string>(employeeParam);
  const [recordsPage, setRecordsPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const loadData = async (silent = false) => {
    if (!user?.id) return;
    const cacheKey = `health-surveillance:${user.id}`;
    const cached = readPageSessionCache<{
      records: HealthSurveillanceRecord[];
      employees: HealthEmployeeOption[];
      totalCount: number;
    }>(cacheKey, HEALTH_CACHE_TTL);

    if (cached && !silent) {
      setRecords(cached.records);
      setEmployees(cached.employees);
      setTotalCount(cached.totalCount);
      setLoading(false);
    }
    if (!silent) setLoading(true);
    setLoadFailed(false);
    try {
      const [recordRows, employeeRows] = await Promise.all([
        listHealthSurveillanceRecordsPage(user.id, {
          page: recordsPage,
          pageSize: HEALTH_RECORDS_PAGE_SIZE,
          status: statusFilter,
          employeeId: employeeFilter,
          search,
        }),
        listHealthEmployeeOptions(),
      ]);
      setRecords(recordRows.rows);
      setEmployees(employeeRows);
      setTotalCount(recordRows.count);
      writePageSessionCache(cacheKey, {
        records: recordRows.rows,
        employees: employeeRows,
        totalCount: recordRows.count,
      });
    } catch (error) {
      setLoadFailed(true);
      toast.error("Sağlık gözetimi verileri yüklenemedi");
    } finally {
      setLoading(false);
      setTaskRefreshing(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [user?.id, recordsPage, search, statusFilter, employeeFilter]);

  useEffect(() => {
    setEmployeeFilter(employeeParam);
  }, [employeeParam]);

  useEffect(() => {
    setRecordsPage(1);
  }, [search, statusFilter, employeeFilter]);

  useRouteOverlayCleanup(() => {
    setDialogOpen(false);
    setFileDialogOpen(false);
  });

  const stats = useMemo(() => ({
    total: records.length,
    warning: records.filter((item) => item.status === "warning").length,
    overdue: records.filter((item) => item.status === "overdue").length,
    pending: records.filter((item) => item.result_status === "pending").length,
  }), [records]);
  const recordsTotalPages = Math.max(1, Math.ceil(totalCount / HEALTH_RECORDS_PAGE_SIZE));

  useEffect(() => {
    if (recordsPage > recordsTotalPages) setRecordsPage(recordsTotalPages);
  }, [recordsPage, recordsTotalPages]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, employeeId: employeeFilter !== "ALL" ? employeeFilter : "" });
    setDialogOpen(true);
  };

  const openEdit = (record: HealthSurveillanceRecord) => {
    setEditing(record);
    setForm({
      employeeId: record.employee_id,
      companyId: record.company_id || "",
      examType: record.exam_type,
      examDate: record.exam_date,
      nextExamDate: record.next_exam_date || "",
      physicianName: record.physician_name || "",
      resultStatus: record.result_status,
      status: record.status,
      restrictions: record.restrictions || "",
      summary: record.summary || "",
      notes: record.notes || "",
    });
    setDialogOpen(true);
  };

  const openFiles = async (record: HealthSurveillanceRecord) => {
    setFileTarget(record);
    setFileForm(emptyFileForm);
    setFileDialogOpen(true);
    try {
      setFileRows(await listHealthSurveillanceFiles(record.id));
    } catch {
      toast.error("Sağlık dosyaları yüklenemedi");
    }
  };

  const handleSave = async () => {
    if (!user?.id) return;
    if (!form.employeeId || !form.examDate) {
      toast.error("Çalışan ve muayene tarihi zorunludur");
      return;
    }
    if (form.nextExamDate && form.nextExamDate < form.examDate) {
      toast.error("Sonraki muayene tarihi muayene tarihinden önce olamaz");
      return;
    }

    const selectedEmployee = employees.find((item) => item.id === form.employeeId);
    setSaving(true);
    try {
      const payload: HealthSurveillanceInput = {
        employeeId: form.employeeId,
        companyId: form.companyId || selectedEmployee?.companyId || null,
        examType: form.examType,
        examDate: form.examDate,
        nextExamDate: form.nextExamDate || null,
        physicianName: form.physicianName,
        resultStatus: form.resultStatus,
        status: form.status,
        restrictions: form.restrictions,
        summary: form.summary,
        notes: form.notes,
      };
      await upsertHealthSurveillanceRecord(user.id, payload, editing?.id);
      toast.success(editing ? "Sağlık kaydı güncellendi" : "Sağlık kaydı eklendi");
      setDialogOpen(false);
      setForm(emptyForm);
      await loadData(true);
    } catch (error) {
      console.error(error);
      toast.error("Sağlık kaydı kaydedilemedi");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (record: HealthSurveillanceRecord) => {
    if (!window.confirm("Bu sağlık gözetimi kaydını silmek istediğine emin misin?")) return;
    try {
      await deleteHealthSurveillanceRecord(record.id);
      toast.success("Sağlık kaydı silindi");
      await loadData(true);
    } catch {
      toast.error("Sağlık kaydı silinemedi");
    }
  };

  const handleUpload = async () => {
    if (!user?.id || !fileTarget) return;
    if (!fileForm.file || !fileForm.reportDate) {
      toast.error("Dosya ve rapor tarihi zorunludur");
      return;
    }
    setUploading(true);
    try {
      await uploadHealthSurveillanceFile(user.id, fileTarget.id, fileForm.file, fileForm.reportDate, fileForm.fileSummary);
      setFileRows(await listHealthSurveillanceFiles(fileTarget.id));
      setFileForm(emptyFileForm);
      toast.success("Sağlık dosyası yüklendi");
    } catch (error) {
      console.error(error);
      toast.error("Sağlık dosyası yüklenemedi");
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadFile = async (file: HealthSurveillanceFileRecord) => {
    try {
      const url = await getHealthSurveillanceFileDownloadUrl(file.file_path);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Dosya indirilemedi");
    }
  };

  const handleDeleteFile = async (file: HealthSurveillanceFileRecord) => {
    if (!window.confirm("Bu sağlık dosyasını silmek istediğine emin misin?")) return;
    try {
      await deleteHealthSurveillanceFile(file);
      if (fileTarget) setFileRows(await listHealthSurveillanceFiles(fileTarget.id));
      toast.success("Sağlık dosyası silindi");
    } catch {
      toast.error("Sağlık dosyası silinemedi");
    }
  };

  const refreshTasks = async () => {
    if (!user?.id) return;
    setTaskRefreshing(true);
    try {
      const result = await createHealthSurveillanceTasks(user.id, records, employees);
      toast.success("Görev taraması tamamlandı", { description: `${result.created} yeni görev, ${result.skipped} atlanan kayıt` });
    } catch {
      toast.error("Sağlık görevleri üretilemedi");
    } finally {
      setTaskRefreshing(false);
    }
  };

  return (
    <div className="ohs-page theme-page-readable ohs-list min-w-0 space-y-4 pb-6">
      <PageHeader title="Sağlık Gözetimi" description="Muayene kayıtları ve takip tarihleri" actions={
        <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-2" onClick={refreshTasks} disabled={taskRefreshing}>
              <RefreshCcw className={`h-4 w-4 ${taskRefreshing ? "animate-spin" : ""}`} />
              Görevleri yenile
            </Button>
            <Button className="gap-2" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Yeni sağlık kaydı
            </Button>
          </div>
      } />
      {loadFailed ? <ErrorState title="Kayıtlar yüklenemedi" onRetry={() => void loadData()} /> : loading ? <p role="status">Kayıtlar yükleniyor…</p> : (
        <section aria-label="Kayıt özeti" className="ohs-metrics">
          <KpiCard title="Filtreli toplam" icon={Activity} value={totalCount} />
          <KpiCard title="Yaklaşan" icon={RefreshCcw} value={stats.warning} subtitle="Bu sayfada" tone="warning" />
          <KpiCard title="Geciken" icon={RefreshCcw} value={stats.overdue} subtitle="Bu sayfada" tone="danger" />
          <KpiCard title="Sonuç bekleyen" icon={HeartPulse} value={stats.pending} subtitle="Bu sayfada" />
        </section>
      )}

      <Card className="border-border bg-card">
        <CardHeader className="gap-4">
          <div>
            <CardTitle className="text-foreground">Sağlık kayıtları</CardTitle>
            <CardDescription>Kayıtları çalışan, durum ve arama alanı ile daraltın. Detaya girmeden kritik bilgileri görün.</CardDescription>
          </div>
          <div className="grid gap-3 lg:grid-cols-[1.2fr_0.9fr_0.9fr]">
            <div className="relative">
              <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Çalışan, firma veya hekim ara" className="pl-9" aria-label="Kayıt ara" />
            </div>
            <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as HealthWorkflowStatus | 'ALL')}>
              <SelectTrigger aria-label="Durum"><SelectValue placeholder="Durum" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tüm durumlar</SelectItem>
                <SelectItem value="active">Aktif</SelectItem>
                <SelectItem value="warning">Yaklaşıyor</SelectItem>
                <SelectItem value="overdue">Gecikti</SelectItem>
                <SelectItem value="completed">Tamamlandı</SelectItem>
                <SelectItem value="archived">Arşiv</SelectItem>
              </SelectContent>
            </Select>
            <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
              <SelectTrigger aria-label="Çalışan filtresi"><SelectValue placeholder="Çalışan" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tüm çalışanlar</SelectItem>
                {employees.map((employee) => (<SelectItem key={employee.id} value={employee.id}>{employee.fullName}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <Table className="min-w-[680px] ohs-table">
            <TableHeader>
              <TableRow>
                <TableHead>Çalışan</TableHead>
                <TableHead>Muayene</TableHead>
                <TableHead>Sonraki tarih</TableHead>
                <TableHead>Sonuç</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead>İşlem</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">Kayıtlar yükleniyor...</TableCell></TableRow>
              ) : loadFailed ? (
                <TableRow><TableCell colSpan={6}>Kayıtlar alınamadı.</TableCell></TableRow>
              ) : records.length > 0 ? (
                records.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium text-white">{`${record.employee?.first_name || ""} ${record.employee?.last_name || ""}`.trim() || record.employee?.full_name || employees.find((item) => item.id === record.employee_id)?.fullName || "Çalışan"}</p>
                        <p className="text-xs text-slate-400">{record.company?.name || '-'}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <p>{examTypeLabel[record.exam_type]}</p>
                        <p className="text-xs text-slate-400">Muayene: {formatDate(record.exam_date)}</p>
                      </div>
                    </TableCell>
                    <TableCell>{formatDate(record.next_exam_date)}</TableCell>
                    <TableCell><Badge variant="outline" className={resultClass[record.result_status]}>{resultLabel[record.result_status]}</Badge></TableCell>
                    <TableCell><Badge variant="outline" className={statusClass[record.status]}>{statusLabel[record.status]}</Badge></TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" className="gap-2" onClick={() => void openFiles(record)}><FileUp className="h-4 w-4" />Dosyalar</Button>
                        <Button size="sm" variant="outline" className="gap-2" onClick={() => openEdit(record)}><Activity className="h-4 w-4" />Düzenle</Button>
                        <Button size="sm" variant="outline" className="gap-2" onClick={() => void handleDelete(record)}><Trash2 className="h-4 w-4" />Sil</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">Eşleşen sağlık gözetimi kaydı bulunamadı.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
          {totalCount > HEALTH_RECORDS_PAGE_SIZE ? (
            <div className="mt-4 flex items-center justify-between text-sm text-slate-400">
              <span>Sayfa {recordsPage} / {recordsTotalPages}</span>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setRecordsPage((page) => Math.max(1, page - 1))} disabled={recordsPage === 1}>Önceki</Button>
                <Button variant="outline" size="sm" onClick={() => setRecordsPage((page) => Math.min(recordsTotalPages, page + 1))} disabled={recordsPage === recordsTotalPages}>Sonraki</Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="ohs-dialog theme-page-readable flex max-h-[90dvh] flex-col overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Sağlık kaydını düzenle" : "Yeni sağlık gözetimi kaydı"}</DialogTitle>
            <DialogDescription>Gerekli olan minimum alanlarla muayene akışını kaydedin. İleri tıbbi detayları sisteme yüklemek zorunda değilsiniz.</DialogDescription>
          </DialogHeader>
          <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto py-1 pr-1 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="health-field-1">Çalışan</Label>
              <Select value={form.employeeId} onValueChange={(value) => {
                const selected = employees.find((item) => item.id === value);
                setForm((prev) => ({ ...prev, employeeId: value, companyId: selected?.companyId || prev.companyId }));
              }}>
                <SelectTrigger id="health-field-1"><SelectValue placeholder="Çalışan seçin" /></SelectTrigger>
                <SelectContent>{employees.map((employee) => (<SelectItem key={employee.id} value={employee.id}>{employee.fullName}</SelectItem>))}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="health-field-2">Muayene türü</Label>
              <Select value={form.examType} onValueChange={(value) => setForm((prev) => ({ ...prev, examType: value as HealthExamType }))}>
                <SelectTrigger id="health-field-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pre_employment">İşe giriş</SelectItem>
                  <SelectItem value="periodic">Periyodik</SelectItem>
                  <SelectItem value="return_to_work">İşe dönüş</SelectItem>
                  <SelectItem value="special">Özel durum</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label htmlFor="health-field-3">Muayene tarihi</Label><Input id="health-field-3" type="date" value={form.examDate} onChange={(e) => setForm((prev) => ({ ...prev, examDate: e.target.value }))} /></div>
            <div className="space-y-2"><Label htmlFor="health-field-4">Sonraki muayene tarihi</Label><Input id="health-field-4" type="date" value={form.nextExamDate} onChange={(e) => setForm((prev) => ({ ...prev, nextExamDate: e.target.value }))} /></div>
            <div className="space-y-2"><Label htmlFor="health-field-5">İşyeri hekimi</Label><Input id="health-field-5" value={form.physicianName} onChange={(e) => setForm((prev) => ({ ...prev, physicianName: e.target.value }))} /></div>
            <div className="space-y-2">
              <Label htmlFor="health-field-6">Sonuç</Label>
              <Select value={form.resultStatus} onValueChange={(value) => setForm((prev) => ({ ...prev, resultStatus: value as HealthResultStatus }))}>
                <SelectTrigger id="health-field-6"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="fit">Uygun</SelectItem>
                  <SelectItem value="conditional_fit">Şartlı uygun</SelectItem>
                  <SelectItem value="unfit">Uygun değil</SelectItem>
                  <SelectItem value="pending">Beklemede</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="health-field-7">Takip durumu</Label>
              <Select value={form.status} onValueChange={(value) => setForm((prev) => ({ ...prev, status: value as HealthWorkflowStatus }))}>
                <SelectTrigger id="health-field-7"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Aktif</SelectItem>
                  <SelectItem value="warning">Yaklaşıyor</SelectItem>
                  <SelectItem value="overdue">Gecikti</SelectItem>
                  <SelectItem value="completed">Tamamlandı</SelectItem>
                  <SelectItem value="archived">Arşiv</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label htmlFor="health-field-8">Kısıt / öneri</Label><Input id="health-field-8" value={form.restrictions} onChange={(e) => setForm((prev) => ({ ...prev, restrictions: e.target.value }))} /></div>
            <div className="space-y-2 md:col-span-2"><Label htmlFor="health-field-9">Kısa özet</Label><Textarea id="health-field-9" rows={3} value={form.summary} onChange={(e) => setForm((prev) => ({ ...prev, summary: e.target.value }))} /></div>
            <div className="space-y-2 md:col-span-2"><Label htmlFor="health-field-10">Notlar</Label><Textarea id="health-field-10" rows={4} value={form.notes} onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Vazgeç</Button>
            <Button onClick={() => void handleSave()} disabled={saving} className="gap-2"><ShieldCheck className="mr-2 h-4 w-4" />{saving ? "Kaydediliyor..." : editing ? "Güncelle" : "Kaydet"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={fileDialogOpen} onOpenChange={setFileDialogOpen}>
        <DialogContent className="ohs-dialog theme-page-readable flex max-h-[90dvh] flex-col overflow-y-auto sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Sağlık dosyaları</DialogTitle>
            <DialogDescription>{fileTarget ? `${fileTarget.employee?.first_name || ''} ${fileTarget.employee?.last_name || ''}`.trim() : 'Çalışan'} için muayene formu, rapor veya destekleyici dosya yükleyin.</DialogDescription>
          </DialogHeader>
          <div className="grid min-h-0 gap-6 overflow-y-auto py-1 lg:grid-cols-[0.9fr_1.1fr]">
            <Card className="border-border bg-card">
              <CardHeader><CardTitle className="text-base text-white">Yeni dosya</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2"><Label htmlFor="health-field-11">Rapor tarihi</Label><Input id="health-field-11" type="date" value={fileForm.reportDate} onChange={(e) => setFileForm((prev) => ({ ...prev, reportDate: e.target.value }))} /></div>
                <div className="space-y-2"><Label htmlFor="health-field-12">Dosya</Label><Input id="health-field-12" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" onChange={(e) => setFileForm((prev) => ({ ...prev, file: e.target.files?.[0] || null }))} /></div>
                <div className="space-y-2"><Label htmlFor="health-field-13">Kısa açıklama</Label><Textarea id="health-field-13" rows={4} value={fileForm.fileSummary} onChange={(e) => setFileForm((prev) => ({ ...prev, fileSummary: e.target.value }))} /></div>
                <Button onClick={() => void handleUpload()} disabled={uploading} className="w-full bg-emerald-600 hover:bg-emerald-700"><FileUp className="mr-2 h-4 w-4" />{uploading ? 'Yükleniyor...' : 'Dosyayı yükle'}</Button>
              </CardContent>
            </Card>
            <Card className="border-border bg-card">
              <CardHeader><CardTitle className="text-base text-white">Yüklenen dosyalar</CardTitle></CardHeader>
              <CardContent>
                <Table className="min-w-[680px] ohs-table">
                  <TableHeader><TableRow><TableHead>Tarih</TableHead><TableHead>Dosya</TableHead><TableHead>Özet</TableHead><TableHead>İşlem</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {fileRows.length > 0 ? fileRows.map((file) => (
                      <TableRow key={file.id}>
                        <TableCell>{formatDate(file.report_date)}</TableCell>
                        <TableCell>{file.file_name}</TableCell>
                        <TableCell className="max-w-[220px] truncate">{file.file_summary || '-'}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" onClick={() => void handleDownloadFile(file)}><Download className="h-4 w-4" /></Button>
                            <Button size="sm" variant="outline" onClick={() => void handleDeleteFile(file)}><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )) : <TableRow><TableCell colSpan={4} className="h-24 text-center text-slate-400">Bu kayıt için henüz sağlık dosyası yüklenmedi.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function HealthSurveillance() {
  const [searchParams] = useSearchParams();
  if (searchParams.get("form") === "ek2") {
    return <Ek2MedicalExamForm />;
  }
  return <HealthSurveillanceList />;
}

