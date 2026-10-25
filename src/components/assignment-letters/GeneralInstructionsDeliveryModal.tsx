import { ClipboardCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Company } from "@/types/companies";

export type GeneralInstructionsDeliveryFormValues = {
  company_id: string;
  company_name: string;
  safety_specialist_name: string;
  safety_specialist_certificate_no: string;
  delivered_by: string;
  received_by: string;
  delivery_date: string;
};

type Props = {
  open: boolean;
  value: GeneralInstructionsDeliveryFormValues;
  companies: Company[];
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  onCompanyChange: (companyId: string) => void;
  onValueChange: (patch: Partial<GeneralInstructionsDeliveryFormValues>) => void;
  onSubmit: () => void;
};

export function GeneralInstructionsDeliveryModal({
  open,
  value,
  companies,
  saving,
  onOpenChange,
  onCompanyChange,
  onValueChange,
  onSubmit,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-1rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            Talimatlar Teslim Tutanağı
          </DialogTitle>
          <DialogDescription>
            Firma ve uzman bilgilerini seçin. Hazır Word şablonu otomatik doldurularak indirilir.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label>Firma *</Label>
            <Select value={value.company_id} onValueChange={onCompanyChange}>
              <SelectTrigger><SelectValue placeholder="Firma seçin" /></SelectTrigger>
              <SelectContent>
                {companies.map((company) => (
                  <SelectItem key={company.id} value={company.id}>{company.company_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>İş Güvenliği Uzmanı *</Label>
            <Input value={value.safety_specialist_name} onChange={(event) => onValueChange({ safety_specialist_name: event.target.value, delivered_by: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>İSG Uzmanı Belge No</Label>
            <Input value={value.safety_specialist_certificate_no} onChange={(event) => onValueChange({ safety_specialist_certificate_no: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Teslim Eden *</Label>
            <Input value={value.delivered_by} onChange={(event) => onValueChange({ delivered_by: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Teslim Alan *</Label>
            <Input value={value.received_by} onChange={(event) => onValueChange({ received_by: event.target.value })} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Teslim Tarihi *</Label>
            <Input type="date" value={value.delivery_date} onChange={(event) => onValueChange({ delivery_date: event.target.value })} />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Vazgeç</Button>
          <Button
            onClick={onSubmit}
            disabled={saving || !value.company_name.trim() || !value.safety_specialist_name.trim() || !value.delivered_by.trim() || !value.received_by.trim() || !value.delivery_date}
          >
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Hazır Word Belgesini İndir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
