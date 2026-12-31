import { z } from "zod";
import { lockMediaUseSource } from "../../db/locks";
import { MontiError } from "../../engine/errors";
import type { WriteContext } from "../../engine/types";
import type { Doc } from "../../rich-text/types";
import { docOf } from "../_shared/doc";
import { uuidInput } from "../_shared/input";
import { removeMediaUses, replaceMediaUses } from "./uses";

/** core가 글과 템플릿의 사용처에 쓰는 `source_kind`. 플러그인은 쓸 수 없다. */
const RESERVED_KINDS: readonly string[] = ["entry", "template"];

/** 비어 있지 않고 앞뒤에 공백이 없는 이름. */
const nameInput = z
	.string()
	.min(1, "빈 문자열은 쓸 수 없다")
	.refine((name) => name === name.trim(), "앞뒤에 공백을 둘 수 없다");

const sourceInput = z.object({
	source_kind: nameInput.refine((kind) => !RESERVED_KINDS.includes(kind), "core가 쓰는 출처 이름이다"),
	source_id: uuidInput,
});

/** 미디어를 쓰는 플러그인 항목: 플러그인이 정한 종류 이름과 그 항목의 UUID. */
type PluginUseSource = z.infer<typeof sourceInput>;

/** `schema`로 검사한 값. 어긋나면 `BAD_REQUEST`로 거절한다. */
function parsed<T>(schema: z.ZodType<T>, value: unknown): T {
	const result = schema.safeParse(value);
	if (!result.success) throw new MontiError("BAD_REQUEST", result.error.message, result.error.issues);
	return result.data;
}

/** 검사하고 `source_id`를 소문자로 맞춘 출처를, 같은 출처의 다른 교체·삭제와 겹치지 않게 잠가 돌려준다. */
async function lockedSource(ctx: WriteContext, source: PluginUseSource): Promise<PluginUseSource> {
	const checked = parsed(sourceInput, source);
	await lockMediaUseSource(ctx.db, checked.source_kind, checked.source_id);
	return checked;
}

/**
 * 플러그인 항목 `source`의 `media_uses` 행을 모두 `doc`이 참조하는 미디어로 바꾼다. 쓰기 Operation의 트랜잭션 안에서, 그 항목의
 * 본문을 저장할 때 함께 부른다. 출처·경로·본문이 잘못되었거나, 없는 미디어나 휴지통에 있는 미디어를 참조하면 `BAD_REQUEST`다.
 * `kept`(고치기 전의 본문)에 이미 있던 미디어는 휴지통에 있어도 받는다.
 */
export async function replacePluginMediaUses(
	ctx: WriteContext,
	source: PluginUseSource,
	field_path: string,
	doc: unknown,
	kept?: Doc,
): Promise<void> {
	const path = parsed(nameInput, field_path);
	const body = docOf(doc, ctx);
	await replaceMediaUses(ctx, await lockedSource(ctx, source), path, body, kept);
}

/**
 * 플러그인 항목 `source`의 `media_uses` 행을 모두 지운다. 쓰기 Operation의 트랜잭션 안에서, 그 항목을 지울 때 함께 부른다.
 * 출처가 잘못되었으면 `BAD_REQUEST`다.
 */
export async function removePluginMediaUses(ctx: WriteContext, source: PluginUseSource): Promise<void> {
	await removeMediaUses(ctx, await lockedSource(ctx, source));
}
