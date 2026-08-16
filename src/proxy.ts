import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE } from '@/lib/auth';

// Public paths that never require auth or setup
const PUBLIC_PATHS = ['/setup', '/login'];
const PUBLIC_API_PREFIXES = ['/api/setup', '/api/auth'];

function isPublic(pathname: string): boolean {
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'))) return true;
  if (PUBLIC_API_PREFIXES.some((p) => pathname.startsWith(p))) return true;
  return false;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Always allow static assets and Next.js internals
  if (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/public/')
  ) {
    return NextResponse.next();
  }

  // Inject x-pathname header so layout.tsx can read the current route
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', pathname);
  const response = NextResponse.next({ request: { headers: requestHeaders } });

  // Public routes pass through unconditionally (after injecting header)
  if (isPublic(pathname)) {
    return response;
  }

  // Check for a valid session cookie
  const session = request.cookies.get(SESSION_COOKIE);
  if (!session?.value) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('from', pathname);
    return NextResponse.redirect(loginUrl);
  }


  return response;
}

export const config = {
  matcher: [
    /*
     * Match all paths except static files and Next.js internals.
     * Proxy still runs for _next/data routes (intentional security behavior per Next.js docs).
     */
    '/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)',
  ],
};

