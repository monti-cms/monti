import type { PluginPageSpec, PluginSpec, StatusBarItemSpec } from "./types.ts";
import { firstOfEach } from "./unique.ts";

// 사이드바 플러그인 페이지: 등록 순서 해석, 중복 제거, 경로 세그먼트 안전성 검사.

/** 사이드바와 `/p/$plugin/$page` 경로에 올릴 플러그인 페이지 하나. */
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
const RESERVED_TOOL_PLUGINS = new Set(["keys", "templates"]);
const RESERVED_SETTINGS_PLUGINS = new Set(["site", "languages", "collections", "admin"]);

function hasControlChar(segment: string): boolean {
	for (let i = 0; i < segment.length; i += 1) {
		const code = segment.charCodeAt(i);
		if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return true;
	}
	return false;
}

/** 두 경로 세그먼트를 충돌 없이 구분하는 인코딩 키. `/`는 세그먼트에서 금지되므로 단사 매핑이다. */
export function pluginPageRouteKey(plugin: string, id: string): string {
	return `${encodeURIComponent(plugin)}/${encodeURIComponent(id)}`;
}

/** 경로 세그먼트로 안전하게 쓸 수 있는지 검사한다. 빈 값·`.`·`..`·슬래시·역슬래시·공백·제어 문자·인코딩 불가 문자를 거절한다. */
function isSafePathSegment(segment: string): boolean {
	if (segment.length === 0 || segment === "." || segment === "..") return false;
	if (UNSAFE_SEGMENT.test(segment) || hasControlChar(segment)) return false;
	try {
		encodeURIComponent(segment);
		return true;
	} catch {
		return false;
	}
}

function resolveLabel(page: PluginPageSpec, language: "ko" | "en"): string {
	if (typeof page.label === "string") return page.label;
	try {
		return page.label(language);
	} catch {
		return page.id;
	}
}

function resolveEntries<P extends PluginPageSpec>(
	plugins: readonly PluginSpec<StatusBarItemSpec, PluginPageSpec, PluginPageSpec, PluginPageSpec>[],
	pick: (
		plugin: PluginSpec<StatusBarItemSpec, PluginPageSpec, PluginPageSpec, PluginPageSpec>,
	) => readonly P[] | undefined,
	allowPlugin: (name: string) => boolean,
	language: "ko" | "en",
): ResolvedPluginPage<P>[] {
	const entries = firstOfEach(plugins, (plugin) => plugin.name).flatMap((plugin) => {
		if (!isSafePathSegment(plugin.name) || !allowPlugin(plugin.name)) return [];
		return (pick(plugin) ?? []).flatMap((page) =>
			isSafePathSegment(page.id)
				? [
						{
							key: `${plugin.name}:${page.id}`,
							routeKey: pluginPageRouteKey(plugin.name, page.id),
							plugin: plugin.name,
							id: page.id,
							label: resolveLabel(page, language),
							page,
						},
					]
				: [],
		);
	});
	return firstOfEach(entries, (entry) => entry.routeKey);
}

/** 등록된 플러그인들의 사이드바 페이지를 등록 순서대로 추린다. 중복 플러그인·중복 페이지 id는 먼저 등록한 것만 남긴다. */
export function resolvePluginPages<P extends PluginPageSpec>(
	plugins: readonly PluginSpec<StatusBarItemSpec, P, PluginPageSpec>[],
	language: "ko" | "en" = "ko",
): ResolvedPluginPage<P>[] {
	return resolveEntries(
		plugins,
		(plugin) => plugin.pages as readonly P[] | undefined,
		() => true,
		language,
	);
}

/** 등록된 플러그인들의 도구 탭을 등록 순서대로 추린다. 내장 도구 이름(`keys` · `templates`, 대소문자 무시)과 안전하지 않은 경로는 제외한다. */
export function resolvePluginToolsTabs<T extends PluginPageSpec>(
	plugins: readonly PluginSpec<StatusBarItemSpec, PluginPageSpec, T, PluginPageSpec>[],
	language: "ko" | "en" = "ko",
): ResolvedPluginPage<T>[] {
	return resolveEntries(
		plugins,
		(plugin) => plugin.toolsTabs as readonly T[] | undefined,
		(name) => !RESERVED_TOOL_PLUGINS.has(name.toLowerCase()),
		language,
	);
}

/** 등록된 플러그인들의 설정 탭을 등록 순서대로 추린다. 내장 설정 이름(`site` · `languages` · `collections` · `admin`, 대소문자 무시)과 안전하지 않은 경로는 제외한다. */
export function resolvePluginSettingsTabs<S extends PluginPageSpec>(
	plugins: readonly PluginSpec<StatusBarItemSpec, PluginPageSpec, PluginPageSpec, S>[],
	language: "ko" | "en" = "ko",
): ResolvedPluginPage<S>[] {
	return resolveEntries(
		plugins,
		(plugin) => plugin.settingsTabs as readonly S[] | undefined,
		(name) => !RESERVED_SETTINGS_PLUGINS.has(name.toLowerCase()),
		language,
	);
}
