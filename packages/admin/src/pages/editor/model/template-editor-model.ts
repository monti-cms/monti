import type { Doc, Schema, Template } from "../../../data/types.ts";
import { collectBlockTexts } from "../../../entities/entry/model/blocks.ts";
import { canonicalEqual } from "../../../shared/lib/canonical-equal.ts";

// 템플릿 편집기의 순수 상태 비교 · 충돌 판별 · 빈 본문 생성.

export const NEW_TEMPLATE = "new";

export interface TemplateDraft {
	name: string;
	content: Doc;
}

export interface TemplateConflictDiff {
	nameChanged: boolean;
	mineName: string;
	latestName: string;
	bodyChanged: boolean;
	mineBodyLines: string[];
	latestBodyLines: string[];
}

/** 새 템플릿의 빈 본문. */
export function blankTemplateDoc(): Doc {
	return { blocks: [{ id: "tpl-1", type: "paragraph", content: [] }] };
}

/** 스키마에서 본문이 있는(`body: true`) 컬렉션 키 목록을 돌려준다. */
export function templateBodyCollections(schema: Schema | undefined): string[] {
	if (schema === undefined) return [];
	return Object.entries(schema.collections)
		.filter(([, col]) => col.body === true)
		.map(([key]) => key);
}

/** 템플릿 이름이나 본문이 원본과 달라졌는지 판정한다. */
export function isTemplateDirty(base: TemplateDraft, current: TemplateDraft): boolean {
	if (base.name !== current.name) return true;
	return !canonicalEqual(base.content, current.content);
}

/** 수정 시각을 비교해 `CONFLICT`가 이름 중복인지 다른 곳의 먼저 저장 충돌인지 판별한다. */
export function templateConflictKind(
	expectedUpdatedAt: string,
	latest: Pick<Template, "updated_at">,
): "duplicate" | "stale" {
	return new Date(expectedUpdatedAt).getTime() === new Date(latest.updated_at).getTime() ? "duplicate" : "stale";
}

/** 내 템플릿 초안과 서버 최신본의 이름·본문 차이를 계산한다. */
export function diffTemplateConflict(mine: TemplateDraft, latest: Template): TemplateConflictDiff {
	return {
		nameChanged: mine.name.trim() !== latest.name,
		mineName: mine.name.trim(),
		latestName: latest.name,
		bodyChanged: !canonicalEqual(mine.content, latest.content),
		mineBodyLines: collectBlockTexts(mine.content.blocks),
		latestBodyLines: collectBlockTexts(latest.content.blocks),
	};
}
