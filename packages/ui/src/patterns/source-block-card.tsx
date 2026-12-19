import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { X } from "lucide-react";
import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import { Button, Icon, Tooltip } from "../foundation.ts";
import { useOverlayHost } from "../lib/overlay-host.tsx";
import { POPUP_POSITIONER } from "../lib/popup.ts";
import { EditorButton } from "./editor-button.tsx";

// 원문이 바뀐 블록(SourceBlock의 `outdated`)의 왼쪽 자리 단추(`바뀜` · `삭제됨`)와 그 단추가 여는 카드. index.ts로 내보내지 않는다.
// 마우스로 누르면 번역 편집기의 초점을 빼앗지 않는다: 단추는 누를 때 초점을 받지 않고, 카드는 열려도 닫혀도 초점을 옮기지 않는다.

export interface OutdatedCardLabels {
	/** 원문이 바뀐 블록의 왼쪽 단추 글. 기본 `바뀜`. */
	changed: string;
	/** 연결했던 번역 블록이 지워진 블록의 왼쪽 단추 글. 기본 `삭제됨`. */
	missing: string;
	/** 카드 제목. 기본 `원문이 바뀌었어요`. */
	changedTitle: string;
	/** 기본 `연결했던 번역이 삭제되었어요`. */
	missingTitle: string;
	/** 카드의 `×`. 기본 `닫기`. */
	close: string;
	/** 연결할 번역 블록이 없을 때 `다시 연결`의 이유 안내. 기본 `번역 본문에 커서를 두면 연결할 수 있어요`. */
	relinkDisabled?: string;
}

interface CardText extends OutdatedCardLabels {
	confirm: string;
	relink: string;
	excluded: string;
}

interface OutdatedTriggerProps {
	reason: "changed" | "missing";
	/** 카드가 붙는 원문 글 칸. */
	anchor: HTMLElement | null;
	diff?: ReactNode;
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	onConfirm?: () => void;
	onLink?: () => void;
	linkTarget?: string;
	onExclude?: () => void;
	extra?: ReactNode;
	labels: CardText;
}

const TRIGGER =
	"state-layer h-6 rounded-control bg-transparent px-1.5 font-semibold text-status-changed text-type-caption data-popup-open:bg-fill";

/** 누를 때 초점을 받지 않는다. 키보드로 누르면 그대로 눌린다. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

/** `바뀜` · `삭제됨` 단추. 누르면 원문 글 칸 아래에 카드가 열린다. Escape, 바깥 누르기, `×`, 카드의 동작이 닫는다. */
export function OutdatedTrigger({
	reason,
	anchor,
	diff,
	open: openProp,
	defaultOpen = false,
	onOpenChange,
	onConfirm,
	onLink,
	linkTarget,
	onExclude,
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
	const act = (callback: (() => void) | undefined) => () => {
		callback?.();
		setOpen(false);
	};
	const missing = reason === "missing";
	const label = missing ? labels.missing : labels.changed;
	return (
		<PopoverPrimitive.Root open={open} onOpenChange={(next) => setOpen(next)}>
			<PopoverPrimitive.Trigger
				render={
					<EditorButton named label={label} look={TRIGGER}>
						{label}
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
						className="data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 flex w-88 max-w-(--available-width) origin-(--transform-origin) flex-col gap-2.5 rounded-around-3 bg-popover p-3 font-sans text-ink shadow-float outline-hidden duration-100 ease-out data-closed:animate-out data-open:animate-in motion-reduce:animate-none"
					>
						<div className="flex items-center gap-2">
							<PopoverPrimitive.Title className="min-w-0 flex-1 font-semibold text-status-changed text-type-label">
								{missing ? labels.missingTitle : labels.changedTitle}
							</PopoverPrimitive.Title>
							<Button
								variant="quiet"
								size="xs"
								iconOnly
								aria-label={labels.close}
								onMouseDown={keepFocus}
								onClick={() => setOpen(false)}
							>
								<Icon icon={X} />
							</Button>
						</div>
						{!missing && diff != null ? (
							<div data-slot="source-block-diff" className="rounded-control bg-fill p-2.5 text-ink text-type-body">
								{diff}
							</div>
						) : null}
						<div className="flex items-center justify-end gap-1.5">
							{extra}
							{missing ? (
								<>
									{onExclude ? (
										<Button variant="quiet" size="sm" onMouseDown={keepFocus} onClick={act(onExclude)}>
											{labels.excluded}
										</Button>
									) : null}
									<Tooltip
										label={
											onLink
												? linkTarget
													? `${labels.relink}: ${linkTarget}`
													: labels.relink
												: (labels.relinkDisabled ?? "번역 본문에 커서를 두면 연결할 수 있어요")
										}
									>
										<span className="inline-flex">
											<Button
												variant="primary"
												size="sm"
												disabled={!onLink}
												onMouseDown={keepFocus}
												onClick={act(onLink)}
											>
												{labels.relink}
											</Button>
										</span>
									</Tooltip>
								</>
							) : (
								<Button
									variant="primary"
									size="sm"
									disabled={!onConfirm}
									onMouseDown={keepFocus}
									onClick={act(onConfirm)}
								>
									{labels.confirm}
								</Button>
							)}
						</div>
					</PopoverPrimitive.Popup>
				</PopoverPrimitive.Positioner>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	);
}
