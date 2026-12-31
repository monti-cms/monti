import type { MarkRenderProps } from "@monti-cms/render";
import { type ReactNode, useMemo } from "react";
import type { EditorCodeBlockProps } from "../../../../shared/lib/editor-code-block.ts";
import { useSiteBlocks } from "../../../../shared/lib/site-blocks.ts";
import { SiteFrame, siteComponentOf } from "../../../../shared/ui/site-component.tsx";

export interface SiteMarkProps {
	type: string;
	attrs: Record<string, unknown>;
	children: ReactNode;
}

/** 사이트의 컴포넌트로 감싼 마크. 컴포넌트가 없거나 그리지 못하면 안의 글만 남는다. */
export function SiteMark({ type, attrs, children }: SiteMarkProps) {
	const Site = siteComponentOf(useSiteBlocks().components, type);
	if (!Site) return children;
	const props: MarkRenderProps = { kind: "mark", type, attrs, children, mark: { ...attrs, type } };
	return (
		<SiteFrame site={Site} attrs={attrs} failed={children} pending={children}>
			<Site {...props} />
		</SiteFrame>
	);
}

type RenderMark = NonNullable<EditorCodeBlockProps["renderMark"]>;

function CodeSiteMark({ mark, children }: { mark: Parameters<RenderMark>[0]; children: ReactNode }) {
	const { type } = mark;
	const attrs = useMemo(() => Object.fromEntries(Object.entries(mark).filter(([name]) => name !== "type")), [mark]);
	return (
		<SiteMark type={type} attrs={attrs}>
			{children}
		</SiteMark>
	);
}

/** 사이트의 코드 편집기가 제 코드 조각을 사이트의 마크로 감싸 그리는 함수(`renderMark`). */
export const renderSiteMark: RenderMark = (mark, children) => <CodeSiteMark mark={mark}>{children}</CodeSiteMark>;
