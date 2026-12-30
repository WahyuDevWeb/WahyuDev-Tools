import crypto from 'crypto';

export const AI_BOT_SETTING_KEY = 'ai_bot_config_v1';

export type AiBotProviderOption = 'auto' | 'deepseek' | 'openrouter' | 'groq' | 'gemini';
export type AiBotConcreteProvider = 'deepseek' | 'openrouter' | 'groq' | 'gemini';

export interface AiBotStoredState {
  version: 1;
  provider: AiBotProviderOption;
  model: string;
  apiKey: string;
  updatedAt: string;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  lastTestError: string | null;
  lastTestModel: string | null;
}

export interface AiBotAdminView {
  configured: boolean;
  provider: AiBotProviderOption;
  detectedProvider: AiBotConcreteProvider | null;
  model: string;
  defaultModel: string;
  keyMasked: string;
  keyLength: number;
  source: 'admin-panel' | 'env' | 'none';
  updatedAt: string | null;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  lastTestError: string | null;
  lastTestModel: string | null;
}

export interface ResolvedAiBotCredentials {
  provider: AiBotConcreteProvider;
  model: string;
  apiKey: string;
  source: 'admin-panel' | 'env';
}

export interface AiEncryptedEnvelope {
  v: 1;
  alg: 'aes-256-gcm';
  iv: string;
  tag: string;
  data: string;
}

export const AI_BOT_DEFAULT_MODELS: Record<AiBotConcreteProvider, string> = {
  deepseek: 'deepseek-chat',
  openrouter: 'deepseek/deepseek-chat-v3-0324:free',
  groq: 'llama-3.3-70b-versatile',
  gemini: 'gemini-2.5-flash',
};

const VALID_PROVIDER_OPTIONS = new Set<string>([
  'auto',
  'deepseek',
  'openrouter',
  'groq',
  'gemini',
]);

export function sanitizeProviderOption(raw: unknown): AiBotProviderOption {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return VALID_PROVIDER_OPTIONS.has(val) ? (val as AiBotProviderOption) : 'auto';
}

export function sanitizeModelInput(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9._:/-]/g, '')
    .slice(0, 120);
}

export function detectConcreteProvider(
  provider: AiBotProviderOption,
  apiKey: string
): AiBotConcreteProvider {
  if (provider !== 'auto') return provider;
  const key = apiKey.trim();
  if (key.startsWith('sk-or-')) return 'openrouter';
  if (key.startsWith('gsk_')) return 'groq';
  if (key.startsWith('AIza')) return 'gemini';
  if (key.startsWith('sk-')) return 'deepseek';
  return 'openrouter';
}

export function maskSecretKey(secret: string): string {
  const k = secret.trim();
  if (!k) return '';
  if (k.length <= 8) return `${k.slice(0, 2)}••••`;
  const prefix = k.startsWith('sk-or-v1-')
    ? k.slice(0, 9)
    : k.slice(0, Math.min(6, Math.floor(k.length / 3)));
  return `${prefix}••••••••${k.slice(-4)}`;
}

function deriveCipherKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(`ai-bot-cipher:${secret}`).digest();
}

export function encryptAiBotState(
  state: AiBotStoredState,
  secret: string
): AiEncryptedEnvelope {
  const key = deriveCipherKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(state), 'utf-8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64url'),
    tag: tag.toString('base64url'),
    data: encrypted.toString('base64url'),
  };
}

export function decryptAiBotState(
  raw: string | null,
  secret: string
): AiBotStoredState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AiEncryptedEnvelope>;
    if (
      !parsed ||
      parsed.v !== 1 ||
      parsed.alg !== 'aes-256-gcm' ||
      typeof parsed.iv !== 'string' ||
      typeof parsed.tag !== 'string' ||
      typeof parsed.data !== 'string'
    ) {
      return null;
    }
    const key = deriveCipherKey(secret);
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(parsed.iv, 'base64url')
    );
    decipher.setAuthTag(Buffer.from(parsed.tag, 'base64url'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(parsed.data, 'base64url')),
      decipher.final(),
    ]).toString('utf-8');
    const state = JSON.parse(decrypted) as Partial<AiBotStoredState>;
    if (!state || state.version !== 1) return null;
    return {
      version: 1,
      provider: sanitizeProviderOption(state.provider),
      model: sanitizeModelInput(state.model),
      apiKey: typeof state.apiKey === 'string' ? state.apiKey.trim() : '',
      updatedAt:
        typeof state.updatedAt === 'string' ? state.updatedAt : new Date().toISOString(),
      lastTestAt: typeof state.lastTestAt === 'string' ? state.lastTestAt : null,
      lastTestOk: typeof state.lastTestOk === 'boolean' ? state.lastTestOk : null,
      lastTestError: typeof state.lastTestError === 'string' ? state.lastTestError : null,
      lastTestModel: typeof state.lastTestModel === 'string' ? state.lastTestModel : null,
    };
  } catch {
    return null;
  }
}

