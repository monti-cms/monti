import { z } from "zod";
import type { ReadContext } from "../../engine/types";
import { collectionNames } from "../_shared/collection";
import { uuidInput } from "../_shared/input";
import { translationRowsIn } from "./rows";
import { type Status, statusOf, type TranslationStatus } from "./status";

export const listInput = z.object({
	id: uuidInput.optional(),
	collection: z.string().optional(),
	locale: z.string().optional(),
});

/** 활성 글의 번역 언어 하나와, 그 필드·본문 블록 가운데 원문 변경·미확인 상태의 개수. 원문에서 지워진 블록은 원문 변경으로 센다. */
interface StatusCount {
	id: string;
	collection: string;
	locale: string;
	source_locale: string;
	outdated_count: number;
	unseen_count: number;
}

/** 주어진 조건을 모두 만족하는 활성 글의 번역 언어마다 한 줄. */
export async function listStatus(input: z.infer<typeof listInput>, ctx: ReadContext): Promise<StatusCount[]> {
	const names = collectionNames(ctx, input.collection);
	const counts: StatusCount[] = [];
	for (const name of names) {
		const rows = await translationRowsIn(ctx, name, input);
		counts.push(...rows.map((row) => countOf(statusOf(ctx, row))));
	}
	return counts;
}

function countOf(status: TranslationStatus): StatusCount {
	const { id, collection, locale, source_locale, fields, blocks, removed_blocks } = status;
	const statuses = [...Object.values(fields), ...blocks].map((unit) => unit.status);
	const count = (wanted: Status) => statuses.filter((found) => found === wanted).length;
	const outdated_count = count("outdated") + removed_blocks.length;
	return { id, collection, locale, source_locale, outdated_count, unseen_count: count("unseen") };
}
