import { describe, it, expect } from 'vitest';

const WIN_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
];

function checkWinner(board: (string | null)[]) {
    for (const [a, b, c] of WIN_LINES) {
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return board[a];
        }
    }
    return null;
}

describe('OX Grid rules', () => {
    it('detects a winning row for X', () => {
        const board = ['X', 'X', 'X', 'O', 'O', null, null, null, null];
        expect(checkWinner(board)).toBe('X');
    });

    it('returns null when the board has no winner', () => {
        const board = ['X', 'O', 'X', 'O', 'X', 'O', 'O', 'X', 'O'];
        expect(checkWinner(board)).toBeNull();
    });
});