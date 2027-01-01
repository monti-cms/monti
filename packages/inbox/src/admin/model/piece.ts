import type { Doc } from "@monti-cms/core";

/** 조각을 모은 목적. 상세 창은 이것으로 무엇을 먼저 보일지 정한다: 링크는 출처, 이미지는 그림, 메모는 제목. */
export type PieceKind = "link" | "image" | "note";

interface Piece {
	link: unknown;
	body?: Doc;
}

/** 링크가 있으면 링크 조각, 없으면서 본문이 이미지로 시작하면 이미지 조각, 나머지는 모두 메모다. */
export function pieceKindOf({ link, body }: Piece): PieceKind {
	if (link !== null) return "link";
	return body?.blocks[0]?.type === "image" ? "image" : "note";
}
