import type { ApiKey, KeyServiceInfo } from "../../../data/types.ts";

// `API 키` 탭의 순수 계산: 등록된 서비스와 저장된 키를 플러그인별로 묶고, 플러그인을 화면에 부르는 이름을 정한다.

/** 등록된 서비스 하나와 그 서비스로 저장된 키(최근 등록순). */
export interface ServiceKeys {
	info: KeyServiceInfo;
	keys: ApiKey[];
}

/** 플러그인 하나가 등록한 서비스들. */
export interface PluginKeyServices {
	plugin: string;
	services: ServiceKeys[];
}

export interface KeyGroups {
	/** 플러그인과 서비스 모두 등록 순서다. */
	plugins: PluginKeyServices[];
	/** 등록된 서비스가 없는 저장된 키(최근 등록순). */
	orphans: ApiKey[];
}

function newestFirst(a: ApiKey, b: ApiKey): number {
	return new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || a.id.localeCompare(b.id);
}

export function groupKeys(services: readonly KeyServiceInfo[], keys: readonly ApiKey[]): KeyGroups {
	const sorted = [...keys].sort(newestFirst);
	const plugins = new Map<string, ServiceKeys[]>();
	for (const info of services) {
		const group = plugins.get(info.plugin) ?? [];
		group.push({ info, keys: sorted.filter((key) => key.service === info.service) });
		plugins.set(info.plugin, group);
	}
	const registered = new Set(services.map((info) => info.service));
	return {
		plugins: [...plugins].map(([plugin, group]) => ({ plugin, services: group })),
		orphans: sorted.filter((key) => !registered.has(key.service)),
	};
}

/** 둘 이상의 서비스가 함께 쓰는 표시 이름. 이 이름만으로는 서비스를 가려볼 수 없다. */
export function sharedLabelsOf(groups: KeyGroups): Set<string> {
	const labels = groups.plugins.flatMap(({ services }) => services.map(({ info }) => info.label));
	return new Set(labels.filter((label, index) => labels.indexOf(label) !== index));
}

/**
 * 플러그인을 화면에 부르는 이름: 같은 이름(`@monti-cms/` 범위는 빼고 견준다)의 관리자 플러그인이 떠 있으면 그 플러그인 탭의
 * 첫 라벨, 없으면 패키지 이름 그대로다.
 */
export function pluginLabel(plugin: string, mounted: readonly { plugin: string; label: string }[]): string {
	const names = [plugin, plugin.replace(/^@monti-cms\//, "")];
	return mounted.find((tab) => names.includes(tab.plugin))?.label ?? plugin;
}
