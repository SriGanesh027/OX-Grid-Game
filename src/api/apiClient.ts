import {
  APP_VERSION,
  applyMove,
  createSession,
  resetScoresState,
  restartRoundState,
  type GameMode,
  type GameSessionState,
  type HealthResponse,
} from '../game/engine';

export type TransportMode = 'live' | 'fallback';

export interface TelemetryLogEntry {
  id: string;
  method: 'GET' | 'POST' | 'DELETE';
  endpoint: string;
  status: number;
  latencyMs: number;
  transport: TransportMode;
  timestamp: string;
}

export interface ApiResult<T> {
  data: T;
  latencyMs: number;
  transport: TransportMode;
}

const localSessions = new Map<string, GameSessionState>();
const localStartTime = Date.now();
let currentTransport: TransportMode = 'live';
const telemetryLogs: TelemetryLogEntry[] = [];
const telemetryListeners = new Set<() => void>();

function recordLog(entry: Omit<TelemetryLogEntry, 'id' | 'timestamp'>): void {
  telemetryLogs.unshift({
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toLocaleTimeString([], {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  });
  if (telemetryLogs.length > 25) {
    telemetryLogs.length = 25;
  }
  telemetryListeners.forEach((fn) => fn());
}

export function subscribeTelemetry(listener: () => void): () => void {
  telemetryListeners.add(listener);
  return () => telemetryListeners.delete(listener);
}

export function getTelemetryLogs(): TelemetryLogEntry[] {
  return [...telemetryLogs];
}

export function getCurrentTransport(): TransportMode {
  return currentTransport;
}

async function fetchWithTiming<T>(
  endpoint: string,
  options: RequestInit,
  method: 'GET' | 'POST' | 'DELETE',
): Promise<{ data: T; latencyMs: number; status: number }> {
  const start = performance.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2500);

  try {
    const response = await fetch(endpoint, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers ?? {}),
      },
    });
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    if (!response.ok) {
      const errBody = await response.json().catch(() => ({}));
      const err = new Error(errBody?.error || `HTTP ${response.status}`);
      (err as Error & { status?: number; latencyMs?: number }).status = response.status;
      (err as Error & { latencyMs?: number }).latencyMs = latencyMs;
      throw err;
    }
    const data = (await response.json()) as T;
    return { data, latencyMs, status: response.status };
  } finally {
    window.clearTimeout(timer);
  }
}

function getLocalHealth(): HealthResponse {
  const perfMem = (
    performance as Performance & { memory?: { usedJSHeapSize?: number } }
  ).memory;
  const memoryKB = perfMem?.usedJSHeapSize
    ? Math.round(perfMem.usedJSHeapSize / 1024)
    : 42;
  return {
    status: 'ok',
    version: APP_VERSION,
    memoryKB,
    activeSessions: Math.max(1, localSessions.size),
    uptimeSec: Math.round((Date.now() - localStartTime) / 1000),
  };
}

