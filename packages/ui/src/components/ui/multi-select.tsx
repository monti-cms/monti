import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { CheckIcon, ChevronDownIcon, PlusIcon, XIcon } from "lucide-react";
import { type ReactNode, type SyntheticEvent, useRef, useState } from "react";
import { isComposingKey } from "../../lib/keyboard.ts";
import { useOverlayHost } from "../../lib/overlay-host.tsx";
import { POPUP_POSITIONER } from "../../lib/popup.ts";
import { cn, fieldGroupFocus, fieldGroupInvalid, focusRing } from "../../lib/utils.ts";
import type { FieldSize } from "./input.tsx";
import { DiffRemoved } from "./proposal.tsx";
import type { SelectOption } from "./select.tsx";

// shadcn/ui(base-nova) combobox(Combobox · Chips · Chip · Input · Popup · List · Item)와 Monti 체크박스 다중 선택.

const CREATE_SENTINEL = "\0__monti_create__";

const popupAnimation =
	"motion-safe:duration-100 ease-out data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 motion-safe:data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 motion-safe:data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95";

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
	const composingRef = useRef(false);
	const [query, setQuery] = useState("");

	const labelById = new Map(options.map((opt) => [opt.value, opt.label]));
	const rawTrimmed = query.trim();
	const trimmed = rawTrimmed.toLowerCase();
	const visibleOptions = trimmed === "" ? options : options.filter((opt) => opt.label.toLowerCase().includes(trimmed));
	const canCreate =
		Boolean(onCreateOption) && rawTrimmed !== "" && !options.some((opt) => opt.label.trim().toLowerCase() === trimmed);

	async function handleCreate() {
		if (!onCreateOption || !canCreate || creating) return;
		// 조합 중인 글자는 칸에만 먼저 들어오므로 칸의 값을 우선한다.
		const nextName = (inputRef.current?.value ?? query).trim();
		if (nextName === "") return;
		// 조합을 끝내지 않으면 만든 뒤에도 조합하던 글자가 칸에 남는다.
		if (composingRef.current) {
			inputRef.current?.blur();
			inputRef.current?.focus();
		}
		const result = await onCreateOption(nextName);
		if (result !== false) setQuery("");
	}

	const itemValues = canCreate
		? [...visibleOptions.map((opt) => opt.value), CREATE_SENTINEL]
		: visibleOptions.map((opt) => opt.value);

	// Base UI는 한글을 조합하는 동안 `onInputValueChange`를 부르지 않아, 칸의 값을 직접 읽어 검색어를 맞춘다.
	const syncQuery = (event: SyntheticEvent<HTMLInputElement>) => setQuery(event.currentTarget.value);

	// 칩(20px)과 칸 가장자리의 여백을 네 쪽 같게 두고(1px 투명 테두리 + 안쪽 여백: 보통 6 · 작은 4px), 칩 모서리 = 칸 모서리 − 그 여백으로 깎아
	// 두 곡선이 한 중심을 갖게 한다. 칩끼리 사이도 같은 여백이고, 가로 사이는 칩이 제 뒤에 갖는다(빈 입력칸 앞에 사이가 붙지 않는다). 칩이 한 줄이면 칸 높이는 다른 칸과 같은 32 · 28px다.
	const sizing =
		size === "sm"
			? {
					box: "min-h-7 rounded-control p-0.75 text-type-label",
					chips: "gap-y-1",
					chip: "me-1 max-w-[calc(100%-0.25rem)]",
				}
			: {
					box: "min-h-8 rounded-control p-1.25 text-type-menu",
					chips: "gap-y-1.5",
					chip: "me-1.5 max-w-[calc(100%-0.375rem)]",
				};
	const chipCorner = size === "sm" ? "rounded-inside-1" : "rounded-inside-1.5";

	// 고른 값이 있고 찾는 글이 없으면 입력칸은 폭 없는 커서 자리다. 칩이 줄을 꽉 채워도 빈 줄이 생기지 않고, 첫 글자를 치면 늘어난다.
	const resting = value.length > 0 && query === "";
	const inputPlaceholder =
		value.length === 0 ? (typeof placeholder === "string" ? placeholder : searchPlaceholder) : undefined;

	// 칩의 차례는 `value`의 차례를 따른다(칩 지우기가 차례로 값을 찾는다). 빼자고 한 칩은 더하자고 한 첫 칩 앞에 끼운다.
	const firstAdded = value.findIndex((id) => added.includes(id));
	const removedAt = firstAdded === -1 ? value.length : firstAdded;
	const chipBox = `inline-flex min-h-5 items-center px-label-2 text-type-label ${sizing.chip} ${chipCorner}`;
	const removedChips = removed.map((id) => (
		<span key={`removed-${id}`} data-slot="combobox-chip-removed" className={`${chipBox} bg-block/50`}>
			<span className="min-w-0 truncate">
				<DiffRemoved>{labelById.get(id) ?? id}</DiffRemoved>
			</span>
		</span>
	));

	const host = useOverlayHost();
	return (
		<ComboboxPrimitive.Root
			open={host.open}
			multiple
			items={itemValues}
			filter={null}
			value={value}
			inputValue={query}
			disabled={disabled}
			itemToStringLabel={(id) => (id === CREATE_SENTINEL ? rawTrimmed : (labelById.get(id) ?? id))}
			onInputValueChange={(next) => setQuery(next)}
			onValueChange={(next, details) => {
				if (disabled) return;
				// Base UI는 목록이 닫힌 칸에서 Escape를 누르면 고른 값을 모두 비운다. 값은 두고, 바깥 판이 닫히도록 Escape만 흘려보낸다.
				if (details.reason === "escape-key") {
					details.cancel();
					details.allowPropagation();
					return;
				}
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
					"flex w-full cursor-text items-start border border-transparent bg-fill text-left text-ink data-disabled:cursor-not-allowed data-disabled:opacity-40",
					sizing.box,
					disabled ? null : "state-layer",
					fieldGroupFocus,
					fieldGroupInvalid,
				)}
			>
				{/* 칩은 왼쪽 칸에서만 줄을 바꾸고, 여는 버튼은 첫 줄 오른쪽 끝에 남는다. */}
				<div className={`flex min-w-0 flex-1 flex-wrap items-center ${sizing.chips}`}>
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
					{/* 글이 시작하는 자리(바깥 3 + 안쪽 4px)는 빈 칸일 때 다른 입력칸의 글과 나란하다. */}
					<span data-slot="combobox-chip-input-slot" className={resting ? "relative h-5 w-0" : "flex min-w-12 flex-1"}>
						<ComboboxPrimitive.Input
							ref={inputRef}
							data-slot="combobox-chip-input"
							aria-label={ariaLabel}
							aria-invalid={invalid || undefined}
							placeholder={inputPlaceholder}
							onChange={syncQuery}
							onCompositionStart={() => {
								composingRef.current = true;
							}}
							onCompositionUpdate={syncQuery}
							onCompositionEnd={(event) => {
								composingRef.current = false;
								syncQuery(event);
							}}
							onKeyDown={(event) => {
								if (isComposingKey(event)) return;
								if (event.key === "Enter" && visibleOptions.length === 0 && canCreate) {
									event.preventDefault();
									// Base UI는 짚은 줄 없이 Enter를 누르면 목록을 닫아 적던 글까지 비운다. 만들지 못한 이름은 칸에 남아야 한다.
									event.preventBaseUIHandler();
									handleCreate();
								}
							}}
							className={cn(
								"border-0 bg-transparent font-sans text-ink text-type-menu outline-none placeholder:text-ink-soft disabled:cursor-not-allowed aria-invalid:text-danger",
								resting
									? "pointer-events-none absolute inset-y-0 start-0 w-0.5 p-0"
									: "-my-0.5 ms-0.75 h-6 min-w-0 flex-1 px-1 py-0",
							)}
						/>
					</span>
				</div>
				<ComboboxPrimitive.Trigger
					data-slot="combobox-trigger"
					aria-label={openLabel ?? ariaLabel}
					disabled={disabled}
					className="relative inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-inside-1.5 text-ink-soft outline-none after:absolute after:-inset-0.5 hover:text-ink disabled:cursor-not-allowed"
				>
					<ChevronDownIcon className="size-4" strokeWidth={1.75} />
				</ComboboxPrimitive.Trigger>
			</ComboboxPrimitive.Chips>

			<ComboboxPrimitive.Portal container={host.container}>
				<ComboboxPrimitive.Positioner
					{...POPUP_POSITIONER}
					anchor={anchorRef}
					align="start"
					sideOffset={6}
					className="isolate"
				>
					<ComboboxPrimitive.Popup
						data-slot="combobox-content"
						data-monti-surface="popover"
						className={cn(
							"relative isolate flex max-h-[min(18rem,var(--available-height))] w-(--anchor-width) min-w-45 origin-(--transform-origin) flex-col overflow-hidden rounded-around-1.5 bg-popover p-1.5 font-sans text-ink text-type-menu shadow-float outline-none",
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
