import type { ReactNode } from "react";
import { cn } from "../lib/utils.ts";

// 읽기만 하는 값과, 그 값 · 입력칸을 묶는 구역.

export interface DetailListProps {
	/** `panel`(기본)은 촘촘히 쌓고, `page`는 화면 본문의 폭에 가는 선으로 나눈 44px 줄로 편다. */
	fit?: "panel" | "page";
	/** `DetailItem`들. */
	children: ReactNode;
}

/** 이름과 값이 나란히 선 읽기 전용 목록. */
export function DetailList({ fit = "panel", children }: DetailListProps) {
	return (
		<dl
			data-slot="detail-list"
			data-fit={fit}
			className={cn("group/details m-0 flex flex-col", fit === "panel" ? "gap-2" : "divide-y divide-line")}
		>
			{children}
		</dl>
	);
}

export interface DetailItemProps {
	label: ReactNode;
	/** 키처럼 그대로 옮겨 적는 값은 고정폭 글자로 쓴다. */
	mono?: boolean;
	children: ReactNode;
}

/** 읽기 전용 값 한 줄. 이름 칸은 64px(화면 본문에서는 128px)이고, 긴 값은 줄을 바꾼다. */
export function DetailItem({ label, mono = false, children }: DetailItemProps) {
	return (
		<div data-slot="detail-item" className="flex gap-3 group-data-[fit=page]/details:py-3">
			<dt className="w-16 flex-none font-medium text-ink-soft text-type-label leading-5 group-data-[fit=page]/details:w-32">
				{label}
			</dt>
			<dd
				className={cn(
					"wrap-anywhere m-0 min-w-0 text-ink",
					mono ? "font-mono text-type-label leading-5" : "text-type-control",
				)}
			>
				{children}
			</dd>
		</div>
	);
}

export interface SectionStackProps {
	/** `panel`(기본)은 `FloatingPanel` 본문을 끝에서 끝까지 채우고, `page`는 화면 본문의 폭에 맞춘다. */
	fit?: "panel" | "page";
	/** `StackSection`들. */
	children: ReactNode;
}

/** 가는 선으로 나뉜 구역들. 있을 때만 서는 구역은 넣지 않으면 선도 함께 사라진다. */
export function SectionStack({ fit = "panel", children }: SectionStackProps) {
	return (
		<div
			data-slot="section-stack"
			className={cn(
				"group/stack flex flex-col divide-y divide-line",
				fit === "panel" ? "-mx-5 -my-4 *:px-5 *:py-4" : "*:py-5 *:first:pt-2",
			)}
		>
			{children}
		</div>
	);
}

export interface StackSectionProps {
	/** 구역 제목. 입력칸이 제 이름을 달고 있으면 두지 않는다. */
	title?: ReactNode;
	/** `row`는 제목을 왼쪽, 내용을 오른쪽 끝에 둔 한 줄이다. */
	layout?: "column" | "row";
	/** `sm`은 좁은 곁 구역(`Dialog`의 `side`)용이다: 제목이 흐린 `label` 글자가 되고 안의 것은 8px 사이로 쌓인다. 기본은 `md`. */
	size?: "sm" | "md";
	/** 제목 줄 오른쪽 끝에 서는 것(`size="xs"` 버튼 · 상태 글). 나타나고 사라져도 줄 높이는 그대로다. */
	action?: ReactNode;
	children: ReactNode;
}

/** `SectionStack`의 구역 하나. 안의 것은 16px 사이로 쌓인다. */
export function StackSection({ title, layout = "column", size = "md", action, children }: StackSectionProps) {
	const small = size === "sm";
	const heading =
		title === undefined ? null : (
			<h3 className={cn("m-0 flex-none", small ? "text-ink-soft text-type-label" : "text-ink text-type-heading")}>
				{title}
			</h3>
		);
	return (
		<section
			data-slot="stack-section"
			data-size={size}
			className={cn(
				"flex",
				layout === "row" ? "min-h-8 items-center justify-between gap-3" : small ? "flex-col gap-2" : "flex-col gap-4",
			)}
		>
			{action === undefined ? (
				heading
			) : (
				<div data-slot="stack-section-header" className="flex min-h-6 items-center justify-between gap-2">
					{heading}
					{action}
				</div>
			)}
			{children}
		</section>
	);
}
