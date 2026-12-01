import { supabase } from '@/integrations/supabase/client';

const SESSION_KEY = 'fastcut_admin_session';

export function saveAdminSession(token: string) {
  sessionStorage.removeItem('admin_authenticated');
  sessionStorage.setItem(SESSION_KEY, token);
}

export function clearAdminSession() {
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem('admin_authenticated');
}

export async function adminRequest(body: Record<string, unknown>) {
  const token = sessionStorage.getItem(SESSION_KEY);
  if (!token) throw new Error('Admin sign-in required');
  const { data, error } = await supabase.functions.invoke('manage-licenses', {
    body: { ...body, admin_token: token },
  });
  if (error || !data?.success) {
    if (data?.unauthorized) {
      clearAdminSession();
      window.location.assign('/admin-login');
    }
    throw new Error(data?.error || 'Admin request failed');
  }
  return { data, error: null };
}