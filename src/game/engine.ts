export type Player = 'X' | 'O';
export type CellValue = Player | null;
export type Board = [
  [CellValue, CellValue, CellValue],
  [CellValue, CellValue, CellValue],
  [CellValue, CellValue, CellValue],
];
export type GameMode = 'ai' | 'pvp';
export type Coord = [number, number];
export type WinningLine = [Coord, Coord, Coord] | null;

export interface Scores {
  X: number;
  O: number;
  draw: number;
}

export interface RoundRecord {
  roundNumber: number;
  winner: Player | 'draw';
  mode: GameMode;
  moves: number;
  winningLine: WinningLine;
  completedAt: string;
}

export interface GameSessionState {
  sessionId: string;
  mode: GameMode;
  board: Board;
  scores: Scores;
  turn: Player;
  winner: Player | 'draw' | null;
  winningLine: WinningLine;
  movesCount: number;
  roundHistory: RoundRecord[];
  lastAiMove: Coord | null;
}

export interface HealthResponse {
  status: 'ok';
  version: string;
  memoryKB: number;
  activeSessions: number;
  uptimeSec: number;
}

export const APP_VERSION = '1.0.0';

export const WINNING_PATTERNS: [Coord, Coord, Coord][] = [
  // Rows
  [
    [0, 0],
    [0, 1],
    [0, 2],
  ],
  [
    [1, 0],
    [1, 1],
    [1, 2],
  ],
  [
    [2, 0],
    [2, 1],
    [2, 2],
  ],
  // Columns
  [
    [0, 0],
    [1, 0],
    [2, 0],
  ],
  [
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  [
    [0, 2],
    [1, 2],
    [2, 2],
  ],
  // Diagonals
  [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  [
    [0, 2],
    [1, 1],
    [2, 0],
  ],
];

export function createEmptyBoard(): Board {
  return [
    [null, null, null],
    [null, null, null],
    [null, null, null],
  ];
}

export function cloneBoard(board: Board): Board {
  return [
    [board[0][0], board[0][1], board[0][2]],
    [board[1][0], board[1][1], board[1][2]],
    [board[2][0], board[2][1], board[2][2]],
  ];
}

export function evaluateBoard(board: Board): {
  winner: Player | 'draw' | null;
  winningLine: WinningLine;
} {
  for (const pattern of WINNING_PATTERNS) {
    const [[r1, c1], [r2, c2], [r3, c3]] = pattern;
    const first = board[r1][c1];
    if (first && first === board[r2][c2] && first === board[r3][c3]) {
      return { winner: first, winningLine: pattern };
    }
  }

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (board[r][c] === null) {
        return { winner: null, winningLine: null };
      }
    }
  }

  return { winner: 'draw', winningLine: null };
}

function minimax(
  board: Board,
  depth: number,
  isMaximizing: boolean,
  alpha: number,
  beta: number,
): number {
  const { winner } = evaluateBoard(board);
  if (winner === 'O') return 10 - depth;
  if (winner === 'X') return depth - 10;
  if (winner === 'draw') return 0;

  if (isMaximizing) {
    let best = -Infinity;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (board[r][c] === null) {
          board[r][c] = 'O';
          const score = minimax(board, depth + 1, false, alpha, beta);
          board[r][c] = null;
          best = Math.max(best, score);
          alpha = Math.max(alpha, best);
          if (beta <= alpha) return best;
        }
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (board[r][c] === null) {
          board[r][c] = 'X';
          const score = minimax(board, depth + 1, true, alpha, beta);
          board[r][c] = null;
          best = Math.min(best, score);
          beta = Math.min(beta, best);
          if (beta <= alpha) return best;
        }
      }
    }
    return best;
  }
}

