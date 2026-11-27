import type { Board, Coord, Player, WinningLine } from '../game/engine';

interface GameBoardProps {
  board: Board;
  turn: Player;
  winner: Player | 'draw' | null;
  winningLine: WinningLine;
  disabled: boolean;
  lastAiMove: Coord | null;
  onCellClick: (row: number, col: number) => void;
}

function isWinningCell(winningLine: WinningLine, r: number, c: number): boolean {
  if (!winningLine) return false;
  return winningLine.some(([wr, wc]) => wr === r && wc === c);
}

function getStrikeCoords(winningLine: WinningLine): {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
} | null {
  if (!winningLine) return null;
  const centers = [48, 150, 252];
  const [start, , end] = winningLine;
  const sx = centers[start[1]];
  const sy = centers[start[0]];
  const ex = centers[end[1]];
  const ey = centers[end[0]];

  const dx = ex - sx;
  const dy = ey - sy;
  const len = Math.hypot(dx, dy) || 1;
  const pad = 22;

  return {
    x1: sx - (dx / len) * pad,
    y1: sy - (dy / len) * pad,
    x2: ex + (dx / len) * pad,
    y2: ey + (dy / len) * pad,
  };
}

export function GameBoard({
  board,
  turn,
  winner,
  winningLine,
  disabled,
  lastAiMove,
  onCellClick,
}: GameBoardProps) {
  const strike = getStrikeCoords(winningLine);
  const strikeColor = winner === 'O' ? '#fb7185' : '#7bd0ff';

  return (
    <div className="relative w-full aspect-square p-3 bg-surface-container-lowest rounded-xl flex items-center justify-center shadow-lg border border-surface-container/80">
      <div
        className="w-full h-full grid grid-cols-3 grid-rows-3 gap-2.5"
        role="grid"
        aria-label="Tic-Tac-Toe 3 by 3 board"
      >
        {board.map((rowArr, r) =>
          rowArr.map((cell, c) => {
            const isWin = isWinningCell(winningLine, r, c);
            const isOccupied = cell !== null;
            const isTileDisabled = disabled || isOccupied || winner !== null;
            const isRecentAi =
              lastAiMove !== null && lastAiMove[0] === r && lastAiMove[1] === c;

            let bgClass =
              'bg-surface-container-low hover:bg-surface-container';
            if (isWin) {
              bgClass =
                winner === 'X'
                  ? 'bg-secondary/15 ring-1 ring-secondary/50'
                  : 'bg-primary-container/15 ring-1 ring-primary-container/50';
            } else if (isOccupied) {
              bgClass = 'bg-surface-container';
            } else if (winner !== null) {
              bgClass = 'bg-surface-container-low/70';
            }

            return (
              <button
                key={`${r}-${c}`}
                type="button"
                disabled={isTileDisabled}
                onClick={() => onCellClick(r, c)}
                aria-label={`Row ${r}, Column ${c}${cell ? `, occupied by ${cell}` : ', empty'}`}
                className={`group relative w-full h-full min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${bgClass} ${
                  isTileDisabled ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <span
                  className={`absolute top-1.5 left-2 text-[10px] font-mono leading-none select-none transition-colors ${
                    isWin
                      ? winner === 'X'
                        ? 'text-secondary/80'
                        : 'text-primary-container/80'
                      : isOccupied
                        ? 'text-outline/45'
                        : 'text-outline/30 group-hover:text-outline/80'
                  }`}
                >
                  [{r},{c}]
                </span>

                {isRecentAi && !winner && (
                  <span
                    className="absolute top-1.5 right-2 text-[9px] font-mono uppercase tracking-wider text-primary-container/70 select-none"
                    aria-hidden="true"
                  >
                    AI
                  </span>
                )}

                {cell === 'X' && (
                  <svg
                    className="w-11 h-11 sm:w-12 sm:h-12 text-secondary drop-shadow-[0_0_8px_rgba(123,208,255,0.4)] animate-piece-in"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="square"
                    strokeWidth="2.5"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <line x1="5" x2="19" y1="5" y2="19" />
                    <line x1="19" x2="5" y1="5" y2="19" />
                  </svg>
                )}

                {cell === 'O' && (
                  <svg
                    className="w-10 h-10 sm:w-11 sm:h-11 text-primary-container drop-shadow-[0_0_8px_rgba(251,113,133,0.4)] animate-piece-in"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="7.5" />
                  </svg>
                )}

                {!isOccupied && !isTileDisabled && (
                  <span
                    className="opacity-0 group-hover:opacity-20 transition-opacity duration-150 pointer-events-none"
                    aria-hidden="true"
                  >
                    {turn === 'X' ? (
                      <svg
                        className="w-11 h-11 sm:w-12 sm:h-12 text-secondary"
                        fill="none"
                        stroke="currentColor"
                        strokeLinecap="square"
                        strokeWidth="2.5"
                        viewBox="0 0 24 24"
                      >
                        <line x1="5" x2="19" y1="5" y2="19" />
                        <line x1="19" x2="5" y1="5" y2="19" />
                      </svg>
                    ) : (
                      <svg
                        className="w-10 h-10 sm:w-11 sm:h-11 text-primary-container"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        viewBox="0 0 24 24"
                      >
                        <circle cx="12" cy="12" r="7.5" />
                      </svg>
                    )}
                  </span>
                )}
              </button>
            );
          }),
        )}
      </div>

      {strike && (
        <svg
          className="absolute inset-3 w-[calc(100%-1.5rem)] h-[calc(100%-1.5rem)] pointer-events-none"
          viewBox="0 0 300 300"
          aria-hidden="true"
        >
          <line
            x1={strike.x1}
            y1={strike.y1}
            x2={strike.x2}
            y2={strike.y2}
            stroke={strikeColor}
            strokeWidth="6"
            strokeLinecap="round"
            className="animate-strike-line"
            style={{
              filter: `drop-shadow(0 0 10px ${strikeColor})`,
            }}
          />
        </svg>
      )}
    </div>
  );
}
