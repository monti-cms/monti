import type { Doc } from "@monti-cms/core";
import { expect, it } from "vitest";
import { block, code, kept, nested, paragraph } from "./__test__/docs.ts";
import { findKeptBlocks, KEPT, KEPT_HTML } from "./index.ts";

it("MDX-KP-1 중첩 블록 트리 안에서 `kept: true`인 미변환 MDX·HTML 블록만 문서 순서대로 돌려주고 같은 언어 이름의 일반 코드 블록은 제외한다", () => {
	const raws = ['<Tweet id="1" />', ":::chart\n내용\n:::", "<div>raw</div>"] as const;
	const ordinary = [paragraph("글"), code("a", "ts"), code("a", KEPT), code("a", KEPT_HTML)];
	const found = findKeptBlocks({
		blocks: [
			...ordinary,
			kept(raws[0], KEPT, "k-1"),
			block("quote", { children: [paragraph("글"), kept(raws[1], KEPT, "k-2"), kept(raws[2], KEPT_HTML, "k-3")] }),
		],
	});
	// MDX-KP-1.1
	expect(found.map(({ blockId }) => blockId)).toEqual(["k-1", "k-2", "k-3"]);
	// MDX-KP-1.2
	expect(found.map(({ kind, name, raw }) => ({ kind, name, raw }))).toEqual([
		{ kind: "mdx", name: "Tweet", raw: raws[0] },
		{ kind: "mdx", name: "chart", raw: raws[1] },
		{ kind: "html", name: null, raw: raws[2] },
	]);
	// MDX-KP-1.3
	expect(findKeptBlocks({ blocks: ordinary })).toEqual([]);
});

it("MDX-KP-2 `null`·비어 있거나 32단계를 초과해 중첩된 비정상 문서에서도 예외 없이 안전하게 반환한다", () => {
	const inputs: (Doc | null | undefined)[] = [
		null,
		undefined,
		nested(40),
		nested(50_000),
		JSON.parse('{ "blocks": [null, { "type": "quote" }] }'),
	];
	// MDX-KP-2.1
	expect(inputs.map((doc) => findKeptBlocks(doc))).toEqual(inputs.map(() => []));
});
