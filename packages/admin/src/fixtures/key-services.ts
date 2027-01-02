import type { KeyServiceInfo } from "../data/types.ts";

/** AI 플러그인(`@monti-cms/ai`)이 등록하는 키 서비스 5종. 그 패키지가 이 패키지에 기대므로 가져오지 않고 적어 둔다. */
export const AI_KEY_SERVICES: readonly KeyServiceInfo[] = [
	{ service: "openai", label: "OpenAI", plugin: "@monti-cms/ai" },
	{ service: "anthropic", label: "Anthropic", plugin: "@monti-cms/ai" },
	{ service: "google", label: "Google", plugin: "@monti-cms/ai" },
	{ service: "openrouter", label: "OpenRouter", plugin: "@monti-cms/ai" },
	{ service: "openai-compatible", label: "OpenAI 호환", plugin: "@monti-cms/ai", baseUrl: true },
];
