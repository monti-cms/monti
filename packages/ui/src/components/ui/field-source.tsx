import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { Field as FieldPrimitive } from "@base-ui/react/field";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { X } from "lucide-react";
import { type ReactNode, use, useState } from "react";
import { useOverlayHost } from "../../lib/overlay-host.tsx";
import { POPUP_POSITIONER } from "../../lib/popup.ts";
import { cn } from "../../lib/utils.ts";
import { FieldMarkId } from "./ai-mark.tsx";
import { Button, buttonVariants } from "./button.tsx";

// 번역 칸의 원문 값과 상태. 컨트롤 바로 아래에 선다. 확인한 칸(`seen`)에는 부르는 쪽이 그리지 않는다.
// 평소에는 현재 원문만 최대 2줄로 조용히 보이고, `outdated`에서 `diff`를 주면 `바뀜` 단추를 눌러 비교 카드를 연다.
// Field 안에서는 원문 값이 컨트롤의 설명(aria-describedby)으로 읽힌다. Field 밖(스위치 줄 · 파일 칸 아래)에서는 그냥 묶음이다.

export interface FieldSourceLabels {
	/** 첫 줄 이름. 기본 `원문`. */
	source: string;
	/** 단추 글자. 기본 `확인`. */
	confirm: string;
	/** 원문이 바뀌었을 때 이름 옆 단추 · 글. 기본 `바뀜`. */
	changed: string;
	/** 비교 카드 제목. 기본 `원문이 바뀌었어요`. */
	changedTitle: string;
	/** 비교 카드의 `×`. 기본 `닫기`. */
	close: string;
}

export interface FieldSourceProps {
	/** 아직 확인하지 않은 칸(`unseen`)이나 확인한 뒤 원문이 바뀐 칸(`outdated`). */
	state: "unseen" | "outdated";
	/** 지금 원문 값. 평소에는 2줄까지 조용히 보인다. */
	children: ReactNode;
	/** 원문이 바뀐 칸의 비교(SourceDiff). 주면 `바뀜` 단추를 눌렀을 때 떠 있는 카드 안에 보인다. */
	diff?: ReactNode;
	/** 비교 카드가 열렸는지. 주면 바깥이 정하고, 없으면 `defaultOpen`에서 시작해 스스로 기억한다. */
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** 비교 카드가 열리는 쪽. 글 설정 같은 오른쪽 패널에서는 아래 칸을 가리지 않게 `left`(기본)로 연다. */
	cardSide?: "left" | "bottom";
	onConfirm: () => void;
	/** 칸 이름. 단추의 접근성 이름에 붙는다(`요약 확인` · `요약 바뀜`). */
	name?: string;
	/** `확인` 뒤에 붙는 단추(나중에 AI). */
	extra?: ReactNode;
	disabled?: boolean;
	labels?: Partial<FieldSourceLabels>;
}

/**
 * 원문 한 줄과 지금 원문 값(최대 2줄). 원문이 바뀌었고 `diff`가 있으면 `바뀜` 단추로 비교 카드를 연다.
 * `확인`은 흐린 바탕 없는 단추이고 `Field`의 `trail` 단추와 같이 칸 끝 안에 맞춰 선다.
 */
