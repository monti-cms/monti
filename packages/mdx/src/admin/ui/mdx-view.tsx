import { type AdminPluginEditorViewProps, representativeTextFieldKey } from "@monti-cms/admin";
import {
	DocumentCanvas,
	EditorShell,
	EditorTopbar,
	EditorTopbarButton,
	EmptyState,
	MarkdownSource,
	MontiMotion,
	ScrollArea,
	Toast,
} from "@monti-cms/ui";
import { Check, Copy } from "lucide-react";
import { useMemo } from "react";
import type { MdxSyntax } from "../../types.ts";
import { sourceOf } from "../model/source.ts";
import { sourceParts } from "../model/source-parts.ts";
import { MESSAGES } from "./messages.ts";
import { SourceNodes } from "./source-nodes.tsx";
import { useCopy } from "./use-copy.ts";

export interface MdxViewProps extends AdminPluginEditorViewProps {
	syntax: MdxSyntax;
}

/** 지금 초안의 본문을 MDX 원문으로 보여 주는 전체 화면 보기. 저장하지 않은 변경도 담고, 초안이 바뀌면 따라 바뀐다. */
export function MdxView({ api, context: { draft, collectionSchema }, onClose, syntax }: MdxViewProps) {
	const m = MESSAGES[api.language];
	const source = useMemo(() => sourceOf(draft, syntax), [draft, syntax]);
	const nodes = useMemo(() => sourceParts(source ?? ""), [source]);
	const title = draft?.fields[representativeTextFieldKey(collectionSchema?.fields) ?? "title"];
	const [copyState, copy] = useCopy();
	const copied = copyState === "copied";
	const copyLabel = copied ? m.copied : m.copy;
	return (
		<EditorShell flushBottom>
			<EditorTopbar
				onBack={onClose}
				backLabel={m.back}
				actions={
					source ? (
						<>
							<EditorTopbarButton icon={copied ? Check : Copy} label={copyLabel} onClick={() => void copy(source)} />
							<span aria-live="polite" className="sr-only">
								{copied ? m.copied : ""}
							</span>
						</>
					) : undefined
				}
			/>
			<ScrollArea corner="none">
				<DocumentCanvas
					centered={!source}
					meta="MDX"
					title={
						<h1 className="wrap-anywhere m-0 break-keep text-ink text-type-prose-h1">
							{String(title ?? "") || m.untitled}
						</h1>
					}
				>
					{source ? (
						<MarkdownSource>
							<SourceNodes nodes={nodes} />
						</MarkdownSource>
					) : (
						<div role={source === null ? "alert" : undefined}>
							<EmptyState
								illustration={<MontiMotion state={source === null ? "problem" : "empty"} size="xl" />}
								title={source === null ? m.writeError : m.empty}
							/>
						</div>
					)}
				</DocumentCanvas>
			</ScrollArea>
			{copyState === "failed" ? (
				<div className="pointer-events-none fixed inset-x-0 bottom-14 z-40 flex justify-center">
					<Toast>{m.copyError}</Toast>
				</div>
			) : null}
		</EditorShell>
	);
}
