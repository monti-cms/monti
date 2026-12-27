/** 서버가 부를 수 있는 내장 AI 공급자의 키 서비스와 화면에 보이는 이름. */
const AI_SERVICES: Record<string, string> = {
	openai: "OpenAI",
	anthropic: "Anthropic",
	google: "Google",
	openrouter: "OpenRouter",
};

/** 저장된 키 가운데 내장 AI 공급자의 키만, 원래 순서대로. */
export function filterAiKeys<T extends { service: string }>(keys: readonly T[]): T[] {
	return keys.filter((key) => Object.hasOwn(AI_SERVICES, key.service));
}

/** 키 고르기에 보이는 이름: 공급자와 키 이름, 뒤 네 글자(`OpenAI · 블로그용 (···1a2b)`). */
export function aiKeyLabel(key: { service: string; name: string; last4: string }): string {
	return `${AI_SERVICES[key.service] ?? key.service} · ${key.name} (···${key.last4})`;
}
