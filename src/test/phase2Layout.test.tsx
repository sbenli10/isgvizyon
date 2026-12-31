import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { FilterBar, InitialsAvatar, RowActionMenu, StatusTabs, Stepper } from "@/components/ui/phase2-layout";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import NotificationBell from "@/components/NotificationBell";

vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({
    notifications: [
      {
        id: "n1",
        title: "Geciken DÖF",
        message: "Termin geçti",
        type: "warning",
        category: "finding",
        priority: "high",
        is_read: false,
        created_at: "2026-12-30T10:00:00.000Z",
        action_url: null,
        action_label: null,
      },
      {
        id: "n2",
        title: "Eğitim hatırlatması",
        message: "Yarın eğitim var",
        type: "info",
        category: "training",
        priority: "normal",
        is_read: true,
        created_at: "2026-12-29T10:00:00.000Z",
        action_url: null,
        action_label: null,
      },
    ],
    unreadCount: 1,
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
    deleteNotification: vi.fn(),
  }),
}));

describe("Phase 2 layout pieces", () => {
  it("renders status tabs with counts and changes the selected filter", () => {
    const onChange = vi.fn();
    render(
      <StatusTabs
        label="Durum"
        value="all"
        onChange={onChange}
        tabs={[
          { id: "all", label: "Tümü", count: 4 },
          { id: "open", label: "Açık", count: 2 },
        ]}
      />,
    );

    expect(screen.getByRole("tab", { name: /Tümü/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("4")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Açık/ }));
    expect(onChange).toHaveBeenCalledWith("open");
  });

  it("keeps search in the filter bar and shows initials", () => {
    render(
      <FilterBar>
        <Input aria-label="Firma ara" defaultValue="" />
        <InitialsAvatar name="Kuzey Metal" />
      </FilterBar>,
    );
    expect(screen.getByLabelText("Firma ara")).toBeTruthy();
    expect(screen.getByText("KM")).toBeTruthy();
  });

  it("renders a data table row with initials and a row action menu", () => {
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Firma</TableHead>
            <TableHead>İşlemler</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>
              <InitialsAvatar name="Kuzey Metal" />
              Kuzey Metal
            </TableCell>
            <TableCell>
              <RowActionMenu label="Kuzey Metal satır işlemleri" items={[{ label: "Görüntüle", onClick: () => undefined }]} />
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    expect(screen.getByText("Kuzey Metal")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Kuzey Metal satır işlemleri" })).toBeTruthy();
  });

  it("labels the current wizard step", () => {
    render(<Stepper steps={["Firma", "Risk Kaynağı", "Risk Tablosu", "Rapor"]} current={2} />);
    expect(screen.getByText("Risk Kaynağı")).toBeTruthy();
    expect(screen.getByText("Bu adım")).toBeTruthy();
    expect(screen.getByText("Tamamlandı")).toBeTruthy();
  });

  it("groups notifications and closes the popover with Escape", async () => {
    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>,
    );

    const trigger = screen.getByRole("button", { name: "Bildirimler" });
    fireEvent.pointerDown(trigger);
    fireEvent.click(trigger);
    expect(await screen.findByText("Okunmamış")).toBeTruthy();
    expect(screen.getByText("Okunmuş")).toBeTruthy();
    expect(screen.getByText("Geciken DÖF")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("Geciken DÖF")).toBeNull();
  });
});
