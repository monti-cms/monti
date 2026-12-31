"use client";

import type { EditorCodeBlockProps } from "@monti-cms/admin";
import {
	CodeBlockCopyButton,
	CountBadge,
	FloatingBar,
	FloatingBarButton,
	FloatingBarSeparator,
	Icon,
	Popover,
} from "@monti-cms/ui";
import {
	CodeXml,
	FilePen,
	FoldHorizontal,
	Highlighter,
	ListOrdered,
	MessageSquareText,
	Regex,
	UnfoldHorizontal,
} from "lucide-react";
import type { ReactNode, RefObject } from "react";
import type { CodeBlockSettings } from "../../../code/types";
import { type CodeDraft, sourceLines, writeAttrs } from "../../model/code-draft";
import { linesOf } from "../../model/code-lines";
import { RulesCard } from "./rules-card";
import { TextCard } from "./text-card";

/** 도구 행에서 연 판. */
export type ToolName = "language" | "title" | "lines" | "rules" | "tip";

export interface CodeToolsProps {
	host: EditorCodeBlockProps;
	draft: CodeDraft;
	settings: CodeBlockSettings;
	opened: ToolName | null;
	/** 판을 열고 닫는다. */
	onOpen: (name: ToolName, open: boolean) => void;
	languageButton: RefObject<HTMLButtonElement | null>;
	linesButton: RefObject<HTMLButtonElement | null>;
}

type CardProps = Pick<CodeToolsProps, "opened" | "onOpen"> & {
	name: ToolName;
	label: string;
	size?: "sm" | "md";
	pressed?: boolean;
	icon: ReactNode;
	children: ReactNode;
};

/** 도구 행의 버튼과, 누르면 그 아래에 열리는 판. */
function CardButton({ name, label, size, pressed, icon, opened, onOpen, children }: CardProps) {
	return (
		<FloatingBarButton
			label={label}
			pressed={pressed}
			trigger={(button) => (
				<Popover
					trigger={button}
					label={label}
					size={size}
					open={opened === name}
					onOpenChange={(open) => onOpen(name, open)}
				>
					{children}
				</Popover>
			)}
		>
			{icon}
		</FloatingBarButton>
	);
}

/** 고른 글자나 커서가 놓인 글자에 거는 툴팁과 글자 접기. */
function TextTools({ host, settings, opened, onOpen }: CodeToolsProps) {
	const { selection, activeMarks, allowedCodeMarks } = host;
	const isOffered = (type: string) =>
		allowedCodeMarks.includes(type) &&
		(activeMarks[type] !== undefined || (selection !== null && selection.from < selection.to));
	const { codeTip: tip, codeFold: fold } = activeMarks;
	const hasTip = settings.tools.tooltip && isOffered("codeTip");
	const hasFold = settings.tools.fold && isOffered("codeFold");
	const isOpen = typeof fold === "object" && fold.open === true;
	if (!hasTip && !hasFold) return null;
	return (
		<>
			<FloatingBarSeparator />
			{hasTip ? (
				<CardButton
					name="tip"
					label="툴팁"
					pressed={tip !== undefined}
					icon={<Icon icon={MessageSquareText} />}
					{...{ opened, onOpen }}
				>
					<TextCard
						label="툴팁 글"
						value={typeof tip === "object" && typeof tip.text === "string" ? tip.text : ""}
						onCommit={(text) => (text || tip ? host.setCodeMark("codeTip", text ? { text } : null) : null)}
						onClose={() => onOpen("tip", false)}
					/>
				</CardButton>
			) : null}
			{hasFold ? (
				<FloatingBarButton
					label="글자 접기"
					pressed={fold !== undefined}
					onClick={() => host.setCodeMark("codeFold", fold ? null : {})}
				>
					<Icon icon={FoldHorizontal} />
				</FloatingBarButton>
			) : null}
			{hasFold && fold ? (
				<FloatingBarButton
					label="처음부터 펼치기"
					pressed={isOpen}
					onClick={() => host.setCodeMark("codeFold", { open: isOpen ? undefined : true })}
				>
					<Icon icon={UnfoldHorizontal} />
				</FloatingBarButton>
			) : null}
		</>
	);
}

/** 코드 블록 위에 뜨는 도구 행. */
export function CodeTools(props: CodeToolsProps) {
	const { host, draft, settings, opened, onOpen, languageButton, linesButton } = props;
	const { source, code } = draft;
	const { selection, parentType } = host;
	const card = { opened, onOpen };
	const dialog = (name: ToolName) => ({
		"aria-haspopup": "dialog" as const,
		"aria-expanded": opened === name,
		onClick: () => onOpen(name, opened !== name),
	});
	return (
		<FloatingBar label="코드 블록">
			<FloatingBarButton ref={languageButton} label="언어" {...dialog("language")}>
				<Icon icon={CodeXml} />
			</FloatingBarButton>
			{parentType === "codeExplorer" ? null : (
				<CardButton name="title" label="파일 이름" icon={<Icon icon={FilePen} />} {...card}>
					<TextCard
						label="파일 이름"
						value={source.title ?? ""}
						onCommit={(title) => writeAttrs(host, draft, { title: title || undefined })}
						onClose={() => onOpen("title", false)}
					/>
				</CardButton>
			)}
			<FloatingBarSeparator />
			<FloatingBarButton
				label="줄 번호"
				pressed={source.lineNumbers}
				onClick={() => writeAttrs(host, draft, { lineNumbers: source.lineNumbers ? undefined : true })}
			>
				<Icon icon={ListOrdered} />
			</FloatingBarButton>
			<FloatingBarButton ref={linesButton} label="줄 효과" {...dialog("lines")}>
				<Icon icon={Highlighter} />
			</FloatingBarButton>
			{settings.tools.rules ? (
				<CardButton
					name="rules"
					label="정규식 규칙"
					size="md"
					icon={
						<>
							<Icon icon={Regex} />
							{source.rules.length > 0 ? <CountBadge>{source.rules.length}</CountBadge> : null}
						</>
					}
					{...card}
				>
					<RulesCard
						code={source.code}
						rules={source.rules}
						picked={selection ? code.slice(selection.from, selection.to) : ""}
						line={selection ? sourceLines(draft, linesOf(code, selection)).start : 0}
						tools={settings.tools}
						onChange={(rules) => writeAttrs(host, draft, { rules })}
					/>
				</CardButton>
			) : null}
			<TextTools {...props} />
			<FloatingBarSeparator />
			<CodeBlockCopyButton value={source.code} />
		</FloatingBar>
	);
}
