import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
const env = (k: string) => Deno.env.get(k)!;
Deno.serve(async (req) => {
  if (req.headers.get('x-secret') !== env('WEBHOOK_SECRET')) return new Response('no', { status: 401 });
  const { record } = await req.json();
  if (record?.status !== 'new') return new Response('skip');
  webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC'), env('VAPID_PRIVATE'));
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
  const { data } = await db.from('push_subs').select();
  const body = `টোকেন ${record.no}: ${record.customer}${record.table_no ? ' (টেবিল ' + record.table_no + ')' : ''}, ৳${record.total}`;
  await Promise.all((data ?? []).map((s) => webpush.sendNotification(s.sub, JSON.stringify({ body })).catch(async (e) => {
    if (e.statusCode === 404 || e.statusCode === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint);
  })));
  return new Response('ok');
});
