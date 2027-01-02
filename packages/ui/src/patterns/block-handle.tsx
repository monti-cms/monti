import { GripVertical, Plus } from "lucide-react";
import type { MouseEvent, PointerEvent, ReactElement } from "react";
import { Icon } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { EditorButton } from "./editor-button.tsx";

const HANDLE =
	"state-layer size-6 rounded-mark bg-transparent text-ink-soft hover:text-ink aria-expanded:text-ink data-active:bg-selected data-active:text-ink";

export interface BlockHandleProps {
	/** `+` 버튼의 이름. */
	addLabel?: string;
	/** 손잡이의 이름. */
	gripLabel?: string;
	/** 이 블록 아래에 새 블록을 넣는다. */
	onAdd: (event: MouseEvent<HTMLButtonElement>) => void;
	/** 손잡이를 누른 순간. 편집기가 여기서 끌기를 시작한다. */
	onGripPointerDown?: (event: PointerEvent<HTMLButtonElement>) => void;
	/** 손잡이를 메뉴 버튼으로 감싼다: `gripTrigger={(grip) => <Menu trigger={grip}>…</Menu>}`. 메뉴는 떼었을 때 열려 끌기와 부딪치지 않는다. */
	gripTrigger?: (grip: ReactElement) => ReactElement;
	/** 이 블록을 끌고 있거나 메뉴를 바깥에서 열었을 때처럼, 손잡이를 눌린 모습으로 둔다. */
	active?: boolean;
}

/** 블록 왼쪽 여백의 `+`와 손잡이 한 쌍. `Anchored place="block-left"`에 담아 블록 첫 줄에 맞춘다. */
export function BlockHandle(inputProps: BlockHandleProps) {
	const uiText = useUiMessages();
	const {
		addLabel = uiText.addBlock,
		gripLabel = uiText.moveBlock,
		onAdd,
		onGripPointerDown,
		gripTrigger,
		active = false,
	} = inputProps;

	const grip = (
		<EditorButton
			data-slot="block-handle-grip"
			data-active={active || undefined}
			label={gripLabel}
			look={`${HANDLE} touch-none active:cursor-grabbing`}
			onGrab={(event) => onGripPointerDown?.(event)}
		>
			<Icon icon={GripVertical} />
		</EditorButton>
	);
	return (
		<div data-slot="block-handle" data-monti-surface="block" className="flex">
			<EditorButton data-slot="block-handle-add" label={addLabel} look={HANDLE} onClick={onAdd}>
				<Icon icon={Plus} />
			</EditorButton>
			{gripTrigger ? gripTrigger(grip) : grip}
		</div>
	);
}

/** 끄는 블록이 놓일 자리를 알리는 2px 선. 담은 상자의 너비를 채운다(`Anchored place="over-box"`). */
export function DropLine() {
	return (
		<div
			data-slot="drop-line"
			aria-hidden="true"
			className="pointer-events-none relative h-0.5 w-full rounded-full bg-primary"
		>
			<span className="absolute top-1/2 right-full size-2 -translate-y-1/2 rounded-full border-2 border-primary bg-block" />
		</div>
	);
}

export interface HeldBlockProps {
	/** 블록 종류(`문단`, `이미지`). */
	kind: string;
	/** 블록의 글이나 파일 이름. 길면 끝을 줄인다. */
	text?: string;
}

/** 끄는 동안 포인터 곁을 따라다니는 블록 조각. 포인터 자리를 `spot`으로 준 `Anchored place="below-start"`에 담는다. */
export function HeldBlock({ kind, text }: HeldBlockProps) {
	return (
		<div
			data-slot="held-block"
			data-monti-surface="popover"
			aria-hidden="true"
			className="pointer-events-none flex h-8 w-max max-w-72 items-center gap-2 rounded-control bg-popover px-3 font-sans text-ink text-type-control shadow-float"
		>
			<span className="flex-none text-ink-soft text-type-label">{kind}</span>
			{text ? <span className="min-w-0 truncate">{text}</span> : null}
		</div>
	);
}
