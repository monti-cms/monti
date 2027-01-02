import type { ToolSet } from "ai";

/** `buildTools`가 받는 선택 사항. */
export interface BuildToolsOptions {
	/** AI 엔진에서는 글 내용 수정 도구를 직접 노출하지 않고 폴더 이동만 허용한다. */
	entryUpdate?: "move-only";
	/** 도구에서 뺄 `<resource>.<action>` 또는 `<resource>.*` 목록. 명세에 없는 작업이나 리소스를 적으면 `BAD_REQUEST`다. */
	exclude?: readonly string[];
}

/** `buildTools`의 결과: `streamText`에 넘길 도구들과, 같은 이름으로 짝지은 승인 정책. */
export interface BuiltTools {
	tools: ToolSet;
	/** 읽기는 바로 실행(`"not-applicable"`)하고, 쓰기·외부 효과는 사용자 승인(`"user-approval"`)을 받는다. */
	toolApproval: Record<string, "not-applicable" | "user-approval">;
}
