import { AI_MODELS, resolveAiModelKey } from "@/ai/models";
import type { AiModelDefinition } from "@/ai/models";
import { wrapLanguageModel } from "ai";
import type { LanguageModelMiddleware } from "ai";
import { openai, createOpenAI } from "@ai-sdk/openai";
import { anthropic, createAnthropic } from "@ai-sdk/anthropic";
import { xai, createXai } from "@ai-sdk/xai";
import { google, createGoogle } from "@ai-sdk/google";

export type TextModelConfig = {
  modelKey?: unknown;
  /**
   * If true, use the app's server-side API keys (credits mode).
   * If false, use user-provided API keys (when available).
   */
  useCredits?: boolean;
  openaiApiKey?: string;
  anthropicApiKey?: string;
  xaiApiKey?: string;
  googleApiKey?: string;
};

type ProviderModel = ReturnType<typeof openai.responses>;
type CallOptions = Parameters<
  NonNullable<LanguageModelMiddleware["transformParams"]>
>[0]["params"];

/** Drops call settings the model rejects so a request never fails on them. */
export function stripRejectedCallSettings(
  def: AiModelDefinition,
  params: CallOptions
): CallOptions {
  const next = { ...params };
  const rejects = new Set(def.rejects);
  if (rejects.has("temperature")) delete next.temperature;
  if (rejects.has("topP")) delete next.topP;
  if (rejects.has("topK")) delete next.topK;
  if (rejects.has("presencePenalty")) delete next.presencePenalty;
  if (rejects.has("frequencyPenalty")) delete next.frequencyPenalty;
  if (rejects.has("stopSequences")) delete next.stopSequences;
  if (
    rejects.has("forcedToolChoice") &&
    (next.toolChoice?.type === "required" || next.toolChoice?.type === "tool")
  ) {
    delete next.toolChoice;
  }
  const effort = next.reasoning;
  if (
    def.reasoningEfforts &&
    effort !== undefined &&
    effort !== "provider-default" &&
    !def.reasoningEfforts.includes(effort)
  ) {
    delete next.reasoning;
  }
  return next;
}

function createProviderModel(
  def: AiModelDefinition,
  config: TextModelConfig
): ProviderModel {
  if (def.provider === "openai") {
    if (config.useCredits === false) {
      // User keys mode
      const apiKey = (config.openaiApiKey || "").trim();
      if (!apiKey) {
        throw new Error("Missing OpenAI API key (profile.openai_api_key).");
      }
      return createOpenAI({ apiKey }).responses(def.modelId);
    }

    // Credits mode (server env OPENAI_API_KEY)
    return openai.responses(def.modelId);
  }

  if (def.provider === "anthropic") {
    if (config.useCredits === false) {
      const apiKey = (config.anthropicApiKey || "").trim();
      if (!apiKey) {
        throw new Error(
          "Missing Anthropic API key (profile.anthropic_api_key)."
        );
      }
      return createAnthropic({ apiKey })(def.modelId);
    }

    return anthropic(def.modelId);
  }

  if (def.provider === "xai") {
    if (config.useCredits === false) {
      const apiKey = (config.xaiApiKey || "").trim();
      if (!apiKey) {
        throw new Error("Missing xAI API key (profile.xai_api_key).");
      }
      return createXai({ apiKey }).responses(def.modelId);
    }

    // Credits mode (server env XAI_API_KEY)
    return xai.responses(def.modelId);
  }

  // Google Generative AI
  if (config.useCredits === false) {
    const apiKey = (config.googleApiKey || "").trim();
    if (!apiKey) {
      throw new Error("Missing Google API key (profile.google_api_key).");
    }
    return createGoogle({ apiKey })(def.modelId);
  }

  return google(def.modelId);
}

/**
 * Server-only model factory.
 * - Always resolves the modelKey against a whitelist
 * - Supports both "credits mode" (server env keys) and "user keys mode"
 */
export function getTextModel(config: TextModelConfig) {
  const def = AI_MODELS[resolveAiModelKey(config.modelKey)];
  return wrapLanguageModel({
    model: createProviderModel(def, config),
    middleware: {
      transformParams: async ({ params }) =>
        stripRejectedCallSettings(def, params),
    },
  });
}
