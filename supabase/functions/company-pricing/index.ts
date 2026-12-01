import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const TABLES: Record<string, string> = {
  ip_company_settings: 'company_scope,ip_address',
  ip_material_prices: 'company_scope,ip_address,material_name',
  ip_edging_prices: 'company_scope,ip_address,edging_name',
};
const reply = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (message: string, code?: string) => reply({ data: null, error: { message, code } });

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  try {
    const { license_key, ip_address, company_scope, table, op, values, id } = await req.json();
    if (typeof license_key !== 'string' || license_key.length > 64) return fail('Access Denied');
    if (typeof ip_address !== 'string' || !ip_address || ip_address.length > 64) return fail('Invalid request');
    if (company_scope !== 'abv' && company_scope !== 'alumen') return fail('Invalid request');
    if (!(table in TABLES)) return fail('Invalid request');

    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: lic } = await db.from('licenses').select('status, expiry_date').eq('license_key', license_key).maybeSingle();
    if (!lic || lic.status !== 'active' || new Date(lic.expiry_date) <= new Date()) return fail('Access Denied');

    const scope = { ip_address, company_scope };
    const clean = (row: Record<string, unknown>) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Invalid row');
      const { id: _i, ip_address: _a, company_scope: _c, created_at: _ca, updated_at: _u, ...rest } = row;
      return rest;
    };
    let res;
    if (op === 'select') {
      const q = db.from(table).select('*').match(scope);
      res = table === 'ip_company_settings' ? await q.order('updated_at', { ascending: false }).limit(1).maybeSingle() : await q;
    } else if (op === 'insert' || op === 'upsert') {
      const rows = (Array.isArray(values) ? values : [values]).slice(0, 1000).map(r => ({ ...clean(r), ...scope }));
      const q = op === 'insert' ? db.from(table).insert(rows) : db.from(table).upsert(rows, { onConflict: TABLES[table] });
      res = Array.isArray(values) ? await q.select() : await q.select().single();
    } else if (op === 'update' && typeof id === 'string') {
      res = await db.from(table).update(clean(values)).eq('id', id).match(scope);
    } else if (op === 'delete' && typeof id === 'string') {
      res = await db.from(table).delete().eq('id', id).match(scope);
    } else return fail('Invalid request');
    if (res.error) return fail('Could not save changes', res.error.code);
    return reply({ data: res.data ?? null, error: null });
  } catch (e) {
    console.error('company-pricing error', e);
    return fail('Invalid request');
  }
});
