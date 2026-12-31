import { createClient } from 'npm:@supabase/supabase-js@2.58.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const encoder = new TextEncoder();

async function digest(value: string): Promise<Uint8Array> { return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))); }
async function equalConstantTime(left: string, right: string): Promise<boolean> {
  const a = await digest(left); const b = await digest(right); let result = a.length === b.length ? 0 : 1;
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) result |= (a[index] ?? 0) ^ (b[index] ?? 0);
  return result === 0;
}
async function hashIp(req: Request): Promise<string> {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  return Array.from(await digest(`${forwarded}:${IP_SALT}`)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const IP_SALT = 'avron360-registration-ip-fallback-v1';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  try {
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    const staffKey = Deno.env.get('AVRON_STAFF_REGISTRATION_KEY') ?? '';
    const adminKey = Deno.env.get('AVRON_ADMIN_REGISTRATION_KEY') ?? '';
    if (staffKey.length < 12 || adminKey.length < 12 || staffKey === adminKey) return json({ error: 'Registration is not configured correctly.' }, 503);
    const body = await req.json();
    const key = typeof body.key === 'string' ? body.key : '';
    if (!key) return json({ error: 'Incorrect authorization passkey.' }, 403);

    const service = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const ipHash = await hashIp(req);
    const { data: attempt, error: limitError } = await service.rpc('reserve_registration_attempt', { p_ip: ipHash });
    if (limitError) return json({ error: 'Registration is unavailable.' }, 503);
    if (!attempt) return json({ error: 'Too many attempts. Try again later.' }, 429);
    const isAdminKey = await equalConstantTime(key, adminKey);
    const isStaffKey = await equalConstantTime(key, staffKey);
    const accountType = isAdminKey ? 'admin' : 'staff';
    const authorized = isAdminKey || isStaffKey;
    if (authorized) await service.from('registration_attempts').update({ success: true }).eq('id', attempt);
    if (!authorized) return json({ error: 'Incorrect authorization passkey.' }, 403);
    if (body.action === 'verify') return json({ authorized: true, accountType });
    if (body.action !== 'register') return json({ error: 'Invalid request.' }, 400);

    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (fullName.length < 2 || fullName.length > 120 || password.length < 10 || password.length > 72 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) return json({ error: 'Please check your name and password requirements.' }, 400);
    const facilityId = typeof body.facility_id === 'string' ? body.facility_id : null;
    const departmentId = typeof body.department_id === 'string' ? body.department_id : null;
    if (facilityId) {
      const { data: facility } = await service.from('facilities').select('id').eq('id', facilityId).eq('status', 'Active').maybeSingle();
      if (!facility) return json({ error: 'Please select a valid facility.' }, 400);
    }
    if (departmentId) {
      const { data: department } = await service.from('departments').select('id,facility_id').eq('id', departmentId).eq('status', 'Active').maybeSingle();
      if (!department || (facilityId && department.facility_id !== facilityId)) return json({ error: 'Please select a valid department.' }, 400);
    }
    const resolvedAccountType = accountType === 'admin' ? 'admin' : 'employee';
    const isAdmin = accountType === 'admin';
    const resolvedRole = isAdmin ? 'Hospital Administrator' : 'Department User';
    const { data: code, error: codeError } = await service.rpc('next_user_code', { p_account_type: resolvedAccountType });
    if (codeError || typeof code !== 'string') return json({ error: 'Registration could not be completed.' }, 500);
    const email = `${code.toLowerCase()}@users.avron360.internal`;
    const { data: created, error: createError } = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
    if (createError || !created.user) return json({ error: 'Registration could not be completed.' }, 500);
    const { error: profileError } = await service.from('profiles').update({ user_code: code, full_name: fullName, email, phone: body.phone ?? null, designation: body.designation ?? null, facility_id: facilityId, department_id: departmentId, role: resolvedRole, account_type: resolvedAccountType, status: 'Active', must_change_password: false }).eq('id', created.user.id);
    if (profileError) { await service.auth.admin.deleteUser(created.user.id); return json({ error: 'Registration could not be completed.' }, 500); }
    await service.from('auth_events').insert({ user_code: code, event: 'account_created', user_agent: 'register-with-key' });
    await service.from('audit_logs').insert({ user_id: created.user.id, action: 'self_registration', entity: 'profiles', entity_id: created.user.id, new_data: { user_code: code, role: resolvedRole, via: accountType === 'admin' ? 'admin_key' : 'staff_key' } });
    return json({ ok: true, user_code: code, account_type: resolvedAccountType, role: isAdmin ? 'Admin' : 'Staff' });
  } catch {
    return json({ error: 'Registration could not be completed.' }, 500);
  }
});


