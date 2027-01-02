import { MESSAGES } from "../messages.ts";
import type { Language } from "./types.ts";

// 승인 상자에 보일 것을 도구 입력에서 고른다. ID · 서버만 쓰는 값은 빼고, 사람이 보고 판단할 값만 짧게 남긴다.

export interface ApprovalRow {
	key: string;
	/** 컬렉션 필드면 화면이 스키마에서 이름을 찾고, 아니면 이 이름을 그대로 쓴다. */
	label?: string;
	/** 보일 값. 폴더처럼 이름을 찾아야 하면 비우고 `folderId`를 준다. */
	value?: string;
	folderId?: string;
}

export interface ApprovalDetails {
	/** 다루는 컬렉션(새 글처럼 입력에 있을 때만). */
	collection?: string;
	/** 이름을 찾아볼 대상 ID들. */
	ids: string[];
	/** ID 없이도 아는 대상(`휴지통 전체`, 새 폴더 이름). */
	target?: string;
	rows: ApprovalRow[];
}

type Input = Record<string, unknown>;

/** 값의 최대 글자 수. 넘으면 줄인다. */
const MAX_VALUE = 120;
/** 한 상자에 보일 줄 수. */
export const MAX_ROWS = 4;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** 대상 이름으로 이미 보였거나, 사람이 판단할 때 쓰지 않는 입력. */
const HIDDEN = new Set([
	"collection",
	"scope",
	"fields",
	"body",
	"folder_id",
	"all",
	"before",
	"expected_version",
	"expected_published_version",
	// 예전 저장 승인 요청에도 서버의 비교 값은 표시하지 않는다.
	"expected_updated_at",
	"expected_published",
]);

const isRecord = (value: unknown): value is Input =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const shorten = (text: string): string => {
	const letters = Array.from(text.trim().replace(/\s+/g, " "));
	return letters.length > MAX_VALUE ? `${letters.slice(0, MAX_VALUE - 1).join("")}…` : letters.join("");
};

/** 본문처럼 층층이 든 값에서 글자만 모은다. */
function textIn(value: unknown): string {
	if (Array.isArray(value)) return value.map(textIn).filter(Boolean).join(" ");
	if (!isRecord(value)) return "";
	if (typeof value.text === "string") return value.text;
	return [value.blocks, value.content, value.children].map(textIn).filter(Boolean).join(" ");
}

/** 값 하나를 짧은 글로. 보여 줄 말이 없는 값(뜻 모를 객체)은 `undefined`다. */
function displayValue(value: unknown, language: Language): string | undefined {
	const m = MESSAGES[language].approval;
	if (value === null || value === "" || (Array.isArray(value) && value.length === 0)) return m.empty;
	if (typeof value === "boolean") return value ? m.on : m.off;
	if (typeof value === "number") return String(value);
	if (typeof value === "string") return UUID.test(value) ? m.count(1) : shorten(value);
	if (Array.isArray(value)) {
		if (value.some((item) => typeof item !== "string" && typeof item !== "number")) return m.count(value.length);
		return value.every((item) => UUID.test(String(item))) ? m.count(value.length) : shorten(value.join(", "));
	}
	return shorten(textIn(value)) || undefined;
}

const displayDate = (value: string, language: Language): string => {
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return value;
	return new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

/** 언어 코드를 이름으로(`ko` → `한국어`). 언어 코드가 아닌 값은 그대로 둔다. */
function displayLanguage(code: string, language: Language): string {
	try {
		return new Intl.DisplayNames([language], { type: "language" }).of(code) ?? code;
	} catch {
		return code;
	}
}

function idsOf(input: Input): string[] {
	const ids = Array.isArray(input.ids) ? input.ids : [input.id, input.from_id, input.into_id];
	return ids.filter((id): id is string => typeof id === "string");
}

function targetOf(name: string, input: Input, language: Language): string | undefined {
	const m = MESSAGES[language].approval;
	if (input.all === true) return m.wholeTrash;
	if (typeof input.before === "string") return m.trashedBefore(displayDate(input.before, language));
	const own = name.endsWith("_create") ? (input.name ?? input.filename) : undefined;
	return typeof own === "string" && own !== "" ? own : undefined;
}

function folderRow(folderId: unknown, language: Language): ApprovalRow[] {
	const m = MESSAGES[language].approval;
	const row = { key: "folder_id", label: m.props.folder_id };
	if (folderId === null) return [{ ...row, value: m.noFolder }];
	return typeof folderId === "string" ? [{ ...row, folderId }] : [];
}

function propText(key: string, value: unknown, language: Language): string | undefined {
	if (typeof value === "string" && value !== "") {
		if (key.endsWith("_at")) return displayDate(value, language);
		if (key === "locale") return displayLanguage(value, language);
	}
	return displayValue(value, language);
}

/** 필드가 아닌 입력 하나의 줄. 대상으로 이미 보인 이름과 다른 것을 가리키는 ID는 뺀다. */
function propRow(key: string, value: unknown, language: Language): ApprovalRow[] {
	if (HIDDEN.has(key) || /(?:^|_)ids?$/.test(key)) return [];
	const props: Record<string, string> = MESSAGES[language].approval.props;
	const shown = propText(key, value, language);
	return shown === undefined ? [] : [{ key, label: Object.hasOwn(props, key) ? props[key] : key, value: shown }];
}

/** 도구 입력에서 승인 상자에 보일 대상과 줄들을 고른다. */
export function approvalDetails(name: string, input: unknown, language: Language): ApprovalDetails {
	if (!isRecord(input)) return { ids: [], rows: [] };
	const target = targetOf(name, input, language);
	const fields = isRecord(input.fields) ? Object.entries(input.fields) : [];
	const rows: ApprovalRow[] = fields.flatMap(([key, value]) => {
		const shown = displayValue(value, language);
		return shown === undefined ? [] : [{ key, value: shown }];
	});
	const body = input.body === undefined ? undefined : displayValue(input.body, language);
	if (body !== undefined) rows.push({ key: "body", label: MESSAGES[language].approval.props.body, value: body });
	rows.push(...folderRow(input.folder_id, language));
	for (const [key, value] of Object.entries(input)) {
		if (value !== target) rows.push(...propRow(key, value, language));
	}
	const collection = typeof input.collection === "string" ? input.collection : undefined;
	return { collection, ids: idsOf(input), target, rows };
}
