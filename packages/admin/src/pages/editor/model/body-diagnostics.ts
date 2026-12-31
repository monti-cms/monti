import type { CollectedDiagnostic } from "../../../entities/plugin/model/diagnostics.ts";
import { firstOfEach } from "../../../entities/plugin/model/unique.ts";
import type { BodyDiagnoseContext, BodyDiagnostic } from "../../../shared/lib/editor-body.ts";
import { type EditorMarkConfigs, markConfig } from "../../../shared/lib/editor-marks.ts";
import type { MarkRegistry } from "./mark-registry.ts";

// 맞춤 마크의 `diagnose`가 본문에서 찾은 것을 모은다. 사이트의 코드가 준 값이라 글자인지까지 확인한 것만 쓴다.

/** 확인할 것 하나. `key`는 `mark:<마크 종류>:<진단 id>`다. */
export interface MarkDiagnostic extends Omit<CollectedDiagnostic, "plugin"> {
	/** 오른쪽 칸의 짧은 갈래 이름(`끊긴 코드 연결` 등). */
	tag?: string;
	/** 남은 채 발행하려 하면 한 번 더 묻는다. */
	warnsOnPublish: boolean;
}

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

/** 받아 둘 수 있는 진단이면 화면에 쓸 모양으로 바꾼다. `id`나 `label`이 비면 버린다. */
function checked(type: string, item: Partial<BodyDiagnostic> | null | undefined): MarkDiagnostic[] {
	const { id, label, tag, detail, tone, blockId, warnOnPublish } = item ?? {};
	if (!isText(id) || !isText(label)) return [];
	return [
		{
			key: `mark:${type}:${id}`,
			id,
			label,
			warnsOnPublish: warnOnPublish === true,
			...(isText(tag) ? { tag } : {}),
			...(isText(detail) ? { detail } : {}),
			...(tone === "warning" || tone === "neutral" ? { tone } : {}),
			...(isText(blockId) ? { target: { kind: "block", id: blockId } } : {}),
		},
	];
}

/** 마크 하나의 진단. 오류를 던지거나 Promise·비배열이면 없다. */
function diagnose(configs: EditorMarkConfigs | undefined, type: string, context: BodyDiagnoseContext) {
	try {
		const found: unknown = markConfig(configs, type)?.diagnose?.(context);
		if (
			found !== null &&
			(typeof found === "object" || typeof found === "function") &&
			typeof (found as PromiseLike<unknown>).then === "function"
		) {
			Promise.resolve(found).catch(() => {});
			return [];
		}
		return Array.isArray(found) ? found.flatMap((item) => checked(type, item)) : [];
	} catch {
		return [];
	}
}

/** 등록된 맞춤 마크의 차례대로 본문의 진단을 모은다. 같은 마크에서 `id`가 겹치면 먼저 온 것만 남긴다. */
export const collectBodyDiagnostics = (
	marks: MarkRegistry,
	configs: EditorMarkConfigs | undefined,
	context: BodyDiagnoseContext,
): MarkDiagnostic[] =>
	firstOfEach(
		[...marks.keys()].flatMap((type) => diagnose(configs, type, context)),
		({ key }) => key,
	);
