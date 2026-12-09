// Session helpers shared by the proxy and the API routes.
// Uses Web Crypto only, so it runs in any Next.js runtime.

import { NextRequest, NextResponse } from 'next/server'

export const SESSION_COOKIE = 'jhforum_session'
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30 // 30 days, in seconds

const encoder = new TextEncoder()

function getAppPassword(): string {
  const password = process.env.APP_PASSWORD
  if (!password) throw new Error('APP_PASSWORD is not set')
  return password
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2, '0')).join('')
}

// Constant-time comparison to avoid leaking information through timing.
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function sha256(value: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
}

// The signing key is derived from APP_PASSWORD, so changing the password
// invalidates every existing session.
async function sign(message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(getAppPassword()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(message)))
}

export async function checkPassword(input: string): Promise<boolean> {
  // Hash both sides so the comparison is always over equal-length strings.
  return safeEqual(await sha256(input), await sha256(getAppPassword()))
}

// Token format: "<expiresAtMs>.<hmac>"
export async function createSessionToken(): Promise<string> {
  const expiresAt = Date.now() + SESSION_MAX_AGE * 1000
  return `${expiresAt}.${await sign(`session:${expiresAt}`)}`
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false
  const [expiresAt, signature] = token.split('.')
  if (!expiresAt || !signature) return false
  if (!/^\d+$/.test(expiresAt) || Number(expiresAt) < Date.now()) return false
  return safeEqual(signature, await sign(`session:${expiresAt}`))
}

export async function isAuthenticated(request: NextRequest): Promise<boolean> {
  return verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)
}

// Returns a 401 response when the request has no valid session, otherwise null.
export async function requireAuth(request: NextRequest): Promise<NextResponse | null> {
  if (await isAuthenticated(request)) return null
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}
