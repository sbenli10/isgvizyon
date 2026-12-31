import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertTriangle, ArrowLeft, Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/industrial";
import { EmptyState } from "@/components/ui/state";

export default function RiskAssessments() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCompanyId = searchParams.get("companyId") || "";
  const contextSuffix = activeCompanyId
    ? `?companyId=${encodeURIComponent(activeCompanyId)}`
    : "";

  return (
    <div className="ii-module space-y-6">
      {activeCompanyId ? (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">Firma baglami aktif</p>
              <p className="text-sm text-muted-foreground">
                Firma 360 baglamindan acildigi icin yeni risk akisi secili firma ile baslar.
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
              Baglami kaldir
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="flex items-start gap-3">
        {id ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(`/risk-assessments${contextSuffix}`)}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
        ) : null}
        <PageHeader
          icon={AlertTriangle}
          eyebrow="Risk ve acil durum"
          title={id ? "Risk detayı" : "Risk değerlendirme"}
          description="5×5 matris, Fine-Kinney ve L tipi yöntemlerle firma bazlı değerlendirme."
          actions={
            !id ? (
              <Button onClick={() => navigate(`/risk-wizard${contextSuffix}`)} className="gap-2">
                <Plus className="h-4 w-4" />
                Yeni değerlendirme
              </Button>
            ) : null
          }
        />
      </div>

      {id ? (
        <Card>
          <CardHeader>
            <CardTitle>Risk ID: {id}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Durum</p>
              <p className="text-lg font-semibold text-foreground">Bu risk bildirimden geldi</p>
            </div>
            <div>
              <p className="text-sm font-medium text-muted-foreground">Aciklama</p>
              <p className="text-foreground">
                Risk detay sayfasi daha derin filtrelerle gelistiriliyor. Firma
                baglami korunarak wizard ve editor akisina gecis yapabilirsiniz.
              </p>
            </div>
            <div className="flex gap-2 pt-4">
              <Button onClick={() => navigate(`/risk-wizard${contextSuffix}`)}>
                Risk Wizard'a Git
              </Button>
              <Button variant="outline" onClick={() => navigate(`/risk-editor${contextSuffix}`)}>
                Risk Editor'e Git
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Tüm Risk Değerlendirmeleri</CardTitle>
          </CardHeader>
          <CardContent>
            <EmptyState
              title="Henüz risk değerlendirmesi yok"
              description="Bildirim sisteminden gelen riskler burada listelenecek. Yöntem, kalem sayısı ve durum bu sayfada henüz yüklenmediği için portföy matrisi gösterilmez."
            />
            <div className="mt-4 flex justify-center">
              <Button onClick={() => navigate(`/risk-wizard${contextSuffix}`)} className="gap-2">
                <Plus className="h-4 w-4" />
                İlk Risk Değerlendirmesini Oluştur
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
