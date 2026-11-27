import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Cpu,
  RefreshCw,
  RotateCcw,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  apiClient,
  getTelemetryLogs,
  subscribeTelemetry,
  type TelemetryLogEntry,
  type TransportMode,
} from './api/apiClient';
import { GameBoard } from './components/GameBoard';
import { RankingsView } from './components/RankingsView';
import { TelemetryView } from './components/TelemetryView';
import {
  APP_VERSION,
  cloneBoard,
  createSession,
  type GameMode,
  type GameSessionState,
  type HealthResponse,
} from './game/engine';
import { playTone } from './utils/sound';

type ActiveTab = 'arena' | 'rankings' | 'telemetry';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('arena');
  const [session, setSession] = useState<GameSessionState>(() =>
    createSession('ai'),
  );
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [latencyMs, setLatencyMs] = useState<number>(12);
  const [transport, setTransport] = useState<TransportMode>('live');
  const [logs, setLogs] = useState<TelemetryLogEntry[]>(() =>
    getTelemetryLogs(),
  );
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [isAiThinking, setIsAiThinking] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isPinging, setIsPinging] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const initRef = useRef(false);

  const syncHealth = useCallback(async () => {
    setIsPinging(true);
    try {
      const res = await apiClient.checkHealth();
      setHealth(res.data);
      setLatencyMs(res.latencyMs);
      setTransport(res.transport);
    } finally {
      setIsPinging(false);
    }
  }, []);

  useEffect(() => {
    const unsub = subscribeTelemetry(() => {
      setLogs(getTelemetryLogs());
    });

    if (!initRef.current) {
      initRef.current = true;
      (async () => {
        const [healthRes, sessionRes] = await Promise.all([
          apiClient.checkHealth(),
          apiClient.createSession('ai'),
        ]);
        setHealth(healthRes.data);
        setSession(sessionRes.data);
        setLatencyMs(sessionRes.latencyMs);
        setTransport(sessionRes.transport);
      })();
    }

    const interval = window.setInterval(() => {
      apiClient.checkHealth().then((res) => {
        setHealth(res.data);
        setTransport(res.transport);
      });
    }, 15000);

    return () => {
      unsub();
      window.clearInterval(interval);
    };
  }, []);

  const handleCellClick = async (row: number, col: number) => {
    if (isBusy || session.winner !== null || session.board[row][col] !== null) {
      return;
    }

    setErrorMsg(null);
    setIsBusy(true);

    const placingMark = session.turn;
    playTone(placingMark === 'X' ? 'moveX' : 'moveO', muted);

    // Show immediate placement feedback while the REST call settles
    const optimisticBoard = cloneBoard(session.board);
    optimisticBoard[row][col] = placingMark;
    const isAiTurnNext = session.mode === 'ai' && placingMark === 'X';

    setSession((prev) => ({
      ...prev,
      board: optimisticBoard,
      turn: isAiTurnNext ? 'O' : prev.turn === 'X' ? 'O' : 'X',
    }));
    if (isAiTurnNext) {
      setIsAiThinking(true);
    }

    const startedAt = performance.now();
    try {
      const res = await apiClient.makeMove(session.sessionId, row, col);
      const elapsed = performance.now() - startedAt;

      // Keep AI counter-move cadence crisp yet perceptible (<= 180ms)
      if (isAiTurnNext && res.data.lastAiMove && elapsed < 180) {
        await new Promise((resolve) => setTimeout(resolve, 180 - elapsed));
      }

      setSession(res.data);
      setLatencyMs(res.latencyMs);
      setTransport(res.transport);

      if (res.data.winner === 'X' || res.data.winner === 'O') {
        playTone('win', muted);
      } else if (res.data.winner === 'draw') {
        playTone('draw', muted);
      } else if (res.data.lastAiMove) {
        playTone('moveO', muted);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Move rejected';
      setErrorMsg(msg);
      // Revert optimistic move by restarting/re-syncing cleanly
      setSession((prev) => ({
        ...prev,
        board: session.board,
        turn: session.turn,
      }));
    } finally {
      setIsAiThinking(false);
      setIsBusy(false);
    }
  };

  const handleRestartRound = async () => {
    if (isBusy) return;
    setErrorMsg(null);
    setIsBusy(true);
    playTone('reset', muted);
    try {
      const res = await apiClient.restartRound(session.sessionId);
      setSession(res.data);
      setLatencyMs(res.latencyMs);
      setTransport(res.transport);
    } finally {
      setIsBusy(false);
    }
  };

  const handleModeChange = async (nextMode: GameMode) => {
    if (isBusy || nextMode === session.mode) return;
    setErrorMsg(null);
    setIsBusy(true);
    playTone('reset', muted);
    try {
      const res = await apiClient.restartRound(session.sessionId, nextMode);
      setSession(res.data);
      setLatencyMs(res.latencyMs);
      setTransport(res.transport);
    } finally {
      setIsBusy(false);
    }
  };

  const handleResetScores = async () => {
    if (isBusy) return;
    setErrorMsg(null);
    setIsBusy(true);
    playTone('reset', muted);
    try {
      const res = await apiClient.resetScores(session.sessionId);
      setSession(res.data);
      setLatencyMs(res.latencyMs);
      setTransport(res.transport);
    } finally {
      setIsBusy(false);
    }
  };

  const handleNewSession = async () => {
    if (isBusy || isRefreshing) return;
    setErrorMsg(null);
    setIsRefreshing(true);
    playTone('reset', muted);
    try {
      const res = await apiClient.createSession(session.mode);
      setSession(res.data);
      setLatencyMs(res.latencyMs);
      setTransport(res.transport);
      await syncHealth();
    } finally {
      window.setTimeout(() => setIsRefreshing(false), 300);
    }
  };

  const totalRounds = session.scores.X + session.scores.O + session.scores.draw;
  const tiePercent =
    totalRounds > 0 ? Math.round((session.scores.draw / totalRounds) * 100) : 0;

  const isXActive =
    session.winner === 'X' ||
    (session.winner === null && session.turn === 'X' && !isAiThinking);
  const isOActive =
    session.winner === 'O' ||
    (session.winner === null && (session.turn === 'O' || isAiThinking));

  let statusText = 'Your Turn (X)';
  let statusColor = 'text-secondary';
  let statusDotColor = 'bg-secondary';

  if (session.winner === 'X') {
    statusText = 'Player X Wins!';
    statusColor = 'text-secondary';
    statusDotColor = 'bg-secondary';
  } else if (session.winner === 'O') {
    statusText =
      session.mode === 'ai' ? 'Server AI (O) Wins!' : 'Player O Wins!';
    statusColor = 'text-primary-container';
    statusDotColor = 'bg-primary-container';
  } else if (session.winner === 'draw') {
    statusText = 'Round Draw!';
    statusColor = 'text-on-surface-variant';
    statusDotColor = 'bg-outline';
  } else if (isAiThinking || (session.mode === 'ai' && session.turn === 'O')) {
    statusText = 'AI Thinking (O)...';
    statusColor = 'text-primary-container';
    statusDotColor = 'bg-primary-container';
  } else if (session.mode === 'pvp') {
    statusText = session.turn === 'X' ? 'Player X Turn' : 'Player O Turn';
    statusColor =
      session.turn === 'X' ? 'text-secondary' : 'text-primary-container';
    statusDotColor =
      session.turn === 'X' ? 'bg-secondary' : 'bg-primary-container';
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-surface text-on-surface">
      {/* Top Fixed Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-surface/90 backdrop-blur-md shadow-[0_1px_8px_rgba(0,0,0,0.2)] border-b border-surface-container/60">
        <div className="h-14 max-w-[480px] mx-auto px-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('arena')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-secondary rounded"
          >
            <span className="w-3 h-3 bg-primary-container inline-block shrink-0" />
            <span className="font-display text-lg font-bold uppercase tracking-tight text-on-surface">
              OX<span className="text-primary-container">.GRID</span>
            </span>
          </button>

          <nav className="flex items-center gap-1" aria-label="Primary">
            {(
              [
                { id: 'arena', label: 'Arena' },
                { id: 'rankings', label: 'Rankings' },
                { id: 'telemetry', label: 'Telemetry' },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-2.5 py-1.5 text-[11px] font-mono font-bold uppercase tracking-wider rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-surface-container-high text-on-surface'
                      : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            title={muted ? 'Unmute game audio' : 'Mute game audio'}
            aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
            className="w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full pt-14 flex-1 flex flex-col justify-center">
        <div className="w-full max-w-[480px] mx-auto px-4 py-3 flex flex-col gap-2.5">
          {activeTab === 'arena' && (
            <>
              {/* 1. Arena Header Bar */}
              <div className="flex items-center justify-between w-full pb-0.5">
                <div className="flex items-center gap-2.5">
                  {/* Crisp inline geometric SVG logo */}
                  <div className="w-8 h-8 rounded-lg bg-surface-container flex items-center justify-center border border-surface-container-highest shadow-sm shrink-0">
                    <svg
                      className="w-5 h-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <line
                        x1="12"
                        y1="3"
                        x2="12"
                        y2="21"
                        stroke="#574143"
                        strokeWidth="1.5"
                      />
                      <line
                        x1="3"
                        y1="12"
                        x2="21"
                        y2="12"
                        stroke="#574143"
                        strokeWidth="1.5"
                      />
                      <line
                        x1="4.5"
                        y1="4.5"
                        x2="9.5"
                        y2="9.5"
                        stroke="#7bd0ff"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <line
                        x1="9.5"
                        y1="4.5"
                        x2="4.5"
                        y2="9.5"
                        stroke="#7bd0ff"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <circle
                        cx="17"
                        cy="17"
                        r="2.75"
                        stroke="#fb7185"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <h1 className="font-display text-xl tracking-tight font-bold text-on-surface">
                      OX Grid
                    </h1>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-surface-container text-outline tracking-wider rounded">
                      v{APP_VERSION}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('telemetry')}
                    title="View live API health telemetry"
                    className="flex items-center gap-1.5 px-2.5 py-1 bg-surface-container-high hover:bg-surface-container-highest rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span className="relative flex h-2 w-2">
                      {transport === 'live' && (
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-tertiary opacity-75" />
                      )}
                      <span
                        className={`relative inline-flex rounded-full h-2 w-2 ${
                          transport === 'live' ? 'bg-tertiary' : 'bg-secondary'
                        }`}
                      />
                    </span>
                    <span
                      className={`text-[10px] font-mono uppercase tracking-wider font-bold ${
                        transport === 'live'
                          ? 'text-tertiary'
                          : 'text-secondary'
                      }`}
                    >
                      {transport === 'live' ? 'API Online' : 'Preview Mode'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleNewSession}
                    title="Start new in-memory session"
                    aria-label="Start new in-memory session"
                    className="w-7 h-7 flex items-center justify-center bg-surface-container hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface rounded transition-colors cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 transition-transform duration-300 ${
                        isRefreshing ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* 2. Mode & Session Sub-Bar */}
              <div className="flex items-center justify-between w-full bg-surface-container-lowest p-1 rounded-lg">
                <div
                  className="flex items-center gap-0.5 p-0.5 bg-surface-container-high rounded"
                  role="group"
                  aria-label="Game Mode"
                >
                  <button
                    type="button"
                    onClick={() => handleModeChange('ai')}
                    className={`px-2.5 py-1 text-[10px] font-mono font-bold tracking-wider uppercase rounded transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                      session.mode === 'ai'
                        ? 'bg-surface-container-highest text-on-surface shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    vs Server AI
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeChange('pvp')}
                    className={`px-2.5 py-1 text-[10px] font-mono font-bold tracking-wider uppercase rounded transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                      session.mode === 'pvp'
                        ? 'bg-surface-container-highest text-on-surface shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />2 Players
                  </button>
                </div>

                <div className="flex items-center gap-1.5 px-2 py-1 text-on-surface-variant text-[10px] font-mono font-bold tracking-wider tabular-nums">
                  <Cpu className="w-3.5 h-3.5 text-outline" />
                  <span>#{session.sessionId} · IN-MEM</span>
                </div>
              </div>

              {/* 3. Session Scoreboard */}
              <div className="grid grid-cols-3 gap-2 w-full">
                {/* Player X Card */}
                <div
                  className={`flex flex-col items-center justify-center py-2 px-1.5 rounded-lg transition-all relative overflow-hidden ${
                    isXActive
                      ? 'bg-surface-container-low shadow-[0_0_12px_rgba(123,208,255,0.18)]'
                      : 'bg-surface-container-lowest opacity-85'
                  }`}
                >
                  {isXActive && (
                    <div className="absolute top-0 left-0 right-0 h-0.5 bg-secondary" />
                  )}
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-secondary truncate max-w-full">
                    {session.mode === 'ai' ? 'Player X (You)' : 'Player X'}
                  </span>
                  <span className="font-display text-[2rem] font-bold text-secondary my-0.5 leading-none tabular-nums">
                    {session.scores.X}
                  </span>
                  <span
                    className={`text-[10px] font-mono uppercase font-semibold ${
                      isXActive ? 'text-secondary' : 'text-outline'
                    }`}
                  >
                    {session.winner === 'X'
                      ? 'Winner'
                      : isXActive
                        ? 'Turn Active'
                        : 'Waiting'}
                  </span>
                </div>

                {/* Draws Card */}
                <div
                  className={`flex flex-col items-center justify-center py-2 px-1.5 rounded-lg transition-all relative overflow-hidden ${
                    session.winner === 'draw'
                      ? 'bg-surface-container-low'
                      : 'bg-surface-container-lowest'
                  }`}
                >
                  {session.winner === 'draw' && (
                    <div className="absolute top-0 left-0 right-0 h-0.5 bg-outline" />
                  )}
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-outline">
                    Draws
                  </span>
                  <span className="font-display text-[2rem] font-bold text-on-surface-variant my-0.5 leading-none tabular-nums">
                    {session.scores.draw}
                  </span>
                  <span className="text-[10px] font-mono text-outline tracking-tight tabular-nums">
                    Ties: {tiePercent}%
                  </span>
                </div>

                {/* Player O Card */}
                <div
                  className={`flex flex-col items-center justify-center py-2 px-1.5 rounded-lg transition-all relative overflow-hidden ${
                    isOActive
                      ? 'bg-surface-container-low shadow-[0_0_12px_rgba(251,113,133,0.18)]'
                      : 'bg-surface-container-lowest opacity-85'
                  }`}
                >
                  {isOActive && (
                    <div className="absolute top-0 left-0 right-0 h-0.5 bg-primary-container" />
                  )}
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-primary-container truncate max-w-full">
                    {session.mode === 'ai' ? 'Server AI (O)' : 'Player O'}
                  </span>
                  <span className="font-display text-[2rem] font-bold text-primary-container my-0.5 leading-none tabular-nums">
                    {session.scores.O}
                  </span>
                  <span
                    className={`text-[10px] font-mono uppercase font-semibold ${
                      isOActive ? 'text-primary-container' : 'text-outline'
                    }`}
                  >
                    {session.winner === 'O'
                      ? 'Winner'
                      : isAiThinking
                        ? 'Thinking'
                        : isOActive
                          ? 'Turn Active'
                          : 'Waiting'}
                  </span>
                </div>
              </div>

              {/* 4. Hero 3x3 Game Board */}
              <GameBoard
                board={session.board}
                turn={session.turn}
                winner={session.winner}
                winningLine={session.winningLine}
                disabled={isBusy}
                lastAiMove={session.lastAiMove}
                onCellClick={handleCellClick}
              />

              {/* 5. Bottom Action & Status Footer */}
              <div className="flex flex-col items-center w-full gap-1.5 pt-0.5">
                {errorMsg && (
                  <p className="text-xs font-mono text-error" role="alert">
                    {errorMsg}
                  </p>
                )}

                <div
                  className="flex items-center gap-2 py-1"
                  aria-live="polite"
                >
                  <span
                    className={`inline-block w-2 h-2 rounded-full ${statusDotColor}`}
                  />
                  <span
                    className={`text-xs font-mono font-bold tracking-wider uppercase ${statusColor}`}
                  >
                    {statusText}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleRestartRound}
                  disabled={isBusy}
                  className="w-full py-2.5 px-4 bg-secondary hover:bg-secondary-fixed text-on-secondary-fixed font-display font-bold text-lg tracking-tight rounded-lg flex items-center justify-center gap-2 transition-all shadow-md active:translate-y-0.5 cursor-pointer disabled:opacity-60"
                >
                  <RotateCcw className="w-4 h-4" />
                  Restart Round
                </button>

                <button
                  type="button"
                  onClick={handleResetScores}
                  disabled={isBusy}
                  className="text-[10px] font-mono font-bold text-outline hover:text-on-surface transition-colors py-1 uppercase tracking-wider cursor-pointer"
                >
                  Reset Session Score
                </button>

                <div className="flex items-center justify-center gap-2 text-[10px] font-mono text-outline/70 text-center tracking-tight tabular-nums">
                  <span>LAT: {latencyMs}ms</span>
                  <span aria-hidden="true">·</span>
                  <span>MEM: {health?.memoryKB ?? 42} KB</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {transport === 'live' ? 'HTTP/REST' : 'LOCAL FALLBACK'}
                  </span>
                </div>
              </div>
            </>
          )}

          {activeTab === 'rankings' && (
            <RankingsView
              sessionId={session.sessionId}
              scores={session.scores}
              roundHistory={session.roundHistory}
              onBackToArena={() => setActiveTab('arena')}
              onResetScores={handleResetScores}
            />
          )}

          {activeTab === 'telemetry' && (
            <TelemetryView
              health={health}
              latencyMs={latencyMs}
              transport={transport}
              logs={logs}
              isPinging={isPinging}
              onPingHealth={syncHealth}
              onBackToArena={() => setActiveTab('arena')}
            />
          )}
        </div>
      </main>

      {/* Global Footer */}
      <footer className="w-full bg-surface-container-lowest py-2.5 border-t border-surface-container/60">
        <div className="max-w-[480px] mx-auto px-4 flex items-center justify-between text-on-surface-variant text-[10px] font-mono font-bold uppercase tracking-wider tabular-nums">
          <span className="flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 inline-block ${
                transport === 'live' ? 'bg-tertiary-container' : 'bg-secondary'
              }`}
            />
            SYNC: {latencyMs}MS ·{' '}
            {transport === 'live' ? 'LIVE REST' : 'PREVIEW MODE'}
          </span>
          <span>VER: {APP_VERSION}</span>
        </div>
      </footer>
    </div>
  );
}
