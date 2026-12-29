import type { Field } from "../../../data/types.ts";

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
