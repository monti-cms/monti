import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { type ComponentProps, type ReactNode, useId } from "react";
import { cn, focusRing } from "../../lib/utils.ts";
import { describedBy } from "./ai-mark.tsx";
import { ChoiceLabel } from "./choice-label.tsx";
import { type Proposal, ProposedChoice } from "./proposal.tsx";

// shadcn/ui(base-nova) switch. 36×20 원형 트랙, 16px 손잡이, 안쪽 여백 2px. 켜지면 primary(ink) 트랙에 on-primary 손잡이. 제안이 걸리면 제안한 상태가 빨갛게 선다.

export interface SwitchProps
	extends Omit<ComponentProps<typeof SwitchPrimitive.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
	/** 이름의 자리. 기본은 스위치 오른쪽(`"inline"`)이고, `"row"`는 이름을 왼쪽 끝, 스위치를 오른쪽 끝에 둔 설정 한 줄이다. */
	layout?: "inline" | "row";
	/** Monti의 제안이 걸려 있으면 트랙이 빨갛게 서고, 이름 옆에 한 고리, 줄 끝에 `거절 | 수락`이 선다. 켜짐은 제안한 상태로 준다. */
	proposal?: Proposal;
}

export function Switch({ label, layout = "inline", proposal, id, ...props }: SwitchProps) {
	const fallbackId = useId();
	const controlId = id ?? fallbackId;
	const labelId = `${controlId}-label`;
	const markId = proposal ? `${controlId}-ai` : undefined;
	const control = (
		<SwitchPrimitive.Root
			id={controlId}
			data-slot="switch"
			// 이름을 바로 잇는다. 없으면 Field 안에서 Field의 라벨로 읽힌다.
			aria-labelledby={label ? labelId : undefined}
			className={cn(
				"peer group/switch relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent p-px outline-none transition-colors after:absolute after:inset-x-0 after:-inset-y-2",
				focusRing,
				"aria-invalid:tone-danger aria-invalid:border-danger-line data-disabled:cursor-not-allowed data-checked:bg-primary data-unchecked:bg-fill-hover aria-invalid:data-unchecked:bg-danger-soft",
				!label && "data-disabled:opacity-40",
				proposal && "tone-ai",
			)}
			{...props}
			aria-describedby={describedBy(props["aria-describedby"], markId)}
		>
			<SwitchPrimitive.Thumb
				data-slot="switch-thumb"
				className="pointer-events-none block size-4 rounded-full bg-thumb ring-0 transition-transform data-checked:translate-x-4 data-unchecked:translate-x-0 group-data-checked/switch:bg-on-primary motion-reduce:transition-none"
			/>
		</SwitchPrimitive.Root>
	);
	return (
		<ProposedChoice markId={markId} name={label} proposal={proposal}>
			{label ? (
				<ChoiceLabel id={labelId} htmlFor={controlId} disabled={props.disabled} row={layout === "row"}>
					{control}
					{label}
				</ChoiceLabel>
			) : (
				control
			)}
		</ProposedChoice>
	);
}
