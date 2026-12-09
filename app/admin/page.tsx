'use client'

import { useState } from 'react'
import { apiFetch } from '@/lib/api'

type Backup = { summary: { meetings: number; members: number } }

// Access is protected by the shared-password session (see proxy.ts and /api/backup).
export default function AdminPage() {
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState('')

  async function handleBackup() {
    setLoading(true)
    setDone('')

    try {
      // The server reads every jhf_ table and returns one JSON document
      const backup = await apiFetch<Backup>('/api/backup')
      const { meetings, members } = backup.summary

      // Download as a JSON file
      const json = JSON.stringify(backup, null, 2)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const dateStr = new Date().toISOString().slice(0, 10)
      a.href = url
      a.download = `jhforum_backup_${dateStr}.json`
      a.click()
      URL.revokeObjectURL(url)

      setDone(`✅ 백업 완료! 총 ${meetings}개 모임, ${members}명 회원`)
    } catch (err) {
      console.error('Backup failed', err)
      setDone('❌ 백업 실패. 다시 시도해주세요.')
    }

    setLoading(false)
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="bg-indigo-900 text-white px-4 py-5 flex items-center gap-3">
        <a href="/home" className="text-indigo-300 text-sm">← 홈</a>
        <h1 className="text-xl font-bold">⚙️ 관리자</h1>
      </header>

      <div className="max-w-lg mx-auto p-4 mt-6 space-y-4">

        {/* 백업 카드 */}
        <div className="bg-white rounded-2xl p-6 shadow border border-slate-200">
          <div className="text-2xl mb-2">💾</div>
          <h2 className="text-lg font-bold text-indigo-900 mb-1">DB 백업</h2>
          <p className="text-slate-500 text-sm mb-4">
            모든 모임 기록, 회원, 장소, 사진 경로, 명언을 JSON 파일로 다운로드합니다.
          </p>
          <button
            onClick={handleBackup}
            disabled={loading}
            className="w-full bg-indigo-800 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 disabled:opacity-50 transition"
          >
            {loading ? '백업 중...' : '📥 전체 백업 다운로드'}
          </button>
          {done && (
            <p className={`mt-3 text-sm text-center font-medium ${done.startsWith('✅') ? 'text-green-600' : 'text-red-500'}`}>
              {done}
            </p>
          )}
        </div>

        {/* 안내 */}
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
          <p className="text-xs text-amber-700 font-medium mb-1">📌 백업 안내</p>
          <ul className="text-xs text-amber-600 space-y-1">
            <li>• 사진 파일은 Supabase Storage에 보관됩니다</li>
            <li>• JSON 파일에는 사진 경로(URL)만 포함됩니다</li>
            <li>• 정기적으로 백업하는 것을 권장합니다</li>
          </ul>
        </div>

      </div>
    </main>
  )
}