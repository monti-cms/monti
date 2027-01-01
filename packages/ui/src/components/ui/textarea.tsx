import { Field as FieldPrimitive } from "@base-ui/react/field";
import type { ComponentProps, ReactNode } from "react";
import { cn, fieldDisabled, fieldFocus, fieldInvalid } from "../../lib/utils.ts";
import { behindDiff, DiffFrame } from "./proposal.tsx";

// shadcn/ui(base-nova) textarea. 내용만큼 자라고(field-sizing, `grow={false}`면 `rows`에 고정), 채운 면은 Input과 같다.
// Base UI Field 부품으로 그려, Field 안에 두면 라벨 · 도움말 · 오류가 이 칸에 이어진다.

export interface TextareaProps extends Omit<ComponentProps<"textarea">, "className" | "style"> {
	/** 모양. 기본 `"filled"`. 본문 위에 바로 쓰는 칸은 면이 없다: 글 제목은 `"title"`, 대화상자 제목은 `"page-title"`, 카드 제목은 `"heading"`, 일반 줄글은 `"plain"`, 이미지 설명은 `"caption"`. */
	variant?: "filled" | "title" | "page-title" | "heading" | "plain" | "caption";
	/** Monti의 제안: 지금 값과 다른 곳(`DiffRemoved` · `DiffAdded`). Input의 `diff`와 같고, 칸은 이 글이 다 보이게 자란다. */
	diff?: ReactNode;
	/** 내용만큼 자랄지. 기본 `true`. `"filled"`에 `false`를 주면 `rows`가 높이를 정하고 긴 글은 칸 안에서 스크롤된다. 다 보여야 하는 `diff`와는 함께 쓰지 않는다. */
	grow?: boolean;
}

/** 비교를 겹칠 때 칸의 여백과 글자 크기를 그대로 따른다. */
const DIFF = {
	filled: "border border-transparent px-3.5 py-2.5 text-type-body",
	title: "break-keep text-type-prose-h1",
	"page-title": "break-keep text-type-title",
	heading: "text-type-heading",
	plain: "text-type-body",
	caption: "text-type-menu",
};

/** 본문 위에 바로 쓰는 칸. 글만 보이고 면도 초점 고리도 없다. */
const BARE =
	"field-sizing-content block w-full resize-none border-0 bg-transparent p-0 font-sans outline-none placeholder:text-ink-soft dark:placeholder:text-ink-soft/70 focus-visible:outline-none disabled:cursor-not-allowed disabled:text-ink-soft dark:disabled:placeholder:text-ink-soft";

export function Textarea({ variant = "filled", diff, grow = true, ...props }: TextareaProps) {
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
					variant === "title" && cn(BARE, "break-keep text-ink text-type-prose-h1"),
					variant === "page-title" && cn(BARE, "break-keep text-ink text-type-title"),
					variant === "heading" && cn(BARE, "text-ink text-type-heading"),
					variant === "plain" && cn(BARE, "min-h-6 text-ink text-type-body"),
					variant === "caption" && cn(BARE, "min-h-6 text-ink-soft text-type-menu"),
					variant === "filled" &&
						cn(
							"state-layer flex w-full resize-none rounded-control border border-transparent bg-fill px-3.5 py-2.5 text-ink text-type-body outline-none placeholder:font-normal placeholder:text-ink-soft dark:placeholder:text-ink-soft/85",
							grow && "field-sizing-content min-h-21",
							fieldFocus,
							fieldInvalid,
							fieldDisabled,
						),
					diff != null && [behindDiff, "col-start-1 row-start-1"],
				)}
				render={<textarea />}
				// Base UI는 Control의 속성을 input 기준으로만 적어 두었고, 실제로는 render로 준 textarea에 그대로 넘긴다.
				{...(props as ComponentProps<typeof FieldPrimitive.Control>)}
			/>
		</DiffFrame>
	);
}
