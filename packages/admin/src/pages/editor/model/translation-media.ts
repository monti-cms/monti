import type { BlockDefinition } from "@monti-cms/core";
import { mediaReferenceIds } from "@monti-cms/core/rules";
import { z } from "zod";
import type { Block, Doc } from "../../../data/types.ts";
import { keepsTranslationContainer, type TranslationSkeleton } from "./translation-skeleton.ts";

/** 참조 검사에서 알려 준, 본문의 미디어 거절만 받아들인다. 다른 BAD_REQUEST는 다시 저장할 근거가 아니다. */
const refusedMedia = z.object({
	reason: z.literal("inactive_references"),
	references: z
		.array(
			z.object({
				path: z.literal("body"),
				kind: z.literal("media"),
				id: z.uuid(),
				state: z.enum(["missing", "trashed"]),
			}),
		)
		.nonempty(),
});

export interface OmittedMedia {
	position: string;
	type: "image" | "file";
}

/** 원문에서 블록의 위치. 중첩된 블록은 2.1처럼 표시하고 중복 ID면 안전하게 특정할 수 없다. */
function sourcePositions(source: Doc): Map<string, string | null> {
	const positions = new Map<string, string | null>();
	const walk = (blocks: Block[], parent: string) => {
		for (const [index, block] of blocks.entries()) {
			const position = parent + (index + 1);
			positions.set(block.id, positions.has(block.id) ? null : position);
			if (block.children) walk(block.children, `${position}.`);
		}
	};
	walk(source.blocks, "");
	return positions;
}

type Omission = { skeleton: TranslationSkeleton; omitted: OmittedMedia[] };

interface OmissionPlan {
	unavailable: Set<string>;
	found: Set<string>;
	removed: Set<string>;
	omitted: OmittedMedia[];
	sourceByTarget: Map<string, string>;
	positions: Map<string, string | null>;
	customTypes: Set<string>;
}

/** 대체 출처나 하위 내용이 없는 내장 미디어 블록만 제외할 수 있다. */
function omitBlock(block: Block, refs: string[], id: string, plan: OmissionPlan): boolean {
	const { type, attrs } = block;
	const position = plan.positions.get(plan.sourceByTarget.get(block.id) ?? "");
	if (
		(type !== "image" && type !== "file") ||
		plan.customTypes.has(type) ||
		refs.length !== 1 ||
		typeof attrs?.mediaId !== "string" ||
		(attrs.src != null && attrs.src !== "") ||
		(attrs.url != null && attrs.url !== "") ||
		block.children !== undefined ||
		block.content !== undefined ||
		!position
	)
		return false;
	plan.found.add(id);
	plan.removed.add(block.id);
	plan.omitted.push({ position, type });
	return true;
}

function prune(items: Block[], plan: OmissionPlan): Block[] | undefined {
	const kept: Block[] = [];
	for (const block of items) {
		const refs = mediaReferenceIds(block.attrs);
		const refused = refs.find((id) => plan.unavailable.has(id));
		if (refused !== undefined) {
			if (!omitBlock(block, refs, refused, plan)) return undefined;
			continue;
		}
		if (!block.children) {
			kept.push(block);
			continue;
		}
		const children = prune(block.children, plan);
		if (children === undefined) return undefined;
		// 골격의 내장 컨테이너 규칙대로 빈 컨테이너는 빼되, 다른 미디어 참조까지 사라지면 복구를 거절한다.
		if (block.children.length > 0 && !keepsTranslationContainer(block.type, children)) {
			if (refs.length > 0 || plan.customTypes.has(block.type)) return undefined;
			continue;
		}
		kept.push({ ...block, children });
	}
	return kept;
}

/**
 * 실제로 거절된 골격에서만, 서버가 이름을 댄 미디어가 유일한 출처인 내장 이미지·파일을 뺀다.
 * 같은 ID를 복합 블록이나 다른 주소를 함께 가진 블록에서 참조하거나 원문 위치를 모르면, 어떤 것도 지우지 않는다.
 */
export function omitUnavailableMedia(
	source: Doc,
	skeleton: TranslationSkeleton,
	details: unknown,
	blocks: readonly BlockDefinition[] = [],
): Omission | undefined {
	const parsed = refusedMedia.safeParse(details);
	if (!parsed.success) return undefined;
	const plan: OmissionPlan = {
		unavailable: new Set(parsed.data.references.map(({ id }) => id.toLowerCase())),
		found: new Set(),
		removed: new Set(),
		omitted: [],
		sourceByTarget: new Map(skeleton.immediateLinks.map(([from, to]) => [to, from])),
		positions: sourcePositions(source),
		customTypes: new Set(blocks.map(({ type }) => type)),
	};
	const kept = prune(skeleton.doc.blocks, plan);
	if (kept === undefined || plan.found.size !== plan.unavailable.size) return undefined;
	return {
		skeleton: {
			doc: { blocks: kept },
			immediateLinks: skeleton.immediateLinks.filter(([, target]) => !plan.removed.has(target)),
			pendingLinks: skeleton.pendingLinks,
		},
		omitted: plan.omitted,
	};
}
