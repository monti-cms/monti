import { Plus } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Chip, Icon } from "../foundation.ts";
import { fieldGroupFocus, focusRing } from "../lib/utils.ts";

// 화면 몇 곳에서 쓰는 작은 컨트롤: 앞글이 붙은 입력칸(주소), 칩이 모이는 칸(태그), 켜고 끄는 머리 줄 버튼(글 설정).

export interface PrefixInputProps
	extends Omit<ComponentProps<"input">, "className" | "style" | "size" | "prefix" | "children"> {
	/** 값 앞에 흐리게 붙는 고정 글(`/posts/`). */
	prefix: string;
	/** 입력칸 높이 단계. 기본 `"lg"`(40px), 조밀한 패널에는 `"md"`(32px). */
	size?: "md" | "lg";
}

/** 앞에 고정 글이 붙은 입력칸(채운 면). 고정 글은 고칠 수 없고 값만 고친다. */
export function PrefixInput({ prefix, size = "lg", ...props }: PrefixInputProps) {
	const sizing = size === "md" ? "h-8 rounded-lg px-3 text-type-menu" : "h-10 rounded-xl px-3.5 text-type-body";
	return (
		<div
			data-slot="prefix-input"
			className={`flex w-full min-w-0 items-center gap-1.5 border border-transparent bg-fill transition-colors hover:not-has-focus-visible:not-has-[input:disabled]:bg-fill-hover has-[input:disabled]:cursor-not-allowed has-[input:disabled]:opacity-40 ${sizing} ${fieldGroupFocus}`}
		>
			<span aria-hidden="true" className="flex-none text-muted">
				{prefix}
			</span>
			<input
				{...props}
				className="h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted disabled:cursor-not-allowed"
			/>
		</div>
	);
}

export interface TagFieldItem {
	id: string;
	label: string;
	/** AI가 넣은 칩이면 AI 색으로 선다. */
	ai?: boolean;
}

export interface TagFieldProps {
	items: readonly TagFieldItem[];
	onRemove: (id: string) => void;
	removeLabel: (label: string) => string;
	/** 끝의 `추가` 자리: 더할 것을 고르는 메뉴(Menu)를 준다. */
	add: ReactNode;
	/** 읽기 전용일 때 칩 제거 버튼(`×`)을 숨기고 흐리게 표시한다. */
	disabled?: boolean;
}

/** 칩이 모이는 칸(태그): 채운 면 위에 칩들과 끝의 `추가`가 줄을 바꿔 가며 선다. */
export function TagField({ items, onRemove, removeLabel, add, disabled }: TagFieldProps) {
	return (
		<div
			data-slot="tag-field"
			data-disabled={disabled || undefined}
			className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-xl bg-fill p-1.5 data-disabled:opacity-40"
		>
			{items.map((item) => (
				<Chip
					key={item.id}
					ai={item.ai}
					onRemove={disabled ? undefined : () => onRemove(item.id)}
					removeLabel={disabled ? undefined : removeLabel(item.label)}
				>
					{item.label}
				</Chip>
			))}
			{disabled ? null : add}
		</div>
	);
}

/** 칩 칸 끝의 `추가` 버튼. 메뉴의 여는 버튼으로 준다. */
export function TagFieldAdd({ children, ...props }: Omit<ComponentProps<"button">, "className" | "style">) {
	return (
		<button
			type="button"
			{...props}
			className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded-sm px-1.5 text-muted text-type-label hover:bg-hover hover:text-ink ${focusRing}`}
		>
			<Icon icon={Plus} size="sm" />
			{children}
		</button>
	);
}

export interface ToggleButtonProps extends Omit<ComponentProps<"button">, "className" | "style" | "type"> {
	pressed: boolean;
	/** 버튼 크기. 기본 `"lg"`(40px), `"md"`(32px), `"sm"`(28px 서식 막대 등). */
	size?: "sm" | "md" | "lg";
	/** 아이콘만 넣을 때 정사각형으로 맞춘다. */
	iconOnly?: boolean;
}

/**
 * 켜고 끄는 버튼(`글 설정` · 서식 막대). 꺼져 있을 때는 투명 바탕(hover에만 배경), 켜지면 옅은 주홍 바탕과 주홍 아이콘으로 선다.
 */
export function ToggleButton({ pressed, size = "lg", iconOnly = false, children, ...props }: ToggleButtonProps) {
	const sizing =
		size === "sm"
			? iconOnly
				? "size-7 justify-center rounded-md [&_svg]:size-3.5"
				: "h-7 gap-1 rounded-md px-2 text-type-label [&_svg]:size-3.5"
			: size === "md"
				? iconOnly
					? "size-8 justify-center rounded-lg [&_svg]:size-4"
					: "h-8 gap-1.5 rounded-lg px-3 text-type-control [&_svg]:size-4"
				: iconOnly
					? "size-10 justify-center rounded-xl [&_svg]:size-4"
					: "h-10 gap-1.5 rounded-xl px-3.5 text-type-control [&_svg]:size-4";
	return (
		<button
			type="button"
			aria-pressed={pressed}
			{...props}
			className={`inline-flex flex-none cursor-pointer items-center border-0 bg-transparent font-sans font-semibold text-label outline-none transition-colors hover:bg-hover hover:text-ink aria-pressed:bg-primary-soft aria-pressed:text-primary-soft-ink aria-pressed:ring-1 aria-pressed:ring-primary-soft-line aria-pressed:ring-inset aria-pressed:hover:opacity-85 ${sizing} ${focusRing}`}
		>
			{children}
		</button>
	);
}
