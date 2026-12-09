'use client'

import { FormEvent, useState } from 'react'

export default function LoginPage() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  function fail(message: string) {
    setError(message)
    setShake(true)
    setTimeout(() => setShake(false), 600)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!password) return
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (res.ok) {
        window.location.href = '/home'
        return
      }
      setPassword('')
      fail(res.status === 401 ? 'Wrong password. Please try again.' : 'Login failed. Please try again later.')
    } catch {
      fail('Network error. Please try again.')
    }
    setSubmitting(false)
  }

  return (
    <main className="min-h-screen relative overflow-hidden bg-indigo-900 flex flex-col items-center justify-center px-4">

      {/* Moving background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <style>{`
          @keyframes moveDiagonal {
            0% { transform: translate(0, 0); }
            100% { transform: translate(200px, 200px); }
          }
          .moving-bg {
            animation: moveDiagonal 6s linear infinite;
          }
          @keyframes shake {
            0%, 100% { transform: translateX(0); }
            20% { transform: translateX(-10px); }
            40% { transform: translateX(10px); }
            60% { transform: translateX(-10px); }
            80% { transform: translateX(10px); }
          }
          .shake {
            animation: shake 0.5s ease-in-out;
          }
        `}</style>
        <div className="moving-bg" style={{
          position: 'absolute',
          top: '-200px',
          left: '-200px',
          width: 'calc(100% + 400px)',
          height: 'calc(100% + 400px)',
          backgroundImage: 'url(/mark.png)',
          backgroundRepeat: 'repeat',
          backgroundSize: '200px 67px',
          opacity: 0.15,
        }} />
      </div>

      {/* Logo */}
      <div className="relative z-10 text-center mb-10">
        <div className="flex justify-center mb-4">
          <img src="/icon-192x192.png" alt="JH Forum" style={{width: '150px', height: '96px'}} className="rounded-3xl shadow-2xl" />
        </div>
        <h1 className="text-3xl font-bold text-white">JH Forum</h1>
        <p className="text-indigo-300 mt-2 text-lg font-medium">우리들의 소중한 모임 기록</p>
        <p className="text-indigo-400 mt-1 text-sm">Since 30+ Years</p>
      </div>

      {/* Password form */}
      <form onSubmit={handleSubmit} className={`relative z-10 w-full max-w-xs ${shake ? 'shake' : ''}`}>
        <label htmlFor="password" className="sr-only">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          autoFocus
          placeholder="Password"
          value={password}
          onChange={e => { setPassword(e.target.value); setError('') }}
          className={`w-full rounded-2xl bg-white/10 text-white placeholder-white/40 px-4 py-4 text-lg text-center outline-none border-2 transition ${
            error ? 'border-red-400' : 'border-white/20 focus:border-white/60'
          }`}
        />

        {error && <p className="text-red-400 text-sm text-center mt-3">{error}</p>}

        <button
          type="submit"
          disabled={submitting || !password}
          className="w-full mt-4 h-14 rounded-2xl bg-white/20 text-white text-lg font-semibold hover:bg-white/30 active:scale-95 transition disabled:opacity-40"
        >
          {submitting ? 'Checking...' : 'Log in'}
        </button>
      </form>
    </main>
  )
}
