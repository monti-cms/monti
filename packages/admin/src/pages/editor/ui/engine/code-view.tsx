import { CodeBlock, CodeBlockActions, CodeBlockCopyButton, CodeBlockHeader, CodeBlockLanguage } from "@monti-cms/ui";
import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { typeBlockAttr, useBodyHost } from "./body-host.tsx";
import { useComposedField } from "./use-composed-field.ts";

/** 본문 코드 블록: 언어와 복사가 있는 머리 줄과 코드. 읽기 전용에서는 언어를 글자로만 보인다. */
export function CodeView({ editor, node, getPos }: ReactNodeViewProps) {
	const m = useMessages().editor.code;
	const { readOnly } = useBodyHost();
	const language = String(node.attrs.language ?? "");
	const field = useComposedField(language, (next) => typeBlockAttr(editor, getPos(), "language", next.trim() || null));
	return (
		<NodeViewWrapper data-monti-code="" data-block-id={node.attrs.blockId ?? undefined}>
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
		</NodeViewWrapper>
	);
}
