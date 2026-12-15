import { Field as FieldPrimitive } from "@base-ui/react/field";
import type { ComponentProps, ReactNode } from "react";
import { cn, fieldFocus, fieldInvalid } from "../../lib/utils.ts";
import { DiffFrame } from "./proposal.tsx";

// shadcn/ui(base-nova) textarea. 내용만큼 자라고(field-sizing), 채운 면은 Input과 같다.
// Base UI Field 부품으로 그려, Field 안에 두면 라벨 · 도움말 · 오류가 이 칸에 이어진다.

export interface TextareaProps extends Omit<ComponentProps<"textarea">, "className" | "style"> {
	/** 모양. 기본 `"filled"`, 본문 제목 입력에는 테두리 없는 `"title"`을 쓴다. */
	variant?: "filled" | "title";
	/** Monti의 제안: 지금 값과 다른 곳(`DiffRemoved` · `DiffAdded`). Input의 `diff`와 같고, 칸은 이 글이 다 보이게 자란다. */
	diff?: ReactNode;
}

/** 비교를 겹칠 때 칸의 여백과 글자 크기를 그대로 따른다. */
const DIFF = {
	filled: "border border-transparent px-3.5 py-2.5 text-type-body",
	title: "break-keep text-type-prose-h1",
};

export function Textarea({ variant = "filled", diff, ...props }: TextareaProps) {
	return (
		<DiffFrame
			className="grid"
			diffClassName={`wrap-break-word col-start-1 row-start-1 min-w-0 whitespace-pre-wrap text-ink ${DIFF[variant]}`}
			diff={diff}
		>
			<FieldPrimitive.Control
				data-slot="textarea"
				data-variant={variant}
				className={cn(
					variant === "title"
						? cn(
								"field-sizing-content block w-full resize-none break-keep border-0 bg-transparent p-0 font-sans text-ink text-type-prose-h1 outline-none placeholder:text-ink-soft disabled:cursor-not-allowed disabled:opacity-40",
								"focus-visible:outline-none",
							)
						: cn(
								"field-sizing-content state-layer flex min-h-21 w-full resize-none rounded-control border border-transparent bg-fill px-3.5 py-2.5 text-ink text-type-body outline-none placeholder:font-normal placeholder:text-ink-soft",
								fieldFocus,
								fieldInvalid,
								"disabled:cursor-not-allowed disabled:opacity-40",
							),
					diff !== undefined &&
						"peer col-start-1 row-start-1 not-focus:text-transparent not-focus:placeholder:text-transparent",
				)}
				render={<textarea />}
				// Base UI는 Control의 속성을 input 기준으로만 적어 두었고, 실제로는 render로 준 textarea에 그대로 넘긴다.
				{...(props as ComponentProps<typeof FieldPrimitive.Control>)}
			/>
		</DiffFrame>
	);
}
