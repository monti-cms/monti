import type { AdminPluginApi, AdminPluginContext } from "@monti-cms/admin";
import type { RestoreWarning } from "../../types.ts";

// 복원 경고와 필드 값을 편집자가 읽는 말로 바꾼다. 서버의 까닭(`reason` · `issues`)은 개발자용이라 보이지 않는다.

type Language = AdminPluginApi["language"];
type CollectionSchema = AdminPluginContext["collectionSchema"];

const WORDS = {
	ko: { yes: "예", no: "아니오", body: "본문" },
	en: { yes: "Yes", no: "No", body: "Body" },
};

const WARNINGS: Record<Language, Record<RestoreWarning["kind"], (label: string) => string>> = {
	ko: {
		dropped_field: (label) => `삭제된 필드(${label})는 복원하지 않아요.`,
		incompatible_field: (label) => `형식이 바뀐 필드(${label})는 복원하지 않아요.`,
		dropped_reference: (label) => `삭제된 참조(${label})는 복원하지 않아요.`,
		dropped_body: () => "본문이 꺼져 있어 본문은 복원하지 않아요.",
		incompatible_body: () => "현재 본문 규칙에 맞지 않아 지금 본문을 유지해요.",
		body_unchanged: () => "이력에 본문이 없어 지금 본문을 유지해요.",
		slug_conflict: () => "이전 주소가 이미 쓰이고 있어 현재 주소를 유지해요.",
	},
	en: {
		dropped_field: (label) => `Removed field (${label}) will not be restored.`,
		incompatible_field: (label) => `Incompatible field (${label}) will not be restored.`,
		dropped_reference: (label) => `Deleted reference in ${label} will not be restored.`,
		dropped_body: () => "Body will not be restored because body is disabled.",
		incompatible_body: () => "Current draft body will be kept because the snapshot body is incompatible.",
		body_unchanged: () => "Current draft body will be kept because this revision has no body.",
		slug_conflict: () => "Current slug will be kept because the previous slug is already in use.",
	},
};

/** 경고가 가리키는 칸의 이름. 조건부 필드 안쪽은 `필드.선택지.안쪽 필드`로 온다. */
function labelOf(path: string, language: Language, schema: CollectionSchema): string {
	const [key = path, option, inner] = path.split(".");
	const field = schema?.fields[key];
	if (key === "body" && !field) return WORDS[language].body;
	const label = field?.label ?? key;
	if (option === undefined) return label;
	if (inner === undefined) return `${label} · ${option}`;
	const innerField = field?.type === "conditional" ? field.options[option]?.fields[inner] : undefined;
	return `${label} · ${innerField?.label ?? inner}`;
}

/** 복원하면 빠지거나 유지되는 내용 하나를 알리는 말. */
export function formatRestoreWarning(warning: RestoreWarning, language: Language, schema: CollectionSchema): string {
	return WARNINGS[language][warning.kind]("path" in warning ? labelOf(warning.path, language, schema) : "");
}

/** 고른 선택지와 그 안의 값(`external (url: …)`). */
function formatConditional(option: string, fields: unknown, language: Language): string {
	const inner = Object.entries(fields ?? {}).map(
		([key, value]) => `${key}: ${formatRevisionFieldValue(value, language)}`,
	);
	return inner.length > 0 ? `${option} (${inner.join(", ")})` : option;
}

/** 필드 값 하나를 비교 화면의 글로 바꾼다. 비었으면 `—`다. */
export function formatRevisionFieldValue(value: unknown, language: Language): string {
	if (value === undefined || value === null || value === "") return "—";
	if (typeof value === "boolean") return value ? WORDS[language].yes : WORDS[language].no;
	if (Array.isArray(value)) return value.map((item) => formatRevisionFieldValue(item, language)).join(", ") || "—";
	if (typeof value !== "object") return String(value);
	if ("option" in value && typeof value.option === "string") {
		return formatConditional(value.option, "fields" in value ? value.fields : undefined, language);
	}
	return JSON.stringify(value);
}
