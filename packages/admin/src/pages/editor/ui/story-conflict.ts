import type { Doc } from "../../../data/types.ts";
import { COVER_ID } from "./story-fixtures.ts";

/** 글과 템플릿의 충돌 비교에서 바뀐 표 칸·이미지 설명만 서로 다른 본문. */
export function conflictDoc(quantity: string, caption: string): Doc {
	return {
		blocks: [
			{ id: "p-1", type: "paragraph", content: [{ type: "text", text: "같은 본문" }] },
			{
				id: "t-1",
				type: "table",
				attrs: {
					rows: [
						["이름", "수량"],
						["상자", quantity],
					].map((row) => row.map((text) => [{ type: "text", text }])),
				},
			},
			{ id: "i-1", type: "image", attrs: { mediaId: COVER_ID, caption } },
		],
	};
}

/** 실제 본문 비교 행에서 내 수정본과 최신본의 줄을 각각 읽는다. */
export function conflictBodyColumns(dialog: HTMLElement): string[][] {
	const row = [...dialog.querySelectorAll('[data-slot="compare-row"]')].find(
		(item) => item.firstElementChild?.textContent === "본문",
	);
	if (!row) throw new Error("본문 비교 행이 없다");
	return ["compare-mine", "compare-latest"].map((slot) =>
		Array.from(row.querySelectorAll(`[data-slot="${slot}"] p`), (line) => line.textContent ?? ""),
	);
}
