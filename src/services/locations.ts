import { supabase } from '@/lib/supabase';

export type Facility = { id: string; name: string; code: string; status: 'Active' | 'Inactive' };
export type Department = { id: string; facility_id: string; name: string; code: string; status: 'Active' | 'Inactive' };

export async function listFacilities(): Promise<Facility[]> {
  const { data, error } = await supabase.from('facilities').select('id,name,code,status').eq('status', 'Active').order('name');
  if (error) throw error;
  return (data ?? []) as Facility[];
}

export async function listDepartments(): Promise<Department[]> {
  const { data, error } = await supabase.from('departments').select('id,facility_id,name,code,status').eq('status', 'Active').order('name');
  if (error) throw error;
  return (data ?? []) as Department[];
}

export async function createFacility(name: string, code: string): Promise<Facility> {
  const { data, error } = await supabase.from('facilities').insert({ name, code: code.toUpperCase() }).select('id,name,code,status').single();
  if (error) throw error;
  return data as Facility;
}

export async function createDepartment(facilityId: string, name: string, code: string): Promise<Department> {
  const { data, error } = await supabase.from('departments').insert({ facility_id: facilityId, name, code: code.toUpperCase() }).select('id,facility_id,name,code,status').single();
  if (error) throw error;
  return data as Department;
}
