import { CodeBlock, CodeBlockActions, CodeBlockCopyButton, CodeBlockHeader, Input } from "@monti-cms/ui";
import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { setBlockAttrs, useBodyHost } from "./body-host.tsx";

/** 본문 코드 블록: 언어와 복사가 있는 머리 줄과 코드. 읽기 전용에서는 언어를 글자로만 보인다. */
export function CodeView({ editor, node, getPos }: ReactNodeViewProps) {
	const m = useMessages().editor.code;
	const { readOnly } = useBodyHost();
	const language = String(node.attrs.language ?? "");
	return (
		<NodeViewWrapper data-monti-code="">
			<CodeBlock>
				<div contentEditable={false}>
					<CodeBlockHeader>
						{readOnly ? (
							<span className="min-w-0 truncate font-sans text-type-label">{language}</span>
						) : (
							<div className="w-36">
								<Input
									size="sm"
									value={language}
									placeholder={m.language}
									aria-label={m.language}
									onChange={(event) => setBlockAttrs(editor, getPos(), { language: event.target.value.trim() || null })}
								/>
							</div>
						)}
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
