import { Plus, X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Icon, Tooltip } from "../foundation.ts";
import { cn, focusRing } from "../lib/utils.ts";
import { type DropEdge, DropMark } from "./field-list.tsx";

// 선택지 · 분기처럼 이름만 있는 짧은 목록. 손잡이 · × · `+`는 그림의 끝이 감싼 칸의 선에 닿고, 누르는 곳만 `::after`로 넓힌다.

export interface OptionListProps {
	/** 목록의 이름(`선택지`). */
	title: string;
	count: number;
	/** `OptionRow`들. */
	children?: ReactNode;
	/** 목록 아래의 `OptionAdd`나 새 이름을 적는 칸(`size="sm"`). */
	footer?: ReactNode;
}

/** 이름과 개수를 단 짧은 목록. */
export function OptionList({ title, count, children, footer }: OptionListProps) {
	return (
		<section data-slot="option-list" aria-label={title} className="flex flex-col gap-1 font-sans text-ink">
			<h3 className="m-0 flex gap-1 font-semibold text-type-label">
				{title}
				<span className="font-medium text-ink-soft tabular-nums">{count}</span>
			</h3>
			{/* 첫 이름이 생겨도 아래가 밀리지 않게, 제목 밑의 4px은 목록과 `footer`를 묶은 이 칸에만 준다. */}
			<div className="flex flex-col">
				{count > 0 ? <ul className="m-0 flex list-none flex-col p-0">{children}</ul> : null}
				{footer}
			</div>
		</section>
	);
}

export interface OptionRowProps extends Omit<ComponentProps<"li">, "className" | "style" | "children"> {
	name: string;
	/** 이름 앞의 `RowGrip place="inline"`. */
	grip?: ReactNode;
	/** `×` 버튼의 이름(`후기 빼기`). */
	removeLabel: string;
	onRemove: () => void;
	/** 하나 남은 이름처럼 뺄 수 없으면 참. */
	fixed?: boolean;
	/** 끌어 옮기는 동안 흐려진다. */
	dragging?: boolean;
	/** 끌어 온 것이 놓일 자리. */
	drop?: DropEdge;
}

/** 이름 한 줄(28px): 손잡이 · 이름 · ×. */
export function OptionRow(props: OptionRowProps) {
	const { name, grip, removeLabel, onRemove, fixed = false, dragging = false, drop, ...rest } = props;
	return (
		<li
			{...rest}
			data-slot="option-row"
			data-dragging={dragging || undefined}
			className="relative flex h-7 items-center gap-1.5 text-type-control data-dragging:opacity-40"
		>
			{grip}
			<span className="min-w-0 flex-1 truncate">{name}</span>
			<Tooltip label={removeLabel}>
				<button
					type="button"
					aria-label={removeLabel}
					disabled={fixed}
					onClick={onRemove}
					className={cn(
						"relative flex h-6 w-3.5 flex-none cursor-pointer items-center justify-center rounded-mark border-0 bg-transparent p-0 text-ink-soft outline-none transition-colors after:absolute after:-inset-y-0.5 after:-start-3 after:end-0 hover:text-ink disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none",
						focusRing,
					)}
				>
					<Icon icon={X} size="sm" />
				</button>
			</Tooltip>
			{drop ? <DropMark edge={drop} /> : null}
		</li>
	);
}

export interface OptionAddProps extends Omit<ComponentProps<"button">, "className" | "style" | "type"> {
	children: ReactNode;
}

/** 목록 아래의 `+ 선택지 추가`. 글자가 위 이름들과 같은 선에서 시작한다. */
export function OptionAdd({ children, ...rest }: OptionAddProps) {
	return (
		<button
			{...rest}
			type="button"
			data-slot="option-add"
			className={cn(
				"flex h-7 cursor-pointer items-center gap-1.5 self-start rounded-mark border-0 bg-transparent p-0 font-sans font-semibold text-ink-soft text-type-label outline-none transition-colors hover:text-ink disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none",
				focusRing,
			)}
		>
			<span className="flex w-2.5 flex-none justify-center">
				<Icon icon={Plus} size="sm" />
			</span>
			{children}
		</button>
	);
}
