import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isAccessLocked } from './accessLock.ts';
import { fingerprint, passwordMatches, validSessionToken, sessionIsCurrent, newSessionToken } from './adminAccess.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-forwarded-for',
};

// Helper to get client IP
function getClientIP(req: Request): string {
  // Check various headers for the client IP
  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim();
  }
  const realIP = req.headers.get('x-real-ip');
  if (realIP) {
    return realIP;
  }
  const cfConnectingIP = req.headers.get('cf-connecting-ip');
  if (cfConnectingIP) {
    return cfConnectingIP;
  }
  return 'unknown';
}

// Helper to get IP geolocation
async function getIPLocation(ip: string): Promise<{ country?: string; city?: string; region?: string; isp?: string }> {
  if (ip === 'unknown' || ip === '127.0.0.1' || ip === '::1') {
    return { country: 'Local', city: 'Local', region: 'Local', isp: 'Local' };
  }
  
  try {
    // Using ip-api.com free tier (limited to 45 requests per minute)
    const response = await fetch(`http://ip-api.com/json/${ip}?fields=status,country,city,regionName,isp`);
    const data = await response.json();
    
    if (data.status === 'success') {
      return {
        country: data.country || null,
        city: data.city || null,
        region: data.regionName || null,
        isp: data.isp || null
      };
    }
  } catch (error) {
    console.error('Geolocation lookup failed:', error);
  }
  
  return {};
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const clientIP = getClientIP(req);
    const userAgent = req.headers.get('user-agent') || 'unknown';
    const { action, admin_token, password: loginPassword, admin_secret: _legacySecret, ...data } = await req.json();

    const adminPassword = Deno.env.get('ADMIN_PASSWORD') || '';
    const sessionSecret = Deno.env.get('ADMIN_SESSION_SECRET') || '';
    const json = (body: Record<string, unknown>) => new Response(JSON.stringify(body), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

    if (action === 'admin_login') {
      if (adminPassword.length < 12 || sessionSecret.length < 32) {
        return json({ success: false, error: 'Admin sign-in is not configured. Please contact the app owner.' });
      }
      const [networkLimit, globalLimit] = await Promise.all([
        supabase.rpc('consume_admin_login_attempt', { p_bucket: await fingerprint(`ip:${clientIP}`, sessionSecret), p_limit: 10 }),
        supabase.rpc('consume_admin_login_attempt', { p_bucket: await fingerprint('global', sessionSecret), p_limit: 100 }),
      ]);
      if (networkLimit.error || globalLimit.error) throw new Error('Admin sign-in temporarily unavailable');
      if (!networkLimit.data || !globalLimit.data) return json({ success: false, error: 'Too many sign-in attempts. Please try again in 15 minutes.' });
      if (!await passwordMatches(loginPassword, adminPassword, sessionSecret)) {
        return json({ success: false, error: 'Incorrect admin password' });
      }
      const token = newSessionToken();
      const expires_at = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const { error } = await supabase.from('admin_access_sessions').insert({
        token_hash: await fingerprint(token, sessionSecret), expires_at,
      });
      if (error) throw error;
      return json({ success: true, token, expires_at });
    }

    // Validate action doesn't require authentication
    if (action === 'validate') {
      const { license_key } = data;
      const { data: statuses, error: lockError } = await supabase
        .from('licenses').select('status');
      if (lockError) throw lockError;
      if (isAccessLocked((statuses ?? []).map((license) => license.status))) {
        return new Response(JSON.stringify({ valid: false, blocked: true, error: 'Access Denied' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      
      // Get geolocation data for logging
      const location = await getIPLocation(clientIP);
      
      // Check if IP is blocked first
      const { data: blockedIP } = await supabase
        .from('blocked_ips')
        .select('*')
        .eq('ip_address', clientIP)
        .single();

      if (blockedIP) {
        // Check if 5 seconds have passed since the IP was blocked
        const blockedAt = new Date(blockedIP.created_at);
        const now = new Date();
        const secondsSinceBlocked = (now.getTime() - blockedAt.getTime()) / 1000;
        
        if (secondsSinceBlocked >= 5) {
          console.log('Blocked IP attempted access:', clientIP);
          // Log the blocked attempt with location
          await supabase.from('ip_logs').insert({
            ip_address: clientIP,
            license_key: license_key || null,
            user_agent: userAgent,
            action: 'blocked_attempt',
            country: location.country,
            city: location.city,
            region: location.region,
            isp: location.isp
          });
          
          return new Response(JSON.stringify({ 
            valid: false, 
            error: 'Access denied from this location',
            blocked: true
          }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        // In grace period - return warning with seconds remaining
        const secondsRemaining = Math.ceil(5 - secondsSinceBlocked);
        console.log('IP blocked but in grace period:', clientIP, 'seconds remaining:', secondsRemaining);
        return new Response(JSON.stringify({ 
          valid: false, 
          error: 'Your access is being revoked',
          grace_period: true,
          seconds_remaining: secondsRemaining,
          reason: blockedIP.reason
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      
      if (!license_key) {
        return new Response(JSON.stringify({ 
          valid: false, 
          error: 'License key is required' 
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: license, error } = await supabase
        .from('licenses')
        .select('*')
        .eq('license_key', license_key)
        .single();

      if (error || !license) {
        console.log('License not found:', license_key);
        // Log failed attempt with location
        await supabase.from('ip_logs').insert({
          ip_address: clientIP,
          license_key: license_key,
          user_agent: userAgent,
          action: 'invalid_license',
          country: location.country,
          city: location.city,
          region: location.region,
          isp: location.isp
        });
        
        return new Response(JSON.stringify({ 
          valid: false, 
          error: 'Invalid license key' 
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Check if license is suspended
      if (license.status === 'suspended') {
        await supabase.from('ip_logs').insert({
          ip_address: clientIP,
          license_key: license_key,
          user_agent: userAgent,
          action: 'suspended_license',
          country: location.country,
          city: location.city,
          region: location.region,
          isp: location.isp
        });
        
        return new Response(JSON.stringify({ 
          valid: false, 
          error: 'Access Denied',
          blocked: true,
          reason: license.suspended_reason 
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Check if license is expired
      const now = new Date();
      const expiryDate = new Date(license.expiry_date);
      if (expiryDate < now) {
        await supabase.from('ip_logs').insert({
          ip_address: clientIP,
          license_key: license_key,
          user_agent: userAgent,
          action: 'expired_license',
          country: location.country,
          city: location.city,
          region: location.region,
          isp: location.isp
        });
        
        return new Response(JSON.stringify({ 
          valid: false, 
          error: 'License has expired',
          expiry_date: license.expiry_date 
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // License is valid - log successful access with location
      await supabase.from('ip_logs').insert({
        ip_address: clientIP,
        license_key: license_key,
        user_agent: userAgent,
        action: 'valid_access',
        country: location.country,
        city: location.city,
        region: location.region,
        isp: location.isp
      });

      return new Response(JSON.stringify({ 
        valid: true,
        company_name: license.company_name,
        expiry_date: license.expiry_date,
        status: license.status
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Every admin action is checked against a server-issued, revocable session.
    if (!validSessionToken(admin_token) || sessionSecret.length < 32) {
      return json({ success: false, unauthorized: true, error: 'Admin sign-in required' });
    }
    const tokenHash = await fingerprint(admin_token, sessionSecret);
    const { data: session, error: sessionError } = await supabase.from('admin_access_sessions')
      .select('expires_at').eq('token_hash', tokenHash).maybeSingle();
    if (sessionError) throw sessionError;
    if (!sessionIsCurrent(session?.expires_at)) {
      return json({ success: false, unauthorized: true, error: 'Admin session expired. Please sign in again.' });
    }

    if (action === 'admin_verify') return json({ success: true });
    if (action === 'admin_logout') {
      const { error } = await supabase.from('admin_access_sessions').delete().eq('token_hash', tokenHash);
      if (error) throw error;
      return json({ success: true });
    }

    switch (action) {
      case 'list_announcements': {
        const { data: announcements, error } = await supabase.from('announcements').select('*')
          .order('priority', { ascending: false }).order('created_at', { ascending: false });
        if (error) throw error;
        return json({ success: true, announcements });
      }
      case 'create_announcement': {
        if (typeof data.title !== 'string' || !data.title.trim() || data.title.length > 255 ||
            typeof data.content !== 'string' || !data.content.trim() || data.content.length > 10000 ||
            !['info', 'warning', 'success', 'promo'].includes(data.type) || !Number.isInteger(data.priority)) {
          return json({ success: false, error: 'Check the announcement details' });
        }
        const { error } = await supabase.from('announcements').insert({
          title: data.title, content: data.content, type: data.type, priority: data.priority, is_active: true,
        });
        if (error) throw error;
        return json({ success: true });
      }
      case 'toggle_announcement':
      case 'delete_announcement': {
        if (typeof data.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(data.id) ||
            (action === 'toggle_announcement' && typeof data.is_active !== 'boolean')) {
          return json({ success: false, error: 'Check the announcement details' });
        }
        const result = action === 'toggle_announcement'
          ? await supabase.from('announcements').update({ is_active: data.is_active }).eq('id', data.id)
          : await supabase.from('announcements').delete().eq('id', data.id);
        if (result.error) throw result.error;
        return json({ success: true });
      }
      case 'create': {
        // Generate license key and API key
        const { data: licenseKey } = await supabase.rpc('generate_license_key');
        const { data: apiKey } = await supabase.rpc('generate_api_key');

        const { data: license, error } = await supabase
          .from('licenses')
          .insert({
            company_name: data.company_name,
            license_key: licenseKey,
            api_key: apiKey,
            expiry_date: data.expiry_date,
            status: data.status || 'trial',
            notes: data.notes || null,
          })
          .select()
          .single();

        if (error) throw error;

        return new Response(JSON.stringify({ success: true, license }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'list': {
        const { data: licenses, error } = await supabase
          .from('licenses')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) throw error;

        return new Response(JSON.stringify({ success: true, licenses }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'update': {
        const { id, ...updateData } = data;
        const { data: license, error } = await supabase
          .from('licenses')
          .update(updateData)
          .eq('id', id)
          .select()
          .single();

        if (error) throw error;

        return new Response(JSON.stringify({ success: true, license }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'suspend': {
        const { data: license, error } = await supabase
          .from('licenses')
          .update({
            status: 'suspended',
            suspended_at: new Date().toISOString(),
            suspended_reason: data.reason || 'Suspended by admin',
          })
          .eq('id', data.id)
          .select()
          .single();

        if (error) throw error;

        return new Response(JSON.stringify({ success: true, license }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'delete': {
        const { error } = await supabase
          .from('licenses')
          .delete()
          .eq('id', data.id);

        if (error) throw error;

        return new Response(JSON.stringify({ success: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'regenerate_key': {
        // Generate a new license key
        const { data: newLicenseKey } = await supabase.rpc('generate_license_key');
        
        const { data: license, error } = await supabase
          .from('licenses')
          .update({ license_key: newLicenseKey })
          .eq('id', data.id)
          .select()
          .single();

        if (error) throw error;

        console.log('License key regenerated for:', license.company_name);
        
        return new Response(JSON.stringify({ 
          success: true, 
          license,
          message: 'License key regenerated. All devices using the old key will be logged out.'
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'stats': {
        const { data: licenses } = await supabase
          .from('licenses')
          .select('status');

        const stats = {
          total: licenses?.length || 0,
          active: licenses?.filter(l => l.status === 'active').length || 0,
          trial: licenses?.filter(l => l.status === 'trial').length || 0,
          suspended: licenses?.filter(l => l.status === 'suspended').length || 0,
          expired: licenses?.filter(l => l.status === 'expired').length || 0,
        };

        return new Response(JSON.stringify({ success: true, stats }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // IP Management Actions
      case 'list_ip_logs': {
        const { data: logs, error } = await supabase
          .from('ip_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(500);

        if (error) throw error;

        return new Response(JSON.stringify({ success: true, logs }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'list_blocked_ips': {
        const { data: blocked, error } = await supabase
          .from('blocked_ips')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) throw error;

        return new Response(JSON.stringify({ success: true, blocked }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'block_ip': {
        const { data: blocked, error } = await supabase
          .from('blocked_ips')
          .insert({
            ip_address: data.ip_address,
            reason: data.reason || 'Blocked by admin',
            blocked_by: null,
          })
          .select()
          .single();

        if (error) throw error;

        return new Response(JSON.stringify({ success: true, blocked }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'unblock_ip': {
        const { error } = await supabase
          .from('blocked_ips')
          .delete()
          .eq('id', data.id);

        if (error) throw error;

        return new Response(JSON.stringify({ success: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      default:
        return new Response(JSON.stringify({ error: 'Invalid action' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
  } catch (error) {
    console.error('Error in manage-licenses function:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
