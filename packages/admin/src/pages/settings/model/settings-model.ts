import type { Field } from "../../../data/types.ts";
import type { PluginSpec, StatusBarItemSpec } from "../../../entities/plugin/model/types.ts";
import { firstOfEach } from "../../../entities/plugin/model/unique.ts";

// 설정 화면의 순수 계산 규칙: 언어 코드 검사·목록 편집, 상태 줄 도구 개인 설정, 스키마 필드 읽기 요약.

type LocaleValidationError = "empty" | "invalid" | "duplicate";

export type LocaleValidationResult = { ok: true; code: string } | { ok: false; reason: LocaleValidationError };

export interface StatusBarToolPrefs {
	order: readonly string[];
	hidden: readonly string[];
}

export interface AdminStatusBarTool {
	key: string;
	plugin: string;
	id: string;
	label: string;
	visible: boolean;
}

interface DescribedFieldBranch {
	name: string;
	fields: DescribedField[];
}

export interface DescribedField {
	key: string;
	label: string;
	type: Field["type"];
	required: boolean;
	description?: string;
	max?: number;
	options?: readonly string[];
	many?: boolean;
	to?: string;
	branches?: DescribedFieldBranch[];
}

const INVALID_LOCALE_CHARS = /[\s/\\]/;

function hasControlChar(value: string): boolean {
	for (let i = 0; i < value.length; i += 1) {
		const code = value.charCodeAt(i);
		if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return true;
	}
	return false;
}

/** 새 언어 코드를 검사한다. 제어 문자를 먼저 거른 뒤 공백 정리·빈 값·잘못된 문자·대소문자 무시 중복을 판별한다. */
export function validateNewLocale(raw: string, existing: readonly string[]): LocaleValidationResult {
	if (hasControlChar(raw)) return { ok: false, reason: "invalid" };
	const code = raw.trim();
	if (code.length === 0) return { ok: false, reason: "empty" };
	if (INVALID_LOCALE_CHARS.test(code)) return { ok: false, reason: "invalid" };
	const lower = code.toLowerCase();
	if (existing.some((item) => item.toLowerCase() === lower)) return { ok: false, reason: "duplicate" };
	return { ok: true, code };
}

/** 언어 목록 끝에 새 언어를 더한 새 배열을 돌려준다. */
export function addLocale(locales: readonly string[], code: string): string[] {
	return [...locales, code];
}

/** 보조 언어(인덱스 1 이상)의 순서를 옮긴다. 첫 번째 원문 언어 자리(인덱스 0)는 고정한다. */
export function moveLocale(locales: readonly string[], code: string, delta: -1 | 1): string[] {
	const index = locales.indexOf(code);
	const next = index + delta;
	if (index <= 0 || next <= 0 || next >= locales.length) return [...locales];
	const copy = [...locales];
	[copy[index], copy[next]] = [copy[next] as string, copy[index] as string];
	return copy;
}

/** 지정한 언어를 첫 번째 원문 언어로 옮긴 새 배열을 돌려준다. */
export function makeSourceLocale(locales: readonly string[], code: string): string[] {
	if (!locales.includes(code) || locales[0] === code) return [...locales];
	return [code, ...locales.filter((item) => item !== code)];
}

/** 언어를 제외한 새 배열을 돌려준다. 언어가 1개 이하이거나 첫 번째 원문 언어면 기존 목록을 유지한다. */
export function removeLocale(locales: readonly string[], code: string): string[] {
	if (locales.length <= 1 || locales[0] === code || !locales.includes(code)) return [...locales];
	return locales.filter((item) => item !== code);
}

function staticToolLabel(item: StatusBarItemSpec): string {
	if (typeof item.label === "string") return item.label;
	try {
		return item.label({ screen: "other" });
	} catch {
		return item.id;
	}
}

/** 등록된 상태 줄 플러그인 도구를 저장된 순서와 숨김 설정으로 정리한다. 사라진 키는 무시한다. */
export function listAdminStatusBarTools(
	plugins: readonly PluginSpec[],
	prefs: StatusBarToolPrefs,
): AdminStatusBarTool[] {
	const hidden = new Set(prefs.hidden);
	const unique = firstOfEach(
		firstOfEach(plugins, (plugin) => plugin.name).flatMap((plugin) =>
			(plugin.statusBar ?? []).map((item) => ({
				key: `${plugin.name}:${item.id}`,
				plugin: plugin.name,
				id: item.id,
				label: staticToolLabel(item),
				visible: !hidden.has(`${plugin.name}:${item.id}`),
			})),
		),
		(entry) => entry.key,
	);
	const byKey = new Map(unique.map((item) => [item.key, item]));
	const ordered = prefs.order.flatMap((key) => {
		const hit = byKey.get(key);
		if (!hit) return [];
		byKey.delete(key);
		return [hit];
	});
	return [...ordered, ...byKey.values()];
}

/** 관리자 탭의 상태 줄 도구 순서를 한 칸 옮긴 새 개인 설정 객체를 돌려준다. */
export function moveStatusBarTool(
	keys: readonly string[],
	prefs: StatusBarToolPrefs,
	key: string,
	delta: -1 | 1,
): { order: string[]; hidden: string[] } {
	const index = keys.indexOf(key);
	const target = index + delta;
	if (index < 0 || target < 0 || target >= keys.length) {
		return { order: [...prefs.order], hidden: [...prefs.hidden] };
	}
	const next = [...keys];
	[next[index], next[target]] = [next[target] as string, next[index] as string];
	return { order: next, hidden: [...prefs.hidden] };
}

/** 관리자 탭에서 상태 줄 도구 표시 여부를 전환한 새 개인 설정 객체를 돌려준다. */
export function toggleStatusBarTool(
	prefs: StatusBarToolPrefs,
	key: string,
	visible: boolean,
): { order: string[]; hidden: string[] } {
	const hidden = visible
		? prefs.hidden.filter((item) => item !== key)
		: prefs.hidden.includes(key)
			? [...prefs.hidden]
			: [...prefs.hidden, key];
	return { order: [...prefs.order], hidden };
}

function describeField(key: string, field: Field): DescribedField {
	const base: DescribedField = {
		key,
		label: field.label ?? key,
		type: field.type,
		required: field.required === true,
		description: field.description,
	};
	if (field.type === "text") return { ...base, max: field.max };
	if (field.type === "select") return { ...base, options: field.options, many: field.many === true };
	if (field.type === "media") return { ...base, many: field.many === true };
	if (field.type === "relation") return { ...base, to: field.to, many: field.many === true };
	if (field.type === "conditional") {
		const branches = Object.entries(field.options).map(([name, branch]) => ({
			name,
			fields: describeCollectionFields(branch.fields),
		}));
		return { ...base, options: Object.keys(field.options), branches };
	}
	return base;
}

/** 스키마의 필드 맵을 8종 세부 속성과 조건부 분기 하위 필드까지 포함한 읽기용 목록으로 정리한다. */
export function describeCollectionFields(fields: Record<string, Field>): DescribedField[] {
	return Object.entries(fields).map(([key, field]) => describeField(key, field));
}
