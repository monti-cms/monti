import type { ApiKey, KeyServiceInfo } from "../../../data/types.ts";

// `API 키` 탭의 순수 계산: 저장된 키를 그 서비스를 등록한 플러그인별로 묶고, 플러그인과 공급자를 화면에 부르는 이름을 정한다.

/** 플러그인 하나가 등록한 서비스들과, 그 서비스들로 저장된 키. */
export interface PluginKeys {
	plugin: string;
	/** 등록 순서다. */
	services: KeyServiceInfo[];
	/** 서비스를 가리지 않고 최근 등록순이다. */
	keys: ApiKey[];
}

export interface KeyGroups {
	/** 등록 순서다. */
	plugins: PluginKeys[];
	/** 등록된 서비스가 없는 저장된 키(최근 등록순). */
	orphans: ApiKey[];
}

function newestFirst(a: ApiKey, b: ApiKey): number {
	return new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || a.id.localeCompare(b.id);
}

/** `service`를 등록한 서비스 정보. */
export function findService(services: readonly KeyServiceInfo[], service: string): KeyServiceInfo | undefined {
	return services.find((info) => info.service === service);
}

export function groupKeys(services: readonly KeyServiceInfo[], keys: readonly ApiKey[]): KeyGroups {
	const sorted = [...keys].sort(newestFirst);
	const plugins = [...new Set(services.map((info) => info.plugin))];
	return {
		plugins: plugins.map((plugin) => {
			const own = services.filter((info) => info.plugin === plugin);
			return { plugin, services: own, keys: sorted.filter((key) => findService(own, key.service) !== undefined) };
		}),
		orphans: sorted.filter((key) => findService(services, key.service) === undefined),
	};
}

/** 서비스를 화면에 부르는 이름. 같은 표시 이름을 쓰는 서비스가 `services`에 또 있으면 식별자를 붙여 가려볼 수 있게 한다. */
export function serviceName(info: KeyServiceInfo, services: readonly KeyServiceInfo[]): string {
	const isShared = services.some((other) => other.label === info.label && other.service !== info.service);
	return isShared ? `${info.label} (${info.service})` : info.label;
}

/** 키 줄에서 키 이름 곁에 적는 공급자: 주소가 있는 키는 그 호스트, 아니면 서비스 이름이고, 등록되지 않은 서비스면 식별자다. */
export function keyProvider(key: ApiKey, services: readonly KeyServiceInfo[]): string {
	if (key.base_url !== null) return new URL(key.base_url).host;
	const info = findService(services, key.service);
	return info === undefined ? key.service : serviceName(info, services);
}

/**
 * 플러그인을 화면에 부르는 이름: 같은 이름(`@monti-cms/` 범위는 빼고 견준다)의 관리자 플러그인이 떠 있으면 그 플러그인 탭의
 * 첫 라벨, 없으면 패키지 이름 그대로다.
 */
export function pluginLabel(plugin: string, mounted: readonly { plugin: string; label: string }[]): string {
	const names = [plugin, plugin.replace(/^@monti-cms\//, "")];
	return mounted.find((tab) => names.includes(tab.plugin))?.label ?? plugin;
}
