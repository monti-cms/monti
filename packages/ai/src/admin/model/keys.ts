import type { AiKeyTarget } from "../../run/types.ts";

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

/** 서비스의 이름. 등록된 서비스가 없으면 식별자다. */
function serviceLabel(service: string, services: readonly KeyService[]): string {
	return services.find((info) => info.service === service)?.label ?? service;
}

/** 키 고르기에 보이는 이름: 공급자와 키 이름, 뒤 네 글자(`OpenAI · 블로그용 (···1a2b)`). API 주소가 있는 키는 공급자 대신 그 호스트를 보인다. */
export function aiKeyLabel(key: Omit<StoredKey, "id">, services: readonly KeyService[]): string {
	const provider = key.base_url === null ? serviceLabel(key.service, services) : new URL(key.base_url).host;
	return `${provider} · ${key.name} (···${key.last4})`;
}

/** 고른 키를 끝까지 적는 글: 키 이름, API 주소 전체(없으면 공급자), 뒤 네 글자. 앞부분이 같은 키들은 고르기 칸에서 똑같이 잘린다. */
export function aiKeyDetail(key: Omit<StoredKey, "id">, services: readonly KeyService[]): string {
	return `${key.name} · ${key.base_url ?? serviceLabel(key.service, services)} · ••••${key.last4}`;
}

/** 선택한 모델이 속한 연결 대상은 이름이나 비밀값의 끝 네 자리와 관계없다. */
export function sameKeyTarget(a: AiKeyTarget | undefined, b: AiKeyTarget | undefined): boolean {
	return a?.service === b?.service && a?.baseUrl === b?.baseUrl;
}
