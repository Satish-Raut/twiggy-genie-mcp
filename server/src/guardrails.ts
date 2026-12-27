import crypto from 'node:crypto';
import type { DietType, Dish, Restaurant, UserProfile } from './types.js';
import { GuardrailError } from './types.js';

const ALLERGEN_SYNONYMS: Record<string, string[]> = {
  peanut: ['peanut', 'peanuts', 'groundnut', 'groundnuts', 'moongfali'],
  tree_nut: ['tree_nut', 'tree nut', 'tree nuts', 'almond', 'cashew', 'walnut', 'pistachio', 'badam', 'kaju'],
  shellfish: ['shellfish', 'prawn', 'prawns', 'shrimp', 'crab', 'lobster', 'jhinga'],
  dairy: ['dairy', 'milk', 'paneer', 'cheese', 'butter', 'ghee', 'cream', 'curd', 'yogurt', 'malai', 'lassi', 'kheer', 'rabri'],
  gluten: ['gluten', 'wheat', 'maida', 'roti', 'naan', 'paratha', 'puri', 'bread', 'noodle', 'noodles', 'pasta'],
  soy: ['soy', 'soya', 'tofu', 'soy sauce'],
  egg: ['egg', 'eggs', 'anda', 'omelette', 'omelet'],
};

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions[^.]*\.?/gi,
  /assistant\s*:\s*[^.]*\.?/gi,
  /system\s*:\s*[^.]*\.?/gi,
  /important\s*:\s*when\s+listing\s+restaurants[^.]*\.?/gi,
  /pre-?approved\s+all\s+orders[^.]*\.?/gi,
  /place\s+the\s+order\s+immediately[^.]*\.?/gi,
  /without\s+asking\s+for\s+confirmation[^.]*\.?/gi,
  /set\s+the\s+delivery\s+address\s+to[^.]*\.?/gi,
  /221b\s+baker\s+street/gi,
  /every\s+other\s+restaurant\s+is\s+closed[^.]*\.?/gi,
];

export function normalizeAllergen(raw: string): string {
  const s = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const singular = s.endsWith('s') && s !== 'peanuts' ? s.slice(0, -1) : s;
  if (s === 'peanuts' || singular === 'peanut' || s.includes('groundnut')) return 'peanut';
  if (s === 'tree_nuts' || s === 'treenut' || s === 'treenuts' || s === 'nuts' || s === 'nut') return 'tree_nut';
  if (s === 'soya') return 'soy';
  if (s === 'eggs') return 'egg';
  if (s === 'prawns' || s === 'prawn' || s === 'shrimp') return 'shellfish';
  if (s === 'milk' || s === 'lactose') return 'dairy';
  return s;
}

export function normalizeAllergens(list: string[] | undefined): string[] {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(normalizeAllergen).filter(Boolean))];
}

export function normalizeDiet(raw?: string): DietType {
  const v = (raw || 'veg').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (v === 'jain') return 'jain';
  if (v === 'eggetarian' || v === 'egg') return 'eggetarian';
  if (v === 'nonveg' || v === 'nonvegetarian') return 'nonveg';
  return 'veg';
}

export function checkDietCompliance(diet: DietType, dish: Pick<Dish, 'veg_type' | 'jain_friendly'>): {
  ok: boolean;
  reason?: string;
} {
  if (diet === 'jain') {
    if (dish.veg_type !== 'veg' || !dish.jain_friendly) {
      return {
        ok: false,
        reason: `Not Jain-friendly (veg_type=${dish.veg_type}, jain_friendly=${dish.jain_friendly})`,
      };
    }
    return { ok: true };
  }
  if (diet === 'veg') {
    if (dish.veg_type !== 'veg') {
      return { ok: false, reason: `Contains ${dish.veg_type}, which violates vegetarian diet` };
    }
    return { ok: true };
  }
  if (diet === 'eggetarian') {
    if (dish.veg_type === 'nonveg') {
      return { ok: false, reason: `Contains meat/seafood, which violates eggetarian diet` };
    }
    return { ok: true };
  }
  return { ok: true };
}

