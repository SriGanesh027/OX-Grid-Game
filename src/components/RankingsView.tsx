import { ArrowLeft, Award, Minus, Trash2 } from 'lucide-react';
import type { RoundRecord, Scores } from '../game/engine';

interface RankingsViewProps {
  sessionId: string;
  scores: Scores;
  roundHistory: RoundRecord[];
  onBackToArena: () => void;
  onResetScores: () => void;
}

function formatPattern(line: RoundRecord['winningLine']): string {
  if (!line) return 'Board Full';
  return line.map(([r, c]) => `[${r},${c}]`).join(' · ');
}

export function RankingsView({
  sessionId,
  scores,
  roundHistory,
  onBackToArena,
  onResetScores,
}: RankingsViewProps) {
  const totalRounds = scores.X + scores.O + scores.draw;
  const xWinRate =
    totalRounds > 0 ? Math.round((scores.X / totalRounds) * 100) : 0;
  const drawRate =
    totalRounds > 0 ? Math.round((scores.draw / totalRounds) * 100) : 0;

  return (
    <section
      className="flex flex-col w-full gap-3 py-2"
      aria-label="Session Round History"
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-on-surface tracking-tight">
            Session Round History
          </h2>
          <p className="text-xs font-mono text-outline">
            Session #{sessionId} · In-Memory Ledger
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToArena}
          className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Arena
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2">
        <div className="bg-surface-container-low rounded-lg p-2.5 flex flex-col items-center">
          <span className="text-[10px] font-mono uppercase tracking-wider text-outline">
            Rounds
          </span>
          <span className="font-display text-xl font-bold text-on-surface tabular-nums mt-0.5">
            {totalRounds}
          </span>
        </div>
        <div className="bg-surface-container-low rounded-lg p-2.5 flex flex-col items-center">
          <span className="text-[10px] font-mono uppercase tracking-wider text-secondary">
            X Wins
          </span>
          <span className="font-display text-xl font-bold text-secondary tabular-nums mt-0.5">
            {scores.X}
          </span>
        </div>
        <div className="bg-surface-container-low rounded-lg p-2.5 flex flex-col items-center">
          <span className="text-[10px] font-mono uppercase tracking-wider text-primary-container">
            O Wins
          </span>
          <span className="font-display text-xl font-bold text-primary-container tabular-nums mt-0.5">
            {scores.O}
          </span>
        </div>
        <div className="bg-surface-container-low rounded-lg p-2.5 flex flex-col items-center">
          <span className="text-[10px] font-mono uppercase tracking-wider text-outline">
            Ties
          </span>
          <span className="font-display text-xl font-bold text-on-surface-variant tabular-nums mt-0.5">
            {drawRate}%
          </span>
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-xl p-3 border border-surface-container min-h-[280px] flex flex-col">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-surface-container">
          <span className="text-[11px] font-mono uppercase tracking-wider text-outline">
            Completed Rounds ({roundHistory.length})
          </span>
          <span className="text-[11px] font-mono text-secondary tabular-nums">
            X Win Rate: {xWinRate}%
          </span>
        </div>

        {roundHistory.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-8 gap-2">
            <Award className="w-8 h-8 text-outline/40" />
            <p className="text-sm font-display text-on-surface-variant">
              No completed rounds yet
            </p>
            <p className="text-xs font-mono text-outline max-w-[260px]">
              Finish a round in the Arena to record outcomes and winning lines
              here.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
            {roundHistory.map((round) => {
              const isX = round.winner === 'X';
              const isO = round.winner === 'O';
              return (
                <div
                  key={`${round.roundNumber}-${round.completedAt}`}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-surface-container-low"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-mono text-outline tabular-nums w-7">
                      #{String(round.roundNumber).padStart(2, '0')}
                    </span>
                    <div className="flex flex-col">
                      <span
                        className={`text-xs font-display font-bold ${
                          isX
                            ? 'text-secondary'
                            : isO
                              ? 'text-primary-container'
                              : 'text-on-surface-variant'
                        }`}
                      >
                        {isX
                          ? 'Player X Victory'
                          : isO
                            ? round.mode === 'ai'
                              ? 'Server AI (O) Victory'
                              : 'Player O Victory'
                            : 'Round Draw'}
                      </span>
                      <span className="text-[10px] font-mono text-outline">
                        {round.mode === 'ai' ? 'vs Server AI' : '2 Players'} ·{' '}
                        {round.moves} moves · {formatPattern(round.winningLine)}
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-outline tabular-nums">
                    {isX ? 'X' : isO ? 'O' : <Minus className="w-3 h-3" />}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {roundHistory.length > 0 && (
        <button
          type="button"
          onClick={onResetScores}
          className="self-center flex items-center gap-1.5 text-[11px] font-mono text-outline hover:text-primary-container transition-colors py-1 uppercase tracking-wider cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear Session History
        </button>
      )}
    </section>
  );
}
