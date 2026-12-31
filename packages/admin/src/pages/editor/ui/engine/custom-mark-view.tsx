import type { MarkRenderProps } from "@monti-cms/render";
import { MarkViewContent, type MarkViewProps } from "@tiptap/react";
import { useLayoutEffect } from "react";
import { useSiteBlocks } from "../../../../shared/lib/site-blocks.ts";
import { SiteFrame, siteComponentOf } from "../../../../shared/ui/site-component.tsx";
import { customMarkOf } from "../../model/mark-registry.ts";
import { useBodyHost } from "./body-host.tsx";
import { useLockedChrome } from "./locked-chrome.ts";

const NO_ATTRS: Record<string, unknown> = {};

/** 마크가 걸린 글자가 놓이는 곳. 글자가 이리로 옮겨 오면 브라우저가 고른 자리를 놓치므로 다시 잡는다. */
function MarkText({ editor }: Pick<MarkViewProps, "editor">) {
	useLayoutEffect(() => {
		if (editor.view.hasFocus()) editor.view.focus();
	}, [editor]);
	return <MarkViewContent />;
}

/** 사이트의 컴포넌트로 그린 맞춤 마크. 컴포넌트가 없거나 그리지 못하면 글자만 남는다. */
export function CustomMarkView({ editor, mark }: MarkViewProps) {
	const { components } = useSiteBlocks();
	const { readOnly, marks } = useBodyHost();
	const chrome = useLockedChrome<HTMLSpanElement>("[data-mark-view-content]");
	const type = customMarkOf(mark.type.name) ?? "";
	const attrs: Record<string, unknown> = mark.attrs.attrs ?? NO_ATTRS;
	// 코드 안에서만 쓰는 마크를 고칠 때는 글자만 둔다. 블로그의 컴포넌트는 접어서 숨기기도 해 고칠 글자가 사라진다.
	const isPlain = !readOnly && marks.get(type)?.scope === "code";
	const Site = isPlain ? null : siteComponentOf(components, type);
	const plain = <MarkText editor={editor} />;
	const props: MarkRenderProps = { kind: "mark", type, attrs, children: plain, mark: { ...attrs, type } };
	return (
		<span ref={chrome} data-monti-mark={type}>
			{Site ? (
				<SiteFrame site={Site} attrs={attrs} failed={plain} pending={plain}>
					<Site {...props} />
				</SiteFrame>
			) : (
				plain
			)}
		</span>
	);
}
