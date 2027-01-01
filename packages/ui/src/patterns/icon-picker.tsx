import type { LucideIcon } from "lucide-react";
import { ChevronDown } from "lucide-react";
import { type KeyboardEvent, type RefObject, type UIEvent, useId, useRef, useState } from "react";
import { Button, Icon, Popover, PopoverItem, Tooltip } from "../foundation.ts";
import { isComposingKey } from "../lib/keyboard.ts";
import { ToggleButton } from "./controls.tsx";
import { SearchInput } from "./search-input.tsx";

// 이름표가 달린 아이콘 고르기 칸. 누르면 검색칸과 아이콘 격자가 있는 판이 열린다.

interface IconPickerItem {
	value: string;
	/** 말풍선과 화면 낭독기가 읽는 이름. */
	label: string;
	icon: LucideIcon;
}

export interface IconPickerGroup {
	label: string;
	items: readonly IconPickerItem[];
}

export interface IconPickerProps {
	/** 칸의 이름(`아이콘`). */
	label: string;
	/** 고른 아이콘. 없으면 기본값이다. */
	value: IconPickerItem | undefined;
	/** 고르지 않았을 때 쓰이는 아이콘과 그 이름(`기본값`). 검색하지 않을 때 목록 맨 위에 선다. */
	fallback: Omit<IconPickerItem, "value">;
	/** 지금 보일 묶음들. 검색은 부르는 쪽이 `query`로 거른다. */
	groups: readonly IconPickerGroup[];
	query: string;
	onQueryChange: (query: string) => void;
	/** 고른 아이콘의 `value`. 기본값을 고르면 `undefined`다. */
	onValueChange: (value: string | undefined) => void;
	searchPlaceholder: string;
	clearLabel?: string;
	/** 맞는 아이콘이 없을 때의 안내. */
	emptyLabel: string;
	disabled?: boolean;
}

type Direction = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown";

/** 화살표로 갈 단추. 위아래는 눈에 보이는 바로 옆 줄에서 가장 가까운 것으로 가서, 줄이 다 차지 않은 묶음 사이도 건넌다. */
function neighborOf(tiles: readonly HTMLElement[], from: HTMLElement, key: Direction): HTMLElement | undefined {
	const index = tiles.indexOf(from);
	if (key === "ArrowLeft") return tiles[index - 1];
	if (key === "ArrowRight") return tiles[index + 1];
	const sign = key === "ArrowDown" ? 1 : -1;
	const start = from.getBoundingClientRect();
	const distance = (tile: HTMLElement) => {
		const { top, left } = tile.getBoundingClientRect();
		return { rows: (top - start.top) * sign, columns: Math.abs(left - start.left) };
	};
	return tiles
		.filter((tile) => distance(tile).rows > 0)
		.sort((a, b) => distance(a).rows - distance(b).rows || distance(a).columns - distance(b).columns)[0];
}

const isDirection = (key: string): key is Direction => /^Arrow(?:Left|Right|Up|Down)$/.test(key);

/** 초점이 닿은 아이콘이 격자 안에 다 보이는지. 배율에 따라 1px까지 어긋날 수 있다. */
function isShownIn(grid: HTMLElement, tile: Element | null): boolean {
	if (!tile || !grid.contains(tile)) return false;
	const { top, bottom } = tile.getBoundingClientRect();
	const frame = grid.getBoundingClientRect();
	return top >= frame.top - 1 && bottom <= frame.bottom + 1;
}

const tilesIn = (body: RefObject<HTMLElement | null>) => [
	...(body.current?.querySelectorAll<HTMLElement>('[data-slot="icon-picker-tile"]') ?? []),
];

