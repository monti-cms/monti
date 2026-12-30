import type { BlockRenderProps } from "@monti-cms/render";
import { BlockBox, BlockFallbackCard } from "@monti-cms/ui";
import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { type MouseEvent, type ReactNode, useLayoutEffect, useMemo, useRef } from "react";
import type { Block } from "../../../../data/types.ts";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { useSiteBlocks } from "../../../../shared/lib/site-blocks.ts";
import { SiteFrame, siteComponentOf } from "../../../../shared/ui/site-component.tsx";
import { customNodeOf } from "../../model/block-registry.ts";
import { nodeToBlock } from "../../model/doc-adapter.ts";
import type { TiptapNode } from "../../model/tiptap-json.ts";
import { AddChild } from "./add-child.tsx";
import { useBodyHost } from "./body-host.tsx";
import { useBlockMedia } from "./custom-media.ts";

const NO_ATTRS: Record<string, unknown> = {};

/** 눌러서 하는 일이 따로 있는 것. 블록을 고르지 않고 그 일을 하게 둔다. */
const PRESSABLE = "button, summary, input, select, textarea, [role=button], [role=tab]";

const CUSTOM = "[data-monti-custom]";
const CONTENT = "[data-node-view-content]";

/** 편집 칸(`content`)을 감싼 요소만 남기고, 사이트 컴포넌트가 그린 나머지는 고칠 수 없게 한다. */
function lockAround(root: Element, content: Element | null): void {
	for (const child of root.children) {
		if (child === content) continue;
		const holdsContent = child.contains(content) && content !== null;
		child.toggleAttribute("data-monti-locked", !holdsContent);
		if (!holdsContent) child.setAttribute("contenteditable", "false");
		else {
			child.removeAttribute("contenteditable");
			lockAround(child, content);
		}
	}
}

/** 사이트 컴포넌트가 스스로 다시 그려도 편집 칸 밖은 고칠 수 없게 지킨다. */
function useLockedChrome() {
	const root = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const box = root.current;
		if (!box) return;
		const lock = () => lockAround(box, box.querySelector(CONTENT));
		lock();
		const watch = new MutationObserver((changes) => {
			const content = box.querySelector(CONTENT);
			if (changes.some(({ target }) => !content?.contains(target))) lock();
		});
		watch.observe(box, { childList: true, subtree: true });
		return () => watch.disconnect();
	}, []);
	return root;
}

/** 속성을 한 줄로 줄인 글(`tone: warning · title: 주의`). */
const summaryOf = (attrs: Record<string, unknown>): string =>
	Object.entries(attrs)
		.map(([name, value]) => `${name}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
		.join(" · ");

/** 사이트의 컴포넌트로 그린 블록. 컴포넌트가 없거나 그리지 못하면 종류 · 속성 · 편집 칸을 담은 카드로 대신한다. */
function SiteBlock({ node, type, children }: { node: ReactNodeViewProps["node"]; type: string; children: ReactNode }) {
	const m = useMessages().editor.custom;
	const { components } = useSiteBlocks();
	const attrs: Record<string, unknown> = node.attrs.attrs ?? NO_ATTRS;
	const media = useBlockMedia(attrs);
	const block = useMemo(() => nodeToBlock(node.toJSON() as TiptapNode) as Block, [node]);
	const Site = siteComponentOf(components, type);
	const card = (notice?: string) => (
		<BlockFallbackCard name={type} summary={summaryOf(attrs)} notice={notice}>
			{children}
		</BlockFallbackCard>
	);
	if (!Site) return card();
	const props: BlockRenderProps = { kind: "block", type, attrs, children, block, ...media };
	return (
		<SiteFrame site={Site} attrs={attrs} failed={card(m.failed)} pending={card()}>
			<Site {...props} />
		</SiteFrame>
	);
}

/** 본문의 맞춤 블록 하나. 블로그와 같은 컴포넌트가 그리고, 글과 자식은 그 안에서 바로 고친다. */
export function CustomBlockView({ editor, node, getPos, selected }: ReactNodeViewProps) {
	const { readOnly, registry } = useBodyHost();
	const chrome = useLockedChrome();
	const { type, holds } = customNodeOf(node.type.name) ?? { type: "", holds: "nothing" };
	const custom = registry.get(type);
	const isLeaf = holds === "nothing";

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
	return (
		<NodeViewWrapper data-monti-custom={type} data-block-id={node.attrs.blockId ?? undefined}>
			<BlockBox selected={selected && !readOnly} pointable={isLeaf && !readOnly} onMouseDown={press}>
				<div
					ref={chrome}
					data-monti-site=""
					onClickCapture={(event) => {
						// 고치는 중에 컴포넌트 안의 링크가 관리자 화면을 떠나지 않게 한다.
						if (!readOnly && event.target instanceof Element && event.target.closest("a[href]")) event.preventDefault();
					}}
				>
					<SiteBlock node={node} type={type}>
						{isLeaf ? null : holds === "text" ? <NodeViewContent<"span"> as="span" /> : <NodeViewContent />}
					</SiteBlock>
				</div>
				{custom?.children && !readOnly ? (
					<AddChild editor={editor} getPos={getPos} childTypes={custom.children} />
				) : null}
			</BlockBox>
		</NodeViewWrapper>
	);
}
