import type { Notification } from "@/types/domain";
export function mergeNotification(current: Notification[], incoming: Notification) {
  return [incoming, ...current.filter((item) => item.id !== incoming.id)].slice(0, 50);
}
