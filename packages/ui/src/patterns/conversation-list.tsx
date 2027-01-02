import { Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button, ContextMenu, ContextMenuItem, Icon } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { focusRing } from "../lib/utils.ts";

// 지난 대화 목록. 에이전트 페이지의 옆 단과 Monti 창이 같이 쓴다. 한 줄이 대화 하나이고, 줄을 누르면 그 대화를 연다.

export interface ConversationListProps {
	/** 목록의 접근성 이름. */
	label: string;
	/** `ConversationListItem`들. */
	children: ReactNode;
}

/** 지난 대화 줄들을 쌓는 목록. 줄의 안쪽 여백(10px)만큼 좌우로 내어 서서, 줄의 글자가 창 · 단의 제목과 같은 세로줄에서 시작한다. */
export function ConversationList({ label, children }: ConversationListProps) {
	return (
		<ul
			data-slot="conversation-list"
			aria-label={label}
			className="m-0 -mx-2.5 flex list-none flex-col gap-0.5 p-0 font-sans"
		>
			{children}
		</ul>
	);
}

export interface ConversationListItemProps {
	/** 대화 이름. 한 줄로 줄인다. */
	title: string;
	/** 오른쪽 끝의 흐린 시각(`3시간 전`). 지우기 버튼이 보이는 동안에는 숨는다. */
	time?: ReactNode;
	/** 지금 열려 있는 대화. */
	selected?: boolean;
	onSelect: () => void;
	/** 있으면 줄을 가리키거나 키보드로 들어왔을 때 줄 끝에 지우기 버튼이 뜨고, 우클릭 메뉴에도 지우기가 선다. */
	onDelete?: () => void;
	/** 우클릭 메뉴의 글자. 버튼 이름은 앞에 대화 이름을 붙인다(`첫 대화 삭제`). */
	deleteLabel?: string;
	/** 답이 흘러드는 대화처럼 지금은 지울 수 없을 때. */
	deleteDisabled?: boolean;
}

/** 지우기 버튼은 평소 숨어 있다가 줄을 가리키거나 줄 안에 키보드 초점이 들어오면 보인다. 가리킬 수 없는 터치 화면에서는 늘 보인다. */
const REVEALED =
	"opacity-0 group-has-focus-visible/conversation:opacity-100 group-hover/conversation:opacity-100 group-data-popup-open/conversation:opacity-100 [@media(hover:none)]:opacity-100";
/** 시각은 지우기 버튼과 자리를 바꾼다. */
const AT_REST =
	"group-has-data-[slot=button]/conversation:group-has-focus-visible/conversation:opacity-0 group-has-data-[slot=button]/conversation:group-hover/conversation:opacity-0 group-has-data-[slot=button]/conversation:group-data-popup-open/conversation:opacity-0 [@media(hover:none)]:group-has-data-[slot=button]/conversation:opacity-0";

/** 대화 한 줄. */
export function ConversationListItem(inputProps: ConversationListItemProps) {
	const uiText = useUiMessages();
	const {
		title,
		time,
		selected = false,
		onSelect,
		onDelete,
		deleteLabel = uiText.delete,
		deleteDisabled = false,
	} = inputProps;

	const row = (
		<li data-slot="conversation-list-item" className="group/conversation relative flex">
			<button
				type="button"
				aria-current={selected || undefined}
				onClick={onSelect}
				className={`state-layer flex h-9 w-full min-w-0 cursor-pointer items-center gap-3 rounded-control border-0 bg-transparent px-2.5 text-start font-sans text-ink text-type-label outline-none aria-current:bg-selected aria-current:font-semibold ${focusRing}`}
			>
				<span className="min-w-0 flex-1 truncate">{title}</span>
				{time ? (
					<span
						className={`flex-none font-normal text-ink-soft text-type-caption tabular-nums transition-opacity ${AT_REST}`}
					>
						{time}
					</span>
				) : null}
			</button>
			{onDelete ? (
				<span className={`absolute inset-y-0 end-1.5 flex items-center transition-opacity ${REVEALED}`}>
					<Button
						variant="quiet"
						size="xs"
						iconOnly
						aria-label={`${title} ${deleteLabel}`}
						disabled={deleteDisabled}
						onClick={onDelete}
					>
						<Icon icon={Trash2} size="sm" />
					</Button>
				</span>
			) : null}
		</li>
	);
	if (!onDelete) return row;
	return (
		<ContextMenu trigger={row}>
			<ContextMenuItem danger disabled={deleteDisabled} onClick={onDelete}>
				<Icon icon={Trash2} size="sm" />
				{deleteLabel}
			</ContextMenuItem>
		</ContextMenu>
	);
}
