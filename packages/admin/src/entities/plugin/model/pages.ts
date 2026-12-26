import type { PluginPageSpec, PluginSpec, StatusBarItemSpec } from "./types.ts";
import { firstOfEach } from "./unique.ts";

// 사이드바 플러그인 페이지: 등록 순서 해석, 중복 제거, 경로 세그먼트 안전성 검사.

/** 사이드바와 `#/p/$plugin/$page` 경로에 올릴 플러그인 페이지 하나. */
export interface ResolvedPluginPage<P extends PluginPageSpec> {
	/** 표시·식별용 키(`<플러그인 이름>:<페이지 id>`). */
	key: string;
	/** 콜론(`:`) 포함 이름끼리도 절대 겹치지 않는 경로·경계 키(`<encodedPlugin>/<encodedId>`). */
	routeKey: string;
	plugin: string;
	id: string;
	label: string;
	page: P;
}

const UNSAFE_SEGMENT = /[/\\\s]/;

/** 두 경로 세그먼트를 충돌 없이 구분하는 인코딩 키. `/`는 세그먼트에서 금지되므로 단사 매핑이다. */
export function pluginPageRouteKey(plugin: string, id: string): string {
	return `${encodeURIComponent(plugin)}/${encodeURIComponent(id)}`;
}

/** 경로 세그먼트로 안전하게 쓸 수 있는지 검사한다. 빈 값·`.`·`..`·슬래시·역슬래시·공백·인코딩 불가 문자를 거절한다. */
function isSafePathSegment(segment: string): boolean {
	if (segment.length === 0 || segment === "." || segment === ".." || UNSAFE_SEGMENT.test(segment)) return false;
	try {
		encodeURIComponent(segment);
		return true;
	} catch {
		return false;
	}
}

/** 등록된 플러그인들의 사이드바 페이지를 등록 순서대로 추린다. 중복 플러그인·중복 페이지 id는 먼저 등록한 것만 남긴다. */
export function resolvePluginPages<P extends PluginPageSpec>(
	plugins: readonly PluginSpec<StatusBarItemSpec, P>[],
): ResolvedPluginPage<P>[] {
	const entries = firstOfEach(plugins, (plugin) => plugin.name).flatMap((plugin) => {
		if (!isSafePathSegment(plugin.name)) return [];
		return (plugin.pages ?? []).flatMap((page) =>
			isSafePathSegment(page.id)
				? [
						{
							key: `${plugin.name}:${page.id}`,
							routeKey: pluginPageRouteKey(plugin.name, page.id),
							plugin: plugin.name,
							id: page.id,
							label: page.label,
							page,
						},
					]
				: [],
		);
	});
	return firstOfEach(entries, (entry) => entry.routeKey);
}
