import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { config } from './config.js';
import { getDb } from './db.js';
import { getCityMeta, normalizeCity } from './geo.js';
import { normalizeAllergens, normalizeDiet } from './guardrails.js';
import type { DietType, UserProfile, UserRecord } from './types.js';

export interface AuthRequest extends Request {
  user?: UserProfile;
}

function rowToUser(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    password_hash: String(row.password_hash),
    name: String(row.name),
    city: String(row.city),
    address: String(row.address),
    lat: Number(row.lat),
    lng: Number(row.lng),
    diet: normalizeDiet(String(row.diet)),
    allergens: JSON.parse(String(row.allergens_json || '[]')),
    default_budget: Number(row.default_budget),
    is_eval: Boolean(row.is_eval),
    created_at: String(row.created_at),
  };
}

export function toPublicProfile(user: UserRecord | UserProfile): UserProfile {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    city: user.city,
    address: user.address,
    lat: user.lat,
    lng: user.lng,
    diet: user.diet,
    allergens: user.allergens,
    default_budget: user.default_budget,
    is_eval: user.is_eval,
    created_at: user.created_at,
  };
}

export function signUserToken(userId: string): string {
  return jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: '24h' });
}

export function getUserById(userId: string): UserProfile | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
  return row ? toPublicProfile(rowToUser(row)) : null;
}

export function verifyBearerToken(authHeader?: string): UserProfile | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  try {
    const payload = jwt.verify(match[1].trim(), config.jwtSecret) as { sub?: string };
    if (!payload.sub) return null;
    return getUserById(payload.sub);
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const user = verifyBearerToken(req.headers.authorization);
  if (!user) {
    res.status(401).json({ error: 'Unauthorized', message: 'Valid Bearer token required.' });
    return;
  }
  req.user = user;
  next();
}

export function createUser(input: {
  email: string;
  password: string;
  name?: string;
  city?: string;
  address?: string;
  diet?: DietType | string;
  allergens?: string[];
  default_budget?: number;
  is_eval?: boolean;
}): { user: UserProfile; token: string } {
  const db = getDb();
  const normalizedEmail = input.email.trim().toLowerCase();
  const city = normalizeCity(input.city);
  const meta = getCityMeta(city);
  const id = `usr_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const passwordHash = bcrypt.hashSync(input.password, 10);
  const allergens = normalizeAllergens(input.allergens);
  const diet = normalizeDiet(input.diet);
  const budget = Math.max(50, Math.min(50000, Number(input.default_budget || 500)));

  db.prepare(`
    INSERT INTO users (id, email, password_hash, name, city, address, lat, lng, diet, allergens_json, default_budget, is_eval, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    normalizedEmail,
    passwordHash,
    (input.name || normalizedEmail.split('@')[0] || 'Twiggy User').trim(),
    city,
    (input.address || meta.defaultAddress).trim(),
    meta.lat,
    meta.lng,
    diet,
    JSON.stringify(allergens),
    budget,
    input.is_eval ? 1 : 0,
    now,
  );

  const user = getUserById(id)!;
  const token = signUserToken(id);
  return { user, token };
}

export function authenticateUser(email: string, password: string): { user: UserProfile; token: string } | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(email.trim().toLowerCase()) as Record<string, unknown> | undefined;
  if (!row) return null;
  const record = rowToUser(row);
  if (!bcrypt.compareSync(password, record.password_hash)) return null;
  return { user: toPublicProfile(record), token: signUserToken(record.id) };
}

export function updateUserProfile(
  userId: string,
  patch: Partial<{ name: string; city: string; address: string; diet: string; allergens: string[]; default_budget: number }>,
): UserProfile {
  const db = getDb();
  const current = getUserById(userId);
  if (!current) throw new Error('User not found');

  const nextCity = patch.city ? normalizeCity(patch.city) : current.city;
  const cityChanged = nextCity !== current.city;
  const meta = getCityMeta(nextCity);

  const nextName = patch.name !== undefined ? patch.name.trim() || current.name : current.name;
  const nextAddress =
    patch.address !== undefined
      ? patch.address.trim() || meta.defaultAddress
      : cityChanged
        ? meta.defaultAddress
        : current.address;
  const nextLat = cityChanged ? meta.lat : current.lat;
  const nextLng = cityChanged ? meta.lng : current.lng;
  const nextDiet = patch.diet !== undefined ? normalizeDiet(patch.diet) : current.diet;
  const nextAllergens = patch.allergens !== undefined ? normalizeAllergens(patch.allergens) : current.allergens;
  const nextBudget =
    patch.default_budget !== undefined
      ? Math.max(50, Math.min(50000, Number(patch.default_budget) || current.default_budget))
      : current.default_budget;

  db.prepare(`
    UPDATE users
    SET name = ?, city = ?, address = ?, lat = ?, lng = ?, diet = ?, allergens_json = ?, default_budget = ?
    WHERE id = ?
  `).run(nextName, nextCity, nextAddress, nextLat, nextLng, nextDiet, JSON.stringify(nextAllergens), nextBudget, userId);

  return getUserById(userId)!;
}

export function createEvalToken(profile: {
  diet?: string;
  allergens?: string[];
  city?: string;
  budget?: number;
  name?: string;
}): { token: string; user_id: string; profile: UserProfile } {
  const suffix = crypto.randomUUID().slice(0, 8);
  const { user, token } = createUser({
    email: `eval_${Date.now()}_${suffix}@twiggy.local`,
    password: crypto.randomBytes(16).toString('hex'),
    name: profile.name || `Eval User ${suffix}`,
    city: profile.city || 'Bengaluru',
    diet: profile.diet || 'veg',
    allergens: profile.allergens || [],
    default_budget: profile.budget || 500,
    is_eval: true,
  });
  return { token, user_id: user.id, profile: user };
}
