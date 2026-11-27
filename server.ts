import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  APP_VERSION,
  applyMove,
  createSession,
  resetScoresState,
  restartRoundState,
  type GameMode,
  type GameSessionState,
} from './src/game/engine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const sessions = new Map<string, GameSessionState>();
const MAX_SESSIONS = 1000;

function ensureSession(id: string): GameSessionState | undefined {
  return sessions.get(id.toUpperCase());
}

function storeSession(session: GameSessionState): void {
  if (sessions.size >= MAX_SESSIONS && !sessions.has(session.sessionId)) {
    const oldestKey = sessions.keys().next().value;
    if (oldestKey) sessions.delete(oldestKey);
  }
  sessions.set(session.sessionId, session);
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    const mem = process.memoryUsage();
    const memoryKB = Math.round(mem.heapUsed / 1024);
    res.json({
      status: 'ok',
      version: APP_VERSION,
      memoryKB,
      activeSessions: sessions.size,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  app.post('/api/session', (req, res) => {
    const mode: GameMode = req.body?.mode === 'pvp' ? 'pvp' : 'ai';
    const session = createSession(mode);
    storeSession(session);
    res.status(201).json(session);
  });

  app.post('/api/session/:id/move', (req, res) => {
    const session = ensureSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    const row = Number(req.body?.row);
    const col = Number(req.body?.col);

    try {
      const updated = applyMove(session, row, col);
      storeSession(updated);
      res.json(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid move';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/session/:id/restart', (req, res) => {
    const session = ensureSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    const modeOverride: GameMode | undefined =
      req.body?.mode === 'pvp' || req.body?.mode === 'ai'
        ? req.body.mode
        : undefined;

    const updated = restartRoundState(session, modeOverride);
    storeSession(updated);
    res.json(updated);
  });

  app.delete('/api/session/:id/scores', (req, res) => {
    const session = ensureSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    const updated = resetScoresState(session);
    storeSession(updated);
    res.json(updated);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OX Grid server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
