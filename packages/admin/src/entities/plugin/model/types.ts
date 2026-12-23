import type { Collection, Doc } from "../../../data/types.ts";

// 화면 확장 플러그인이 받는 순수 데이터: 지금 화면의 맥락, 글쓰기 진단이 받는 초안, 진단 결과.

/** 상태 줄 플러그인이 받는 지금 화면의 맥락. */
export interface AdminPluginContext {
	screen: "list" | "editor" | "media" | "other";
	collection?: string;
	entryId?: string;
	locale?: string;
	/** 편집 화면에서 글을 연 동안의 지금 초안(저장 전 값 포함). */
	draft?: { slug: string | null; fields: Record<string, unknown>; body?: Doc };
}

/** 글쓰기 진단(`diagnoseEntry`)이 받는 지금 초안. */
export interface AdminDiagnoseContext {
	collection: string;
	collectionSchema: Collection;
	entryId: string;
	locale: string;
	sourceLocale: string;
	slug: string | null;
	fields: Record<string, unknown>;
	body?: Doc;
}

/** 글쓰기 진단 하나. `target`이 있으면 `확인할 일`에서 눌러 그 필드나 블록으로 간다. */
export interface AdminDiagnostic {
	id: string;
	label: string;
	detail?: string;
	tone?: "neutral" | "warning";
	target?: { kind: "field" | "block"; id: string };
}

/** 상태 줄 단추 항목에서 순수 계산이 읽는 부분. 아이콘과 팝업은 화면 쪽(`../types.ts`)이 더한다. */
export interface StatusBarItemSpec {
	id: string;
	label: string | ((context: AdminPluginContext) => string);
	badgeCount?: number | ((context: AdminPluginContext) => number | undefined);
	when?: (context: AdminPluginContext) => boolean;
}

/** 순수 계산이 읽는 플러그인의 부분. */
export interface PluginSpec<I extends StatusBarItemSpec = StatusBarItemSpec> {
	name: string;
	statusBar?: readonly I[];
	diagnoseEntry?: (context: AdminDiagnoseContext) => readonly AdminDiagnostic[];
}
