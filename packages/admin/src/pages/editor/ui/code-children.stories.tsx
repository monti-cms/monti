import type { BlockRenderProps, RenderComponents } from "@monti-cms/render";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { z } from "zod";
import type { Block } from "../../../data/types.ts";
import type { EditorBlockComponents, EditorBlockViewProps } from "../../../shared/lib/editor-block-view.ts";
import { bodyScene, EditorHarness, findBody, line, press, saveBody, text } from "./story-harness.tsx";

// 내장 `codeBlock`을 자식으로 담는 맞춤 컨테이너(docs/acceptance/admin/pages/editor/custom-blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/CodeChildren",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const codeExplorer = {
	type: "codeExplorer",
	holds: "blocks",
	children: ["codeBlock"],
	attrs: z.object({ open: z.string().optional() }),
} as const;
const box = { type: "box", holds: "blocks" } as const;

const CODE: Block = {
	id: "c-1",
	type: "codeBlock",
	attrs: { language: "ts", title: "src/app.ts", extra: "keep" },
	content: [text("const a = 1;")],
};
const EXPLORER: Block = { id: "explorer", type: "codeExplorer", attrs: { open: "src/app.ts" }, children: [CODE] };
/** 32단계에 놓인 빈 탐색기. */
const DEEP = Array.from({ length: 31 }).reduce<Block>(
	(inner, _, index) => ({ id: `box-${index}`, type: "box", children: [inner] }),
	{ id: "deep", type: "codeExplorer", children: [] },
);

/** 탐색기마다 마지막으로 받은 것. */
const views: Record<string, EditorBlockViewProps> = {};
const scene = bodyScene([EXPLORER, DEEP, line("p-1", "끝")], [], {
	site: {
		blocks: [codeExplorer, box],
		components: { box: ({ children }: BlockRenderProps) => <div>{children}</div> } as RenderComponents,
		editorComponents: {
			codeExplorer: (props: EditorBlockViewProps) => {
				views[props.block.id] = props;
				return <section data-editor={props.block.id}>{props.children}</section>;
			},
			box: (props: EditorBlockViewProps) => {
				views[props.block.id] = props;
				return <div>{props.children}</div>;
			},
		} as EditorBlockComponents,
	},
});

/** 탐색기의 속성과 자식마다의 속성. */
const attrsOf = (block: Block | undefined) => [block?.attrs, block?.children?.map(({ attrs }) => attrs)];
const now = (id = "explorer") => attrsOf(views[id]?.block);

const BAD: Record<string, unknown> = {
	"평범한 객체가 아닌 값": [],
	함수: { title: () => {} },
	"프로토타입 키": JSON.parse('{"__proto__":{"x":1}}'),
	"글자가 아닌 언어": { language: 123 },
	"잘못된 mediaId": { mediaId: "x" },
	"잘못된 mediaIds": { mediaIds: ["x"] },
};

/** 저장할 수 없는 컨테이너의 속성. */
const BAD_OWN: readonly unknown[] = [null, [], { open: Number.NaN }];

export const CodeChildEdits: Story = {
	name: "ADM-CBL-24 내장 codeBlock을 자식으로 허용하는 컨테이너에서 addChild와 setChildAttrs가 코드 블록 속성과 부모 속성을 단일 트랜잭션으로 갱신하고 저장 불가 입력과 최대 깊이 초과를 거절한다",
	render: scene.render,
	play: async ({ canvasElement }) => {
		await findBody(canvasElement);
		await waitFor(() => {
			if (!views.explorer || !views.deep) throw new Error("탐색기가 아직 그려지지 않았다");
		});
		const before = now();

		// ADM-CBL-24.1
		expect(
			views.explorer?.setChildAttrs?.(0, { title: "src/main.ts", language: undefined }, { open: "src/main.ts" }),
		).toBe(true);
		const [changed] = await saveBody(canvasElement, scene);
		// ADM-CBL-24.1
		expect(attrsOf(changed)).toEqual([{ open: "src/main.ts" }, [{ title: "src/main.ts", extra: "keep" }]]);
		await press("되돌리기");
		// ADM-CBL-24.1
		await waitFor(() => expect(now()).toEqual(before));

		const file = { title: "src/util.ts", language: "ts" };
		// ADM-CBL-24.2
		expect(views.explorer?.addChild?.("codeBlock", file, { open: "src/util.ts" })).toBe(true);
		const [grown] = await saveBody(canvasElement, scene);
		// ADM-CBL-24.2
		expect(attrsOf(grown)).toEqual([{ open: "src/util.ts" }, [CODE.attrs, file]]);
		await press("되돌리기");
		// ADM-CBL-24.2
		await waitFor(() => expect(now()).toEqual(before));

		const saved = await saveBody(canvasElement, scene);
		const accepted = Object.entries(BAD).flatMap(([name, bad]) => {
			const attrs = bad as Record<string, unknown>;
			const [added, changed] = [
				views.explorer?.addChild?.("codeBlock", attrs),
				views.explorer?.setChildAttrs?.(0, attrs),
			];
			return added === false && changed === false ? [] : [name];
		});
		// ADM-CBL-24.3
		expect(accepted).toEqual([]);
		// ADM-CBL-24.3
		expect([
			views.explorer?.addChild?.("codeBlock", file, { open: 123 }),
			views.explorer?.setChildAttrs?.(0, file, { open: 123 }),
			views.deep?.addChild?.("codeBlock", { title: "deep.ts" }),
		]).toEqual([false, false, false]);
		// ADM-CBL-24.3
		expect(
			BAD_OWN.map((own) => [
				views.explorer?.addChild?.("codeBlock", undefined, own as never),
				views.explorer?.setChildAttrs?.(0, file, own as never),
				views["box-30"]?.setChildAttrs?.(0, {}, own as never),
				views.explorer?.removeChild?.(0, own as never),
			]),
		).toEqual(BAD_OWN.map(() => [false, false, false, false]));
		// 거절한 뒤에 받아 준 변경만 저장된다.
		views.explorer?.setAttrs({ open: "끝" });
		const after = await saveBody(canvasElement, scene);
		// ADM-CBL-24.3
		expect(after).toEqual([{ ...saved[0], attrs: { open: "끝" } }, ...saved.slice(1)]);
	},
};
