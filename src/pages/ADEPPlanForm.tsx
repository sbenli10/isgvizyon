import { ErrorState } from "@/components/ui/state";
import { getErrorMessage } from "@/lib/formatters";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ArrowLeft,
  Save,
  FileDown,
  Loader2,
  Shield,
  CalendarClock,
  Building2,
} from "lucide-react";
import { toast } from "sonner";

import ADEPGeneralInfo from "@/components/adep/ADEPGeneralInfo";
import ADEPLegislationTab from "@/components/adep/ADEPLegislationTab";
import ADEPTeamsTab from "@/components/adep/ADEPTeamsTab";
import ADEPContactsTab from "@/components/adep/ADEPContactsTab";
import ADEPScenariosTab from "@/components/adep/ADEPScenariosTab";
import { generateADEPPDF } from "@/components/adep/ADEPPDFGenerator";
import {
  type ADEPPlanData,
  DEFAULT_ADEP_PLAN_DATA,
  mergeADEPPlanData,
} from "@/lib/adepPlanSchema";

const loadAdepWordGenerator = () => import("@/lib/adepOfficialDocx");

interface ADEPFormData {
  plan_name: string;
  company_id: string;
  company_name: string;
  hazard_class: string;
  employee_count: number;
  sector: string;
  plan_data: ADEPPlanData;
}

const DEFAULT_PLAN_DATA: ADEPPlanData = DEFAULT_ADEP_PLAN_DATA;

