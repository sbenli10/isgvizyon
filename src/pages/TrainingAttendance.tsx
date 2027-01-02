import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  Award,
  Building2,
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  History,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { PageHeader, SectionHeader } from "@/components/ui/industrial";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import type { Company, Employee } from "@/types/companies";
import {
  createClientId,
  createEmptyTrainingRecord,
  createTrainingDaysFromPreset,
  deleteTrainingRecord,
  downloadTrainingExcelTemplate,
  employeeToParticipant,
  exportTrainingParticipantsToExcel,
  generateTrainingAttendancePdf,
  getRecommendedTrainingDayCount,
  getTrainingDayDurationMinutes,
  getTrainingHoursForHazardClass,
  loadCompanyEmployees,
  loadTrainingCompanies,
  loadTrainingHistory,
  loadTrainingRecord,
  manualTrainingTitle,
  maskNationalId,
  parseTrainingParticipantsExcel,
  participantKey,
  redistributeTrainingDays,
  setTrainingStartDate,
  saveTrainingRecord,
  topicCatalog,
  trainingTitleOptions,
  validateTrainingForPdf,
  type AttendanceStatus,
  type CertificateStatus,
  type ParticipantSource,
  type SignatureStatus,
  type TrainingAttendanceRecord,
  type TrainingHistoryItem,
  type TrainingParticipant,
  type TrainingTopic,
} from "@/lib/trainingAttendance";
import { getUserFacingErrorDescription } from "@/lib/userFacingError";

const trainingTypes = ["İlk eğitim", "Yenileme", "İlave eğitim", "İşe başlama", "Uzaktan eğitim", "Diğer"];
const methods = ["Yüz yüze", "Çevrim içi", "Hibrit"];
const durations = [1, 2, 4, 6, 8, 12, 16];
const attendanceStatuses: AttendanceStatus[] = ["Katıldı", "Katılmadı", "Kısmi katılım", "Mazeretli"];
const signatureStatuses: SignatureStatus[] = ["Bekliyor", "İmzalandı", "Dijital onay", "Uygulanamaz"];
const certificateStatuses: CertificateStatus[] = ["Bekliyor", "Oluşturuldu", "Aktarıldı"];

const emptyExternal = (): TrainingParticipant => ({
  id: createClientId("external"),
  source: "Harici",
  fullName: "",
  nationalId: "",
  jobTitle: "",
  department: "",
  phone: "",
  email: "",
  companyName: "",
  attendanceStatus: "Katıldı",
  signatureStatus: "Bekliyor",
  certificateStatus: "Bekliyor",
});

function companyDisplayName(company: Company) {
  return company.company_name || (company as unknown as { name?: string }).name || "Firma";
}

function companyAddress(company?: Company | null) {
  return [company?.address, company?.district, company?.city].filter(Boolean).join(", ");
}

