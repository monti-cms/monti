/** 내장 AI 공급자를 등록하는 플러그인의 이름. `run/plugin.ts`의 `name`과 같다. */
const AI_PLUGIN = "@monti-cms/ai";

/** `keys.list`가 돌려주는 키 가운데 이 화면이 쓰는 값. */
export interface StoredKey {
	id: string;
	service: string;
	name: string;
	last4: string;
	base_url: string | null;
}

/** `keys.services`가 돌려주는 키 서비스 가운데 이 화면이 쓰는 값. */
export interface KeyService {
	service: string;
	label: string;
	plugin: string;
}

/** AI 플러그인이 등록한 서비스의 키만, 원래 순서대로. */
export function filterAiKeys<T extends { service: string }>(keys: readonly T[], services: readonly KeyService[]): T[] {
	const registered = services.filter(({ plugin }) => plugin === AI_PLUGIN).map(({ service }) => service);
	return keys.filter(({ service }) => registered.includes(service));
}

/** 키 고르기에 보이는 이름: 공급자와 키 이름, 뒤 네 글자(`OpenAI · 블로그용 (···1a2b)`). API 주소가 있는 키는 공급자 대신 그 호스트를 보인다. */
export function aiKeyLabel(key: Omit<StoredKey, "id">, services: readonly KeyService[]): string {
	const label = services.find(({ service }) => service === key.service)?.label ?? key.service;
	const provider = key.base_url === null ? label : new URL(key.base_url).host;
	return `${provider} · ${key.name} (···${key.last4})`;
}
