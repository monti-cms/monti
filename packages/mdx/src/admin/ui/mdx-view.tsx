import type { AdminPluginEditorViewProps } from "@monti-cms/admin";
import {
	Button,
	CodeBlock,
	CodeBlockContent,
	DocumentCanvas,
	EditorShell,
	EditorTopbar,
	EmptyState,
	Icon,
	MontiMotion,
	ScrollArea,
	Toast,
} from "@monti-cms/ui";
import { Check, Copy } from "lucide-react";
import { useMemo } from "react";
import type { MdxSyntax } from "../../types.ts";
import { sourceOf } from "../model/source.ts";
import { MESSAGES } from "./messages.ts";
import { useCopy } from "./use-copy.ts";

export interface MdxViewProps extends AdminPluginEditorViewProps {
	syntax: MdxSyntax;
}

/** 지금 초안을 MDX 원문으로 보여 주는 전체 화면 보기. 저장하지 않은 변경도 담고, 초안이 바뀌면 따라 바뀐다. */
export function MdxView({ api, context: { draft }, onClose, syntax }: MdxViewProps) {
	const m = MESSAGES[api.language];
	const source = useMemo(() => sourceOf(draft, syntax), [draft, syntax]);
	const [copyState, copy] = useCopy();
	const copied = copyState === "copied";
	return (
		<EditorShell flushBottom>
			<EditorTopbar
				onBack={onClose}
				backLabel={m.back}
				actions={
					source ? (
						<>
							<Button variant="secondary" onClick={() => void copy(source)}>
								<Icon icon={copied ? Check : Copy} />
								{copied ? m.copied : m.copy}
							</Button>
							<span aria-live="polite" className="sr-only">
								{copied ? m.copied : ""}
							</span>
						</>
					) : undefined
				}
			/>
			{source ? (
				<ScrollArea corner="none">
					<DocumentCanvas title={<h1 className="m-0 text-ink text-type-prose-h1">{m.title}</h1>}>
						<CodeBlock>
							<CodeBlockContent wrap>{source}</CodeBlockContent>
						</CodeBlock>
					</DocumentCanvas>
				</ScrollArea>
			) : (
				<div role={source === null ? "alert" : undefined} className="flex flex-1 items-center justify-center p-8">
					<EmptyState
						illustration={<MontiMotion state={source === null ? "problem" : "empty"} size="xl" />}
						title={source === null ? m.writeError : m.empty}
					/>
				</div>
			)}
			{copyState === "failed" ? (
				<div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center">
					<Toast>{m.copyError}</Toast>
				</div>
			) : null}
		</EditorShell>
	);
}
