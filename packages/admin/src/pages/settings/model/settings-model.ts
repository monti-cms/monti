import type { Field } from "../../../data/types.ts";
import { sameCodeKey } from "./language-options.ts";

// 설정 화면의 순수 계산 규칙: 언어 목록 편집과 스키마 필드 읽기 요약.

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

export interface MergedLocales {
	locales: string[];
	/** 서버가 바꾼 원문이 내가 정한 원문이나 내가 뺀 언어와 부딪혀 서버의 것을 남겼는지. */
	sourceConflict: boolean;
}

const isSameCode = (a: string, b: string) => sameCodeKey(a) === sameCodeKey(b);
const has = (codes: readonly string[], code: string) => codes.some((item) => isSameCode(item, code));
/** 표기만 다른 같은 언어는 먼저 나온 것 하나만 남긴다. */
const uniqueCodes = (codes: readonly string[]) =>
	codes.filter((code, index) => codes.findIndex((item) => isSameCode(item, code)) === index);

/**
 * 읽어 둔 뒤 서버가 바뀐 언어 목록에 내 편집을 얹는다. 서버가 뺀 언어는 되살리지 않고, 양쪽이 더한 언어는 모두 남긴다. 원문은 서버가
 * 바꿨으면 서버의 것을, 아니면 내가 정한 것을 따른다. 보조 언어는 내 순서로 서고 서버가 더한 것이 그 뒤에 선다. 서버에 있는 언어는
 * 서버에 저장된 표기를 쓴다.
 */
export function mergeLocales(
	latest: readonly string[],
	{ base, mine }: { base: readonly string[]; mine: readonly string[] },
): MergedLocales {
	const [serverSource = "", mySource = "", baseSource = ""] = [latest[0], mine[0], base[0]];
	const savedAs = (code: string) =>
		latest.includes(code) ? code : (latest.find((item) => isSameCode(item, code)) ?? code);
	const isChangedByServer = !isSameCode(serverSource, baseSource);
	const kept = mine.filter((code) => has(latest, code) || !has(base, code)).map(savedAs);
	const added = latest.filter((code) => !has(base, code));
	const source = isChangedByServer || !has(kept, mySource) ? serverSource : savedAs(mySource);
	const isMoved = !isSameCode(mySource, baseSource) && !isSameCode(mySource, serverSource);
	return {
		locales: uniqueCodes([source, ...kept, ...added]),
		sourceConflict: isChangedByServer && (isMoved || !has(mine, serverSource)),
	};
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
