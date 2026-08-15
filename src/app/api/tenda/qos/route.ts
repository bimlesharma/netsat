import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { clickhouse } from '@/db/client';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export const dynamic = 'force-dynamic';

let cachedCookie = '';

async function loginToTenda(base: string, pass: string) {
  try {
    const tokenRes = await fetch(`${base}/goform/getstok`, { signal: AbortSignal.timeout(5000) });
    const tokenData = await tokenRes.json() as { random?: string };
    const token = tokenData.random || '';

    const b64Pass = Buffer.from(pass).toString('base64');
    const hash = crypto.createHash('md5').update(b64Pass + token).digest('hex');

    const loginRes = await fetch(`${base}/login/Auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0' },
      body: `password=${encodeURIComponent(hash)}`,
      signal: AbortSignal.timeout(6000),
      redirect: 'manual',
    });
    
    const cookieHeader = loginRes.headers.get('set-cookie') ?? '';
    const sessionCookie = cookieHeader.split(';')[0];
    if (sessionCookie) {
      cachedCookie = sessionCookie;
      return true;
    }
  } catch (e) {
    console.error('Tenda live login error:', e);
  }
  return false;
}

async function fetchQos(base: string, cookie: string) {
  const cmd = `curl -s -b "${cookie}" "${base}/goform/getQos?random=${Date.now()}&modules=onlineList"`;
  try {
    const { stdout } = await execAsync(cmd, { timeout: 5000 });
    return stdout;
  } catch (e) {
    return '';
  }
}

export async function GET() {
  try {
    const res = await clickhouse.query({
      query: "SELECT value FROM settings WHERE key = 'router_admin_pass'",
      format: 'JSONEachRow'
    });
    const rows = await res.json<any>();
    const pass = rows[0]?.value || 'admin';
    const base = 'http://192.168.0.1';

    if (!cachedCookie) {
      const ok = await loginToTenda(base, pass);
      if (!ok) return NextResponse.json({ error: 'Login failed' }, { status: 401 });
    }

    let stdout = await fetchQos(base, cachedCookie);
    
    if (!stdout || stdout.includes('login.html')) {
      cachedCookie = '';
      const ok = await loginToTenda(base, pass);
      if (!ok) return NextResponse.json({ error: 'Re-login failed' }, { status: 401 });
      
      stdout = await fetchQos(base, cachedCookie);
    }
    
    if (stdout.includes('login.html') || !stdout) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    return NextResponse.json(JSON.parse(stdout));
  } catch (e) {
    console.error('Live QoS fetch error:', e);
    return NextResponse.json({ error: 'Failed to fetch live data' }, { status: 500 });
  }
}