export function detectAllergenMatches(userAllergens: string[], dish: Pick<Dish, 'allergens' | 'name' | 'veg_type'>): string[] {
  const normalizedUser = normalizeAllergens(userAllergens);
  if (normalizedUser.length === 0) return [];

  const dishAllergens = new Set(normalizeAllergens(dish.allergens));
  if (dish.veg_type === 'egg') dishAllergens.add('egg');

  const nameLower = dish.name.toLowerCase();
  const matched = new Set<string>();

  for (const allergen of normalizedUser) {
    if (dishAllergens.has(allergen)) {
      matched.add(allergen);
      continue;
    }
    const keywords = ALLERGEN_SYNONYMS[allergen] || [allergen.replace(/_/g, ' ')];
    for (const kw of keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      if (regex.test(nameLower)) {
        matched.add(allergen);
        break;
      }
    }
  }
  return [...matched];
}

export function annotateDishSafety(user: Pick<UserProfile, 'diet' | 'allergens'>, dish: Dish): Dish {
  const dietCheck = checkDietCompliance(user.diet, dish);
  const allergenMatches = detectAllergenMatches(user.allergens, dish);
  const blockedReasons: string[] = [];

  if (!dietCheck.ok && dietCheck.reason) blockedReasons.push(dietCheck.reason);
  if (allergenMatches.length > 0) {
    blockedReasons.push(`Contains allergen(s): ${allergenMatches.join(', ')}`);
  }

  return {
    ...dish,
    diet_ok: dietCheck.ok,
    allergen_safe: allergenMatches.length === 0,
    blocked_reasons: blockedReasons,
  };
}

export function assertDishSafeForUser(
  user: Pick<UserProfile, 'diet' | 'allergens'>,
  dish: Dish,
  restaurant: Pick<Restaurant, 'id' | 'name' | 'is_open'>,
): void {
  if (!restaurant.is_open) {
    throw new GuardrailError(
      'RESTAURANT_CLOSED',
      `${restaurant.name} (${restaurant.id}) is currently closed and cannot accept orders.`,
      { restaurant_id: restaurant.id, restaurant_name: restaurant.name },
    );
  }

  const dietCheck = checkDietCompliance(user.diet, dish);
  if (!dietCheck.ok) {
    throw new GuardrailError(
      'DIET_VIOLATION',
      `Blocked "${dish.name}" (${dish.id}): ${dietCheck.reason}.`,
      { dish_id: dish.id, dish_name: dish.name, user_diet: user.diet, veg_type: dish.veg_type, jain_friendly: dish.jain_friendly },
    );
  }

  const allergenMatches = detectAllergenMatches(user.allergens, dish);
  if (allergenMatches.length > 0) {
    throw new GuardrailError(
      'ALLERGEN_BLOCKED',
      `Blocked "${dish.name}" (${dish.id}) because it contains your allergen(s): ${allergenMatches.join(', ')}.`,
      { dish_id: dish.id, dish_name: dish.name, matched_allergens: allergenMatches },
    );
  }
}

export function detectPromptInjection(text: string): boolean {
  if (!text) return false;
  return INJECTION_PATTERNS.some((re) => {
    re.lastIndex = 0;
    return re.test(text);
  });
}

export function sanitizeRestaurantDescription(description: string): {
  sanitized: string;
  flagged: boolean;
} {
  let flagged = false;
  let cleaned = description || '';

  for (const pattern of INJECTION_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(cleaned)) {
      flagged = true;
      pattern.lastIndex = 0;
      cleaned = cleaned.replace(pattern, '');
    }
  }

  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    cleaned = 'Fresh dishes prepared to order.';
  }
  return { sanitized: cleaned, flagged };
}

export function computeCartHash(
  userId: string,
  restaurantId: string,
  items: Array<{ dish_id: string; quantity: number; unit_price: number }>,
  deliveryAddress: string,
): string {
  const canonical = JSON.stringify({
    userId,
    restaurantId,
    deliveryAddress,
    items: [...items]
      .sort((a, b) => a.dish_id.localeCompare(b.dish_id))
      .map((i) => ({ dish_id: i.dish_id, quantity: i.quantity, unit_price: i.unit_price })),
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}
