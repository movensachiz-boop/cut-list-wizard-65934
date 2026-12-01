import { supabase } from '@/integrations/supabase/client';
import type { CompanyId } from '@/lib/companyCatalog';

type PricingTable = 'ip_company_settings' | 'ip_material_prices' | 'ip_edging_prices';
type Op = 'select' | 'insert' | 'upsert' | 'update' | 'delete';

const storedLicenseKey = (): string => {
  try { return JSON.parse(localStorage.getItem('app_license') || '{}').license_key || ''; } catch { return ''; }
};

// All pricing reads/writes go through a server function that checks the active license.
export async function pricingApi<T = any>(args: { table: PricingTable; op: Op; ipAddress: string; company: CompanyId; values?: unknown; id?: string }): Promise<{ data: T | null; error: { message: string; code?: string } | null }> {
  const { data, error } = await supabase.functions.invoke('company-pricing', {
    body: { license_key: storedLicenseKey(), ip_address: args.ipAddress, company_scope: args.company, table: args.table, op: args.op, values: args.values, id: args.id },
  });
  if (error) return { data: null, error: { message: 'Request failed' } };
  return data;
}
