import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon, Kbd } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";

export interface ModeBarProps {
	/** 지금 상태를 한 줄로(`연결할 번역 블록을 클릭하세요`). 바뀌면 화면 읽기 프로그램이 읽는다. */
	children: ReactNode;
	/** 글 앞의 흐린 16px 아이콘(`Link2`). */
	icon?: LucideIcon;
	/** 이 상태에서 고른 것을 확정하는 단추(`연결 Enter`). 누르는 동안 본문에서 고른 글자가 풀리지 않는다. 글쇠는 부르는 쪽이 받는다. */
	action?: { label: string; shortcut?: string; onClick: () => void };
	/** 이 상태를 끝내는 `취소`. */
	onCancel: () => void;
	/** 취소 단추 글자. 기본 `취소`. */
	cancelLabel?: string;
	/** 취소 단추 뒤의 단축키 키캡(`Esc`). 글쇠는 부르는 쪽이 받는다. */
	shortcut?: string;
}

const Line = () => <span aria-hidden="true" className="h-4 w-px flex-none bg-line" />;

/**
 * 잠깐 들어간 상태(블록 잇는 중 등)를 알리고 끝내게 하는 뒤집힌 떠 있는 막대. `BulkActionBar`와 같은 판이고,
 * 자리는 `SourceSplit`의 `floatingBar`처럼 판 아래 가운데다. [아이콘] 글 | `연결 Enter` | `취소 Esc`.
 */
export function ModeBar(inputProps: ModeBarProps) {
	const uiText = useUiMessages();
	const { children, icon, action, onCancel, cancelLabel = uiText.cancel, shortcut } = inputProps;

	return (
		<div
			data-slot="mode-bar"
			data-monti-inverse=""
			className="inline-flex h-11 max-w-full items-center gap-2 rounded-around-2 ps-3.5 pe-2 font-sans font-semibold text-type-control shadow-float"
		>
			<span role="status" className="flex min-w-0 items-center gap-2">
				{icon ? <Icon icon={icon} soft /> : null}
				<span className="min-w-0 truncate">{children}</span>
			</span>
			{action ? (
				<>
					<Line />
					<Button variant="quiet" size="sm" onMouseDown={(event) => event.preventDefault()} onClick={action.onClick}>
						{action.label}
						{action.shortcut ? <Kbd>{action.shortcut}</Kbd> : null}
					</Button>
				</>
			) : null}
			<Line />
			<Button variant="quiet" size="sm" onClick={onCancel}>
				{cancelLabel}
				{shortcut ? <Kbd>{shortcut}</Kbd> : null}
			</Button>
		</div>
	);
}
