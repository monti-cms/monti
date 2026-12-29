import type { AdminDiagnoseContext, AdminDiagnostic, AdminPluginContext } from "@monti-cms/admin";
import { findKeptBlocks } from "../../kept.ts";
import type { KeptBlock } from "../../types.ts";

/** 본문이 있는 컬렉션의 편집 화면인지. */
export function canViewMdx({ screen, collectionSchema }: AdminPluginContext): boolean {
	return screen === "editor" && collectionSchema?.body === true;
}

// 관리자는 진단에 표시 언어를 알려 주지 않으므로 말은 한국어 하나다.
function diagnosticOf({ blockId, kind, name }: KeptBlock): AdminDiagnostic {
	const source = kind === "html" ? "HTML" : "MDX";
	return {
		id: `kept:${blockId}`,
		label: name === null ? `변환하지 못한 ${source}` : `변환하지 못한 ${source}: ${name}`,
		tone: "warning",
		target: { kind: "block", id: blockId },
	};
}

/** 본문에 원문 그대로 남은 블록마다 `확인할 일`을 하나씩 둔다. */
export function diagnoseKept({ body }: Pick<AdminDiagnoseContext, "body">): AdminDiagnostic[] {
	return findKeptBlocks(body).map(diagnosticOf);
}