export default function ADEPPlanForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("general");

  const [formData, setFormData] = useState<ADEPFormData>({
    plan_name: "",
    company_id: "",
    company_name: "",
    hazard_class: "Çok Tehlikeli",
    employee_count: 0,
    sector: "",
    plan_data: DEFAULT_PLAN_DATA,
  });

  useEffect(() => {
    if (id) {
      void fetchPlan();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const fetchPlan = async () => {
    setLoadFailed(false);
    if (!id) return;

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("adep_plans")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;

      const planData =
        typeof data.plan_data === "object" && data.plan_data !== null
          ? mergeADEPPlanData(data.plan_data)
          : DEFAULT_PLAN_DATA;

      setFormData({
        plan_name: data.plan_name || "",
        company_id: "",
        company_name: data.company_name || "",
        hazard_class: data.hazard_class || "Çok Tehlikeli",
        employee_count: data.employee_count || 0,
        sector: data.sector || "",
        plan_data: planData,
      });
    } catch (error: unknown) {
      setLoadFailed(true);
      toast.error("Plan yüklenemedi");
    } finally {
      setLoading(false);
    }
  };

  const updateFormData = (field: string, value: any) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const updatePlanData = (section: string, data: any) => {
    setFormData((prev) => ({
      ...prev,
      plan_data: {
        ...prev.plan_data,
        [section]: data,
      },
    }));
  };

  const savePlan = async () => {
    if (!user) return;

    if (!formData.plan_name || !formData.company_name) {
      toast.error("Plan adı ve firma adı zorunludur");
      return;
    }

    setSaving(true);
    try {
      const planPayload = {
        user_id: user.id,
        plan_name: formData.plan_name,
        company_name: formData.company_name,
        sector: formData.sector,
        hazard_class: formData.hazard_class,
        employee_count: formData.employee_count,
        plan_data: formData.plan_data as any,
        status: "draft",
        updated_at: new Date().toISOString(),
      };

      if (id) {
        const { error } = await supabase
          .from("adep_plans")
          .update(planPayload)
          .eq("id", id);

        if (error) throw error;
        toast.success("Plan güncellendi");
      } else {
        const { data, error } = await supabase
          .from("adep_plans")
          .insert([
            {
              ...planPayload,
              created_at: new Date().toISOString(),
            },
          ])
          .select()
          .single();

        if (error) throw error;
        toast.success("Plan oluşturuldu");
        navigate(`/adep-plans/${data.id}/edit`);
      }
    } catch (error: unknown) {
      console.error("Save error:", error);
      toast.error("Kaydetme hatası: " + getErrorMessage(error, ""));
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePDF = async () => {
    if (!id) {
      toast.error("Önce planı kaydedin");
      return;
    }

    try {
      toast.info("PDF oluşturuluyor...");
      await generateADEPPDF(id);
      toast.success("PDF başarıyla oluşturuldu");
    } catch (error: unknown) {
      console.error("PDF generation error:", error);
      toast.error("PDF oluşturulamadı");
    }
  };

  const handleGenerateWord = async () => {
    if (!id) {
      toast.error("Önce planı kaydedin");
      return;
    }

    try {
      toast.info("Word belgesi hazırlanıyor...");
      const { downloadADEPWordDocument } = await loadAdepWordGenerator();
      await downloadADEPWordDocument(id);
      toast.success("Word belgesi indirildi");
    } catch (error: unknown) {
      console.error("Word generation error:", error);
      toast.error(getErrorMessage(error, "") || "Word oluşturulamadı");
    }
  };

  if (loadFailed) {
    return <ErrorState title="Plan yüklenemedi" onRetry={() => void fetchPlan()} />;
  }

  if (loading) {
    return (
      <div className="ohs-page theme-page-readable ohs-form min-w-0 space-y-4 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 animate-pulse rounded-lg bg-secondary" />
            <div className="space-y-2">
              <div className="h-8 w-56 animate-pulse rounded bg-slate-800" />
              <div className="h-4 w-72 animate-pulse rounded bg-slate-900" />
            </div>
          </div>
          <div className="h-10 w-32 animate-pulse rounded-lg bg-slate-900" />
        </div>

        <div className="h-[720px] animate-pulse rounded-xl border border-slate-800 bg-slate-900/70" />
      </div>
    );
  }

  return (
    <div className="ohs-page theme-page-readable ohs-form min-w-0 space-y-4 pb-6">
      <div className="ohs-head">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] xl:items-start">
          <div className="space-y-3">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate("/adep-plans")}
                aria-label="ADEP listesine dön" className="size-10 shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[11px] uppercase tracking-[0.18em] text-emerald-100">
                    ADEP Detay
                  </span>
                  <span className="rounded-md border bg-surface-subtle px-2 py-1 text-xs text-muted-foreground">
                    {id ? "Düzenleme" : "Yeni kayıt"}
                  </span>
                </div>
                <h1 className="ui-heading text-foreground break-words">
                  {id ? "ADEP Düzenle" : "Yeni ADEP Oluştur"}
                </h1>
                <p className="mt-2 text-sm text-slate-300">
                  Acil Durum Eylem Planı için temel bilgileri, ekipleri ve senaryoları tek akışta yönetin.
                </p>
              </div>
            </div>

            <div className="ohs-metrics">
              <div className="rounded-lg border bg-card p-3">
                <div className="text-xs font-medium text-muted-foreground">Plan Adı</div>
                <div className="mt-1 text-sm font-semibold text-foreground">{formData.plan_name || "Henüz girilmedi"}</div>
              </div>
              <div className="rounded-lg border bg-card p-3">
                <div className="text-[11px] uppercase tracking-[0.18em] text-slate-400">Firma</div>
                <div className="mt-2 text-sm font-semibold text-white">{formData.company_name || "Firma bekleniyor"}</div>
              </div>
              <div className="rounded-lg border bg-card p-3">
                <div className="text-[11px] uppercase tracking-[0.18em] text-slate-400">Tehlike Sınıfı</div>
                <div className="mt-2 text-sm font-semibold text-white">{formData.hazard_class || "Belirlenmedi"}</div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border bg-card p-4">
            <div className="text-xs font-medium text-muted-foreground">Operasyon Kartı</div>
            <div className="mt-4 space-y-4">
              <div className="rounded-lg border bg-surface-subtle p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm text-slate-400">Revizyon</div>
                    <div className="mt-1 text-lg font-semibold text-white">{formData.plan_data.genel_bilgiler.revizyon_no || "Rev. 0"}</div>
                  </div>
                  <Shield className="h-6 w-6 text-emerald-300" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                <div className="rounded-2xl border border-cyan-400/15 bg-cyan-400/8 p-4">
                  <div className="text-[11px] uppercase tracking-[0.18em] text-cyan-200">Çalışan Sayısı</div>
                  <div className="mt-2 flex items-center gap-2 text-sm font-semibold text-white">
                    <Building2 className="h-4 w-4 text-cyan-200" />
                    {formData.employee_count || 0} kişi
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-400/15 bg-amber-400/8 p-4">
                  <div className="text-[11px] uppercase tracking-[0.18em] text-amber-200">Geçerlilik</div>
                  <div className="mt-2 flex items-center gap-2 text-sm font-semibold text-white">
                    <CalendarClock className="h-4 w-4 text-amber-200" />
                    {formData.plan_data.genel_bilgiler.gecerlilik_tarihi || "Belirlenmedi"}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="outline"
                  onClick={savePlan}
                  disabled={saving}
                  className="gap-2"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Kaydet
                </Button>
                {id && (
                  <Button
                    onClick={handleGeneratePDF}
                    className="gap-2"
                  >
                    <FileDown className="h-4 w-4" />
                    PDF İndir
                  </Button>
                )}
                {id && (
                  <Button
                    onClick={handleGenerateWord}
                    variant="outline"
                    className="gap-2 border-white/10 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                  >
                    <FileDown className="h-4 w-4" />
                    Word İndir
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <Card className="border-border bg-card">
        <CardContent className="pt-6">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="flex w-full flex-wrap rounded-md border bg-surface-subtle p-1">
              <TabsTrigger value="general">Genel Bilgiler</TabsTrigger>
              <TabsTrigger value="legislation">Mevzuat</TabsTrigger>
              <TabsTrigger value="teams">Ekipler</TabsTrigger>
              <TabsTrigger value="contacts">İletişim</TabsTrigger>
              <TabsTrigger value="scenarios">Senaryolar</TabsTrigger>
            </TabsList>

            <TabsContent value="general" className="mt-4">
              <div className="min-w-0">
              <ADEPGeneralInfo
                data={formData}
                planData={formData.plan_data}
                onChange={(field: string, value: any) => updateFormData(field, value)}
                onPlanDataChange={updatePlanData}
              />
              </div>
            </TabsContent>

            <TabsContent value="legislation" className="mt-6">
              <div className="rounded-lg border bg-card p-4">
              <ADEPLegislationTab
                data={formData.plan_data.mevzuat}
                onChange={(data) => updatePlanData("mevzuat", data)}
              />
              </div>
            </TabsContent>

            <TabsContent value="teams" className="mt-6">
              <div className="rounded-lg border bg-card p-4">
              <ADEPTeamsTab planId={id} />
              </div>
            </TabsContent>

            <TabsContent value="contacts" className="mt-6">
              <div className="rounded-lg border bg-card p-4">
              <ADEPContactsTab planId={id} />
              </div>
            </TabsContent>

            <TabsContent value="scenarios" className="mt-6">
              <div className="rounded-lg border bg-card p-4">
              <ADEPScenariosTab planId={id} />
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
