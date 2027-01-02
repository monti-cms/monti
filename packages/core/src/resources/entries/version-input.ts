import { z } from "zod";
import { MontiError } from "../../engine/errors";
import { ENTRY_VERSION_PATTERN, isEntryVersion } from "../../entry-version";

/** 검토 버전은 정규 10진수 bigint 세대·순서를 담은 문자열이다. */
export const entryVersionInput = z.string().regex(ENTRY_VERSION_PATTERN).refine(isEntryVersion);

/**
 * 구형 보호 키가 들어온 요청은 객체 파싱에서 모르는 키가 지워지기 전에 거절한다.
 * 다른 입력의 파싱 정책 및 공개 명세 모양은 기존 스키마 그대로다.
 */
export function withoutLegacyEntryGuards<T extends z.ZodType>(schema: T) {
	return z.preprocess((raw, ctx) => {
		if (
			typeof raw === "object" &&
			raw !== null &&
			(Object.hasOwn(raw, "expected_updated_at") || Object.hasOwn(raw, "expected_published"))
		) {
			ctx.addIssue({ code: "custom", message: "글 사본은 시각이 아니라 검토한 버전으로 보호한다" });
		}
		return raw;
	}, schema);
}

/** 검토 버전을 생략할 수 있는 쓰기도 주어진 버전은 잠근 실제 사본과 비교한다. */
export function rejectStaleVersion(expected: string | undefined, current: string): void {
	if (expected !== undefined && expected !== current) {
		throw new MontiError("CONFLICT", "읽어 둔 뒤 다른 수정이 먼저 저장되었다");
	}
}
