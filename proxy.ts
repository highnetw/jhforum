// The login page lives at "/" (the PWA start_url).
// - Signed out: every other page redirects to "/".
// - Signed in: "/" redirects to "/home".
// API routes are excluded here and check the session themselves (returning 401),
// which also keeps photo uploads from being buffered by the proxy.

import { NextRequest, NextResponse } from 'next/server'
import { isAuthenticated } from '@/lib/auth'

export async function proxy(request: NextRequest) {
  const authed = await isAuthenticated(request)
  const isLoginPage = request.nextUrl.pathname === '/'

  if (authed && isLoginPage) return NextResponse.redirect(new URL('/home', request.url))
  if (!authed && !isLoginPage) return NextResponse.redirect(new URL('/', request.url))
  return NextResponse.next()
}

export const config = {
  // Skip API routes, Next.js internals and any file with an extension (icons, manifest.json, mark.png).
  matcher: ['/((?!api/|_next/static|_next/image|.*\\..*).*)'],
}
