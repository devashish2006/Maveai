import { NextResponse } from 'next/server';

// Lightweight gate: redirects page requests without a session cookie to /login.
// The session itself is verified server-side (getCurrentUser) on every page and API call.
export function proxy(request) {
  const hasSession = request.cookies.has('mei_session');
  if (!hasSession) {
    const url = new URL('/login', request.url);
    const next = request.nextUrl.pathname + request.nextUrl.search;
    if (next !== '/') url.searchParams.set('next', next);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|login|_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|jpg|ico)$).*)'],
};
