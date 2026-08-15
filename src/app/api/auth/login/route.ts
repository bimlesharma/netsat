import { NextResponse } from 'next/server';
import { ensureDbInit } from '@/db/init';
import { getSettings } from '@/lib/settings';
import { verifyPassword, generateSessionToken, SESSION_COOKIE, SESSION_DURATION_SECONDS } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    await ensureDbInit();
    const body = await req.json() as { username?: string; password?: string };
    const { username, password } = body;

    if (!username || !password) {
      return NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
    }

    const settings = await getSettings();
    const storedUsername = settings.admin_username;
    const storedHash = settings.admin_password_hash;

    if (!storedUsername || !storedHash) {
      return NextResponse.json({ error: 'No admin account configured. Please complete setup first.' }, { status: 403 });
    }

    if (username !== storedUsername) {
      return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });
    }

    const valid = await verifyPassword(password, storedHash);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });
    }

    const token = generateSessionToken();

    const response = NextResponse.json({ success: true });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_DURATION_SECONDS,
    });
    return response;
  } catch (err) {
    console.error('[auth/login] Error:', err);
    return NextResponse.json({ error: 'Login failed' }, { status: 500 });
  }
}
