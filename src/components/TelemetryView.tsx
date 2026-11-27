import { Activity, ArrowLeft, RefreshCw, Server, Wifi } from 'lucide-react';
import type { TelemetryLogEntry, TransportMode } from '../api/apiClient';
import type { HealthResponse } from '../game/engine';

interface TelemetryViewProps {
  health: HealthResponse | null;
  latencyMs: number;
  transport: TransportMode;
  logs: TelemetryLogEntry[];
  isPinging: boolean;
  onPingHealth: () => void;
  onBackToArena: () => void;
}

export function TelemetryView({
  health,
  latencyMs,
  transport,
  logs,
  isPinging,
  onPingHealth,
  onBackToArena,
}: TelemetryViewProps) {
  const isLive = transport === 'live';

  return (
    <section
      className="flex flex-col w-full gap-3 py-2"
      aria-label="API Health and Telemetry"
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-on-surface tracking-tight">
            Engine Telemetry
          </h2>
          <p className="text-xs font-mono text-outline">
            Live /api/health &amp; REST Latency
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPingHealth}
            disabled={isPinging}
            className="px-3 py-1.5 rounded-lg bg-secondary/15 hover:bg-secondary/25 text-secondary text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isPinging ? 'animate-spin' : ''}`}
            />
            Ping
          </button>
          <button
            type="button"
            onClick={onBackToArena}
            className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Arena
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="bg-surface-container-low rounded-lg p-3 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-outline">
              Transport
            </span>
            <Wifi
              className={`w-3.5 h-3.5 ${
                isLive ? 'text-tertiary' : 'text-secondary'
              }`}
            />
          </div>
          <span
            className={`font-display text-base font-bold ${
              isLive ? 'text-tertiary' : 'text-secondary'
            }`}
          >
            {isLive ? 'HTTP/REST Live' : 'Preview Fallback'}
          </span>
          <span className="text-[10px] font-mono text-outline">
            {isLive
              ? 'Connected to /api/* Express origin'
              : 'In-browser Minimax engine active'}
          </span>
        </div>

        <div className="bg-surface-container-low rounded-lg p-3 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-outline">
              Round-Trip Latency
            </span>
            <Activity className="w-3.5 h-3.5 text-secondary" />
          </div>
          <span className="font-display text-base font-bold text-on-surface tabular-nums">
            {latencyMs} ms
          </span>
          <span className="text-[10px] font-mono text-outline">
            Measured via performance.now()
          </span>
        </div>

        <div className="bg-surface-container-low rounded-lg p-3 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-outline">
              Memory Footprint
            </span>
            <Server className="w-3.5 h-3.5 text-outline" />
          </div>
          <span className="font-display text-base font-bold text-on-surface tabular-nums">
            {health?.memoryKB ?? 42} KB
          </span>
          <span className="text-[10px] font-mono text-outline">
            {isLive ? 'Node heapUsed (/api/health)' : 'Estimated local state'}
          </span>
        </div>

        <div className="bg-surface-container-low rounded-lg p-3 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-outline">
              Active Sessions
            </span>
            <span className="text-[10px] font-mono text-tertiary uppercase">
              v{health?.version ?? '1.0.0'}
            </span>
          </div>
          <span className="font-display text-base font-bold text-on-surface tabular-nums">
            {health?.activeSessions ?? 1}
          </span>
          <span className="text-[10px] font-mono text-outline tabular-nums">
            Uptime: {health?.uptimeSec ?? 0}s · In-memory Map
          </span>
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-xl p-3 border border-surface-container">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-surface-container">
          <span className="text-[11px] font-mono uppercase tracking-wider text-outline">
            Recent API Requests ({logs.length})
          </span>
          <span className="text-[10px] font-mono text-outline">
            Relative Paths Only
          </span>
        </div>

        {logs.length === 0 ? (
          <p className="text-xs font-mono text-outline py-6 text-center">
            No API calls recorded yet.
          </p>
        ) : (
          <div className="flex flex-col gap-1.5 max-h-[220px] overflow-y-auto pr-1">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between px-2.5 py-1.5 rounded bg-surface-container-low text-[11px] font-mono"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`font-bold w-12 shrink-0 ${
                      entry.method === 'DELETE'
                        ? 'text-primary-container'
                        : entry.method === 'POST'
                          ? 'text-secondary'
                          : 'text-tertiary'
                    }`}
                  >
                    {entry.method}
                  </span>
                  <span className="text-on-surface truncate">
                    {entry.endpoint}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                  <span className="text-outline">{entry.status}</span>
                  <span className="text-on-surface-variant w-10 text-right">
                    {entry.latencyMs}ms
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
