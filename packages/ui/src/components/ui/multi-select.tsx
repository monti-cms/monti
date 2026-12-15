import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { CheckIcon, ChevronDownIcon, PlusIcon, XIcon } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { useSheetOverlay } from "../../lib/sheet-overlay.tsx";
import { cn, fieldGroupFocus, fieldGroupInvalid, focusRing } from "../../lib/utils.ts";
import type { FieldSize } from "./input.tsx";
import { DiffRemoved } from "./proposal.tsx";
import type { SelectOption } from "./select.tsx";

// shadcn/ui(base-nova) combobox(Combobox · Chips · Chip · Input · Popup · List · Item)와 Monti 체크박스 다중 선택.

const CREATE_SENTINEL = "\0__monti_create__";

const popupAnimation =
	"duration-100 ease-out data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-reduce:animate-none";

export interface MultiSelectProps {
	options: readonly SelectOption[];
	value: readonly string[];
	onValueChange: (next: string[]) => void;
	placeholder?: ReactNode;
	searchPlaceholder?: string;
	emptyLabel?: ReactNode;
	removeLabel?: (label: string) => string;
	openLabel?: string;
	/** 목록에 없는 새 값을 바로 만들 때. false를 반환하면 입력한 검색어를 유지한다. */
	onCreateOption?: (label: string) => undefined | boolean | Promise<undefined | boolean>;
	createLabel?: (label: string) => string;
	creating?: boolean;
	size?: FieldSize;
	disabled?: boolean;
	invalid?: boolean;
	/** Monti가 더하자고 한 값. `value` 안에 함께 준다. 빨간 칩에 `+`가 붙고 지우기 버튼은 없다. */
	added?: readonly string[];
	/** Monti가 빼자고 한 값. `value`에는 없고, 남는 값 뒤에 취소선을 그은 흐린 칩으로 선다. */
	removed?: readonly string[];
	"aria-label"?: string;
}

/**
 * 목록에서 여러 개를 고르는 Combobox(shadcn base-nova).
 * 고른 값은 칸 안에 칩으로 쌓이고, 같은 칸에서 바로 입력해 필터링하거나 새 값을 만들며,
 * 펼쳐진 목록은 Monti 체크박스로 다중 선택한다.
 */
