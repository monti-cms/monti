import type { BlockRenderProps } from "@monti-cms/render";
import { BlockBox, BlockFallbackCard } from "@monti-cms/ui";
import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { type MouseEvent, type ReactNode, useMemo } from "react";
import type { Block } from "../../../../data/types.ts";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { EditorBlockViewProps } from "../../../../shared/lib/editor-block-view.ts";
import { useSiteBlocks } from "../../../../shared/lib/site-blocks.ts";
import { SiteFrame, siteComponentOf } from "../../../../shared/ui/site-component.tsx";
import { customNodeOf } from "../../model/block-registry.ts";
import { nodeToBlock } from "../../model/doc-adapter.ts";
import type { TiptapNode } from "../../model/tiptap-json.ts";
import { AddChild } from "./add-child.tsx";
import { useBlockHandle } from "./block-handle.ts";
import { useBodyHost } from "./body-host.tsx";
import { useBlockMedia } from "./custom-media.ts";
import { useLockedChrome } from "./locked-chrome.ts";

const NO_ATTRS: Record<string, unknown> = {};

/** 눌러서 하는 일이 따로 있는 것. 블록을 고르지 않고 그 일을 하게 둔다. */
const PRESSABLE = "button, summary, input, select, textarea, [role=button], [role=tab]";

const CUSTOM = "[data-monti-custom]";
const CONTENT = "[data-node-view-content]";

/** 속성을 한 줄로 줄인 글(`tone: warning · title: 주의`). */
const summaryOf = (attrs: Record<string, unknown>): string =>
	Object.entries(attrs)
		.map(([name, value]) => `${name}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
		.join(" · ");

/** 사이트의 컴포넌트로 그린 블록. 편집기 전용 컴포넌트(`editorComponents`)가 있으면 블로그의 것 대신 쓴다. 컴포넌트가 없거나 그리지 못하면 종류 · 속성 · 편집 칸을 담은 카드로 대신한다. */
function SiteBlock({
	node,
	type,
	edits,
	add,
	children,
}: {
	node: ReactNodeViewProps["node"];
	type: string;
	/** `editorComponents`만 받는 것. */
	edits: Omit<EditorBlockViewProps, keyof BlockRenderProps>;
	/** 자식을 더하는 기본 단추. 편집기 전용 컴포넌트는 `addChild`로 제 것을 그리므로, 그것을 그린 동안에는 두지 않는다. */
	add: ReactNode;
	children: ReactNode;
}) {
	const m = useMessages().editor.custom;
	const { components, editorComponents } = useSiteBlocks();
	const attrs: Record<string, unknown> = node.attrs.attrs ?? NO_ATTRS;
	const media = useBlockMedia(attrs);
	const block = useMemo(() => nodeToBlock(node.toJSON() as TiptapNode) as Block, [node]);
	const EditorSite = siteComponentOf(editorComponents, type);
	const Site = EditorSite ?? siteComponentOf(components, type);
	const card = (notice?: string) => (
		<>
			<BlockFallbackCard name={type} summary={summaryOf(attrs)} notice={notice}>
				{children}
			</BlockFallbackCard>
			{EditorSite ? add : null}
		</>
	);
	const props: BlockRenderProps = { kind: "block", type, attrs, children, block, ...media };
	return (
		<>
			{Site ? (
				<SiteFrame site={Site} attrs={attrs} failed={card(m.failed)} pending={card()}>
					<Site {...props} {...(EditorSite ? edits : null)} />
				</SiteFrame>
			) : (
				card()
			)}
			{EditorSite ? null : add}
		</>
	);
}

/** 본문의 맞춤 블록 하나. 사이트의 컴포넌트가 그리고, 글과 자식은 그 안에서 바로 고친다. */
export function CustomBlockView({ editor, node, getPos, selected }: ReactNodeViewProps) {
	const { readOnly, registry } = useBodyHost();
	const chrome = useLockedChrome<HTMLDivElement>(CONTENT);
	const { type, holds } = customNodeOf(node.type.name) ?? { type: "", holds: "nothing" };
	const custom = registry.get(type);
	const isLeaf = holds === "nothing";
	const handle = useBlockHandle(editor, getPos, custom, () => chrome.current);
	const isSelected = selected && !readOnly;

	const press = (event: MouseEvent) => {
		const { target } = event;
		if (readOnly || !(target instanceof Element) || target.closest(PRESSABLE)) return;
		const own = chrome.current?.closest(CUSTOM);
		// 안의 글과 안쪽 블록은 제 할 일을 하게 둔다.
		if (target.closest(CUSTOM) !== own || target.closest(CONTENT)?.closest(CUSTOM) === own) return;
		// 편집 칸 밖에 커서가 서지 않게 하고 블록을 고른다.
		event.preventDefault();
		const pos = getPos();
		if (pos !== undefined) editor.chain().setNodeSelection(pos).focus(undefined, { scrollIntoView: false }).run();
	};
	const add =
		custom?.children && !readOnly ? <AddChild editor={editor} getPos={getPos} childTypes={custom.children} /> : null;
	return (
		<NodeViewWrapper data-monti-custom={type} data-block-id={node.attrs.blockId ?? undefined}>
			<BlockBox selected={isSelected} pointable={isLeaf && !readOnly} onMouseDown={press}>
				<div
					ref={chrome}
					data-monti-site=""
					onClickCapture={(event) => {
						// 고치는 중에 컴포넌트 안의 링크가 관리자 화면을 떠나지 않게 한다.
						if (!readOnly && event.target instanceof Element && event.target.closest("a[href]")) event.preventDefault();
					}}
				>
					<SiteBlock node={node} type={type} edits={{ ...handle, selected: isSelected }} add={add}>
						{isLeaf ? null : holds === "text" ? <NodeViewContent<"span"> as="span" /> : <NodeViewContent />}
					</SiteBlock>
				</div>
			</BlockBox>
		</NodeViewWrapper>
	);
}
