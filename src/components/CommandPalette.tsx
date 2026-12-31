import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useAuth } from "@/contexts/AuthContext";
import { usePlanLimits } from "@/hooks/usePlanLimits";
import { hasPlatformAdminSession } from "@/lib/platformAdminSession";
import { visibleCommandRoutes } from "@/lib/commandRoutes";

type CommandPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { hasAccess } = usePlanLimits();
  const canAccessOsgb = hasAccess("osgb_module").allowed;
  const canAccessIsgBot = hasAccess("isg_bot").allowed;
  const canManagePlatform = Boolean(profile?.is_platform_admin && hasPlatformAdminSession());

  const routes = useMemo(
    () => visibleCommandRoutes({ canAccessOsgb, canAccessIsgBot, canManagePlatform }),
    [canAccessIsgBot, canAccessOsgb, canManagePlatform],
  );

  const groups = useMemo(() => {
    const map = new Map<string, typeof routes>();
    for (const route of routes) {
      const list = map.get(route.group) ?? [];
      list.push(route);
      map.set(route.group, list);
    }
    return [...map.entries()];
  }, [routes]);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Ekran ara" />
      <CommandList>
        <CommandEmpty>Sonuç yok</CommandEmpty>
        {groups.map(([group, items]) => (
          <CommandGroup key={group} heading={group}>
            {items.map((item) => (
              <CommandItem
                key={item.path}
                value={`${item.label} ${item.path}`}
                onSelect={() => {
                  onOpenChange(false);
                  navigate(item.path);
                }}
              >
                {item.label}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
}