function uniqueParticipants(items: TrainingParticipant[]) {
  const seen = new Set<string>();
  return items.filter((participant) => {
    const key = participantKey(participant);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function statusBadgeVariant(status: TrainingAttendanceRecord["status"]) {
  if (status === "Kaydedildi" || status === "PDF hazır") return "bg-emerald-500/12 text-emerald-200 border-emerald-400/25";
  if (status === "Eksik bilgi var") return "bg-amber-500/12 text-amber-200 border-amber-400/25";
  return "bg-slate-500/12 text-slate-200 border-slate-400/20";
}

export default function TrainingAttendance() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [record, setRecord] = useState<TrainingAttendanceRecord>(() => createEmptyTrainingRecord(profile || undefined));
  const [companies, setCompanies] = useState<Company[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [external, setExternal] = useState<TrainingParticipant>(() => emptyExternal());
  const [externalError, setExternalError] = useState("");
  const [topicSearch, setTopicSearch] = useState("");
  const [history, setHistory] = useState<TrainingHistoryItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [excelDialogOpen, setExcelDialogOpen] = useState(false);
  const [excelImport, setExcelImport] = useState<Awaited<ReturnType<typeof parseTrainingParticipantsExcel>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const selectedCompany = useMemo(
    () => companies.find((company) => company.id === record.companyId) || null,
    [companies, record.companyId],
  );
  const selectedHazardClass = selectedCompany?.hazard_class || null;
  const requiredTrainingHours = getTrainingHoursForHazardClass(selectedHazardClass);
  const recommendedDayCount = getRecommendedTrainingDayCount(selectedHazardClass);

  const departments = useMemo(
    () => Array.from(new Set(employees.map((employee) => employee.department).filter(Boolean))) as string[],
    [employees],
  );

  const filteredEmployees = useMemo(() => {
    const term = employeeSearch.trim().toLocaleLowerCase("tr-TR");
    return employees.filter((employee) => {
      const fullName = `${employee.full_name || ""} ${employee.first_name || ""} ${employee.last_name || ""}`.toLocaleLowerCase("tr-TR");
      const matchesTerm =
        !term ||
        fullName.includes(term) ||
        (employee.job_title || "").toLocaleLowerCase("tr-TR").includes(term) ||
        (employee.department || "").toLocaleLowerCase("tr-TR").includes(term);
      const matchesDepartment = departmentFilter === "ALL" || employee.department === departmentFilter;
      return matchesTerm && matchesDepartment;
    });
  }, [departmentFilter, employeeSearch, employees]);

  const selectedTopicMinutes = record.days.reduce(
    (sum, day) => sum + day.topics.reduce((topicSum, topic) => topicSum + Number(topic.durationMinutes || 0), 0),
    0,
  );
  const expectedMinutes = Number(record.durationHours || 0) * 60;
  const durationMismatch = selectedTopicMinutes !== expectedMinutes;
  const selectedTrainingTitleValue = trainingTitleOptions.includes(record.title) ? record.title : manualTrainingTitle;

  const patchRecord = (patch: Partial<TrainingAttendanceRecord>) => {
    setDirty(true);
    setRecord((current) => ({ ...current, ...patch }));
  };

  const handleTrainingTitleChange = (title: string) => {
    if (title === manualTrainingTitle) {
      patchRecord({ title: "" });
      return;
    }

    const trainerName = record.trainerNames[0] || "";
    patchRecord({
      title,
      days: createTrainingDaysFromPreset(
        title,
        record.trainingDate,
        trainerName,
        record.location,
        record.durationHours,
        record.days.length,
      ),
    });
  };

  const loadBaseData = async () => {
    setLoading(true);
    try {
      const companyRows = await loadTrainingCompanies();
      setCompanies(companyRows);
    } catch (error) {
      toast.error(getUserFacingErrorDescription(error));
    }

    try {
      setHistory(await loadTrainingHistory());
    } catch {
      setHistory([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBaseData();
  }, []);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const handleCompanyChange = async (companyId: string) => {
    if (record.participants.length && record.companyId !== companyId) {
      const confirmed = window.confirm("Firma değişirse mevcut katılımcı listeniz temizlenecek. Devam edilsin mi?");
      if (!confirmed) return;
    }

    const company = companies.find((item) => item.id === companyId);
    const durationHours = getTrainingHoursForHazardClass(company?.hazard_class);
    const dayCount = getRecommendedTrainingDayCount(company?.hazard_class);
    patchRecord({
      companyId,
      companyName: company ? companyDisplayName(company) : "",
      location: company ? companyAddress(company) : "",
      durationHours,
      days: redistributeTrainingDays(record.days, dayCount, durationHours, record.trainingDate, record.trainerNames[0] || ""),
      participants: [],
    });
    setSelectedEmployeeIds([]);

    try {
      setEmployees(await loadCompanyEmployees(companyId));
    } catch (error) {
      toast.error(getUserFacingErrorDescription(error));
      setEmployees([]);
    }
  };

  const addParticipants = (items: TrainingParticipant[]) => {
    const merged = uniqueParticipants([...record.participants, ...items]);
    const skipped = record.participants.length + items.length - merged.length;
    patchRecord({ participants: merged });
    if (skipped > 0) toast.info(`${skipped} tekrar eden katılımcı listeye eklenmedi.`);
  };

  const addSelectedEmployees = () => {
    if (!selectedCompany) {
      toast.warning("Önce firma seçin.");
      return;
    }
    const selected = employees
      .filter((employee) => selectedEmployeeIds.includes(employee.id))
      .map((employee) => employeeToParticipant(employee, companyDisplayName(selectedCompany)));
    if (!selected.length) {
      toast.info("Katılımcı eklemek için çalışan seçin.");
      return;
    }
    addParticipants(selected);
    setSelectedEmployeeIds([]);
  };

  const addExternalParticipant = () => {
    const fullName = external.fullName.trim();
    const nationalId = external.nationalId.replace(/\D/g, "");
    if (!fullName) {
      setExternalError("Ad Soyad zorunlu.");
      return;
    }
    if (nationalId && nationalId.length !== 11) {
      setExternalError("TC Kimlik No girilecekse 11 hane olmalı.");
      return;
    }
    const next = { ...external, fullName, nationalId, companyName: external.companyName || record.companyName };
    const exists = record.participants.some((participant) => participantKey(participant) === participantKey(next));
    if (exists) {
      setExternalError("Bu katılımcı zaten listede.");
      return;
    }
    addParticipants([next]);
    setExternal(emptyExternal());
    setExternalError("");
  };

  const updateParticipant = (id: string, patch: Partial<TrainingParticipant>) => {
    patchRecord({
      participants: record.participants.map((participant) =>
        participant.id === id ? { ...participant, ...patch } : participant,
      ),
    });
  };

  const removeParticipant = (id: string) => {
    patchRecord({ participants: record.participants.filter((participant) => participant.id !== id) });
  };

  const moveParticipant = (index: number, direction: -1 | 1) => {
    const next = [...record.participants];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    patchRecord({ participants: next });
  };

  const updateDay = (dayId: string, patch: Partial<Omit<TrainingAttendanceRecord["days"][number], "topics">>) => {
    patchRecord({
      days: record.days.map((day) => (day.id === dayId ? { ...day, ...patch } : day)),
    });
  };

  const updateTopic = (dayId: string, topicId: string, patch: Partial<TrainingTopic>) => {
    patchRecord({
      days: record.days.map((day) =>
        day.id === dayId
          ? { ...day, topics: day.topics.map((topic) => (topic.id === topicId ? { ...topic, ...patch } : topic)) }
          : day,
      ),
    });
  };

  const addTopic = (dayId: string, category: string, title: string) => {
    patchRecord({
      days: record.days.map((day) =>
        day.id === dayId
          ? {
              ...day,
              topics: [
                ...day.topics,
                {
                  id: createClientId("topic"),
                  category,
                  title,
                  durationMinutes: 30,
                  trainerName: day.trainerName,
                  description: "",
                  isRequired: true,
                },
              ],
            }
          : day,
      ),
    });
  };

  const removeTopic = (dayId: string, topicId: string) => {
    patchRecord({
      days: record.days.map((day) =>
        day.id === dayId ? { ...day, topics: day.topics.filter((topic) => topic.id !== topicId) } : day,
      ),
    });
  };

  const moveTopic = (dayId: string, index: number, direction: -1 | 1) => {
    patchRecord({
      days: record.days.map((day) => {
        if (day.id !== dayId) return day;
        const next = [...day.topics];
        const target = index + direction;
        if (target < 0 || target >= next.length) return day;
        [next[index], next[target]] = [next[target], next[index]];
        return { ...day, topics: next };
      }),
    });
  };

  const saveRecord = async (status: TrainingAttendanceRecord["status"] = "Kaydedildi") => {
    if (!user?.id) {
      toast.error("Kayıt için oturum bulunamadı.");
      return null;
    }
    setSaving(true);
    try {
      const saved = await saveTrainingRecord({ ...record, status }, user.id, profile?.organization_id || null);
      setRecord(saved);
      setDirty(false);
      setHistory(await loadTrainingHistory());
      toast.success("Eğitim katılım kaydı kaydedildi.");
      return saved;
    } catch (error) {
      toast.error(getUserFacingErrorDescription(error));
      return null;
    } finally {
      setSaving(false);
    }
  };

  const previewPdf = async () => {
    const errors = validateTrainingForPdf(record);
    if (errors.length) {
      toast.error(errors[0]);
      patchRecord({ status: "Eksik bilgi var" });
      return;
    }
    const url = await generateTrainingAttendancePdf(record, false);
    setPreviewUrl(String(url));
    setPreviewOpen(true);
    patchRecord({ status: "PDF hazır" });
  };

  const downloadWord = async () => {
    const errors = validateTrainingForPdf(record);
    if (errors.length) {
      toast.error(errors[0]);
      patchRecord({ status: "Eksik bilgi var" });
      return;
    }

    try {
      const { generateTrainingAttendanceWord } = await import("@/lib/trainingAttendanceWordExport");
      await generateTrainingAttendanceWord(record, selectedHazardClass);
      await saveRecord("Kaydedildi");
      toast.success("Eğitim katılım formu Word olarak indirildi.");
    } catch (error) {
      toast.error(getUserFacingErrorDescription(error));
    }
  };

  const handleExcelFile = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = await parseTrainingParticipantsExcel(file, record.companyName);
      setExcelImport(parsed);
      setExcelDialogOpen(true);
    } catch {
      toast.error("Excel dosyası okunamadı. Lütfen .xlsx veya .xls formatında bir dosya seçin.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const openHistoryItem = async (id?: string) => {
    if (!id) return;
    try {
      const loaded = await loadTrainingRecord(id);
      setRecord(loaded);
      setDirty(false);
      setHistoryOpen(false);
      if (loaded.companyId) setEmployees(await loadCompanyEmployees(loaded.companyId));
    } catch (error) {
      toast.error(getUserFacingErrorDescription(error));
    }
  };

  const newRecord = () => {
    if (dirty && !window.confirm("Kaydedilmemiş değişiklikler var. Yeni katılım formu açılsın mı?")) return;
    setRecord(createEmptyTrainingRecord(profile || undefined));
    setEmployees([]);
    setSelectedEmployeeIds([]);
    setDirty(false);
  };

  const sendToCertificates = async () => {
    const joined = record.participants.filter((participant) => participant.attendanceStatus === "Katıldı");
    if (!joined.length) {
      toast.warning("Sertifika için en az bir 'Katıldı' durumunda katılımcı olmalı.");
      return;
    }
    const saved = record.id ? record : await saveRecord("Kaydedildi");
    if (!saved) return;
    navigate("/dashboard/certificates", {
      state: {
        trainingAttendance: {
          trainingId: saved.id,
          title: saved.title,
          date: saved.trainingDate,
          durationHours: saved.durationHours,
          companyId: saved.companyId,
          companyName: saved.companyName,
          participants: joined.map((participant) => ({
            name: participant.fullName,
            tc_no: participant.nationalId,
            job_title: participant.jobTitle,
          })),
        },
      },
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-[520px] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="ohs-page theme-page-readable ohs-form min-w-0 space-y-4 pb-6 training-pilot">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
          <PageHeader icon={GraduationCap} title="Eğitim Katılım Formu"
            description="Eğitim bilgileri, günler ve katılımcılar"
            actions={<Badge variant="secondary">{record.status}</Badge>} />

          <div className="flex min-w-0 flex-wrap gap-2">
            <Button variant="outline" onClick={newRecord} className="gap-2">
              <Plus className="h-4 w-4" />
              Yeni Katılım
            </Button>
            <Button variant="secondary" onClick={() => void saveRecord("Kaydedildi")} disabled={saving} className="gap-2" aria-busy={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Taslağı Kaydet
            </Button>
            <Button variant="outline" onClick={() => void previewPdf()} className="gap-2">
              <Eye className="h-4 w-4" />
              PDF Önizleme
            </Button>
            <Button onClick={() => void downloadWord()} className="gap-2">
              <FileText className="h-4 w-4" />
              Word İndir
            </Button>
            <Button onClick={() => void sendToCertificates()} variant="outline" className="gap-2">
              <Award className="h-4 w-4" />
              Sertifika Oluştur
            </Button>
            <Button variant="outline" onClick={() => setHistoryOpen(true)} className="gap-2">
              <History className="h-4 w-4" />
              Geçmiş
            </Button>
          </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <main className="min-w-0 space-y-5 xl:col-span-9">
          <Card className="bg-card">
            <CardHeader>
              <SectionHeader icon={Building2} title="Firma ve Eğitim Bilgileri" />
              <CardDescription>Firma, eğitim kapsamı, eğitmen ve belge ayarlarını belirleyin.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="training-company">Firma *</Label>
                  <Select value={record.companyId} onValueChange={(value) => void handleCompanyChange(value)}>
                    <SelectTrigger id="training-company">
                      <SelectValue placeholder="Firma seçin" />
                    </SelectTrigger>
                    <SelectContent className="z-[140]">
                      {companies.map((company) => (
                        <SelectItem key={company.id} value={company.id}>
                          {companyDisplayName(company)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="training-title">Eğitim başlığı *</Label>
                  <Select value={selectedTrainingTitleValue} onValueChange={handleTrainingTitleChange}>
                    <SelectTrigger id="training-title" className="font-semibold">
                      <SelectValue placeholder="Eğitim başlığı seçin" />
                    </SelectTrigger>
                    <SelectContent className="z-[140] max-h-[420px]">
                      {trainingTitleOptions.map((title) => (
                        <SelectItem key={title} value={title}>
                          {title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedTrainingTitleValue === manualTrainingTitle && (
                    <Input
                      aria-label="Manuel eğitim başlığı"
                      value={record.title}
                      onChange={(e) => patchRecord({ title: e.target.value })}
                      placeholder="Manuel eğitim başlığını yazın"
                    />
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="training-date">Eğitim tarihi *</Label>
                  <Input id="training-date"
                    type="date"
                    value={record.trainingDate}
                    onChange={(e) =>
                      patchRecord({
                        trainingDate: e.target.value,
                        days: setTrainingStartDate(record.days, e.target.value),
                      })
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="training-duration">Eğitim süresi</Label>
                  <Select
                    value={String(record.durationHours)}
                    onValueChange={(value) => {
                      const durationHours = Number(value);
                      patchRecord({
                        durationHours,
                        days: redistributeTrainingDays(
                          record.days,
                          record.days.length,
                          durationHours,
                          record.trainingDate,
                          record.trainerNames[0] || "",
                        ),
                      });
                    }}
                  >
                    <SelectTrigger id="training-duration">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-[140]">
                      {durations.map((duration) => (
                        <SelectItem key={duration} value={String(duration)}>
                          {duration} saat
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {selectedHazardClass
                      ? `${selectedHazardClass} için temel eğitim en az ${requiredTrainingHours} ders saatidir.`
                      : "Firma seçildiğinde tehlike sınıfına göre süre otomatik belirlenir."}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>Tehlike sınıfı</Label>
                  <div className="flex h-10 items-center rounded-md border border-input bg-background px-3 text-sm font-semibold">
                    {selectedHazardClass || "Firma seçilmedi"}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Eğitimi günlere böl</Label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {([2, 3, 4] as const).map((count) => (
                      <Button
                        key={count}
                        type="button"
                        variant={record.days.length === count ? "default" : "outline"}
                        onClick={() => patchRecord({
                          days: redistributeTrainingDays(
                            record.days,
                            count,
                            record.durationHours,
                            record.trainingDate,
                            record.trainerNames[0] || "",
                          ),
                        })}
                        className="h-auto min-h-11 whitespace-normal px-2"
                      >
                        {count} gün
                      </Button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">Önerilen dağılım: {recommendedDayCount} gün</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="training-type">Eğitim türü</Label>
                  <Select value={record.trainingType} onValueChange={(value) => patchRecord({ trainingType: value })}>
                    <SelectTrigger id="training-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-[140]">
                      {trainingTypes.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="training-method">Eğitim yöntemi</Label>
                  <Select value={record.trainingMethod} onValueChange={(value) => patchRecord({ trainingMethod: value })}>
                    <SelectTrigger id="training-method">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-[140]">
                      {methods.map((method) => (
                        <SelectItem key={method} value={method}>
                          {method}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="training-trainers">Eğitmenler</Label>
                  <Input id="training-trainers"
                    value={record.trainerNames.join(", ")}
                    onChange={(e) => patchRecord({ trainerNames: e.target.value.split(",").map((item) => item.trim()).filter(Boolean) })}
                    placeholder="Virgül ile birden fazla eğitmen ekleyin"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="training-location">Eğitim yeri</Label>
                  <Input id="training-location" value={record.location} onChange={(e) => patchRecord({ location: e.target.value })} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-lg border border-border/60 bg-background/40 p-4 sm:grid-cols-2 lg:grid-cols-4">
                {Object.entries({
                  safetyExpertSignature: "İş Güvenliği Uzmanı imza alanı",
                  doctorSignature: "İşyeri Hekimi imza alanı",
                  employerSignature: "İşveren / Vekili imza alanı",
                  employeeRepresentativeSignature: "Çalışan Temsilcisi imza alanı",
                  participantSignature: "Katılımcı imza sütunu",
                  companyLogo: "Firma logosunu göster",
                  isgVizyonLogo: "İSGVizyon logosunu göster",
                  pageNumbers: "Sayfa numarası göster",
                }).map(([key, label]) => (
                  <label key={key} className="flex min-w-0 items-center gap-2 text-sm text-foreground">
                    <input
                      type="checkbox"
                      checked={Boolean(record.documentSettings[key as keyof typeof record.documentSettings])}
                      onChange={(e) =>
                        patchRecord({
                          documentSettings: { ...record.documentSettings, [key]: e.target.checked },
                        })
                      }
                      className="size-6 shrink-0 accent-primary"
                    />
                    {label}
                  </label>
                ))}
              </div>

              <div className="space-y-2">
                <Label htmlFor="training-notes">Açıklama / notlar</Label>
                <Textarea id="training-notes" value={record.description} onChange={(e) => patchRecord({ description: e.target.value })} placeholder="PDF'ye aktarılacak eğitim notu..." />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <CalendarDays className="h-5 w-5 text-violet-400" />
                    Gün Detayları ve Konu Dağılımı
                  </CardTitle>
                  <CardDescription>Konuları günlere dağıtın, süreleri ve eğitmenleri düzenleyin.</CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={durationMismatch ? "destructive" : "secondary"}>
                    {selectedTopicMinutes} / {expectedMinutes} dk
                  </Badge>
                  <Badge variant="outline">{record.days.length} gün planlandı</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {durationMismatch && (
                <div className="rounded-lg border border-warning/30 bg-card p-3 text-sm text-warning">
                  Seçilen konu süreleri toplam eğitim süresiyle uyuşmuyor. PDF oluşturabilirsiniz ancak süreyi kontrol etmeniz önerilir.
                </div>
              )}

              {record.days.map((day, dayIndex) => (
                <div key={day.id} className="min-w-0 rounded-lg border bg-secondary p-3">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="rounded-md bg-card px-3 py-1 text-sm font-semibold">
                        {dayIndex + 1}. Gün
                      </span>
                      <Input
                        type="date"
                        aria-label={`${dayIndex + 1}. gün tarihi`}
                        value={day.trainingDate}
                        onChange={(e) => updateDay(day.id, { trainingDate: e.target.value })}
                        className="h-11 w-[150px] max-w-full bg-card"
                      />
                      <div className="flex h-11 items-center rounded-md border bg-card px-3 text-sm font-semibold">
                        {Math.round((getTrainingDayDurationMinutes(day) / 60) * 10) / 10} Saat
                      </div>
                      <Input
                        type="time"
                        value={day.startTime}
                        onChange={(e) => updateDay(day.id, { startTime: e.target.value })}
                        aria-label={`${dayIndex + 1}. gün başlangıç saati`}
                        className="h-11 w-[112px] max-w-full bg-card"
                      />
                      <Input
                        type="time"
                        value={day.endTime}
                        onChange={(e) => updateDay(day.id, { endTime: e.target.value })}
                        aria-label={`${dayIndex + 1}. gün bitiş saati`}
                        className="h-11 w-[112px] max-w-full bg-card"
                      />
                      <Input
                        value={record.location}
                        onChange={(e) => patchRecord({ location: e.target.value })}
                        aria-label={`${dayIndex + 1}. gün eğitim yeri`}
                        placeholder="Örn: T. Salonu"
                        className="h-11 w-[170px] max-w-full bg-card"
                      />
                      <div className="flex min-w-0 flex-wrap items-center gap-2 pl-1 text-xs font-semibold">
                        {methods.map((method) => (
                          <label key={method} className="flex min-w-0 items-center gap-1">
                            <input
                              type="radio"
                              checked={record.trainingMethod === method}
                              onChange={() => patchRecord({ trainingMethod: method })}
                              className="size-6 shrink-0 accent-primary"
                            />
                            {method}
                          </label>
                        ))}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => patchRecord({ days: record.days.filter((item) => item.id !== day.id) })}
                      disabled={record.days.length === 1}
                      className="gap-2 text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                      Günü Sil
                    </Button>
                  </div>

                  <div className="rounded-lg border bg-card px-3 py-2">
                    <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-primary">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {record.title || "Eğitim konuları"}
                    </div>
                    <ol className="space-y-1 pl-5 text-sm leading-5">
                      {day.topics.map((topic) => (
                        <li key={topic.id} className="list-decimal">
                          {topic.title}
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
                    <details className="overflow-hidden rounded-xl border border-border/60 bg-card/70 text-foreground">
                      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-foreground">
                        Konu süreleri ve eğitmenleri düzenle
                      </summary>
                      <div className="overflow-x-auto border-t border-border/60">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Konu</TableHead>
                            <TableHead className="w-24">Süre</TableHead>
                            <TableHead className="w-40">Eğitmen</TableHead>
                            <TableHead className="w-28">İşlem</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {day.topics.map((topic, index) => (
                            <TableRow key={topic.id}>
                              <TableCell>
                                <Input aria-label="Konu" value={topic.title} onChange={(e) => updateTopic(day.id, topic.id, { title: e.target.value })} />
                              </TableCell>
                              <TableCell>
                                <Input type="number" min={1} aria-label="Süre (dakika)" value={topic.durationMinutes} onChange={(e) => updateTopic(day.id, topic.id, { durationMinutes: Number(e.target.value) })} />
                              </TableCell>
                              <TableCell>
                                <Input aria-label="Eğitmen" value={topic.trainerName} onChange={(e) => updateTopic(day.id, topic.id, { trainerName: e.target.value })} />
                              </TableCell>
                              <TableCell>
                                <div className="flex gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => moveTopic(day.id, index, -1)} aria-label="Konuyu yukarı taşı">
                                    <ArrowUp className="h-4 w-4" />
                                  </Button>
                                  <Button variant="ghost" size="icon" onClick={() => moveTopic(day.id, index, 1)} aria-label="Konuyu aşağı taşı">
                                    <ArrowDown className="h-4 w-4" />
                                  </Button>
                                  <Button variant="ghost" size="icon" onClick={() => removeTopic(day.id, topic.id)} aria-label="Konuyu sil">
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                      </div>
                    </details>

                    <div className="rounded-xl border border-border/60 bg-card/70 p-3 text-foreground">
                      <div className="relative mb-3">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input className="pl-9" aria-label="Konu ara" value={topicSearch} onChange={(e) => setTopicSearch(e.target.value)} placeholder="Konu ara..." />
                      </div>
                      <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
                        {topicCatalog.map((group) => {
                          const items = group.topics.filter((topic) => topic.toLocaleLowerCase("tr-TR").includes(topicSearch.toLocaleLowerCase("tr-TR")));
                          if (!items.length) return null;
                          return (
                            <div key={group.category}>
                              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.category}</p>
                              <div className="space-y-1">
                                {items.map((topic) => (
                                  <Button key={topic} variant="ghost" size="sm" className="h-auto w-full justify-start whitespace-normal text-left" onClick={() => addTopic(day.id, group.category, topic)}>
                                    <Plus className="mr-2 h-3.5 w-3.5 shrink-0" />
                                    {topic}
                                  </Button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </main>

        <aside className="min-w-0 xl:col-span-3">
          <Card className="sticky top-24 border-border/60 bg-card/85">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Users className="h-5 w-5 text-emerald-400" />
                    Katılımcı Listesi
                  </CardTitle>
                  <CardDescription>{record.participants.length} katılımcı</CardDescription>
                </div>
                <Button variant="ghost" size="sm" onClick={() => patchRecord({ participants: [] })}>Temizle</Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border border-border/60 bg-background/40 p-3">
                <p className="mb-2 text-sm font-semibold">Firma çalışanları</p>
                {!record.companyId ? (
                  <p className="text-sm text-muted-foreground">Katılımcıları görüntülemek için önce firma seçin.</p>
                ) : employees.length === 0 ? (
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p>Seçilen firmaya kayıtlı aktif çalışan bulunamadı.</p>
                    <Button variant="outline" size="sm" onClick={() => navigate("/employees")}>Çalışan ekleme ekranına git</Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <Input aria-label="Çalışan ara" value={employeeSearch} onChange={(e) => setEmployeeSearch(e.target.value)} placeholder="Çalışan ara..." />
                    <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                      <SelectTrigger aria-label="Departman filtresi">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="z-[140]">
                        <SelectItem value="ALL">Tüm departmanlar</SelectItem>
                        {departments.map((department) => (
                          <SelectItem key={department} value={department}>{department}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => setSelectedEmployeeIds(filteredEmployees.map((employee) => employee.id))}>Tümünü seç</Button>
                      <Button variant="outline" size="sm" onClick={() => setSelectedEmployeeIds([])}>Temizle</Button>
                    </div>
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {filteredEmployees.map((employee) => (
                        <label key={employee.id} className="flex cursor-pointer gap-2 rounded-xl border border-border/50 bg-card/70 p-2 text-sm">
                          <input
                            type="checkbox"
                            checked={selectedEmployeeIds.includes(employee.id)}
                            onChange={(e) =>
                              setSelectedEmployeeIds((current) =>
                                e.target.checked ? [...current, employee.id] : current.filter((id) => id !== employee.id),
                              )
                            }
                            className="mt-1 size-6 shrink-0 accent-primary"
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{employee.full_name || `${employee.first_name} ${employee.last_name}`}</span>
                            <span className="block truncate text-xs text-muted-foreground">{maskNationalId(employee.tc_number)} · {employee.job_title || "Görev yok"}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                    <Button className="w-full gap-2" onClick={addSelectedEmployees}>
                      <Plus className="h-4 w-4" />
                      Seçilenleri Ekle
                    </Button>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-border/60 bg-background/40 p-3">
                <p className="mb-2 text-sm font-semibold">Excel işlemleri</p>
                <div className="grid grid-cols-1 gap-2">
                  <Button variant="outline" className="gap-2" onClick={() => void downloadTrainingExcelTemplate()}>
                    <FileSpreadsheet className="h-4 w-4" />
                    Şablon İndir
                  </Button>
                  <Button variant="outline" className="gap-2" onClick={() => fileInputRef.current?.click()}>
                    <Upload className="h-4 w-4" />
                    Excel'den Yükle
                  </Button>
                  <Button variant="outline" className="gap-2" onClick={() => void exportTrainingParticipantsToExcel(record)} disabled={!record.participants.length}>
                    <Download className="h-4 w-4" />
                    Excel'e Aktar
                  </Button>
                  <input ref={fileInputRef} type="file" accept=".xlsx,.xls" hidden onChange={(e) => void handleExcelFile(e.target.files?.[0])} />
                </div>
              </div>

              <div className="rounded-2xl border border-border/60 bg-background/40 p-3">
                <p className="mb-2 text-sm font-semibold">Harici katılımcı</p>
                <div className="space-y-2">
                  <Input value={external.fullName} onChange={(e) => setExternal({ ...external, fullName: e.target.value })} placeholder="Ad Soyad *" />
                  <Input value={external.nationalId} onChange={(e) => setExternal({ ...external, nationalId: e.target.value })} placeholder="TC Kimlik No" />
                  <Input value={external.jobTitle} onChange={(e) => setExternal({ ...external, jobTitle: e.target.value })} placeholder="Görev" />
                  <Input value={external.department} onChange={(e) => setExternal({ ...external, department: e.target.value })} placeholder="Departman" />
                  {externalError && <p className="text-xs text-destructive">{externalError}</p>}
                  <Button className="w-full gap-2" onClick={addExternalParticipant}>
                    <Plus className="h-4 w-4" />
                    Listeye Ekle
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>

      <Card className="bg-card">
        <CardHeader>
          <CardTitle>Seçilen Katılımcılar</CardTitle>
          <CardDescription>Katılım, imza ve sertifika durumlarını buradan yönetin.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => patchRecord({ participants: record.participants.map((p) => ({ ...p, attendanceStatus: "Katıldı" })) })}>Tümünü katıldı yap</Button>
            <Button variant="outline" size="sm" onClick={() => patchRecord({ participants: record.participants.map((p) => ({ ...p, signatureStatus: "İmzalandı" })) })}>Tümünü imzalandı yap</Button>
            <Button variant="outline" size="sm" onClick={() => patchRecord({ participants: [...record.participants].sort((a, b) => a.fullName.localeCompare(b.fullName, "tr")) })}>Alfabetik sırala</Button>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-border/60">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>No</TableHead>
                  <TableHead>Ad Soyad</TableHead>
                  <TableHead>TC Kimlik No</TableHead>
                  <TableHead>Görev</TableHead>
                  <TableHead>Departman</TableHead>
                  <TableHead>Kaynak</TableHead>
                  <TableHead>Katılım</TableHead>
                  <TableHead>İmza</TableHead>
                  <TableHead>Sertifika</TableHead>
                  <TableHead>İşlemler</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {record.participants.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-28 text-center text-muted-foreground">
                      Henüz katılımcı eklenmedi. Firma çalışanı seçebilir, harici kişi ekleyebilir veya Excel yükleyebilirsiniz.
                    </TableCell>
                  </TableRow>
                ) : (
                  record.participants.map((participant, index) => (
                    <TableRow key={participant.id}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell className="min-w-48">
                        <Input aria-label="Ad soyad" value={participant.fullName} onChange={(e) => updateParticipant(participant.id, { fullName: e.target.value })} />
                      </TableCell>
                      <TableCell>{maskNationalId(participant.nationalId)}</TableCell>
                      <TableCell className="min-w-36">
                        <Input aria-label="Görev" value={participant.jobTitle} onChange={(e) => updateParticipant(participant.id, { jobTitle: e.target.value })} />
                      </TableCell>
                      <TableCell className="min-w-36">
                        <Input aria-label="Departman" value={participant.department} onChange={(e) => updateParticipant(participant.id, { department: e.target.value })} />
                      </TableCell>
                      <TableCell>{participant.source}</TableCell>
                      <TableCell>
                        <StatusSelect value={participant.attendanceStatus} label="Katılım durumu" values={attendanceStatuses} onChange={(value) => updateParticipant(participant.id, { attendanceStatus: value as AttendanceStatus })} />
                      </TableCell>
                      <TableCell>
                        <StatusSelect value={participant.signatureStatus} label="İmza durumu" values={signatureStatuses} onChange={(value) => updateParticipant(participant.id, { signatureStatus: value as SignatureStatus })} />
                      </TableCell>
                      <TableCell>
                        <StatusSelect value={participant.certificateStatus} label="Sertifika durumu" values={certificateStatuses} onChange={(value) => updateParticipant(participant.id, { certificateStatus: value as CertificateStatus })} />
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" onClick={() => moveParticipant(index, -1)} aria-label="Yukarı taşı">
                            <ArrowUp className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => moveParticipant(index, 1)} aria-label="Aşağı taşı">
                            <ArrowDown className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => removeParticipant(participant.id)} aria-label="Sil">
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={excelDialogOpen} onOpenChange={setExcelDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Excel Önizleme</DialogTitle>
            <DialogDescription>Geçerli satırları katılımcı listesine aktarabilirsiniz.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3">
                <p className="text-sm text-muted-foreground">Geçerli satır</p>
                <p className="text-2xl font-bold">{excelImport?.valid.length || 0}</p>
              </div>
              <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3">
                <p className="text-sm text-muted-foreground">Hatalı / tekrar</p>
                <p className="text-2xl font-bold">{excelImport?.invalid.length || 0}</p>
              </div>
            </div>
            <div className="max-h-64 overflow-y-auto rounded-xl border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Satır</TableHead>
                    <TableHead>Açıklama</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(excelImport?.invalid || []).map((item) => (
                    <TableRow key={`${item.row}-${item.reason}`}>
                      <TableCell>{item.row}</TableCell>
                      <TableCell>{item.reason}</TableCell>
                    </TableRow>
                  ))}
                  {excelImport?.invalid.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center text-muted-foreground">Hatalı satır yok.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setExcelDialogOpen(false)}>Vazgeç</Button>
              <Button
                onClick={() => {
                  addParticipants(excelImport?.valid || []);
                  setExcelDialogOpen(false);
                }}
                disabled={!excelImport?.valid.length}
              >
                Geçerli Satırları Aktar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="h-[90vh] max-w-5xl">
          <DialogHeader>
            <DialogTitle>PDF Önizleme</DialogTitle>
            <DialogDescription>Belgeyi kontrol edin. Düzenlenebilir çıktı için ana ekrandaki Word İndir komutunu kullanın.</DialogDescription>
          </DialogHeader>
          {previewUrl ? <iframe title="Eğitim katılım PDF önizleme" src={previewUrl} className="h-full min-h-0 w-full rounded-xl border" /> : null}
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>Geçmiş Eğitimler</DialogTitle>
            <DialogDescription>Kaydedilmiş eğitim kayıtlarını açın, kopyalayın veya silin.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[65vh] overflow-y-auto rounded-xl border border-border/60">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Eğitim</TableHead>
                  <TableHead>Firma</TableHead>
                  <TableHead>Tarih</TableHead>
                  <TableHead>Süre</TableHead>
                  <TableHead>Katılımcı</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead>İşlem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">Kayıt geçmişi yok.</TableCell>
                  </TableRow>
                ) : (
                  history.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">{item.title}</TableCell>
                      <TableCell>{item.companyName}</TableCell>
                      <TableCell>{item.trainingDate}</TableCell>
                      <TableCell>{item.durationHours} saat</TableCell>
                      <TableCell>{item.participantCount}</TableCell>
                      <TableCell>{item.status}</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button variant="outline" size="sm" onClick={() => void openHistoryItem(item.id)}>Aç</Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={async () => {
                              if (!item.id || !window.confirm("Bu eğitim kaydı silinsin mi?")) return;
                              await deleteTrainingRecord(item.id);
                              setHistory(await loadTrainingHistory());
                              toast.success("Kayıt silindi.");
                            }}
                          >
                            Sil
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatusSelect({
  label,
  value,
  values,
  onChange,
}: {
  label: string;
  value: string;
  values: string[];
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-36" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="z-[140]">
        {values.map((item) => (
          <SelectItem key={item} value={item}>
            {item}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