export function resolveAiBotFromEnv(): ResolvedAiBotCredentials | null {
  const explicitKey = (process.env.AI_BOT_API_KEY || '').trim();
  const explicitProvider = sanitizeProviderOption(process.env.AI_BOT_PROVIDER);
  const explicitModel = sanitizeModelInput(process.env.AI_BOT_MODEL);

  if (explicitKey) {
    const detected = detectConcreteProvider(explicitProvider, explicitKey);
    return {
      provider: detected,
      model: explicitModel || AI_BOT_DEFAULT_MODELS[detected],
      apiKey: explicitKey,
      source: 'env',
    };
  }

  const deepseekKey = (process.env.DEEPSEEK_API_KEY || '').trim();
  if (deepseekKey) {
    return {
      provider: 'deepseek',
      model: explicitModel || AI_BOT_DEFAULT_MODELS.deepseek,
      apiKey: deepseekKey,
      source: 'env',
    };
  }

  const openrouterKey = (process.env.OPENROUTER_API_KEY || '').trim();
  if (openrouterKey) {
    return {
      provider: 'openrouter',
      model: explicitModel || AI_BOT_DEFAULT_MODELS.openrouter,
      apiKey: openrouterKey,
      source: 'env',
    };
  }

  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  if (groqKey) {
    return {
      provider: 'groq',
      model: explicitModel || AI_BOT_DEFAULT_MODELS.groq,
      apiKey: groqKey,
      source: 'env',
    };
  }

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (geminiKey) {
    return {
      provider: 'gemini',
      model: explicitModel || AI_BOT_DEFAULT_MODELS.gemini,
      apiKey: geminiKey,
      source: 'env',
    };
  }

  return null;
}

export function resolveEffectiveAiBotCredentials(
  stored: AiBotStoredState | null
): ResolvedAiBotCredentials | null {
  if (stored && stored.apiKey.trim().length > 0) {
    const apiKey = stored.apiKey.trim();
    const provider = detectConcreteProvider(stored.provider, apiKey);
    return {
      provider,
      model: stored.model.trim() || AI_BOT_DEFAULT_MODELS[provider],
      apiKey,
      source: 'admin-panel',
    };
  }
  return resolveAiBotFromEnv();
}

export function buildAiBotAdminView(stored: AiBotStoredState | null): AiBotAdminView {
  const effective = resolveEffectiveAiBotCredentials(stored);
  if (!effective) {
    return {
      configured: false,
      provider: stored?.provider || 'auto',
      detectedProvider: null,
      model: stored?.model || '',
      defaultModel: AI_BOT_DEFAULT_MODELS.openrouter,
      keyMasked: '',
      keyLength: 0,
      source: 'none',
      updatedAt: stored?.updatedAt || null,
      lastTestAt: stored?.lastTestAt || null,
      lastTestOk: stored?.lastTestOk ?? null,
      lastTestError: stored?.lastTestError || null,
      lastTestModel: stored?.lastTestModel || null,
    };
  }

  return {
    configured: true,
    provider:
      effective.source === 'admin-panel'
        ? stored?.provider || effective.provider
        : effective.provider,
    detectedProvider: effective.provider,
    model:
      effective.source === 'admin-panel'
        ? stored?.model || ''
        : sanitizeModelInput(process.env.AI_BOT_MODEL),
    defaultModel: AI_BOT_DEFAULT_MODELS[effective.provider],
    keyMasked: maskSecretKey(effective.apiKey),
    keyLength: effective.apiKey.length,
    source: effective.source,
    updatedAt: stored?.updatedAt || null,
    lastTestAt: stored?.lastTestAt || null,
    lastTestOk: stored?.lastTestOk ?? null,
    lastTestError: stored?.lastTestError || null,
    lastTestModel: stored?.lastTestModel || null,
  };
}
