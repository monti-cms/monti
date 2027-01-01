import type { LucideIcon } from "lucide-react";
import { ChevronDown } from "lucide-react";
import { type KeyboardEvent, type RefObject, useId, useRef, useState } from "react";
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
	// Tab이 멈출 하나: 마지막에 닿은 것, 고른 것, 첫 것 순서로 지금 보이는 것을 쓴다.
	const tabStop = [focused, value?.value].find((name) => items.some((item) => item.value === name)) ?? items[0]?.value;

	const toggle = (next: boolean) => {
		if (next) {
			onQueryChange("");
			setFocused(undefined);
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
				<div ref={body} className="flex w-71 flex-col gap-3">
					{/* 판 하나만 스크롤하고 검색칸은 그 위에 붙어 있다. */}
					<div className="sticky -top-3 z-10 -mx-3 -mt-3 bg-popover px-3 pt-3 pb-1">
						<SearchInput
							value={query}
							onValueChange={onQueryChange}
							placeholder={searchPlaceholder}
							clearLabel={clearLabel}
							onKeyDown={handleSearchKeys}
						/>
					</div>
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
									<Tooltip key={item.value} label={item.label}>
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
			</Popover>
		</div>
	);
}
