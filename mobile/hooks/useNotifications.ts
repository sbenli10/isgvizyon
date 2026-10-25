import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { queryKeys } from "@/lib/query";
import { getNotifications, markNotificationRead } from "@/services/mobileData";
import type { Notification } from "@/types/domain";
import { mergeNotification } from "@/lib/notifications";
import { devLog } from "@/lib/errors";

let notificationChannelSequence = 0;

export function useNotifications(userId: string, organizationId: string) {
  const client = useQueryClient();
  const key = useMemo(() => queryKeys.notifications(userId, organizationId), [organizationId, userId]);
  const query = useQuery({ queryKey: key, queryFn: () => getNotifications(userId) });
  const mutation = useMutation({
    mutationFn: (id: string) => markNotificationRead(userId, id),
    onSuccess: (updated) => client.setQueryData<Notification[]>(key, (items = []) => items.map((item) => item.id === updated.id ? updated : item)),
  });
  useEffect(() => {
    const channelName = `mobile-notifications:${organizationId}:${userId}:${++notificationChannelSequence}`;
    const channel = supabase.channel(channelName);
    channel.on("postgres_changes", {
      event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}`,
    }, (payload) => {
      client.setQueryData<Notification[]>(key, (items = []) => mergeNotification(items, payload.new as Notification));
    });
    channel.subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") devLog("notifications-realtime", status);
    });
    return () => { void supabase.removeChannel(channel); };
  }, [client, key, organizationId, userId]);
  return { ...query, unreadCount: (query.data ?? []).filter((item) => !item.is_read).length, markRead: mutation.mutateAsync, marking: mutation.isPending };
}
