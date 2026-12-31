import { supabase } from '@/lib/supabase';

export type AccountType = 'staff' | 'admin';
export type RegistrationLookup = { facility_id: string; facility_name: string; department_id: string | null; department_name: string | null };

async function invoke(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('register-with-key', { body });
  if (error) {
    const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(typeof detail?.error === 'string' ? detail.error : 'Registration service is unavailable.');
  }
  if (!data || typeof data !== 'object') throw new Error('Registration service returned an invalid response.');
  if ('error' in data && typeof data.error === 'string') throw new Error(data.error);
  return data as Record<string, unknown>;
}

export async function verifyRegistrationKey(key: string): Promise<AccountType> {
  const data = await invoke({ action: 'verify', key });
  return data.accountType === 'admin' ? 'admin' : 'staff';
}

export async function registerWithKey(payload: { accountType: AccountType; key: string; full_name: string; password: string; phone?: string; designation?: string; facility_id?: string; department_id?: string }): Promise<{ user_code: string; role: string; account_type: string }> {
  const data = await invoke({ action: 'register', ...payload });
  if (typeof data.user_code !== 'string' || typeof data.role !== 'string' || typeof data.account_type !== 'string') throw new Error('Registration service returned an invalid response.');
  return { user_code: data.user_code, role: data.role, account_type: data.account_type };
}

export async function fetchRegistrationLookup(): Promise<RegistrationLookup[]> {
  const { data, error } = await supabase.rpc('registration_lookup');
  if (error) throw new Error('Could not load hospital locations.');
  return (data ?? []) as RegistrationLookup[];
}