export function FieldSource({
	state,
	children,
	diff,
	open,
	defaultOpen,
	onOpenChange,
	cardSide = "left",
	onConfirm,
	name,
	extra,
	disabled = false,
	labels,
}: FieldSourceProps) {
	const {
		source = "원문",
		confirm = "확인",
		changed = "바뀜",
		changedTitle = "원문이 바뀌었어요",
		close = "닫기",
	} = labels ?? {};
	const outdated = state === "outdated";
	const inField = use(FieldMarkId) !== undefined;
	const hasCard = outdated && diff != null;
	const described = (
		<>
			<span className="col-start-1 row-start-1 flex min-w-0 items-center gap-1.5">
				<span className="font-semibold text-ink-soft text-type-label">{source}</span>
				{outdated && !hasCard ? (
					<span className="font-semibold text-status-changed text-type-caption">{changed}</span>
				) : null}
			</span>
			<div
				data-slot="field-source-value"
				className="wrap-anywhere col-span-2 row-start-2 line-clamp-2 min-w-0 text-ink-soft text-type-caption leading-relaxed"
			>
				{children}
			</div>
		</>
	);
	return (
		<div
			data-slot="field-source"
			data-state={state}
			className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 font-sans"
		>
			{inField ? (
				<FieldPrimitive.Description data-slot="field-source-description" render={<div />} className="contents">
					{described}
				</FieldPrimitive.Description>
			) : (
				<div className="contents">{described}</div>
			)}
			<div className="col-start-2 row-start-1 flex items-center gap-1">
				{hasCard ? (
					<FieldSourceDiffCard
						diff={diff}
						open={open}
						defaultOpen={defaultOpen}
						onOpenChange={onOpenChange}
						side={cardSide}
						name={name}
						disabled={disabled}
						extra={extra}
						onConfirm={onConfirm}
						labels={{ changed, changedTitle, close, confirm }}
					/>
				) : (
					<>
						<ButtonPrimitive
							type="button"
							data-slot="field-source-confirm"
							aria-label={name ? `${name} ${confirm}` : undefined}
							disabled={disabled}
							onClick={onConfirm}
							className={cn(buttonVariants({ variant: "quiet", size: "xs" }), "text-ink")}
						>
							{confirm}
						</ButtonPrimitive>
						{extra}
					</>
				)}
			</div>
		</div>
	);
}

interface FieldSourceDiffCardProps {
	diff: ReactNode;
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	side: "left" | "bottom";
	name?: string;
	disabled: boolean;
	extra?: ReactNode;
	onConfirm: () => void;
	labels: Pick<FieldSourceLabels, "changed" | "changedTitle" | "close" | "confirm">;
}

function FieldSourceDiffCard({
	diff,
	open: openProp,
	defaultOpen = false,
	onOpenChange,
	side,
	name,
	disabled,
	extra,
	onConfirm,
	labels,
}: FieldSourceDiffCardProps) {
	const host = useOverlayHost();
	const [innerOpen, setInnerOpen] = useState(defaultOpen);
	const open = host.open ?? openProp ?? innerOpen;
	const setOpen = (next: boolean) => {
		if (openProp === undefined) setInnerOpen(next);
		onOpenChange?.(next);
	};
	return (
		<PopoverPrimitive.Root open={open} onOpenChange={(next) => setOpen(next)}>
			<PopoverPrimitive.Trigger
				render={
					<ButtonPrimitive
						type="button"
						data-slot="field-source-changed"
						aria-label={name ? `${name} ${labels.changed}` : labels.changed}
						className="state-layer h-6 cursor-pointer rounded-control bg-transparent px-1.5 font-semibold text-status-changed text-type-caption outline-none focus-visible:outline-1 focus-visible:outline-focus data-popup-open:bg-fill"
					>
						{labels.changed}
					</ButtonPrimitive>
				}
			/>
			<PopoverPrimitive.Portal container={host.container}>
				<PopoverPrimitive.Positioner
					{...POPUP_POSITIONER}
					side={side}
					align="start"
					sideOffset={10}
					className="isolate"
				>
					<PopoverPrimitive.Popup
						data-slot="field-source-card"
						data-monti-surface="popover"
						className="data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 flex w-88 max-w-(--available-width) origin-(--transform-origin) flex-col gap-2.5 rounded-around-3 bg-popover p-3 font-sans text-ink shadow-float outline-hidden duration-100 ease-out data-closed:animate-out data-open:animate-in motion-reduce:animate-none"
					>
						<div className="flex items-center gap-2">
							<PopoverPrimitive.Title className="min-w-0 flex-1 font-semibold text-status-changed text-type-label">
								{labels.changedTitle}
							</PopoverPrimitive.Title>
							<Button variant="quiet" size="xs" iconOnly aria-label={labels.close} onClick={() => setOpen(false)}>
								<X className="size-4" strokeWidth={1.75} aria-hidden="true" />
							</Button>
						</div>
						<div
							data-slot="field-source-diff"
							className="wrap-anywhere max-h-56 overflow-y-auto rounded-control bg-fill p-2.5 text-ink text-type-body leading-relaxed"
						>
							{diff}
						</div>
						<div className="flex items-center justify-end gap-1.5">
							{extra}
							<Button
								variant="primary"
								size="sm"
								disabled={disabled}
								onClick={() => {
									onConfirm();
									setOpen(false);
								}}
							>
								{labels.confirm}
							</Button>
						</div>
					</PopoverPrimitive.Popup>
				</PopoverPrimitive.Positioner>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	);
}
