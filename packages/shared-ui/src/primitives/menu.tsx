import { Menu as BaseMenu } from "@base-ui/react/menu";
import type { ReactElement, ReactNode } from "react";
import { Checkmark, ChevronRight } from "../icons.ts";
import { CheckBox } from "./check-mark.tsx";
import { Shortcut, type ShortcutKeys } from "./shortcut.tsx";

/** 메뉴와 카드가 창 가장자리에서 지키는 거리(px). */
export const EDGE_GAP = 8;

/** 둘째 단계 카드는 부모 카드에서 4px 떨어지고, 첫 행이 연 행과 같은 높이에 선다(카드 선 1 + 안쪽 4). */
const SUB_SIDE_OFFSET = 4;
const SUB_ALIGN_OFFSET = -5;

export interface DropdownMenuProps {
	/** 메뉴를 여는 것: `Button`, `IconButton`, `TextButton` 요소 하나. 열린 동안 `aria-expanded`가 붙는다. */
	trigger: ReactElement;
	/** 메뉴의 행들(`MenuItem`, `MenuCheckboxItem`, `MenuRadioGroup`, `MenuLabel`, `MenuSeparator`, `MenuSub`). */
	children: ReactNode;
	/** 연 것의 시작(기본)이나 끝에 맞춘다. 오른쪽 끝 열의 메뉴는 `end`. */
	align?: "start" | "end";
	side?: "bottom" | "top";
	/** 카드 폭: `menu` 240px(기본), `wide` 300px. 더 긴 행이 있으면 320px까지 넓어진다. */
	width?: "menu" | "wide";
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** 화면 읽기 이름(여는 것의 이름과 다를 때). */
	label?: string;
}

/** 메뉴 카드: 종이 바탕, 1px 선, 10px 모서리, 안쪽 4px. 안의 버튼은 6px 모서리(`data-shape="square"`). */
export function MenuCard({ width, label, children }: { width: "menu" | "wide"; label?: string; children: ReactNode }) {
	return (
		<BaseMenu.Popup className="mt-menu mt-surface" data-shape="square" data-width={width} aria-label={label}>
			{children}
		</BaseMenu.Popup>
	);
}

/** 눌러 여는 메뉴(⋯, 필터, 툴바). 고르면 닫힌다(체크 행은 열려 있다). */
export function DropdownMenu({
	trigger,
	children,
	align = "start",
	side = "bottom",
	width = "menu",
	open,
	onOpenChange,
	label,
}: DropdownMenuProps) {
	return (
		<BaseMenu.Root open={open} onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}>
			<BaseMenu.Trigger render={trigger} />
			<BaseMenu.Portal>
				<BaseMenu.Positioner
					className="mt-menu-positioner"
					side={side}
					align={align}
					sideOffset={4}
					collisionPadding={EDGE_GAP}
				>
					<MenuCard width={width} label={label}>
						{children}
					</MenuCard>
				</BaseMenu.Positioner>
			</BaseMenu.Portal>
		</BaseMenu.Root>
	);
}

interface RowParts {
	/** 이름 앞의 16px 아이콘. 한 메뉴 안에서 아이콘은 모든 행에 있거나 어느 행에도 없다. */
	icon?: ReactNode;
	/** 이름 아래 둘째 줄(12px 흐림): 행이 두 줄 높이가 된다. */
	caption?: ReactNode;
	/** 행 끝의 단축키(시스템 표기로 쓴다). */
	shortcut?: ShortcutKeys;
	/** 행 끝의 흐린 말(지금 값, 그 행에 딸린 말). 값이라 길면 "…"로 잘린다. */
	value?: ReactNode;
}

/** 행의 안: 아이콘, 이름(줄을 바꿀 뿐 자르지 않는다), 둘째 줄, 끝의 값과 단축키. */
function RowBody({
	icon,
	caption,
	shortcut,
	value,
	children,
	end,
}: RowParts & { children: ReactNode; end?: ReactNode }) {
	return (
		<>
			{icon !== undefined && <span className="mt-icon mt-menu-icon">{icon}</span>}
			<span className="mt-menu-name">
				{children}
				{caption !== undefined && <span className="mt-menu-caption">{caption}</span>}
			</span>
			{value !== undefined && <span className="mt-menu-value">{value}</span>}
			{shortcut && <Shortcut keys={shortcut} />}
			{end}
		</>
	);
}

export interface MenuItemProps extends RowParts {
	children: ReactNode;
	/** 되돌릴 수 없는 것(휴지통으로, 지우기): 빨강, 구분선 뒤 맨 끝에 둔다. */
	variant?: "danger";
	disabled?: boolean;
	onSelect?: () => void;
}

