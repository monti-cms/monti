import { z } from "zod";
import type { CoreEntry } from "../../../data/types.ts";
import { AdminClientError } from "../client.ts";
import { matchesPublicationReview, type PublicationReview } from "../publication-review.ts";

const time = z.iso.datetime({ offset: true });
const reviewInput = z.object({
	id: z.string(),
	locale: z.string().min(1),
	expected_updated_at: time,
	expected_published: z.object({ updated_at: time, published_at: time }).nullable(),
});
const publishInput = reviewInput.extend({ published_at: time.optional() });

/** 메모리 어댑터도 누락된 검토 값은 현재 값으로 채우지 않는다. */
export function rejectInvalidPublication(input: unknown, publish: boolean): void {
	if (!(publish ? publishInput : reviewInput).safeParse(input).success) {
		throw new AdminClientError("BAD_REQUEST", "검토한 글과 발행본의 버전 입력이 필요하다");
	}
}
export function rejectStalePublication(review: PublicationReview, draft: CoreEntry): void {
	if (!matchesPublicationReview(review, draft)) {
		throw new AdminClientError("CONFLICT", "검토한 글이나 발행본이 다른 곳에서 바뀌었다");
	}
}