/** 아이콘 하나를 고르는 칸. Tab은 격자에 한 번만 멈추고 그 안은 화살표로 다닌다. 고르거나 닫으면 초점이 여는 버튼으로 돌아온다. */
export function IconPicker({
	label,
	value,
	fallback,
	groups,
	query,
	onQueryChange,
	onValueChange,
	searchPlaceholder,
	clearLabel,
	emptyLabel,
	disabled = false,
}: IconPickerProps) {
	const id = useId();
	const [open, setOpen] = useState(false);
	const body = useRef<HTMLDivElement>(null);
	const chosen = value ?? fallback;
	const items = groups.flatMap((group) => group.items);
	const [focused, setFocused] = useState<string>();
	const [tip, setTip] = useState<string>();
	// Tab이 멈출 하나: 마지막에 닿은 것, 고른 것, 첫 것 순서로 지금 보이는 것을 쓴다.
	const tabStop = [focused, value?.value].find((name) => items.some((item) => item.value === name)) ?? items[0]?.value;

	const toggle = (next: boolean) => {
		if (next) {
			onQueryChange("");
			setFocused(undefined);
			setTip(undefined);
		}
		setOpen(next);
	};
	const pick = (next: string | undefined) => {
		onValueChange(next);
		setOpen(false);
	};
	const handleSearchKeys = (event: KeyboardEvent<HTMLInputElement>) => {
		if (isComposingKey(event)) return;
		// 판은 React로는 감싼 폼 안에 있어, 검색칸의 Enter가 폼을 보내지 않게 막는다.
		if (event.key === "Enter") event.preventDefault();
		if (event.key !== "ArrowDown") return;
		event.preventDefault();
		tilesIn(body)[0]?.focus();
	};
	const handleTileKeys = (event: KeyboardEvent<HTMLButtonElement>) => {
		// 초점이 닿은 아이콘에는 말풍선이 떠 있다. 말풍선이 Escape를 먼저 가져가면 한 번에 닫히지 않아 여기서 판을 닫는다.
		if (event.key === "Escape") {
			event.stopPropagation();
			setOpen(false);
		}
		if (!isDirection(event.key)) return;
		event.preventDefault();
		neighborOf(tilesIn(body), event.currentTarget, event.key)?.focus();
	};

	// 검색어가 바뀌면 가려진 아이콘의 말풍선이 남아 되살아나지 않게 함께 비운다.
	const handleQueryChange = (next: string) => {
		setTip(undefined);
		setFocused(undefined);
		onQueryChange(next);
	};

	// 말풍선은 격자 밖에 떠서, 아이콘이 밀려나면 검색칸 위에 혼자 남는다. 키보드로 옮겨 온 아이콘만 다 보이는 동안 이름을 남긴다.
	const handleGridScroll = ({ currentTarget }: UIEvent<HTMLDivElement>) => {
		if (tip !== focused || !isShownIn(currentTarget, document.activeElement)) setTip(undefined);
	};

	return (
		<div data-slot="icon-picker" className="flex w-full min-w-0 flex-col items-start gap-1.5">
			<span id={`${id}-label`} className="font-semibold text-ink text-type-label">
				{label}
			</span>
			<Popover
				label={label}
				open={open}
				onOpenChange={toggle}
				trigger={
					<Button disabled={disabled} aria-labelledby={`${id}-label ${id}-value`}>
						<Icon icon={chosen.icon} />
						<span id={`${id}-value`}>{chosen.label}</span>
						<Icon icon={ChevronDown} size="sm" soft />
					</Button>
				}
			>
				<div className="-mb-3 flex min-h-0 w-71 flex-col">
					<div className="-mx-3 flex-none border-line-soft border-b px-3 pb-3">
						<SearchInput
							value={query}
							onValueChange={handleQueryChange}
							placeholder={searchPlaceholder}
							clearLabel={clearLabel}
							onKeyDown={handleSearchKeys}
						/>
					</div>
					{/* 판에서 여기만 스크롤한다. 높이가 늘 같아서, 찾는 동안 판이 줄어 다른 쪽으로 넘어가지 않는다. */}
					<div
						ref={body}
						data-slot="icon-picker-grid"
						onScroll={handleGridScroll}
						className="-mx-3 flex h-64 min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain p-3"
					>
						{query.trim() === "" ? (
							<PopoverItem
								selected={value === undefined}
								aria-pressed={value === undefined}
								onClick={() => pick(undefined)}
							>
								<Icon icon={fallback.icon} />
								{fallback.label}
							</PopoverItem>
						) : null}
						{groups.map((group, index) => (
							<fieldset
								key={group.label}
								aria-labelledby={`${id}-group-${index}`}
								className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0"
							>
								<span id={`${id}-group-${index}`} className="px-1 text-ink-soft text-type-caption">
									{group.label}
								</span>
								<div className="grid grid-cols-8 gap-1">
									{group.items.map((item) => (
										<Tooltip
											key={item.value}
											label={item.label}
											open={item.value === tip}
											onOpenChange={(next) =>
												setTip((current) => (next ? item.value : current === item.value ? undefined : current))
											}
										>
											<ToggleButton
												iconOnly
												data-slot="icon-picker-tile"
												pressed={item.value === value?.value}
												aria-label={item.label}
												tabIndex={item.value === tabStop ? 0 : -1}
												onFocus={() => setFocused(item.value)}
												onKeyDown={handleTileKeys}
												onClick={() => pick(item.value)}
											>
												<Icon icon={item.icon} />
											</ToggleButton>
										</Tooltip>
									))}
								</div>
							</fieldset>
						))}
						{items.length === 0 ? (
							<output className="block px-1 py-4 text-center text-ink-soft text-type-label">{emptyLabel}</output>
						) : null}
					</div>
				</div>
			</Popover>
		</div>
	);
}
