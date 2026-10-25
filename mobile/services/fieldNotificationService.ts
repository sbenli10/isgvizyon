import { supabase } from "@/lib/supabase";
export async function refreshFieldNotifications(){await supabase.rpc("refresh_my_field_notifications");}
