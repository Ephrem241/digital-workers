-- Remove the alerts of migration 0020 (spec 0018). Notifications (0022)
-- replaced them, and 0022 already copied each admin's choices.
--
-- APPLY ONLY AFTER the website with the Notifications Center is live: the
-- site before it still calls these functions, and its bell would stop
-- working. `supabase db push` applies every waiting migration at once, so
-- apply 0022 alone first.

drop function public.admin_list_alerts(integer);
drop function public.admin_mark_alerts_seen(timestamptz);
drop function public.admin_get_alert_settings();
drop function public.admin_save_alert_settings(boolean, boolean, boolean, boolean);
drop function private.my_alert_groups();

-- The index uses the function.
drop index private.audit_events_alerts_idx;
drop function private.alert_group(text);

-- As in 0022, without the table that goes away.
create or replace function public.admin_remove_admin(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_admin(p_id);
  update public.profiles p set role = 'customer' where p.id = p_id;
  delete from private.notification_preferences f where f.admin_id = p_id;
  delete from private.notification_receipts r where r.admin_id = p_id;
end;
$$;

drop table private.admin_alert_settings;