export function MultiSelect({
	options,
	value,
	onValueChange,
	placeholder,
	searchPlaceholder,
	emptyLabel,
	removeLabel,
	openLabel,
	onCreateOption,
	createLabel,
	creating = false,
	size = "md",
	disabled = false,
	invalid = false,
	added = [],
	removed = [],
	"aria-label": ariaLabel,
}: MultiSelectProps) {
	const anchorRef = useRef<HTMLDivElement | null>(null);
	const inputRef = useRef<HTMLInputElement | null>(null);
	const [query, setQuery] = useState("");

	const labelById = new Map(options.map((opt) => [opt.value, opt.label]));
	const rawTrimmed = query.trim();
	const trimmed = rawTrimmed.toLowerCase();
	const visibleOptions = trimmed === "" ? options : options.filter((opt) => opt.label.toLowerCase().includes(trimmed));
	const canCreate =
		Boolean(onCreateOption) && rawTrimmed !== "" && !options.some((opt) => opt.label.trim().toLowerCase() === trimmed);

	async function handleCreate() {
		if (!onCreateOption || !canCreate || creating) return;
		const nextName = rawTrimmed;
		const result = await onCreateOption(nextName);
		if (result !== false) setQuery("");
	}

	const itemValues = canCreate
		? [...visibleOptions.map((opt) => opt.value), CREATE_SENTINEL]
		: visibleOptions.map((opt) => opt.value);

	// 칩(20px)과 칸 가장자리의 여백을 네 쪽 같게 두고(1px 투명 테두리 + 안쪽 여백: 보통 6 · 작은 4px), 칩 모서리 = 칸 모서리 − 그 여백으로 깎아
	// 두 곡선이 한 중심을 갖게 한다. 칩끼리 사이도 같은 여백이다. 칩이 한 줄이면 칸 높이는 다른 칸과 같은 32 · 28px다.
	const sizing =
		size === "sm"
			? "min-h-7 rounded-control gap-1 p-0.75 text-type-label"
			: "min-h-8 rounded-control gap-1.5 p-1.25 text-type-menu";
	const chipCorner = size === "sm" ? "rounded-inside-1" : "rounded-inside-1.5";

	const inputPlaceholder =
		value.length === 0 ? (typeof placeholder === "string" ? placeholder : searchPlaceholder) : undefined;

	// 칩의 차례는 `value`의 차례를 따른다(칩 지우기가 차례로 값을 찾는다). 빼자고 한 칩은 더하자고 한 첫 칩 앞에 끼운다.
	const firstAdded = value.findIndex((id) => added.includes(id));
	const removedAt = firstAdded === -1 ? value.length : firstAdded;
	const chipBox = `inline-flex min-h-5 max-w-full items-center px-label-2 text-type-label ${chipCorner}`;
	const removedChips = removed.map((id) => (
		<span key={`removed-${id}`} data-slot="combobox-chip-removed" className={`${chipBox} bg-block/50`}>
			<span className="min-w-0 truncate">
				<DiffRemoved>{labelById.get(id) ?? id}</DiffRemoved>
			</span>
		</span>
	));

	const sheet = useSheetOverlay();
	return (
		<ComboboxPrimitive.Root
			open={sheet?.open}
			multiple
			items={itemValues}
			filter={null}
			value={value}
			inputValue={query}
			disabled={disabled}
			itemToStringLabel={(id) => (id === CREATE_SENTINEL ? rawTrimmed : (labelById.get(id) ?? id))}
			onInputValueChange={(next) => setQuery(next)}
			onValueChange={(next) => {
				if (disabled) return;
				if (next.includes(CREATE_SENTINEL)) {
					handleCreate();
					return;
				}
				onValueChange([...next]);
			}}
			onOpenChange={(nextOpen) => {
				if (!nextOpen) setQuery("");
			}}
		>
			<ComboboxPrimitive.Chips
				ref={anchorRef}
				data-slot="combobox-chips"
				data-size={size}
				data-disabled={disabled || undefined}
				onClick={(event) => {
					if (disabled) return;
					if ((event.target as HTMLElement).closest("button")) return;
					inputRef.current?.focus();
				}}
				className={cn(
					"flex w-full cursor-text flex-wrap items-center border border-transparent bg-fill text-left text-ink data-disabled:cursor-not-allowed data-disabled:opacity-40",
					sizing,
					disabled ? null : "state-layer",
					fieldGroupFocus,
					fieldGroupInvalid,
				)}
			>
				{value.flatMap((id, index) => {
					const label = labelById.get(id) ?? id;
					const isAdded = added.includes(id);
					return [
						...(index === removedAt ? removedChips : []),
						// 칩은 채운 칸(fill) 위에 서므로 한 단계 아래 면(block)으로 칠한다. 칸이 hover로 짙어져도 칩이 묻히지 않는다.
						<ComboboxPrimitive.Chip
							key={id}
							data-slot="combobox-chip"
							data-added={isAdded || undefined}
							className={`${chipBox} ${isAdded ? "bg-ai-fill text-ai-text" : "bg-block text-ink"}`}
						>
							{isAdded ? <PlusIcon aria-hidden="true" className="size-3 shrink-0" strokeWidth={2} /> : null}
							<span className="min-w-0 truncate">{label}</span>
							{disabled || isAdded ? null : (
								<ComboboxPrimitive.ChipRemove
									data-slot="combobox-chip-remove"
									aria-label={removeLabel ? removeLabel(label) : label}
									className={cn(
										"state-layer -ms-1 -me-1.5 inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-mark text-ink-soft hover:text-ink",
										focusRing,
									)}
								>
									<XIcon className="size-3" strokeWidth={2} />
								</ComboboxPrimitive.ChipRemove>
							)}
						</ComboboxPrimitive.Chip>,
					];
				})}
				{removedAt === value.length ? removedChips : null}
				<ComboboxPrimitive.Input
					ref={inputRef}
					data-slot="combobox-chip-input"
					aria-label={ariaLabel}
					aria-invalid={invalid || undefined}
					placeholder={inputPlaceholder}
					onKeyDown={(event) => {
						if (event.nativeEvent.isComposing || event.keyCode === 229) return;
						if (event.key === "Enter" && visibleOptions.length === 0 && canCreate) {
							event.preventDefault();
							handleCreate();
						}
					}}
					className="-my-0.5 h-6 min-w-12 flex-1 border-0 bg-transparent py-0 ps-1.75 pe-1 font-sans text-ink text-type-menu outline-none placeholder:text-ink-soft disabled:cursor-not-allowed aria-invalid:text-danger"
				/>
				<ComboboxPrimitive.Trigger
					data-slot="combobox-trigger"
					aria-label={openLabel ?? ariaLabel}
					disabled={disabled}
					className="relative ml-auto inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-inside-1.5 text-ink-soft outline-none after:absolute after:-inset-0.5 hover:text-ink disabled:cursor-not-allowed"
				>
					<ChevronDownIcon className="size-4" strokeWidth={1.75} />
				</ComboboxPrimitive.Trigger>
			</ComboboxPrimitive.Chips>

			<ComboboxPrimitive.Portal container={sheet?.container}>
				<ComboboxPrimitive.Positioner anchor={anchorRef} align="start" sideOffset={6} className="isolate z-50">
					<ComboboxPrimitive.Popup
						data-slot="combobox-content"
						data-monti-surface="popover"
						className={cn(
							"relative isolate z-50 flex max-h-[min(18rem,var(--available-height))] w-(--anchor-width) min-w-45 origin-(--transform-origin) flex-col overflow-hidden rounded-around-1.5 bg-popover p-1.5 font-sans text-ink text-type-menu shadow-float outline-none",
							popupAnimation,
						)}
					>
						<ComboboxPrimitive.List
							data-slot="combobox-list"
							aria-label={ariaLabel}
							className="flex max-h-60 flex-col gap-0.5 overflow-y-auto overflow-x-hidden outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
						>
							{visibleOptions.length === 0 && !canCreate ? (
								<div className="px-2.5 py-2 text-ink-soft text-type-label">{emptyLabel}</div>
							) : (
								visibleOptions.map((option) => (
									<ComboboxPrimitive.Item
										key={option.value}
										value={option.value}
										data-slot="combobox-item"
										className="group/combobox-item state-layer relative flex h-8.5 w-full shrink-0 cursor-pointer select-none items-center gap-2.5 rounded-control px-2.5 text-left outline-hidden data-disabled:pointer-events-none data-disabled:opacity-40"
									>
										<span
											aria-hidden="true"
											className="flex size-4 shrink-0 items-center justify-center rounded-mark border-[length:var(--monti-stroke-control)] border-line-strong bg-block text-on-primary transition-colors group-data-selected/combobox-item:border-primary group-data-selected/combobox-item:bg-primary"
										>
											<ComboboxPrimitive.ItemIndicator
												keepMounted={false}
												className="grid place-content-center text-current [&>svg]:size-3"
											>
												<CheckIcon strokeWidth={2.75} />
											</ComboboxPrimitive.ItemIndicator>
										</span>
										<span className="min-w-0 flex-1 truncate">{option.label}</span>
									</ComboboxPrimitive.Item>
								))
							)}
							{canCreate ? (
								<div className={cn(visibleOptions.length > 0 && "mt-1 border-line-soft border-t pt-1")}>
									<ComboboxPrimitive.Item
										value={CREATE_SENTINEL}
										disabled={creating}
										data-slot="combobox-create-item"
										className="state-layer flex h-8.5 w-full shrink-0 cursor-pointer select-none items-center gap-2 rounded-control px-2.5 text-left font-medium text-ink text-type-menu outline-hidden data-disabled:pointer-events-none data-disabled:opacity-40"
									>
										<PlusIcon className="size-3.5 shrink-0" strokeWidth={2} />
										<span className="min-w-0 flex-1 truncate">
											{createLabel ? createLabel(rawTrimmed) : rawTrimmed}
										</span>
									</ComboboxPrimitive.Item>
								</div>
							) : null}
						</ComboboxPrimitive.List>
					</ComboboxPrimitive.Popup>
				</ComboboxPrimitive.Positioner>
			</ComboboxPrimitive.Portal>
		</ComboboxPrimitive.Root>
	);
}
