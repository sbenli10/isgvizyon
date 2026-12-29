import { createRoot } from "react-dom/client";
import { useState } from "react";
import { Building2, Search, ShieldCheck } from "lucide-react";
import "@/index.css";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeMenu } from "@/components/ThemeMenu";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { IconButton, PageHeader, SectionHeader, KpiCard, StatusIndicator, RiskIndicator } from "@/components/ui/industrial";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Pagination, PaginationContent, PaginationItem, PaginationLink } from "@/components/ui/pagination";
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerTitle, DrawerDescription, DrawerTrigger, DrawerClose } from "@/components/ui/drawer";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuItem, DropdownMenuContent } from "@/components/ui/dropdown-menu";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster, toast } from "@/components/ui/sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState, LoadingState, SuccessFeedback } from "@/components/ui/state";

function Showcase() {
  const [page, setPage] = useState(1);
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-8">
      <PageHeader icon={ShieldCheck} title="Industrial Intelligence Pro"
        description="İSG Vizyon · Bileşen kataloğu" actions={<ThemeMenu />} />
      <div className="ui-metrics">
        {["45", "1.248", "100.000"].map((value, i) => (
          <KpiCard key={value} title={["Firmalar", "Çalışanlar", "Kayıtlar"][i]} icon={Building2} value={value} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <StatusIndicator tone="success">Tamamlandı</StatusIndicator>
        <StatusIndicator tone="info">İnceleniyor</StatusIndicator>
        <RiskIndicator tone="warning">Orta</RiskIndicator>
        <RiskIndicator tone="danger">Yüksek</RiskIndicator>
        <Badge variant="secondary">Taslak</Badge>
      </div>
      <Tabs defaultValue="form">
        <TabsList>
          <TabsTrigger value="form">Form</TabsTrigger>
          <TabsTrigger value="list">Liste</TabsTrigger>
          <TabsTrigger value="states">Durumlar</TabsTrigger>
        </TabsList>
        <TabsContent value="form">
          <Card>
            <CardHeader><SectionHeader title="Saha denetimi" /></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="company">Firma</Label>
                <Input id="company" defaultValue="Örnek Metal" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="risk">Risk seviyesi</Label>
                <Select defaultValue="orta">
                  <SelectTrigger id="risk"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="orta">Orta</SelectItem><SelectItem value="yüksek">Yüksek</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="note">Gözlem</Label>
                <Textarea id="note" defaultValue="Koruyucu kapak kontrol edildi." />
              </div>
              <div className="space-y-2">
                <Label htmlFor="owner">Sorumlu</Label>
                <Input id="owner" aria-invalid="true" aria-describedby="owner-error" className="border-destructive" />
                <p id="owner-error" className="text-sm text-destructive">Sorumlu seçin.</p>
              </div>
              <Label className="flex min-h-11 items-center gap-2"><Checkbox defaultChecked />Kontrol edildi</Label>
              <Label className="flex min-h-11 items-center gap-2"><Switch />Hatırlatma</Label>
              <div className="flex flex-wrap items-center gap-2 md:col-span-2">
                <Button onClick={() => toast.success("Örnek taslak kaydedildi")}>Kaydet</Button>
                <Button variant="outline" disabled>Gönder</Button>
                <Button disabled aria-busy="true">İşleniyor…</Button>
                <IconButton label="Listede ara" onClick={() => toast.info("Arama örneği")}><Search /></IconButton>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button variant="secondary">İşlemler</Button></DropdownMenuTrigger>
                  <DropdownMenuContent><DropdownMenuItem onSelect={() => toast.error("Örnek hata")}>Hata bildirimi</DropdownMenuItem></DropdownMenuContent>
                </DropdownMenu>
                <Dialog>
                  <DialogTrigger asChild><Button variant="outline">Önizle</Button></DialogTrigger>
                  <DialogContent><DialogTitle>Denetim özeti</DialogTitle><DialogDescription>Örnek Metal · Orta risk</DialogDescription></DialogContent>
                </Dialog>
                <Drawer>
                  <DrawerTrigger asChild><Button variant="outline">Ayrıntılar</Button></DrawerTrigger>
                  <DrawerContent className="space-y-4 p-6">
                    <DrawerTitle>Gözlem</DrawerTitle><DrawerDescription>Koruyucu kapak kontrol edildi.</DrawerDescription>
                    <DrawerClose asChild><Button>Kapat</Button></DrawerClose>
                  </DrawerContent>
                </Drawer>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="list" className="space-y-4">
          <Table>
            <TableHeader><TableRow><TableHead>Firma</TableHead><TableHead>Durum</TableHead></TableRow></TableHeader>
            <TableBody><TableRow><TableCell>{page === 1 ? "Örnek Metal" : "Deneme Lojistik"}</TableCell><TableCell>Aktif</TableCell></TableRow></TableBody>
          </Table>
          <Pagination><PaginationContent>{[1, 2].map(n => (
            <PaginationItem key={n}><PaginationLink href={"#" + n} isActive={page === n} onClick={e => { e.preventDefault(); setPage(n); }}>{n}</PaginationLink></PaginationItem>
          ))}</PaginationContent></Pagination>
        </TabsContent>
        <TabsContent value="states" className="space-y-4">
          <Progress value={75} aria-label="Tamamlanma" />
          <Skeleton className="h-10" />
          <LoadingState />
          <EmptyState title="Kayıt bulunamadı" />
          <ErrorState title="Kayıt yüklenemedi" onRetry={() => toast.info("Yeniden deneniyor")} />
          <SuccessFeedback title="Taslak kaydedildi" />
        </TabsContent>
      </Tabs>
      <Toaster />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <ThemeProvider attribute="class" defaultTheme="system" storageKey="denetron-theme" enableSystem disableTransitionOnChange>
    <TooltipProvider><Showcase /></TooltipProvider>
  </ThemeProvider>,
);
