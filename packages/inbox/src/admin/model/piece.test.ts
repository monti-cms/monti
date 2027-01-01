import { expect, it } from "vitest";
import { doc } from "../../../dev/memory-store.ts";
import { neighborsOf } from "./neighbors.ts";
import { pieceKindOf } from "./piece.ts";

const image = { id: "b1", type: "image", attrs: { mediaId: "m1" } };

it("INB-ADM-39 조각의 종류와 목록에서의 앞뒤 조각을 계산한다", () => {
	const link = { url: "https://typesafe.ai/jev" };
	const withImage = { blocks: [image, ...doc("설명").blocks] };
	const imageLater = { blocks: [...doc("설명").blocks, image] };
	// INB-ADM-39.1
	expect([
		pieceKindOf({ link, body: withImage }),
		pieceKindOf({ link: null, body: withImage }),
		pieceKindOf({ link: null, body: imageLater }),
		pieceKindOf({ link: null, body: { blocks: [] } }),
		pieceKindOf({ link: null }),
	]).toEqual(["link", "image", "note", "note", "note"]);
	// INB-ADM-39.2
	expect([neighborsOf(["a", "b", "c"], "b"), neighborsOf(["a", "b"], "a"), neighborsOf(["a", "b"], "b")]).toEqual([
		{ position: 2, total: 3, previous: "a", next: "c" },
		{ position: 1, total: 2, previous: undefined, next: "b" },
		{ position: 2, total: 2, previous: "a", next: undefined },
	]);
	// INB-ADM-39.3
	expect([neighborsOf(["a"], "a"), neighborsOf(["a", "b"], "z"), neighborsOf([], "a")]).toEqual([
		undefined,
		undefined,
		undefined,
	]);
});
