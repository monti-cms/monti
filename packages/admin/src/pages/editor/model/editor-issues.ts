import type { TranslationStatus } from "../../../data/types.ts";
import type { CollectedDiagnostic } from "../../../entities/plugin/model/diagnostics.ts";

// 편집 화면 `확인할 일`: 번역의 원문 바뀜 · 원문 삭제 · 미확인과 본문 · 플러그인의 글쓰기 진단을 한 줄로 모은다.

/** 번역 항목이 가는 곳. 제목도 필드지만 본문이 있는 글에서는 원문 칸 맨 위에 서고, `removed`는 오른쪽 번역 블록에 선다. */
export interface JumpTarget {
	kind: "title" | "block" | "removed" | "field";
	key: string;
}

/** 플러그인이나 맞춤 마크의 진단 하나. */
type Diagnostic = Omit<CollectedDiagnostic, "plugin"> & { tag?: string };

/** `확인할 일` 한 줄. */
export type EditorIssue =
	| { kind: "translation"; state: "outdated" | "removed" | "unseen"; target: JumpTarget }
	| { kind: "diagnostic"; diagnostic: Diagnostic };

/** `확인할 일`에서 가로 선으로 나누는 묶음의 이름: 번역 상태마다 하나, 진단은 모두 하나다. */
export const issueGroup = (issue: EditorIssue): string =>
	issue.kind === "diagnostic" ? issue.kind : `${issue.kind}:${issue.state}`;

export interface EditorIssues {
	items: EditorIssue[];
	/** 원문 바뀜 · 원문 삭제 · 경고 진단이 하나라도 있는지. */
	hasWarning: boolean;
}

/** 상태를 갖는 번역 항목을 제목 → 본문 블록 → 글 설정 필드 차례로. */
function statusUnits({ fields, blocks }: TranslationStatus, titleKey: string) {
	const entries = Object.entries(fields);
	const field =
		(kind: "title" | "field") =>
		([key, { status }]: (typeof entries)[number]) => ({ kind, key, status });
	return [
		...entries.filter(([key]) => key === titleKey).map(field("title")),
		...blocks.map(({ id, status }) => ({ kind: "block" as const, key: id, status })),
		...entries.filter(([key]) => key !== titleKey).map(field("field")),
	];
}

/** 번역 항목: 원문 바뀜 → 원문 삭제 → 미확인. 각 갈래 안은 제목 → 본문 → 글 설정 차례다. */
function translationIssues(status: TranslationStatus, titleKey: string): EditorIssue[] {
	const units = statusUnits(status, titleKey);
	const pick = (state: "outdated" | "unseen"): EditorIssue[] =>
		units
			.filter((unit) => unit.status === state)
			.map(({ kind, key }) => ({ kind: "translation", state, target: { kind, key } }));
	const removed = status.removed_blocks.map(
		({ id }): EditorIssue => ({ kind: "translation", state: "removed", target: { kind: "removed", key: id } }),
	);
	return [...pick("outdated"), ...removed, ...pick("unseen")];
}

const isWarning = (issue: EditorIssue) =>
	issue.kind === "diagnostic" ? issue.diagnostic.tone === "warning" : issue.state !== "unseen";

/** 번역 상태(번역 글의 초안 편집일 때만)와 진단을 합친 `확인할 일`. 진단은 번역 항목 뒤에 받은 차례로 선다. */
export function buildEditorIssues({
	status,
	titleKey,
	diagnostics,
}: {
	status: TranslationStatus | undefined;
	titleKey: string;
	diagnostics: readonly Diagnostic[];
}): EditorIssues {
	const items: EditorIssue[] = [
		...(status ? translationIssues(status, titleKey) : []),
		...diagnostics.map((diagnostic): EditorIssue => ({ kind: "diagnostic", diagnostic })),
	];
	return { items, hasWarning: items.some(isWarning) };
}
