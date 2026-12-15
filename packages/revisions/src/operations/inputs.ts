import { z } from "zod";

/** PostgreSQL `integer`와 `offset`이 담을 수 있는 최대값. */
const MAX_INTEGER = 2_147_483_647;

/** 대소문자 무관 UUID 입력을 소문자로 정규화한다(`z.toJSONSchema({ io: "input" })` 호환). */
const uuidInput = z.uuid().overwrite((id) => id.toLowerCase());

/** `revisions.list` 입력 스키마. */
export const listInput = z.object({
	entry_id: uuidInput,
	locale: z.string().optional(),
	order: z.enum(["asc", "desc"]).optional(),
	limit: z.number().int().min(1).max(200).optional(),
	offset: z.number().int().min(0).max(MAX_INTEGER).optional(),
});

/** `revisions.get` · `revisions.delete` 입력 스키마. */
export const idInput = z.object({
	id: uuidInput,
});

/** ISO 8601 타임존 포함 시각 입력. */
const timestampInput = z.iso.datetime({ offset: true });

/** `revisions.restore` 입력 스키마. */
export const restoreInput = z.object({
	id: uuidInput,
	expected_updated_at: timestampInput.optional(),
});
