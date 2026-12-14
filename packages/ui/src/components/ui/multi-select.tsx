import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { CheckIcon, ChevronDownIcon, PlusIcon, XIcon } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { cn, fieldGroupFocus, focusRing } from "../../lib/utils.ts";
import type { FieldSize } from "./input.tsx";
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

	const sizing =
		size === "lg"
			? "min-h-10 rounded-xl py-1.5 ps-2.5 pe-2 text-type-body"
			: size === "sm"
				? "min-h-7 rounded-md py-0.5 ps-1.5 pe-1 text-type-label"
				: "min-h-8 rounded-lg py-1 ps-2 pe-1.5 text-type-menu";

	const inputPlaceholder =
		value.length === 0 ? (typeof placeholder === "string" ? placeholder : searchPlaceholder) : undefined;

	return (
		<ComboboxPrimitive.Root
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
				data-invalid={invalid || undefined}
				onClick={(event) => {
					if (disabled) return;
					if ((event.target as HTMLElement).closest("button")) return;
					inputRef.current?.focus();
				}}
				className={cn(
					"flex w-full cursor-text flex-wrap items-center gap-1 border border-transparent bg-fill text-left text-ink transition-colors hover:not-data-disabled:not-has-focus-visible:bg-fill-hover data-disabled:cursor-not-allowed data-invalid:bg-danger-soft data-disabled:opacity-40 data-invalid:ring-[length:var(--monti-stroke-control)] data-invalid:ring-danger data-invalid:ring-inset",
					sizing,
					fieldGroupFocus,
				)}
			>
				{value.map((id) => {
					const label = labelById.get(id) ?? id;
					return (
						<ComboboxPrimitive.Chip
							key={id}
							data-slot="combobox-chip"
							className="inline-flex min-h-6 max-w-full items-center gap-1 rounded-md border border-border bg-surface-subtle ps-2 pe-1 text-ink text-type-label"
						>
							<span className="min-w-0 truncate">{label}</span>
							{disabled ? null : (
								<ComboboxPrimitive.ChipRemove
									data-slot="combobox-chip-remove"
									aria-label={removeLabel ? removeLabel(label) : label}
									className={cn(
										"inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted hover:bg-fill hover:text-ink",
										focusRing,
									)}
								>
									<XIcon className="size-3" strokeWidth={2} />
								</ComboboxPrimitive.ChipRemove>
							)}
						</ComboboxPrimitive.Chip>
					);
				})}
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
					className="min-w-12 flex-1 border-0 bg-transparent px-1 py-0.5 font-sans text-ink text-type-menu outline-none placeholder:text-muted disabled:cursor-not-allowed"
				/>
				<ComboboxPrimitive.Trigger
					data-slot="combobox-trigger"
					aria-label={openLabel ?? ariaLabel}
					disabled={disabled}
					className="ml-auto inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted outline-none hover:text-ink disabled:cursor-not-allowed"
				>
					<ChevronDownIcon className="size-4" strokeWidth={1.75} />
				</ComboboxPrimitive.Trigger>
			</ComboboxPrimitive.Chips>

			<ComboboxPrimitive.Portal>
				<ComboboxPrimitive.Positioner anchor={anchorRef} align="start" sideOffset={6} className="isolate z-50">
					<ComboboxPrimitive.Popup
						data-slot="combobox-content"
						data-monti-level="2"
						className={cn(
							"relative isolate z-50 flex max-h-[min(18rem,var(--available-height))] w-(--anchor-width) min-w-45 origin-(--transform-origin) flex-col overflow-hidden rounded-2xl border border-border bg-surface-2 p-1.5 font-sans text-ink text-type-menu shadow-2 outline-none",
							popupAnimation,
						)}
					>
						<ComboboxPrimitive.List
							data-slot="combobox-list"
							aria-label={ariaLabel}
							className="flex max-h-60 flex-col gap-0.5 overflow-y-auto overflow-x-hidden outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
						>
							{visibleOptions.length === 0 && !canCreate ? (
								<div className="px-2.5 py-2 text-muted text-type-label">{emptyLabel}</div>
							) : (
								visibleOptions.map((option) => (
									<ComboboxPrimitive.Item
										key={option.value}
										value={option.value}
										data-slot="combobox-item"
										className="group/combobox-item relative flex h-8.5 w-full shrink-0 cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 text-left outline-hidden transition-colors data-disabled:pointer-events-none data-highlighted:bg-fill data-disabled:opacity-40"
									>
										<span
											aria-hidden="true"
											className="flex size-4 shrink-0 items-center justify-center rounded-sm border-[length:var(--monti-stroke-control)] border-control-ring bg-surface-1 text-on-primary transition-colors group-data-selected/combobox-item:border-primary group-data-selected/combobox-item:bg-primary"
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
								<div className={cn(visibleOptions.length > 0 && "mt-1 border-divider border-t pt-1")}>
									<ComboboxPrimitive.Item
										value={CREATE_SENTINEL}
										disabled={creating}
										data-slot="combobox-create-item"
										className="flex h-8.5 w-full shrink-0 cursor-pointer select-none items-center gap-2 rounded-lg px-2.5 text-left font-medium text-primary text-type-menu outline-hidden transition-colors data-disabled:pointer-events-none data-highlighted:bg-fill data-disabled:opacity-40"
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