export const apiClient = {
  async checkHealth(): Promise<ApiResult<HealthResponse>> {
    try {
      const { data, latencyMs, status } = await fetchWithTiming<HealthResponse>(
        '/api/health',
        { method: 'GET' },
        'GET',
      );
      currentTransport = 'live';
      recordLog({
        method: 'GET',
        endpoint: '/api/health',
        status,
        latencyMs,
        transport: 'live',
      });
      return { data, latencyMs, transport: 'live' };
    } catch {
      currentTransport = 'fallback';
      const data = getLocalHealth();
      recordLog({
        method: 'GET',
        endpoint: '/api/health',
        status: 200,
        latencyMs: 1,
        transport: 'fallback',
      });
      return { data, latencyMs: 1, transport: 'fallback' };
    }
  },

  async createSession(mode: GameMode = 'ai'): Promise<ApiResult<GameSessionState>> {
    try {
      const { data, latencyMs, status } = await fetchWithTiming<GameSessionState>(
        '/api/session',
        {
          method: 'POST',
          body: JSON.stringify({ mode }),
        },
        'POST',
      );
      currentTransport = 'live';
      localSessions.set(data.sessionId, data);
      recordLog({
        method: 'POST',
        endpoint: '/api/session',
        status,
        latencyMs,
        transport: 'live',
      });
      return { data, latencyMs, transport: 'live' };
    } catch {
      currentTransport = 'fallback';
      const session = createSession(mode);
      localSessions.set(session.sessionId, session);
      recordLog({
        method: 'POST',
        endpoint: '/api/session',
        status: 201,
        latencyMs: 1,
        transport: 'fallback',
      });
      return { data: session, latencyMs: 1, transport: 'fallback' };
    }
  },

  async makeMove(
    sessionId: string,
    row: number,
    col: number,
  ): Promise<ApiResult<GameSessionState>> {
    if (currentTransport === 'live') {
      try {
        const { data, latencyMs, status } = await fetchWithTiming<GameSessionState>(
          `/api/session/${encodeURIComponent(sessionId)}/move`,
          {
            method: 'POST',
            body: JSON.stringify({ row, col }),
          },
          'POST',
        );
        localSessions.set(data.sessionId, data);
        recordLog({
          method: 'POST',
          endpoint: `/api/session/${sessionId}/move`,
          status,
          latencyMs,
          transport: 'live',
        });
        return { data, latencyMs, transport: 'live' };
      } catch (err) {
        const httpStatus = (err as { status?: number }).status;
        // Re-throw genuine validation errors from backend (400)
        if (httpStatus === 400) {
          throw err;
        }
        // If session expired on server restart (404) or network failed, fall back cleanly
        currentTransport = 'fallback';
      }
    }

    const existing = localSessions.get(sessionId) ?? createSession('ai');
    const updated = applyMove(existing, row, col);
    localSessions.set(updated.sessionId, updated);
    recordLog({
      method: 'POST',
      endpoint: `/api/session/${sessionId}/move`,
      status: 200,
      latencyMs: 1,
      transport: 'fallback',
    });
    return { data: updated, latencyMs: 1, transport: 'fallback' };
  },

  async restartRound(
    sessionId: string,
    modeOverride?: GameMode,
  ): Promise<ApiResult<GameSessionState>> {
    if (currentTransport === 'live') {
      try {
        const { data, latencyMs, status } = await fetchWithTiming<GameSessionState>(
          `/api/session/${encodeURIComponent(sessionId)}/restart`,
          {
            method: 'POST',
            body: JSON.stringify(modeOverride ? { mode: modeOverride } : {}),
          },
          'POST',
        );
        localSessions.set(data.sessionId, data);
        recordLog({
          method: 'POST',
          endpoint: `/api/session/${sessionId}/restart`,
          status,
          latencyMs,
          transport: 'live',
        });
        return { data, latencyMs, transport: 'live' };
      } catch {
        currentTransport = 'fallback';
      }
    }

    const existing = localSessions.get(sessionId) ?? createSession(modeOverride ?? 'ai');
    const updated = restartRoundState(existing, modeOverride);
    localSessions.set(updated.sessionId, updated);
    recordLog({
      method: 'POST',
      endpoint: `/api/session/${sessionId}/restart`,
      status: 200,
      latencyMs: 1,
      transport: 'fallback',
    });
    return { data: updated, latencyMs: 1, transport: 'fallback' };
  },

  async resetScores(sessionId: string): Promise<ApiResult<GameSessionState>> {
    if (currentTransport === 'live') {
      try {
        const { data, latencyMs, status } = await fetchWithTiming<GameSessionState>(
          `/api/session/${encodeURIComponent(sessionId)}/scores`,
          { method: 'DELETE' },
          'DELETE',
        );
        localSessions.set(data.sessionId, data);
        recordLog({
          method: 'DELETE',
          endpoint: `/api/session/${sessionId}/scores`,
          status,
          latencyMs,
          transport: 'live',
        });
        return { data, latencyMs, transport: 'live' };
      } catch {
        currentTransport = 'fallback';
      }
    }

    const existing = localSessions.get(sessionId) ?? createSession('ai');
    const updated = resetScoresState(existing);
    localSessions.set(updated.sessionId, updated);
    recordLog({
      method: 'DELETE',
      endpoint: `/api/session/${sessionId}/scores`,
      status: 200,
      latencyMs: 1,
      transport: 'fallback',
    });
    return { data: updated, latencyMs: 1, transport: 'fallback' };
  },
};
