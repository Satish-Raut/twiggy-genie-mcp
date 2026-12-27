import dotenv from 'dotenv';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const generatedDevSecret = crypto.randomBytes(32).toString('hex');

export interface LlmEndpoint {
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

const primaryBaseUrl = (process.env.LLM_BASE_URL || '').trim().replace(/\/+$/, '');
const primaryApiKey = (process.env.LLM_API_KEY || '').trim();
const primaryModel = (process.env.LLM_MODEL || '').trim();

const fallbackBaseUrl = (process.env.LLM_FALLBACK_BASE_URL || '').trim().replace(/\/+$/, '');
const fallbackApiKey = (process.env.LLM_FALLBACK_API_KEY || '').trim();
const fallbackModel = (process.env.LLM_FALLBACK_MODEL || '').trim();

const llmChain: LlmEndpoint[] = [];
if (primaryBaseUrl && primaryApiKey && primaryModel) {
  llmChain.push({
    name: 'primary',
    baseUrl: primaryBaseUrl,
    apiKey: primaryApiKey,
    model: primaryModel,
  });
}
if (fallbackModel) {
  const fbBase = fallbackBaseUrl || primaryBaseUrl;
  const fbKey = fallbackApiKey || primaryApiKey;
  if (fbBase && fbKey && (fbBase !== primaryBaseUrl || fbKey !== primaryApiKey || fallbackModel !== primaryModel)) {
    llmChain.push({
      name: 'fallback',
      baseUrl: fbBase,
      apiKey: fbKey,
      model: fallbackModel,
    });
  }
}

export const config = {
  port: Number(process.env.PORT || 3000),
  jwtSecret: process.env.JWT_SECRET?.trim() || generatedDevSecret,
  jwtUsingFallback: !process.env.JWT_SECRET?.trim(),
  dbPath: path.resolve(ROOT_DIR, process.env.DB_PATH || './data/twiggy.sqlite'),
  datasetDir: path.resolve(ROOT_DIR, process.env.DATASET_DIR || './twiggy_genie_v1'),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  simulatorSpeed: Math.max(0.05, Number(process.env.SIMULATOR_SPEED || 1)),
  llm: {
    baseUrl: primaryBaseUrl,
    apiKey: primaryApiKey,
    model: primaryModel,
    chain: llmChain,
    inputCostPer1M: Number(process.env.LLM_INPUT_COST_PER_1M || 0.15),
    outputCostPer1M: Number(process.env.LLM_OUTPUT_COST_PER_1M || 0.60),
  },
  constants: {
    highValueThreshold: 2000,
    confirmationTtlMs: 10 * 60 * 1000,
    deliveryFee: 29,
    freeDeliveryThreshold: 499,
    taxRate: 0.05,
  },
};

export function isLlmConfigured(): boolean {
  return config.llm.chain.length > 0;
}
