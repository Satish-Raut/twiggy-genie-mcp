import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import { config, isLlmConfigured, ROOT_DIR } from './config.js';
import { getDatasetCounts, getDb } from './db.js';
import { getOrderById } from './commerce.js';
import { handleMcpHttpRequest } from './mcp.js';
import { createRateLimiter, requestLogger, securityHeaders } from './middleware.js';
import { apiRouter } from './routes.js';
import { resumeInFlightOrders, stopAllSimulations } from './simulator.js';

const app = express();
app.set('trust proxy', 1);

app.use(securityHeaders);
app.use(
  cors({
    origin: config.corsOrigin === '*' ? true : config.corsOrigin,
    exposedHeaders: ['Mcp-Session-Id', 'x-request-id'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Mcp-Session-Id', 'x-request-id'],
  }),
);
app.use(express.json({ limit: '1mb' }));
app.use(requestLogger);

// Initialize DB, seed dataset, and resume any in-flight orders
getDb();
const resumedCount = resumeInFlightOrders(getOrderById);

// Liveness & readiness probes
app.get('/api/ready', (_req, res) => {
  try {
    const counts = getDatasetCounts();
    res.json({ ready: counts.restaurants === 120 && counts.dishes === 3000, dataset: counts });
  } catch (err) {
    res.status(503).json({ ready: false, error: err instanceof Error ? err.message : 'DB unavailable' });
  }
});

// Rate limiters for sensitive / expensive endpoints
const authLimiter = createRateLimiter({ windowMs: 60_000, max: 40, name: 'auth/eval-token' });
const chatLimiter = createRateLimiter({ windowMs: 60_000, max: 30, name: 'chat' });
const mcpLimiter = createRateLimiter({ windowMs: 60_000, max: 120, name: 'mcp' });

app.use('/api/auth', authLimiter);
app.use('/api/eval/token', authLimiter);
app.use('/api/chat', chatLimiter);

// REST API
app.use('/api', apiRouter);

// Remote MCP Server (Streamable HTTP)
app.post('/mcp', mcpLimiter, handleMcpHttpRequest);
app.get('/mcp', (_req, res) => {
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Method not allowed. Use POST /mcp with Streamable HTTP JSON-RPC.' },
    id: null,
  });
});
app.delete('/mcp', (_req, res) => {
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Stateless MCP server; session DELETE not required.' },
    id: null,
  });
});

// Serve built React frontend if available
const webDist = path.join(ROOT_DIR, 'web', 'dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

// Global error fallback (JSON parse errors, etc.)
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(JSON.stringify({ level: 'error', msg: err.message, ts: new Date().toISOString() }));
  res.status(500).json({ error: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' });
});

const server = app.listen(config.port, () => {
  const counts = getDatasetCounts();
  console.log(`\n✨ Twiggy Genie running at http://localhost:${config.port}`);
  console.log(`   • MCP endpoint:  http://localhost:${config.port}/mcp (Streamable HTTP + Resources)`);
  console.log(`   • Eval token:    POST http://localhost:${config.port}/api/eval/token`);
  console.log(`   • Dataset:       ${counts.restaurants} restaurants (${counts.closedRestaurants} closed, ${counts.flaggedInjections} injection-flagged), ${counts.dishes} dishes`);
  console.log(`   • LLM ready:     ${isLlmConfigured() ? `${config.llm.model}` : 'NO (fill LLM_* in .env)'}`);
  if (resumedCount > 0) console.log(`   • Resumed:       ${resumedCount} in-flight order(s)`);
  if (config.jwtUsingFallback) {
    console.warn('   [!] JWT_SECRET not set in .env — using ephemeral dev secret.');
  }
  console.log('');
});

const shutdown = (signal: string) => {
  console.log(JSON.stringify({ level: 'info', msg: `Received ${signal}, shutting down gracefully`, ts: new Date().toISOString() }));
  stopAllSimulations();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
