import { CodeBlock, CodeBlockActions, CodeBlockCopyButton, CodeBlockHeader, Input } from "@monti-cms/ui";
import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { typeBlockAttr, useBodyHost } from "./body-host.tsx";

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
							<span className="min-w-0 truncate ps-1 font-sans text-type-label">{language}</span>
						) : (
							// 칸의 테두리와 안 여백만큼 당겨 글자를 아래 코드의 왼쪽 줄에 맞춘다.
							<div className="relative -start-1.75 w-36">
								<Input
									size="sm"
									value={language}
									placeholder={m.language}
									aria-label={m.language}
									onChange={(event) => typeBlockAttr(editor, getPos(), "language", event.target.value.trim() || null)}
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
