import { supabase } from '@/lib/supabase';

export type Asset = {
  id: string;
  asset_code: string;
  name: string;
  category_id: string | null;
  manufacturer: string | null;
  model_number: string | null;
  serial_number: string | null;
  facility_id: string | null;
  department_id: string | null;
  location_text: string | null;
  condition: string;
  criticality: string;
  record_state: 'draft' | 'active' | 'archived';
  maintenance_required: boolean;
  maintenance_frequency: string | null;
  installation_date: string | null;
  next_maintenance_date: string | null;
  created_at: string;
};

export type AssetInput = Pick<Asset, 'name' | 'category_id' | 'manufacturer' | 'model_number' | 'serial_number' | 'facility_id' | 'department_id' | 'location_text' | 'condition' | 'criticality' | 'maintenance_frequency' | 'installation_date' | 'next_maintenance_date'>;

export async function listAssets(search = ''): Promise<Asset[]> {
  let query = supabase.from('assets').select('*').neq('record_state', 'archived').order('created_at', { ascending: false });
  if (search.trim()) query = query.or(`name.ilike.%${search.trim()}%,asset_code.ilike.%${search.trim()}%,serial_number.ilike.%${search.trim()}%`);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Asset[];
}

export async function createAsset(input: AssetInput): Promise<Asset> {
  const { data, error } = await supabase.from('assets').insert({ ...input, record_state: 'draft' }).select('*').single();
  if (error) throw error;
  return data as Asset;
}
