import type { RenderComponents } from "@monti-cms/render";
import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { useMemo } from "react";
import type { Block } from "../../../../data/types.ts";
import { useSiteBlocks } from "../../../../shared/lib/site-blocks.ts";
import { ReadingDoc } from "../../../../shared/ui/reading-doc.tsx";
import { SiteFrame, siteComponentOf } from "../../../../shared/ui/site-component.tsx";
import { isBuiltInBlock } from "../../model/block-registry.ts";
import { rawLabel } from "../../model/source-doc.ts";
import { useSafeMedia } from "./custom-media.ts";

/** 블록과 그 안의 블록이 가리키는 미디어 id. */
function mediaIdsIn({ attrs, children }: Block): string[] {
	const own = [attrs?.mediaId, ...(Array.isArray(attrs?.mediaIds) ? attrs.mediaIds : [])];
	return [...own.filter((id): id is string => typeof id === "string"), ...(children ?? []).flatMap(mediaIdsIn)];
}

/**
 * 원형 보존 블록. 종류 이름과 글(`[callout] 알림 글`)로 보이고, 사이트에 그 종류의 컴포넌트가 있으면 그것으로 그린다. 어느 쪽이든 고칠 수
 * 없다.
 */
export function RawBlockView({ node }: ReactNodeViewProps) {
	const raw = node.attrs.raw as Block | null;
	const type = raw?.type ?? "block";
	const { components } = useSiteBlocks();
	const site = raw && !isBuiltInBlock(type) ? siteComponentOf(components, type) : null;
	const media = useSafeMedia(raw && site ? mediaIdsIn(raw) : []);
	const own = useMemo(() => (site ? ({ [type]: site } as RenderComponents) : undefined), [type, site]);
	const blockId = node.attrs.blockId ?? undefined;
	const plain = (
		<div data-monti-raw-block={type} data-block-id={blockId}>
			{rawLabel(raw)}
		</div>
	);
	if (!raw || !site) return <NodeViewWrapper>{plain}</NodeViewWrapper>;
	return (
		<NodeViewWrapper data-monti-raw-site={type}>
			<SiteFrame site={site} attrs={raw} failed={plain} pending={plain}>
				<div data-block-id={blockId}>
					<ReadingDoc doc={{ blocks: [raw] }} media={media} components={own} idPrefix={`${blockId}-`} />
				</div>
			</SiteFrame>
		</NodeViewWrapper>
	);
}
