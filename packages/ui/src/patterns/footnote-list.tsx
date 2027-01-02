import { Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { EditorButton } from "./editor-button.tsx";

export interface FootnoteListProps {
	/** 각주 자리의 접근성 이름. */
	label?: string;
	/** `FootnoteItem`들. 번호 차례대로 준다. */
	children: ReactNode;
}

/** 본문 맨 아래에 각주가 모이는 자리. 가는 선으로 본문과 나눈다. 각주가 없으면 두지 않는다. */
export function FootnoteList(inputProps: FootnoteListProps) {
	const uiText = useUiMessages();
	const { label = uiText.footnotes, children } = inputProps;

	return (
		<section data-slot="footnote-list" aria-label={label} className="border-line border-t pt-4 font-sans text-ink">
			<ol className="m-0 flex list-none flex-col gap-2 p-0">{children}</ol>
		</section>
	);
}

export interface FootnoteItemProps {
	/** 본문 표시와 같은 번호. 본문에서 아무도 가리키지 않는 각주는 번호가 없다. */
	number?: number;
	/** 번호를 눌러 본문의 표시로 간다. 주면 번호가 버튼이 되고, 읽기 전용에서도 눌린다. */
	onNumberClick?: () => void;
	/** 번호 버튼의 이름. */
	numberLabel?: string;
	/** 각주 글. 고칠 수 있는 칸은 편집기가 준다. 여러 줄이면 번호와 버튼은 첫 줄에 남는다. */
	children: ReactNode;
	/** 읽기 전용이면 지우기 버튼을 두지 않는다. */
	readOnly?: boolean;
	onRemove?: () => void;
	/** 지우기 버튼의 이름. 각주마다 번호가 들어가야 서로 구별된다. */
	removeLabel?: string;
	/** 각주 블록의 id. 주면 `data-block-id`로 달려, 번역 칸이 이 각주를 원문 블록과 잇는다. */
	blockId?: string;
}

/** 각주 하나: 번호 · 글 · 지우기. 본문보다 작고 흐린 글자다. */
export function FootnoteItem(inputProps: FootnoteItemProps) {
	const uiText = useUiMessages();
	const {
		number,
		onNumberClick,
		numberLabel = uiText.footnoteToBody(number),
		children,
		readOnly = false,
		onRemove,
		removeLabel = uiText.footnoteRemove(number),
		blockId,
	} = inputProps;

	return (
		// 번호를 눌러 찾아오면 스크롤 칸 끝에 붙지 않고 조금 안쪽에 선다.
		<li
			data-slot="footnote-item"
			data-block-id={blockId}
			className="flex scroll-my-12 items-start gap-1 text-ink-soft text-type-menu"
		>
			{number !== undefined && onNumberClick ? (
				// 지우기처럼 24px 버튼을 20px 첫 줄의 가운데에 둔다. 글자는 버튼이 아닐 때와 같은 자리에 선다.
				<div contentEditable={false} className="-my-0.5 flex min-w-6 flex-none">
					<EditorButton
						data-slot="footnote-number"
						label={numberLabel}
						look="state-layer h-6 min-w-6 justify-start rounded-mark bg-transparent text-ink-soft tabular-nums hover:text-ink"
						onClick={onNumberClick}
					>
						{number}.
					</EditorButton>
				</div>
			) : (
				<span
					data-slot="footnote-number"
					contentEditable={false}
					className="min-w-6 flex-none select-none tabular-nums"
				>
					{number === undefined ? null : `${number}.`}
				</span>
			)}
			<div className="wrap-anywhere min-w-0 flex-1">{children}</div>
			{readOnly || !onRemove ? null : (
				// 24px 버튼이 20px 첫 줄의 가운데에 오도록 2px 올린다. 각주마다 서는 버튼이라 가리킬 때만 빨갛다.
				<div contentEditable={false} className="-my-0.5 flex flex-none">
					<EditorButton
						data-slot="footnote-remove"
						label={removeLabel}
						look="state-layer size-6 rounded-control bg-transparent text-ink-soft hover:text-danger"
						onClick={onRemove}
					>
						<Icon icon={Trash2} size="sm" />
					</EditorButton>
				</div>
			)}
		</li>
	);
}
