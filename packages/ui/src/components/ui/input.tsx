import { Input as InputPrimitive } from "@base-ui/react/input";
import { cva } from "class-variance-authority";
import type { ComponentProps, ReactNode } from "react";
import { cn, fieldFocus, fieldInvalid } from "../../lib/utils.ts";
import { behindDiff, DiffFrame } from "./proposal.tsx";

// shadcn/ui(base-nova) input. 테두리 대신 채운 면(fill)이고, 높이·모서리는 Button과 같은 단계를 쓴다.

export type FieldSize = "sm" | "md";

/** 입력칸 모양. 비밀 값 칸처럼 입력칸 묶음 안의 칸도 같은 모양에서 시작한다. */
export const inputVariants = cva(
	[
		"state-layer w-full min-w-0 border border-transparent bg-fill py-1 text-type-menu text-ink outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:font-medium file:text-ink placeholder:font-normal placeholder:text-ink-soft",
		fieldFocus,
		fieldInvalid,
		"disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40",
	],
	{
		variants: {
			size: {
				sm: "h-7 rounded-control px-2.5 text-type-label",
				md: "h-8 rounded-control px-3",
			},
		},
		defaultVariants: { size: "md" },
	},
);

/** 다른 부품의 줄에 바로 쓰는 칸(코드 블록의 언어). 글만 보이고 면도 테두리도 초점 고리도 없으며, 좌우 여백은 놓인 줄이 정한다. */
const INLINE =
	"h-6 w-full min-w-0 border-0 bg-transparent p-0 text-ink-soft text-type-label outline-none placeholder:font-normal placeholder:text-ink-soft focus:text-ink disabled:pointer-events-none disabled:opacity-40";

export interface InputProps extends Omit<ComponentProps<typeof InputPrimitive>, "className" | "style" | "size"> {
	/** 모양. 기본 `"filled"`. `"inline"`은 다른 부품의 줄에 바로 쓰는 24px 칸이고, 크기는 하나다. */
	variant?: "filled" | "inline";
	/** 컨트롤 높이 단계. Button과 같은 md(32px)가 기본이다. */
	size?: FieldSize;
	/**
	 * Monti의 제안: 지금 값과 다른 곳(`DiffRemoved` · `DiffAdded`). 칸의 값은 제안한 값으로 준다.
	 * 칸에 커서가 없는 동안 값 대신 이것이 보이고, 길면 칸이 줄을 늘려 다 보이게 한다.
	 * 커서를 놓으면 제안한 값을 바로 고칠 수 있다.
	 */
	diff?: ReactNode;
}

export function Input({ variant = "filled", size = "md", diff, ...props }: InputProps) {
	const proposed = diff != null;
	return (
		<DiffFrame
			className="grid"
			diffClassName={cn(
				"wrap-anywhere col-start-1 row-start-1 flex min-w-0 items-center border border-transparent py-1 text-ink",
				size === "sm" ? "px-2.5 text-type-label" : "px-3 text-type-menu",
			)}
			diff={proposed ? <span className="min-w-0">{diff}</span> : undefined}
		>
			<InputPrimitive
				data-slot="input"
				data-size={variant === "filled" ? size : undefined}
				className={cn(
					variant === "inline" ? INLINE : inputVariants({ size }),
					proposed && [behindDiff, "col-start-1 row-start-1 h-full", size === "sm" ? "min-h-7" : "min-h-8"],
				)}
				{...props}
			/>
		</DiffFrame>
	);
}
