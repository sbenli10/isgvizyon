import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertTriangle, ArrowLeft, Plus } from "lucide-react";

export default function RiskAssessments() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCompanyId = searchParams.get("companyId") || "";
  const contextSuffix = activeCompanyId
    ? `?companyId=${encodeURIComponent(activeCompanyId)}`
    : "";

  return (
    <div className="ohs-page theme-page-readable ohs-detail min-w-0 space-y-4 pb-6">
      {activeCompanyId ? (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">Firma bağlamı aktif</p>
              <p className="text-sm text-muted-foreground">
                Yeni değerlendirme seçili firmayla başlar.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.delete("companyId");
                setSearchParams(next);
              }}
            >
              Bağlamı kaldır
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {id ? (
            <Button
              variant="ghost"
              size="icon" aria-label="Risk değerlendirmelerine dön"
              onClick={() => navigate(`/risk-assessments${contextSuffix}`)}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
          ) : null}
          <AlertTriangle className="h-8 w-8 text-orange-500" />
          <div>
            <h1 className="ui-heading text-foreground break-words">
              {id ? "Risk Detayı" : "Risk Değerlendirmeleri"}
            </h1>
            <p className="text-sm text-muted-foreground">
              Değerlendirme araçları
            </p>
          </div>
        </div>

        {!id ? (
          <Button onClick={() => navigate(`/risk-wizard${contextSuffix}`)} className="gap-2">
            <Plus className="h-4 w-4" />
            Yeni Risk Değerlendirmesi
          </Button>
        ) : null}
      </div>

      {id ? (
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-foreground">
              Kayıt kodu: {id}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-foreground">
                Bu ekranda kayıt ayrıntıları gösterilmiyor. Firma
                bağlamını koruyarak sihirbaza veya editöre geçebilirsiniz.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 pt-4">
              <Button onClick={() => navigate(`/risk-wizard${contextSuffix}`)}>
                Risk sihirbazına git
              </Button>
              <Button variant="outline" onClick={() => navigate(`/risk-editor${contextSuffix}`)}>
                Risk editörüne git
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Risk değerlendirme araçları</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="py-4 text-center text-muted-foreground">
              <AlertTriangle className="mx-auto mb-3 size-8 text-primary" />
              <p className="mb-2 text-lg">Yeni değerlendirme</p>
              <p className="mb-6 text-sm">
                Firma ve ekip bilgileriyle başlayın, risk maddelerini ve önlemleri belirleyin.
              </p>
              <Button onClick={() => navigate(`/risk-wizard${contextSuffix}`)} className="gap-2">
                <Plus className="h-4 w-4" />
                Sihirbazı aç
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
