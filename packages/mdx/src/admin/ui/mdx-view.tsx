import { type AdminPluginEditorViewProps, representativeTextFieldKey } from "@monti-cms/admin";
import {
	Button,
	CodeText,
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

/** 지금 초안의 본문을 MDX 원문으로 보여 주는 전체 화면 보기. 저장하지 않은 변경도 담고, 초안이 바뀌면 따라 바뀐다. */
export function MdxView({ api, context: { draft, collectionSchema }, onClose, syntax }: MdxViewProps) {
	const m = MESSAGES[api.language];
	const source = useMemo(() => sourceOf(draft, syntax), [draft, syntax]);
	const title = draft?.fields[representativeTextFieldKey(collectionSchema?.fields) ?? "title"];
	const [copyState, copy] = useCopy();
	const copied = copyState === "copied";
	const copyLabel = copied ? m.copied : m.copy;
	const copyIcon = <Icon icon={copied ? Check : Copy} />;
	return (
		<EditorShell flushBottom>
			<EditorTopbar
				onBack={onClose}
				backLabel={m.back}
				actions={
					source ? (
						<>
							{/* 판이 좁으면 떠오른 단추가 본문 글자에 닿으므로 아이콘만 있는 단추로 바꾼다. */}
							<span className="contents @max-5xl:hidden">
								<Button variant="secondary" onClick={() => void copy(source)}>
									{copyIcon}
									{copyLabel}
								</Button>
							</span>
							<span className="@max-5xl:contents hidden">
								<Button variant="secondary" iconOnly aria-label={copyLabel} onClick={() => void copy(source)}>
									{copyIcon}
								</Button>
							</span>
							<span aria-live="polite" className="sr-only">
								{copied ? m.copied : ""}
							</span>
						</>
					) : undefined
				}
			/>
			{source ? (
				<ScrollArea corner="none">
					<DocumentCanvas
						meta="MDX"
						title={
							<h1 className="wrap-anywhere m-0 break-keep text-ink text-type-prose-h1">
								{String(title ?? "") || m.untitled}
							</h1>
						}
					>
						<CodeText>{source}</CodeText>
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
				<div className="pointer-events-none fixed inset-x-0 bottom-14 z-40 flex justify-center">
					<Toast>{m.copyError}</Toast>
				</div>
			) : null}
		</EditorShell>
	);
}
