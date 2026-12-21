import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import { SOURCE_CARD, SourceCardSections } from "../components/ui/source-card.tsx";
import { Button } from "../foundation.ts";
import { useOverlayHost } from "../lib/overlay-host.tsx";
import { POPUP_POSITIONER } from "../lib/popup.ts";
import { EditorButton } from "./editor-button.tsx";

// 원문이 바뀐 블록(SourceMargin의 `outdated`)의 왼쪽 자리 단추(`바뀜`)와 그 단추가 여는 카드. index.ts로 내보내지 않는다.
// 카드는 FieldSource와 같은 세 구역(머리 · 비교 · 바닥)이다.
// 마우스로 누르면 번역 편집기의 초점을 빼앗지 않는다: 단추는 누를 때 초점을 받지 않고, 카드는 열려도 닫혀도 초점을 옮기지 않는다.

export interface OutdatedCardLabels {
	/** 원문이 바뀐 블록의 왼쪽 단추 글. 기본 `바뀜`. */
	changed: string;
	/** 카드 제목. 기본 `원문이 바뀌었어요`. */
	changedTitle: string;
	/** 카드의 `×`. 기본 `닫기`. */
	close: string;
}

interface CardText extends OutdatedCardLabels {
	confirm: string;
	copy: string;
}

interface OutdatedTriggerProps {
	/** 카드가 붙는 원문 글 칸. */
	anchor: HTMLElement | null;
	diff?: ReactNode;
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	onConfirm?: () => void;
	/** 주면 바닥의 `확인` 앞에 `원문 그대로 넣기`(`secondary`)가 선다. 누르면 콜백을 부르고 카드를 닫는다. */
	onCopy?: () => void;
	extra?: ReactNode;
	labels: CardText;
}

const TRIGGER =
	"state-layer h-6 rounded-control bg-transparent px-1.5 font-semibold text-status-changed text-type-caption data-popup-open:bg-fill";

/** 누를 때 초점을 받지 않는다. 키보드로 누르면 그대로 눌린다. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

/** `바뀜` 단추. 누르면 원문 글 칸 아래에 카드가 열린다. Escape, 바깥 누르기, `×`, `확인`, `원문 그대로 넣기`가 닫는다. */
export function OutdatedTrigger({
	anchor,
	diff,
	open: openProp,
	defaultOpen = false,
	onOpenChange,
	onConfirm,
	onCopy,
	extra,
	labels,
}: OutdatedTriggerProps) {
	const host = useOverlayHost();
	const popup = useRef<HTMLDivElement>(null);
	const [innerOpen, setInnerOpen] = useState(defaultOpen);
	const open = host.open ?? openProp ?? innerOpen;
	const setOpen = (next: boolean) => {
		if (openProp === undefined) setInnerOpen(next);
		onOpenChange?.(next);
	};
	const confirm = () => {
		onConfirm?.();
		setOpen(false);
	};
	return (
		<PopoverPrimitive.Root open={open} onOpenChange={(next) => setOpen(next)}>
			<PopoverPrimitive.Trigger
				render={
					<EditorButton named label={labels.changed} look={TRIGGER}>
						{labels.changed}
					</EditorButton>
				}
			/>
			<PopoverPrimitive.Portal container={host.container}>
				<PopoverPrimitive.Positioner
					{...POPUP_POSITIONER}
					anchor={anchor}
					side="bottom"
					align="start"
					sideOffset={6}
					className="isolate"
				>
					<PopoverPrimitive.Popup
						ref={popup}
						data-slot="source-block-card"
						data-monti-surface="popover"
						initialFocus={false}
						// 키보드로 카드 안에 들어왔을 때만 닫으면서 단추로 돌아간다. 편집기에 있던 초점은 그대로 둔다.
						finalFocus={() => popup.current?.contains(document.activeElement) ?? false}
						className={SOURCE_CARD}
					>
						<SourceCardSections
							status={labels.changedTitle}
							tone="changed"
							closeLabel={labels.close}
							onClose={() => setOpen(false)}
							onButtonMouseDown={keepFocus}
							bodySlot="source-block-diff"
							footer={
								<>
									{extra}
									{onCopy ? (
										<Button
											variant="secondary"
											size="sm"
											onMouseDown={keepFocus}
											onClick={() => {
												onCopy();
												setOpen(false);
											}}
										>
											{labels.copy}
										</Button>
									) : null}
									<Button variant="primary" size="sm" disabled={!onConfirm} onMouseDown={keepFocus} onClick={confirm}>
										{labels.confirm}
									</Button>
								</>
							}
						>
							{diff}
						</SourceCardSections>
					</PopoverPrimitive.Popup>
				</PopoverPrimitive.Positioner>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	);
}
