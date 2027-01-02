import { isEntryVersion } from "@monti-cms/core/entry-version";
import { z } from "zod";
import type { CoreEntry } from "../../../data/types.ts";
import { AdminClientError } from "../client.ts";
import { matchesPublicationReview, type PublicationReview } from "../publication-review.ts";

const time = z.iso.datetime({ offset: true });
const reviewInput = z.object({
	id: z.string(),
	locale: z.string().min(1),
	expected_version: z.custom<string>(isEntryVersion),
	expected_published_version: z.custom<string>(isEntryVersion).nullable(),
});
const publishInput = reviewInput.extend({ published_at: time.optional() });

/** 메모리 어댑터도 누락된 검토 값은 현재 값으로 채우지 않는다. */
const hasLegacyGuard = (input: unknown): boolean =>
	typeof input === "object" &&
	input !== null &&
	(Object.hasOwn(input, "expected_updated_at") || Object.hasOwn(input, "expected_published"));

export function rejectInvalidPublication(input: unknown, publish: boolean): void {
	if (hasLegacyGuard(input) || !(publish ? publishInput : reviewInput).safeParse(input).success) {
		throw new AdminClientError("BAD_REQUEST", "검토한 글과 발행본의 버전 입력이 필요하다");
	}
}
export function rejectStalePublication(review: PublicationReview, draft: CoreEntry): void {
	if (!matchesPublicationReview(review, draft)) {
		throw new AdminClientError("CONFLICT", "검토한 글이나 발행본이 다른 곳에서 바뀌었다");
	}
}

/** 선택 검토값을 생략한 정상 수정과 구형 보호 키를 명시한 위험한 요청을 구분한다. */
export function rejectInvalidUpdateVersion(input: object): void {
	if (
		hasLegacyGuard(input) ||
		("expected_version" in input && input.expected_version !== undefined && !isEntryVersion(input.expected_version))
	) {
		throw new AdminClientError("BAD_REQUEST", "검토한 작업본 버전 입력이 맞지 않는다");
	}
}
