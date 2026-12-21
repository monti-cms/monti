import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { type ComponentProps, type ReactNode, useId } from "react";
import { cn, focusRing } from "../../lib/utils.ts";
import { AiMark, describedBy } from "./ai-mark.tsx";
import { ChoiceLabel } from "./choice-label.tsx";
import { type Proposal, ProposalActions, ProposalMark, ProposedChoice } from "./proposal.tsx";

// shadcn/ui(base-nova) switch. 36×20 원형 트랙, 16px 손잡이, 안쪽 여백 2px. 켜지면 primary(ink) 트랙에 on-primary 손잡이. 제안이 걸리면 제안한 상태가 빨갛게 선다.

export interface SwitchProps
	extends Omit<ComponentProps<typeof SwitchPrimitive.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
	/** 이름의 자리. 기본은 스위치 오른쪽(`"inline"`)이고, `"row"`는 이름을 왼쪽 끝, 스위치를 오른쪽 끝에 둔 설정 한 줄이다. */
	layout?: "inline" | "row";
	/** Monti의 제안이 걸려 있으면 트랙이 빨갛게 서고, 이름 옆에 한 고리, 줄 끝에 `거절 | 수락`이 선다. 켜짐은 제안한 상태로 준다. */
	proposal?: Proposal;
	/** 번역 칸의 원문 상태 단추(FieldSource). `"row"`에서 이름(과 고리) 바로 뒤, 이름 밖에 선다. */
	source?: ReactNode;
}

export function Switch({ label, layout = "inline", proposal, source, id, ...props }: SwitchProps) {
	const fallbackId = useId();
	const controlId = id ?? fallbackId;
	const labelId = `${controlId}-label`;
	const markId = proposal ? `${controlId}-ai` : undefined;
	const row = Boolean(label) && layout === "row";
	/** 이름 뒤에 고리나 원문 단추가 서는지. */
	const between = Boolean(proposal) || Boolean(source);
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
				(!label || row) && "data-disabled:opacity-40",
				row && "ms-2",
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
	if (row) {
		// 설정 한 줄: [이름] [고리] [원문 단추] … [거절 | 수락] [스위치]. 스위치는 이름 밖에 서서 제안 · 원문 단추가
		// 오가도 같은 자리에 남아 초점을 잃지 않는다. 좁으면 이름만 말줄임된다.
		return (
			<div data-slot="switch-row" className="flex w-full min-w-0 items-center gap-1">
				<label
					id={labelId}
					htmlFor={controlId}
					data-slot="choice-label"
					data-disabled={props.disabled || undefined}
					className={cn(
						"min-w-0 cursor-pointer select-none truncate font-semibold text-ink text-type-label data-disabled:pointer-events-none data-disabled:opacity-40",
						// 사이에 서는 것이 없으면 이름이 줄을 다 채워 빈 곳을 눌러도 켜진다.
						!between && "flex-1",
					)}
				>
					{label}
				</label>
				{proposal ? (
					<ProposalMark name={label} proposal={proposal}>
						<AiMark id={markId} label={proposal.markLabel} />
					</ProposalMark>
				) : null}
				{source ? (
					// 단추(24px)가 서도 줄의 높이는 스위치(20px) 그대로다.
					<div data-slot="switch-source-slot" className="-my-0.5 flex flex-none items-center">
						{source}
					</div>
				) : null}
				{between ? <span className="flex-1" /> : null}
				{proposal ? <ProposalActions name={label} {...proposal} /> : null}
				{control}
			</div>
		);
	}
	return (
		<ProposedChoice markId={markId} name={label} proposal={proposal}>
			{label ? (
				<ChoiceLabel id={labelId} htmlFor={controlId} disabled={props.disabled}>
					{control}
					{label}
				</ChoiceLabel>
			) : (
				control
			)}
			{source}
		</ProposedChoice>
	);
}
