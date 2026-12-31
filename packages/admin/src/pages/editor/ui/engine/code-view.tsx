import { CodeBlock, CodeBlockActions, CodeBlockCopyButton, CodeBlockHeader, CodeBlockLanguage } from "@monti-cms/ui";
import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { useSiteBlocks } from "../../../../shared/lib/site-blocks.ts";
import { SiteFrame, siteComponent } from "../../../../shared/ui/site-component.tsx";
import { typeBlockAttr, useBodyHost } from "./body-host.tsx";
import { useLockedChrome } from "./locked-chrome.ts";
import { useCodeHost } from "./use-code-host.ts";
import { type CodePaintLink, useCodePaintLink, useSuspended } from "./use-code-paint-link.ts";
import { useComposedField } from "./use-composed-field.ts";

const CONTENT = "[data-node-view-content]";
const FIELDS = "input, button, select, textarea";

/**
 * 코드 블록에서 난 일 가운데 편집기가 다루지 않을 것. 머리 줄의 칸과 단추는 제 할 일을 하고, 사이트의 코드 편집기에서 코드 밖을 누르는 일(줄
 * 번호 고르기)은 커서를 옮기지 않는다.
 */
export function stopsCodeEvent({ event }: { event: Event }): boolean {
	const { target, type } = event;
	if (!(target instanceof Element) || target.closest(CONTENT)) return false;
	if (/^(?:drop|dragover|dragenter)$/.test(type)) return false;
	if (target.closest(FIELDS)) return true;
	return (
		!/^(?:copy|cut|paste|mousedown)$/.test(type) ||
		(type === "mousedown" && target.closest("[data-monti-site]") !== null)
	);
}

/** 기본 코드 편집 칸: 언어와 복사가 있는 머리 줄과 코드. 읽기 전용에서는 언어를 글자로만 보인다. */
function PlainCode({ editor, node, getPos }: ReactNodeViewProps) {
	const m = useMessages().editor.code;
	const { readOnly } = useBodyHost();
	const language = String(node.attrs.language ?? "");
	const field = useComposedField(language, (next) => typeBlockAttr(editor, getPos(), "language", next.trim() || null));
	return (
		<CodeBlock>
			<div contentEditable={false}>
				<CodeBlockHeader>
					<CodeBlockLanguage readOnly={readOnly} placeholder={m.language} aria-label={m.language} {...field} />
					<CodeBlockActions>
						<CodeBlockCopyButton value={node.textContent} label={m.copy} copiedLabel={m.copied} />
					</CodeBlockActions>
				</CodeBlockHeader>
			</div>
			<pre>
				<NodeViewContent<"code"> as="code" />
			</pre>
		</CodeBlock>
	);
}

/** 사이트의 코드 편집기가 그리지 못했을 때의 기본 칸. 남은 장식을 치우고 늦게 온 장식을 막는다. */
function FailedCode({ link, ...props }: ReactNodeViewProps & { link: CodePaintLink }) {
	useSuspended(link);
	return <PlainCode {...props} />;
}

/** 사이트의 코드 편집기(`codeEditor`)로 그린 코드 블록. */
function SiteCode({
	site: Site,
	link,
	...props
}: ReactNodeViewProps & { site: NonNullable<ReturnType<typeof siteComponent>>; link: CodePaintLink }) {
	const host = useCodeHost(props);
	const chrome = useLockedChrome<HTMLDivElement>(CONTENT);
	const failed = <FailedCode {...props} link={link} />;
	return (
		<div ref={chrome} data-monti-site="">
			<SiteFrame site={Site} attrs={props.node.attrs} failed={failed} pending={<PlainCode {...props} />}>
				<Site {...host} setDecorations={link.setDecorations}>
					<NodeViewContent<"code"> as="code" />
				</Site>
			</SiteFrame>
		</div>
	);
}

/** 본문 코드 블록. */
export function CodeView(props: ReactNodeViewProps) {
	const site = siteComponent(useSiteBlocks().codeEditor?.Editor);
	const link = useCodePaintLink(props, site);
	return (
		<NodeViewWrapper data-monti-code="" data-block-id={props.node.attrs.blockId ?? undefined}>
			{site ? <SiteCode {...props} site={site} link={link} /> : <PlainCode {...props} />}
		</NodeViewWrapper>
	);
}
