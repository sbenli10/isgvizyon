import { createRef } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { RiskBadge, StatusBadge } from "@/components/ui/badge";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ListPagination } from "@/components/ListPagination";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { OverlayPortalProvider } from "@/components/overlay/OverlayPortalProvider";

function RequiredField() {
  const form = useForm({ defaultValues: { name: "" } });
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(() => undefined)}>
        <FormField control={form.control} name="name" rules={{ required: "Firma zorunlu" }}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Firma</FormLabel>
              <FormControl><Input {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit">Kaydet</Button>
      </form>
    </Form>
  );
}

describe("Shared UI contracts", () => {
  it("keeps a single Slot child and forwards click and ref", () => {
    const ref = createRef<HTMLButtonElement>();
    const click = vi.fn();
    render(<Button ref={ref} asChild onClick={click}><a href="#detail">Detay</a></Button>);
    const link = screen.getByRole("link");
    expect(ref.current).toBe(link);
    expect(link.getAttribute("href")).toBe("#detail");
    fireEvent.click(link);
    expect(click).toHaveBeenCalledOnce();
  });

  it("forwards input events and respects disabled buttons", () => {
    const ref = createRef<HTMLInputElement>();
    const change = vi.fn();
    const submit = vi.fn();
    render(<><Input ref={ref} onChange={change} /><Button disabled onClick={submit}>Gönder</Button></>);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Çığ" } });
    expect(ref.current?.value).toBe("Çığ");
    expect(change).toHaveBeenCalledOnce();
    screen.getByRole("button").click();
    expect(submit).not.toHaveBeenCalled();
  });

  it("keeps the error message connected to the invalid field", async () => {
    render(<RequiredField />);
    const input = screen.getByLabelText("Firma");
    fireEvent.click(screen.getByRole("button"));
    const message = await screen.findByText("Firma zorunlu");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toContain(message.id);
  });

  it("retains the mixed state and checkbox callback", () => {
    const change = vi.fn();
    render(<Checkbox checked="indeterminate" onCheckedChange={change} />);
    const box = screen.getByRole("checkbox");
    expect(box.getAttribute("aria-checked")).toBe("mixed");
    fireEvent.click(box);
    expect(change).toHaveBeenCalledWith(true);
  });

  it("exposes progress against max and keeps unknown progress indeterminate", () => {
    const { rerender } = render(<Progress value={20} max={40} />);
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("20");
    expect(bar.getAttribute("aria-valuemax")).toBe("40");
    expect(bar.firstElementChild?.getAttribute("style")).toContain("translateX(-50%)");
    rerender(<Progress value={null} />);
    expect(bar.hasAttribute("aria-valuenow")).toBe(false);
  });

  it("separates severity and status without inferring a score", () => {
    render(<><StatusBadge tone="warning">Devam Ediyor</StatusBadge><RiskBadge level="high">Yüksek</RiskBadge></>);
    expect(screen.getByText("Devam Ediyor").classList.contains("text-warning")).toBe(true);
    expect(screen.getByText("Yüksek").classList.contains("text-risk-high")).toBe(true);
  });

  it("keeps server page boundaries and empty results", () => {
    const onPageChange = vi.fn();
    const props = { pageSize: 25, onPageChange };
    const { rerender } = render(<ListPagination {...props} page={1} totalCount={26} />);
    screen.getByText("Sonraki").click();
    expect(onPageChange).toHaveBeenCalledWith(2);
    rerender(<ListPagination {...props} page={2} totalCount={26} />);
    expect(screen.getByText("26–26 / 26 kayıt")).toBeTruthy();
    expect(screen.getByText("Sonraki").matches(":disabled")).toBe(true);
    rerender(<ListPagination {...props} page={2} totalCount={0} />);
    expect(screen.getByText("Kayıt yok")).toBeTruthy();
    expect(screen.getByText("Önceki").matches(":disabled")).toBe(true);
  });

  it("uses the shared portal and restores focus after Escape", async () => {
    render(
      <OverlayPortalProvider>
        <AlertDialog>
          <AlertDialogTrigger>İşlem</AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogTitle>Onay</AlertDialogTitle>
            <AlertDialogDescription>İşlemi onaylayın.</AlertDialogDescription>
            <AlertDialogCancel>İptal</AlertDialogCancel>
          </AlertDialogContent>
        </AlertDialog>
      </OverlayPortalProvider>,
    );
    const trigger = screen.getByText("İşlem");
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.closest("[data-app-overlay-root]")).not.toBeNull();
    expect(document.activeElement).toBe(screen.getByText("İptal"));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});
