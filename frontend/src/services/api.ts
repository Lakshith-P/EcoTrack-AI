export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

type ApiFailure = { detail?: string | { msg?: string } }

export async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(API_BASE_URL + path, init)
  } catch {
    throw new Error('Backend is unreachable at ' + API_BASE_URL + '. Start it from the project root with: python -m uvicorn backend.app:app --reload --host 127.0.0.1 --port 8000')
  }
  const payload = await response.json().catch(() => ({})) as ApiFailure
  if (!response.ok) {
    const detail = typeof payload.detail === 'string' ? payload.detail : payload.detail?.msg
    if (response.status === 503 && detail?.toLowerCase().includes('dataset')) {
      throw new Error('Dataset unavailable: ' + detail)
    }
    if (response.status === 503 && detail?.toLowerCase().includes('model')) {
      throw new Error('Model not trained: ' + detail)
    }
    throw new Error(detail || 'EcoTrack API returned HTTP ' + response.status)
  }
  return payload as T
}

export function postJson<T>(path: string, body: unknown): Promise<T> {
  return requestJson<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}