/** 메뉴 행 하나: 32px, 6px 모서리, 양옆 8px. 가리키거나 키보드가 오면 `bg-muted`. */
export function MenuItem({ children, variant, disabled, onSelect, ...parts }: MenuItemProps) {
	return (
		<BaseMenu.Item
			className="mt-menu-row mt-text-body"
			data-variant={variant}
			data-two-line={parts.caption !== undefined || undefined}
			disabled={disabled}
			onClick={onSelect}
		>
			<RowBody {...parts}>{children}</RowBody>
		</BaseMenu.Item>
	);
}

export interface MenuCheckboxItemProps extends Omit<RowParts, "icon"> {
	children: ReactNode;
	checked: boolean;
	onCheckedChange: (checked: boolean) => void;
	/** 일부만 가진 것(여러 행을 한꺼번에 바꿀 때): ✓ 대신 –. 누르면 모두에 더한다. */
	mixed?: boolean;
	disabled?: boolean;
}

/** 켜고 끄는 행: 앞에 16px 체크 상자. 눌러도 메뉴가 열려 있다. */
export function MenuCheckboxItem({
	children,
	checked,
	onCheckedChange,
	mixed = false,
	disabled,
	...parts
}: MenuCheckboxItemProps) {
	return (
		<BaseMenu.CheckboxItem
			className="mt-menu-row mt-text-body"
			checked={checked && !mixed}
			onCheckedChange={(next) => onCheckedChange(mixed ? true : next)}
			closeOnClick={false}
			disabled={disabled}
			aria-checked={mixed ? "mixed" : undefined}
		>
			<RowBody {...parts} icon={<CheckBox checked={checked} mixed={mixed} />}>
				{children}
			</RowBody>
		</BaseMenu.CheckboxItem>
	);
}

/** 값 하나를 고르는 묶음: 지금 값의 행 끝에 ✓. 고르면 곧바로 적용되고 메뉴가 닫힌다. 지금 값을 다시 눌러도 비우지 않는다. */
export function MenuRadioGroup<T extends string>({
	value,
	onValueChange,
	children,
}: {
	value: T;
	onValueChange: (value: T) => void;
	children: ReactNode;
}) {
	return (
		<BaseMenu.RadioGroup value={value} onValueChange={(next) => onValueChange(next as T)}>
			{children}
		</BaseMenu.RadioGroup>
	);
}

export function MenuRadioItem({
	value,
	children,
	disabled,
	...parts
}: RowParts & { value: string; children: ReactNode; disabled?: boolean }) {
	return (
		<BaseMenu.RadioItem className="mt-menu-row mt-text-body" value={value} closeOnClick disabled={disabled}>
			<RowBody
				{...parts}
				end={
					<BaseMenu.RadioItemIndicator className="mt-icon mt-menu-tick" keepMounted>
						<Checkmark />
					</BaseMenu.RadioItemIndicator>
				}
			>
				{children}
			</RowBody>
		</BaseMenu.RadioItem>
	);
}

/** 묶음 이름: 11px 500 `fg-faint`(sans). */
export function MenuGroup({ label, children }: { label?: ReactNode; children: ReactNode }) {
	return (
		<BaseMenu.Group className="mt-menu-group">
			{label !== undefined && (
				<BaseMenu.GroupLabel className="mt-menu-label mt-text-micro">{label}</BaseMenu.GroupLabel>
			)}
			{children}
		</BaseMenu.Group>
	);
}

/** 카드 끝에서 끝까지 가는 1px 선, 위아래 4px. */
export function MenuSeparator() {
	return <BaseMenu.Separator className="mt-menu-separator" />;
}

/** 값을 하나 더 고르는 행: 끝에 ›, 옆에 둘째 단계 카드를 연다(셋째 단계는 쓰지 않는다). `value`는 지금 값. */
export function MenuSub({
	label,
	children,
	width = "menu",
	disabled,
	...parts
}: Omit<RowParts, "shortcut" | "caption"> & {
	label: ReactNode;
	children: ReactNode;
	width?: "menu" | "wide";
	disabled?: boolean;
}) {
	return (
		<BaseMenu.SubmenuRoot>
			<BaseMenu.SubmenuTrigger className="mt-menu-row mt-text-body" disabled={disabled}>
				<RowBody
					{...parts}
					end={
						<span className="mt-icon mt-menu-sub">
							<ChevronRight />
						</span>
					}
				>
					{label}
				</RowBody>
			</BaseMenu.SubmenuTrigger>
			<BaseMenu.Portal>
				<BaseMenu.Positioner
					className="mt-menu-positioner"
					sideOffset={SUB_SIDE_OFFSET}
					alignOffset={SUB_ALIGN_OFFSET}
					collisionPadding={EDGE_GAP}
				>
					<MenuCard width={width}>{children}</MenuCard>
				</BaseMenu.Positioner>
			</BaseMenu.Portal>
		</BaseMenu.SubmenuRoot>
	);
}
