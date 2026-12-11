import { Select as BaseSelect } from "@base-ui/react/select";
import { Fragment } from "react";
import { Checkmark, ChevronDown } from "../icons.ts";
import type { FieldSize } from "./input.tsx";
import { EDGE_GAP } from "./menu.tsx";

export interface SelectItem<T extends string> {
	value: T;
	/** 목록의 행과 닫힌 칸이 보이는 말. */
	label: string;
	disabled?: boolean;
	/** 묶음 이름: 같은 이름의 항목은 한 묶음으로 선다(처음 나온 순서). */
	group?: string;
}

export interface SelectProps<T extends string> {
	/** 고를 수 있는 모든 값과 그 말: 닫힌 칸이 고른 값의 말을 보이는 데도 쓴다. */
	items: readonly SelectItem<T>[];
	value?: T | null;
	defaultValue?: T | null;
	onValueChange?: (value: T) => void;
	/** 아무것도 고르지 않았을 때 흐리게 보이는 말("고르기…"). */
	placeholder?: string;
	/** 화면 읽기 이름(`Field` 밖에서 쓸 때). */
	label?: string;
	size?: FieldSize;
	/** `full`(기본)은 담은 것의 폭, `fit`은 값만큼(툴바, 필터, 줄 끝). */
	width?: "full" | "fit";
	invalid?: boolean;
	disabled?: boolean;
	/** 읽기만 하는 값: 끝의 갈매기가 없고 목록이 열리지 않는다. 흐리지 않는다. */
	readOnly?: boolean;
	/** `ai`: 어시스턴트가 고르고 아무도 건드리지 않은 값. */
	tone?: "ai";
	name?: string;
	required?: boolean;
	id?: string;
}

function grouped<T extends string>(items: readonly SelectItem<T>[]): [string | undefined, SelectItem<T>[]][] {
	const groups = new Map<string | undefined, SelectItem<T>[]>();
	for (const item of items) groups.set(item.group, [...(groups.get(item.group) ?? []), item]);
	return [...groups];
}

function Row<T extends string>({ item }: { item: SelectItem<T> }) {
	return (
		<BaseSelect.Item className="mt-menu-row mt-pick-row mt-text-body" value={item.value} disabled={item.disabled}>
			<BaseSelect.ItemText className="mt-menu-name">{item.label}</BaseSelect.ItemText>
			<BaseSelect.ItemIndicator className="mt-icon mt-menu-tick" keepMounted>
				<Checkmark />
			</BaseSelect.ItemIndicator>
		</BaseSelect.Item>
	);
}

/**
 * 고르기 칸: `Input`과 같은 밑줄 칸에 값과 끝의 갈매기(16px, `fg-faint`). 캐럿이 없으므로 키보드 포커스는 밑줄이 2px로 굵어지는 것이다.
 * 목록은 칸의 상자 시작에서 칸과 같은 폭으로 열리고(좁으면 240px), 행의 글자가 칸의 글자와 한 시작선(8px)에 선다.
 */
export function Select<T extends string>({
	items,
	value,
	defaultValue,
	onValueChange,
	placeholder,
	label,
	size = "md",
	width = "full",
	invalid,
	disabled,
	readOnly,
	tone,
	name,
	required,
	id,
}: SelectProps<T>) {
	const sections = grouped(items);
	return (
		<BaseSelect.Root
			items={items}
			value={value}
			defaultValue={defaultValue}
			onValueChange={(next) => {
				if (next !== null) onValueChange?.(next as T);
			}}
			disabled={disabled}
			readOnly={readOnly}
			name={name}
			required={required}
			id={id}
		>
			<BaseSelect.Trigger
				className="mt-field mt-select"
				data-size={size}
				data-width={width}
				data-invalid={invalid || undefined}
				data-tone={tone}
				data-readonly={readOnly || undefined}
				aria-label={label}
				aria-invalid={invalid || undefined}
			>
				<BaseSelect.Value className="mt-select-value" placeholder={placeholder} />
				<BaseSelect.Icon className="mt-icon mt-select-chevron">
					<ChevronDown />
				</BaseSelect.Icon>
			</BaseSelect.Trigger>
			<BaseSelect.Portal>
				<BaseSelect.Positioner
					className="mt-menu-positioner"
					alignItemWithTrigger={false}
					align="start"
					sideOffset={4}
					collisionPadding={EDGE_GAP}
				>
					<BaseSelect.Popup className="mt-menu mt-pick mt-surface" data-shape="square">
						<BaseSelect.List>
							{sections.map(([group, rows], index) => (
								<Fragment key={group ?? `rows-${index}`}>
									{index > 0 && <BaseSelect.Separator className="mt-menu-separator" />}
									{group === undefined ? (
										rows.map((item) => <Row key={item.value} item={item} />)
									) : (
										<BaseSelect.Group className="mt-menu-group">
											<BaseSelect.GroupLabel className="mt-menu-label mt-text-micro">{group}</BaseSelect.GroupLabel>
											{rows.map((item) => (
												<Row key={item.value} item={item} />
											))}
										</BaseSelect.Group>
									)}
								</Fragment>
							))}
						</BaseSelect.List>
					</BaseSelect.Popup>
				</BaseSelect.Positioner>
			</BaseSelect.Portal>
		</BaseSelect.Root>
	);
}
