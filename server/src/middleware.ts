import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/** Security headers (Helmet-equivalent, zero extra dependencies) */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'microphone=(self), geolocation=()');
  next();
}

/** Structured JSON request logger with correlation ID */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const reqId = (req.headers['x-request-id'] as string) || `req_${crypto.randomUUID().slice(0, 12)}`;
  res.setHeader('x-request-id', reqId);
  const start = Date.now();

  res.on('finish', () => {
    // Skip noisy static asset logs
    if (req.path.startsWith('/assets/') || req.path === '/favicon.ico') return;
    const entry = {
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      req_id: reqId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      duration_ms: Date.now() - start,
      ts: new Date().toISOString(),
    };
    console.log(JSON.stringify(entry));
  });

  next();
}

/** In-memory sliding-window rate limiter per client IP */
export function createRateLimiter(opts: { windowMs: number; max: number; name: string }) {
  const buckets = new Map<string, number[]>();

  // Periodic cleanup to prevent unbounded memory growth
  const cleanup = setInterval(() => {
    const cutoff = Date.now() - opts.windowMs;
    for (const [key, timestamps] of buckets) {
      const active = timestamps.filter((t) => t > cutoff);
      if (active.length === 0) buckets.delete(key);
      else buckets.set(key, active);
    }
  }, Math.max(opts.windowMs, 60_000));
  if (typeof cleanup.unref === 'function') cleanup.unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const forwarded = req.headers['x-forwarded-for'];
    const ip =
      (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.socket.remoteAddress) || 'unknown';
    const now = Date.now();
    const cutoff = now - opts.windowMs;

    const history = (buckets.get(ip) || []).filter((t) => t > cutoff);
    if (history.length >= opts.max) {
      const retryAfterSec = Math.max(1, Math.ceil((history[0] + opts.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: `Too many requests to ${opts.name}. Try again in ${retryAfterSec}s.`,
      });
      return;
    }

    history.push(now);
    buckets.set(ip, history);
    next();
  };
}
