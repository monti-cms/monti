import { MarkViewContent, type MarkViewProps, useEditorState } from "@tiptap/react";
import { type ReactNode, useLayoutEffect } from "react";
import {
	type EditorMarkDraftViewProps,
	type EditorMarkReadViewProps,
	markConfig,
} from "../../../../shared/lib/editor-marks.ts";
import { useSiteBlocks } from "../../../../shared/lib/site-blocks.ts";
import { SiteFrame, siteComponent } from "../../../../shared/ui/site-component.tsx";
import { customMarkOf } from "../../model/mark-registry.ts";
import { useBodyHost } from "./body-host.tsx";
import { docOf, useBodySession } from "./body-session.tsx";
import { useLockedChrome } from "./locked-chrome.ts";
import { SiteMark } from "./site-mark.tsx";

const NO_ATTRS: Record<string, unknown> = {};

/** 마크가 걸린 글자가 놓이는 곳. 글자가 이리로 옮겨 오면 브라우저가 고른 자리를 놓치므로 다시 잡는다. */
function MarkText({ editor }: Pick<MarkViewProps, "editor">) {
	useLayoutEffect(() => {
		if (editor.view.hasFocus()) editor.view.focus();
	}, [editor]);
	return <MarkViewContent />;
}

interface ViewProps {
	/** 사이트가 `editorMarks`에 준 컴포넌트. */
	site: unknown;
	type: string;
	attrs: Record<string, unknown>;
	children: ReactNode;
}

/** 고치는 본문에서 사이트의 `DraftView`로 감싼 글자. 본문이 바뀔 때마다 새 문서를 넘긴다. */
function DraftMark({ editor, site, children, ...mark }: ViewProps & Pick<MarkViewProps, "editor">) {
	const { blockLinks } = useBodySession();
	const doc = useEditorState({
		editor,
		selector: ({ editor: now }) => docOf(now.state.doc),
		equalityFn: Object.is,
	});
	const View = siteComponent(site);
	const props: EditorMarkDraftViewProps = { ...mark, doc, blockLinks, children };
	return View ? (
		<SiteFrame site={site} attrs={mark.attrs} failed={children} pending={children}>
			<View {...props} />
		</SiteFrame>
	) : (
		children
	);
}

/** 읽기 전용 본문에서 사이트의 `ReadView`로 감싼 글자. 그리지 못하면 블로그의 컴포넌트가 대신한다. */
function ReadMark({ site, children, ...mark }: ViewProps) {
	const { blockLinks, scope } = useBodySession();
	const View = siteComponent(site);
	const plain = <SiteMark {...mark}>{children}</SiteMark>;
	const props: EditorMarkReadViewProps = { ...mark, scope, blockLinks, children };
	return View ? (
		<SiteFrame site={site} attrs={mark.attrs} failed={plain} pending={plain}>
			<View {...props} />
		</SiteFrame>
	) : (
		plain
	);
}

/** 사이트의 컴포넌트로 그린 맞춤 마크. 컴포넌트가 없거나 그리지 못하면 글자만 남는다. */
export function CustomMarkView({ editor, mark }: MarkViewProps) {
	const { readOnly, marks } = useBodyHost();
	const chrome = useLockedChrome<HTMLSpanElement>("[data-mark-view-content]");
	const type = customMarkOf(mark.type.name) ?? "";
	const attrs: Record<string, unknown> = mark.attrs.attrs ?? NO_ATTRS;
	// 코드 안에서만 쓰는 마크를 고칠 때는 글자만 둔다. 블로그의 컴포넌트는 접어서 숨기기도 해 고칠 글자가 사라진다.
	const isPlain = !readOnly && marks.get(type)?.scope === "code";
	const plain = <MarkText editor={editor} />;
	const { DraftView, ReadView } = markConfig(useSiteBlocks().editorMarks, type) ?? {};
	const props = { type, attrs, children: plain };
	return (
		<span ref={chrome} data-monti-mark={type}>
			{isPlain ? (
				plain
			) : !readOnly && DraftView ? (
				<DraftMark editor={editor} site={DraftView} {...props} />
			) : readOnly && ReadView ? (
				<ReadMark site={ReadView} {...props} />
			) : (
				<SiteMark {...props} />
			)}
		</span>
	);
}
