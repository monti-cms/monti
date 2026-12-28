import type { AdminDiagnoseContext, AdminDiagnostic, AdminPluginContext } from "@monti-cms/admin";
import { fieldValuesOf, SEO_FIELDS, textOf } from "../../constants.ts";
import type { SeoFollows, SeoLimits } from "../../types.ts";

// `확인할 일`에 서는 SEO 진단. 관리자는 진단에 표시 언어를 알려 주지 않으므로 말은 한국어 하나다.

type Schema = AdminDiagnoseContext["collectionSchema"];

const hasField = (schema: Schema, name: string): boolean => Object.hasOwn(schema.fields, name);

/** SEO 필드가 있는 컬렉션의 편집 화면인지. */
export function canPreview({ screen, collectionSchema }: AdminPluginContext): boolean {
	if (screen !== "editor" || !collectionSchema) return false;
	return Object.values(SEO_FIELDS).some((name) => hasField(collectionSchema, name));
}

/** 진단 하나. `id`는 가리키는 필드의 이름이다. */
function diagnosticOf(
	id: string,
	label: string,
	tone: NonNullable<AdminDiagnostic["tone"]>,
	detail?: string,
): AdminDiagnostic {
	return { id, label, detail, tone, target: { kind: "field", id } };
}

/** 권장 길이를 넘긴 글의 진단. 폴백 필드의 값이 길어도 고칠 자리는 SEO 필드다. */
function lengthDiagnostic(id: string, label: string, text: string | undefined, limit: number): AdminDiagnostic[] {
	const length = [...(text ?? "")].length;
	return length > limit ? [diagnosticOf(id, label, "warning", `${length}/${limit}자`)] : [];
}

/** 초안의 SEO 값을 살핀다. 컬렉션에 없는 필드는 보지 않는다. */
export function diagnoseSeo(
	{ collectionSchema, fields }: Pick<AdminDiagnoseContext, "collectionSchema" | "fields">,
	{ limits, follows }: { limits: SeoLimits; follows: SeoFollows },
): AdminDiagnostic[] {
	const { title, description, canonical, noindex } = fieldValuesOf(fields, follows);
	const hasBadCanonical = canonical === undefined && textOf(fields, SEO_FIELDS.canonical) !== undefined;
	const found = [
		...lengthDiagnostic(SEO_FIELDS.title, "SEO 제목이 길어요", title, limits.title),
		...lengthDiagnostic(SEO_FIELDS.description, "SEO 설명이 길어요", description, limits.description),
		...(hasBadCanonical ? [diagnosticOf(SEO_FIELDS.canonical, "대표 주소가 올바르지 않아요", "warning")] : []),
		...(noindex ? [diagnosticOf(SEO_FIELDS.noindex, "검색에서 제외돼요", "neutral")] : []),
	];
	return found.filter(({ id }) => hasField(collectionSchema, id));
}
