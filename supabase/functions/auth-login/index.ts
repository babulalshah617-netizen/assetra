import { createClient } from 'npm:@supabase/supabase-js@2.58.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });


Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const body = await req.json();
    const userCode = typeof body.user_code === 'string' ? body.user_code.trim().toUpperCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const gateway = body.gateway === 'admin' ? 'admin' : body.gateway === 'employee' ? 'employee' : null;
    if (!userCode || !password || !gateway) return json({ error: 'Invalid credentials' }, 401);

    const service = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: profile } = await service.from('profiles').select('id,user_code,account_type,status,failed_attempts,locked_until,must_change_password').eq(userCode.includes('@') ? 'email' : 'user_code', userCode.includes('@') ? userCode.toLowerCase() : userCode).maybeSingle();
    if (profile?.locked_until && new Date(profile.locked_until) > new Date()) return json({ error: 'Account temporarily locked' }, 423);
    const expectedType = gateway === 'admin' ? 'admin' : 'employee';
    const account = profile ? await service.auth.admin.getUserById(profile.id) : null;
    const email = account?.data.user?.email ?? `${userCode.toLowerCase()}@users.avron360.internal`;
    // separate client: signing in would otherwise replace the service role on later writes
    const signer = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const { data: authData, error: authError } = await signer.auth.signInWithPassword({ email, password });
    if (authError || !authData.session || !profile || profile.status !== 'Active' || profile.account_type !== expectedType) {
      if (profile) {
        const failedAttempts = (profile.failed_attempts ?? 0) + 1;
        await service.from('profiles').update({ failed_attempts: failedAttempts >= 5 ? 0 : failedAttempts, locked_until: failedAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null }).eq('id', profile.id);
      }
      return json({ error: profile?.locked_until ? 'Account temporarily locked' : 'Invalid credentials' }, profile?.locked_until ? 423 : 401);
    }
    await service.from('profiles').update({ failed_attempts: 0, locked_until: null, last_login_at: new Date().toISOString() }).eq('id', profile.id);
    await service.from('audit_logs').insert({ user_id: profile.id, action: 'login', entity: 'profiles', entity_id: profile.id, new_data: { gateway } });
    return json({ session: authData.session, must_change_password: profile.must_change_password });
  } catch {
    return json({ error: 'Invalid credentials' }, 401);
  }
});