export function getBestAiMove(board: Board): Coord | null {
  const working = cloneBoard(board);
  let bestScore = -Infinity;
  let bestMoves: Coord[] = [];

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (working[r][c] === null) {
        working[r][c] = 'O';
        const score = minimax(working, 0, false, -Infinity, Infinity);
        working[r][c] = null;
        if (score > bestScore) {
          bestScore = score;
          bestMoves = [[r, c]];
        } else if (score === bestScore) {
          bestMoves.push([r, c]);
        }
      }
    }
  }

  if (bestMoves.length === 0) return null;
  // Prefer center if tied on an early board, otherwise pick randomly among optimal moves
  const centerIdx = bestMoves.findIndex(([r, c]) => r === 1 && c === 1);
  if (centerIdx !== -1 && bestMoves.length > 1) {
    return bestMoves[centerIdx];
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

export function generateSessionId(): string {
  return Math.floor(0x1000 + Math.random() * 0xefff)
    .toString(16)
    .toUpperCase();
}

export function createSession(mode: GameMode = 'ai'): GameSessionState {
  return {
    sessionId: generateSessionId(),
    mode,
    board: createEmptyBoard(),
    scores: { X: 0, O: 0, draw: 0 },
    turn: 'X',
    winner: null,
    winningLine: null,
    movesCount: 0,
    roundHistory: [],
    lastAiMove: null,
  };
}

export function applyMove(
  session: GameSessionState,
  row: number,
  col: number,
): GameSessionState {
  if (
    !Number.isInteger(row) ||
    !Number.isInteger(col) ||
    row < 0 ||
    row > 2 ||
    col < 0 ||
    col > 2
  ) {
    throw new Error('Invalid coordinates');
  }
  if (session.winner !== null) {
    throw new Error('Round already finished');
  }
  if (session.board[row][col] !== null) {
    throw new Error('Cell is already occupied');
  }

  const nextBoard = cloneBoard(session.board);
  const nextScores: Scores = { ...session.scores };
  const nextHistory = [...session.roundHistory];
  let movesCount = session.movesCount + 1;
  let lastAiMove: Coord | null = null;

  nextBoard[row][col] = session.turn;
  let evaluation = evaluateBoard(nextBoard);

  if (evaluation.winner !== null) {
    nextScores[evaluation.winner] += 1;
    nextHistory.unshift({
      roundNumber: nextHistory.length + 1,
      winner: evaluation.winner,
      mode: session.mode,
      moves: movesCount,
      winningLine: evaluation.winningLine,
      completedAt: new Date().toISOString(),
    });
    return {
      ...session,
      board: nextBoard,
      scores: nextScores,
      winner: evaluation.winner,
      winningLine: evaluation.winningLine,
      movesCount,
      roundHistory: nextHistory,
      lastAiMove: null,
    };
  }

  if (session.mode === 'ai' && session.turn === 'X') {
    const aiCoord = getBestAiMove(nextBoard);
    if (aiCoord) {
      const [aiR, aiC] = aiCoord;
      nextBoard[aiR][aiC] = 'O';
      movesCount += 1;
      lastAiMove = aiCoord;
      evaluation = evaluateBoard(nextBoard);
      if (evaluation.winner !== null) {
        nextScores[evaluation.winner] += 1;
        nextHistory.unshift({
          roundNumber: nextHistory.length + 1,
          winner: evaluation.winner,
          mode: session.mode,
          moves: movesCount,
          winningLine: evaluation.winningLine,
          completedAt: new Date().toISOString(),
        });
      }
    }
    return {
      ...session,
      board: nextBoard,
      scores: nextScores,
      turn: 'X',
      winner: evaluation.winner,
      winningLine: evaluation.winningLine,
      movesCount,
      roundHistory: nextHistory,
      lastAiMove,
    };
  }

  return {
    ...session,
    board: nextBoard,
    scores: nextScores,
    turn: session.turn === 'X' ? 'O' : 'X',
    winner: null,
    winningLine: null,
    movesCount,
    roundHistory: nextHistory,
    lastAiMove: null,
  };
}

export function restartRoundState(
  session: GameSessionState,
  modeOverride?: GameMode,
): GameSessionState {
  return {
    ...session,
    mode: modeOverride ?? session.mode,
    board: createEmptyBoard(),
    turn: 'X',
    winner: null,
    winningLine: null,
    movesCount: 0,
    lastAiMove: null,
  };
}

export function resetScoresState(session: GameSessionState): GameSessionState {
  return {
    ...session,
    scores: { X: 0, O: 0, draw: 0 },
    roundHistory: [],
  };
}
