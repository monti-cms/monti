import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { Field as FieldPrimitive } from "@base-ui/react/field";
import { type ReactNode, use } from "react";
import { cn } from "../../lib/utils.ts";
import { FieldMarkId } from "./ai-mark.tsx";
import { buttonVariants } from "./button.tsx";

// 번역 칸의 원문 값과 상태. 컨트롤 바로 아래에 선다. 확인한 칸(`seen`)에는 부르는 쪽이 그리지 않는다.
// Field 안에서는 원문 값이 컨트롤의 설명(aria-describedby)으로 읽힌다. Field 밖(스위치 줄 · 파일 칸 아래)에서는 그냥 묶음이다.

export interface FieldSourceLabels {
	/** 첫 줄 이름. 기본 `원문`. */
	source: string;
	/** 단추 글자. 기본 `확인`. */
	confirm: string;
	/** 원문이 바뀌었을 때 이름 옆 글. 기본 `바뀜`. */
	changed: string;
}

export interface FieldSourceProps {
	/** 아직 확인하지 않은 칸(`unseen`)이나 확인한 뒤 원문이 바뀐 칸(`outdated`). */
	state: "unseen" | "outdated";
	/** 원문 값. 글, SourceDiff, 미디어 · 글의 이름을 부르는 쪽이 그린다. */
	children: ReactNode;
	onConfirm: () => void;
	/** 칸 이름. 단추의 접근성 이름에 붙는다(`요약 확인`). */
	name?: string;
	/** `확인` 뒤에 붙는 단추(나중에 AI). */
	extra?: ReactNode;
	disabled?: boolean;
	labels?: Partial<FieldSourceLabels>;
}

/**
 * 원문 한 줄과 값 한 줄. 원문이 바뀌었으면 `원문` 옆에 주황 `바뀜`이 선다. `확인`은 흐린 바탕 없는 단추이고,
 * `Field`의 `trail` 단추와 같이 칸 끝 안에 맞춰 선다.
 */
export function FieldSource({ state, children, onConfirm, name, extra, disabled = false, labels }: FieldSourceProps) {
	const { source = "원문", confirm = "확인", changed = "바뀜" } = labels ?? {};
	const outdated = state === "outdated";
	const inField = use(FieldMarkId) !== undefined;
	const described = (
		<>
			<span className="col-start-1 row-start-1 flex min-w-0 items-center gap-2">
				<span className="font-semibold text-ink-soft text-type-label">{source}</span>
				{outdated ? <span className="font-semibold text-status-changed text-type-caption">{changed}</span> : null}
			</span>
			<div
				data-slot="field-source-value"
				className={cn(
					"wrap-anywhere col-span-2 row-start-2 min-w-0 text-type-caption leading-relaxed",
					outdated ? "text-ink" : "text-ink-soft",
				)}
			>
				{children}
			</div>
		</>
	);
	return (
		<div
			data-slot="field-source"
			data-state={state}
			className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 font-sans"
		>
			{inField ? (
				<FieldPrimitive.Description data-slot="field-source-description" render={<div />} className="contents">
					{described}
				</FieldPrimitive.Description>
			) : (
				<div className="contents">{described}</div>
			)}
			<div className="col-start-2 row-start-1 flex items-center gap-1">
				<ButtonPrimitive
					type="button"
					data-slot="field-source-confirm"
					aria-label={name ? `${name} ${confirm}` : undefined}
					disabled={disabled}
					onClick={onConfirm}
					className={cn(buttonVariants({ variant: "quiet", size: "xs" }), "text-ink")}
				>
					{confirm}
				</ButtonPrimitive>
				{extra}
			</div>
		</div>
	);
}
