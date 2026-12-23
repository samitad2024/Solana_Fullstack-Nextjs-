import { NextResponse, type NextRequest } from 'next/server';

const SESSION_COOKIE_NAME = process.env['SESSION_COOKIE_NAME'] || 'solana_session';

const PUBLIC_PAGE_PATHS = new Set(['/login']);
const PUBLIC_API_PREFIXES = ['/api/v1/auth/login', '/api/health'];

function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  const scriptSrc =
    process.env['NODE_ENV'] === 'production'
      ? "'self' 'unsafe-inline'"
      : "'self' 'unsafe-inline' 'unsafe-eval'";
  res.headers.set(
    'Content-Security-Policy',
    `default-src 'self'; script-src ${scriptSrc}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`,
  );
  if (process.env['NODE_ENV'] === 'production') {
    res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  return res;
}

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const requestId = req.headers.get('x-request-id') || crypto.randomUUID();

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-request-id', requestId);

  if (
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico' ||
    PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set('x-request-id', requestId);
    return applySecurityHeaders(res);
  }

  // API routes enforce auth independently and return JSON 401 rather than HTML redirects.
  if (pathname.startsWith('/api/')) {
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set('x-request-id', requestId);
    return applySecurityHeaders(res);
  }

  const hasCookie = Boolean(req.cookies.get(SESSION_COOKIE_NAME)?.value);

  if (!hasCookie && !PUBLIC_PAGE_PATHS.has(pathname)) {
    const loginUrl = new URL('/login', req.url);
    const nextPath = `${pathname}${search}`;
    loginUrl.searchParams.set('next', nextPath);
    const redirectRes = NextResponse.redirect(loginUrl);
    redirectRes.headers.set('x-request-id', requestId);
    return applySecurityHeaders(redirectRes);
  }

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set('x-request-id', requestId);
  return applySecurityHeaders(res);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

