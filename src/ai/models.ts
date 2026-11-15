export type AiProvider = "openai" | "anthropic" | "xai" | "google";

/**
 * Model keys are persisted (e.g. in Firestore) and used by the server to
 * safely select a provider + model from a whitelist.
 */
export type AiModelKey =
  | "openai:gpt-6.1-sol"
  | "anthropic:claude-opus-5-5"
  | "xai:grok-4.7"
  | "google:gemini-4-argon";

/** Call settings a provider rejects with an error instead of ignoring. */
export type RejectedCallSetting =
  | "temperature"
  | "topP"
  | "topK"
  | "presencePenalty"
  | "frequencyPenalty"
  | "stopSequences"
  | "forcedToolChoice";

export type ReasoningEffort =
  | "none"
  | "minimal"
  | "low"
  | "medium"
  | "high"
  | "xhigh"
  | "max";

export type AiModelDefinition = {
  key: AiModelKey;
  provider: AiProvider;
  modelId: string;
  label: string;
  /**
   * Optional hint for the UI to group/describe models.
   * Not used for logic.
   */
  family?: string;
  rejects: readonly RejectedCallSetting[];
  /** Efforts the model accepts; any other explicit effort falls back to the provider default. */
  reasoningEfforts?: readonly ReasoningEffort[];
};

export const AI_MODELS: Record<AiModelKey, AiModelDefinition> = {
  "openai:gpt-6.1-sol": {
    key: "openai:gpt-6.1-sol",
    provider: "openai",
    modelId: "gpt-6.1-sol",
    label: "GPT‑6.1 Sol",
    family: "OpenAI",
    rejects: [],
    reasoningEfforts: ["low", "medium", "high", "xhigh", "max"],
  },
  "anthropic:claude-opus-5-5": {
    key: "anthropic:claude-opus-5-5",
    provider: "anthropic",
    modelId: "claude-opus-5-5",
    label: "Claude Opus 5.5",
    family: "Anthropic",
    rejects: ["temperature", "topP", "topK", "forcedToolChoice"],
  },
  "xai:grok-4.7": {
    key: "xai:grok-4.7",
    provider: "xai",
    modelId: "grok-4.7",
    label: "Grok 4.7",
    family: "xAI",
    rejects: ["presencePenalty", "frequencyPenalty", "stopSequences"],
    reasoningEfforts: ["low", "medium", "high", "xhigh"],
  },
  "google:gemini-4-argon": {
    key: "google:gemini-4-argon",
    provider: "google",
    modelId: "gemini-4-argon",
    label: "Gemini 4 Argon",
    family: "Google",
    rejects: [],
  },
};

/**
 * Saved keys from retired models (e.g. "openai:gpt-5.4", "xai:grok-4") resolve
 * to the same provider's current flagship instead of switching providers.
 */
const PROVIDER_SUCCESSOR: Record<AiProvider, AiModelKey> = {
  openai: "openai:gpt-6.1-sol",
  anthropic: "anthropic:claude-opus-5-5",
  xai: "xai:grok-4.7",
  google: "google:gemini-4-argon",
};

const DEFAULT_TEXT_MODEL_KEY: AiModelKey = "openai:gpt-6.1-sol";

/** OpenAI image model behind Generate Image and the Designer tool. */
export const IMAGE_MODEL_ID = "gpt-image-2";

export const listAiModels = (): AiModelDefinition[] => Object.values(AI_MODELS);

function isAiModelKey(value: unknown): value is AiModelKey {
  return typeof value === "string" && Object.hasOwn(AI_MODELS, value);
}

function isAiProvider(value: string): value is AiProvider {
  return Object.hasOwn(PROVIDER_SUCCESSOR, value);
}

export function resolveAiModelKey(value: unknown): AiModelKey {
  if (isAiModelKey(value)) return value;
  if (typeof value === "string") {
    const provider = value.split(":", 1)[0];
    if (value.includes(":") && isAiProvider(provider)) {
      return PROVIDER_SUCCESSOR[provider];
    }
  }
  return DEFAULT_TEXT_MODEL_KEY;
}
