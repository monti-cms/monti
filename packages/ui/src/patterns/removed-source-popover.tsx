import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { type ReactNode, useRef, useState } from "react";
import { SOURCE_CARD, SourceCardSections } from "../components/ui/source-card.tsx";
import { Button } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { useOverlayHost } from "../lib/overlay-host.tsx";
import { POPUP_POSITIONER } from "../lib/popup.ts";

// 번역 칸에서 이어 둔 원문 블록이 지워진 번역 블록의 `원문 삭제` 단추와 그 단추가 여는 카드.
// 카드는 FieldSource · SourceMargin의 원문 카드와 같은 판과 세 구역(머리 · 몸 · 바닥)이다.
// 지워진 이전 원문은 우물 안에 `danger` 글자의 취소선으로 서고, 번역을 남길지 지울지 고르게 한다.

export interface RemovedSourcePopoverLabels {
	/** 여는 단추 글. 기본 `원문 삭제`. */
	badge: string;
	/** 카드 제목. 기본 `연결했던 원문이 삭제되었어요`. */
	title: string;
	/** 카드의 `×`. 기본 `닫기`. */
	close: string;
	/** 기본 `번역 유지`. */
	keep: string;
	/** 기본 `번역 삭제`. */
	remove: string;
}

export interface RemovedSourcePopoverProps {
	/** 지워진 이전 원문. */
	children: ReactNode;
	/** 카드가 열렸는지. 주면 바깥이 정하고, 없으면 `defaultOpen`에서 시작해 스스로 기억한다. */
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** 번역을 남긴다(부르는 쪽이 지워진 연결을 정리한다). 누르면 카드가 닫힌다. */
	onKeep: () => void;
	/** 번역 블록을 지운다. 누르면 카드가 닫힌다. */
	onRemove: () => void;
	labels?: Partial<RemovedSourcePopoverLabels>;
	/** 열릴 때 카드 안(`번역 유지`)으로 초점을 옮길지. 바로 가기가 열 때는 `false`로 두어 부른 곳의 초점을 지킨다. 기본 `true`. */
	initialFocus?: boolean;
}

/**
 * `원문 삭제`(빨간 글자 24px 단추)와, 위로 열리는 카드. 초점은 안전한 `번역 유지`에 먼저 선다.
 * `initialFocus`가 `false`면 초점을 옮기지 않고, 닫을 때도 초점이 카드 안에 있었을 때만 단추로 돌려준다.
 */
export function RemovedSourcePopover({
	children,
	open: openProp,
	defaultOpen = false,
	onOpenChange,
	onKeep,
	onRemove,
	labels,
	initialFocus = true,
}: RemovedSourcePopoverProps) {
	const uiText = useUiMessages();

	const {
		badge = uiText.sourceRemoved,
		title = uiText.sourceRemovedTitle,
		close = uiText.close,
		keep = uiText.keepTranslation,
		remove = uiText.removeTranslation,
	} = labels ?? {};
	const host = useOverlayHost();
	const keepRef = useRef<HTMLButtonElement>(null);
	const popupRef = useRef<HTMLDivElement>(null);
	const [innerOpen, setInnerOpen] = useState(defaultOpen);
	const open = host.open ?? openProp ?? innerOpen;
	const setOpen = (next: boolean) => {
		if (openProp === undefined) setInnerOpen(next);
		onOpenChange?.(next);
	};
	const act = (callback: () => void) => () => {
		callback();
		setOpen(false);
	};
	return (
		<PopoverPrimitive.Root open={open} onOpenChange={(next) => setOpen(next)}>
			<PopoverPrimitive.Trigger
				render={
					<Button variant="danger" size="xs">
						{badge}
					</Button>
				}
			/>
			<PopoverPrimitive.Portal container={host.container}>
				<PopoverPrimitive.Positioner {...POPUP_POSITIONER} side="top" align="start" sideOffset={6} className="isolate">
					<PopoverPrimitive.Popup
						ref={popupRef}
						data-slot="removed-source-card"
						data-monti-surface="popover"
						// 머리의 `×`나 `번역 삭제`가 아니라 안전한 `번역 유지`에 먼저 선다.
						initialFocus={initialFocus ? keepRef : false}
						// 초점이 카드 안에 있었거나 갈 곳이 없을 때만 단추로 돌려준다. 바깥(바로 가기 단추)에 있던 초점은 그대로 둔다.
						finalFocus={() => {
							const active = document.activeElement;
							return active === null || active === document.body || (popupRef.current?.contains(active) ?? false);
						}}
						className={SOURCE_CARD}
					>
						<SourceCardSections
							status={title}
							tone="danger"
							closeLabel={close}
							onClose={() => setOpen(false)}
							bodySlot="removed-source-body"
							footer={
								<>
									<Button ref={keepRef} variant="secondary" size="sm" onClick={act(onKeep)}>
										{keep}
									</Button>
									<Button variant="danger" size="sm" onClick={act(onRemove)}>
										{remove}
									</Button>
								</>
							}
						>
							<div data-slot="removed-source" className="wrap-anywhere text-danger text-type-body line-through">
								{children}
							</div>
						</SourceCardSections>
					</PopoverPrimitive.Popup>
				</PopoverPrimitive.Positioner>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	);
}
