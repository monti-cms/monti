import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon, MinusIcon } from "lucide-react";
import { type ComponentProps, type MouseEvent, type ReactNode, useId } from "react";
import { cn, focusRing } from "../../lib/utils.ts";
import { describedBy } from "./ai-mark.tsx";
import { CHOICE_BADGE, CHOICE_BADGE_ICON, ChoiceLabel, type ChoiceVariant } from "./choice-label.tsx";
import { type Proposal, ProposedChoice } from "./proposal.tsx";

// shadcn/ui(base-nova) checkbox. 16px 정사각(rounded-mark), 1.5px line-strong 테두리. 켜지면 primary(ink)로 찬다. 제안이 걸리면 제안한 상태가 빨갛게 선다.
// `variant="badge"`는 카드 모서리에 서는 24px 원(라디오와 같은 모양)이다.

export interface CheckboxProps
	extends Omit<ComponentProps<typeof CheckboxPrimitive.Root>, "className" | "style" | "children" | "onToggle"> {
	label?: ReactNode;
	/** 팝오버·메뉴 행 안에서 라벨 클릭 영역을 행 전체로 넓힌다. */
	fullWidth?: boolean;
	/** Monti의 제안이 걸려 있으면 상자가 빨갛게 서고, 이름 옆에 한 고리, 줄 끝에 `거절 | 수락`이 선다. 켜짐은 제안한 상태로 준다. */
	proposal?: Proposal;
	/** `box`(기본)는 16px 네모, `badge`는 카드 위 24px 둥근 표시. */
	variant?: ChoiceVariant;
	/** 켜고 끌 때 Shift를 함께 눌렀는지까지 받는다(표 · 격자의 구간 고르기). 글쇠(Space)로 눌러도 같다. */
	onToggle?: (checked: boolean, options: { shiftKey: boolean }) => void;
}

/** Shift를 누른 채 누르면 브라우저가 앞서 누른 곳부터 글자를 고른다. 구간 고르기에서는 막는다. */
const keepTextUnselected = (event: MouseEvent) => {
	if (event.shiftKey) event.preventDefault();
};

export function Checkbox({
	label,
	fullWidth = false,
	proposal,
	variant = "box",
	id,
	onToggle,
	...props
}: CheckboxProps) {
	const fallbackId = useId();
	const controlId = id ?? fallbackId;
	const labelId = `${controlId}-label`;
	const markId = proposal ? `${controlId}-ai` : undefined;
	const box = (
		<CheckboxPrimitive.Root
			id={controlId}
			data-slot="checkbox"
			// 이름을 바로 잇는다. 없으면 Field 안에서 Field의 라벨로 읽힌다.
			aria-labelledby={label ? labelId : undefined}
			className={cn(
				"peer relative flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-mark border-[length:var(--monti-stroke-control)] border-line-strong bg-block text-on-primary outline-none transition-colors after:absolute after:-inset-1.5",
				variant === "badge" && `${CHOICE_BADGE} after:hidden`,
				focusRing,
				"aria-invalid:tone-danger aria-invalid:border-danger-line aria-invalid:not-data-checked:not-data-indeterminate:bg-danger-soft data-disabled:cursor-not-allowed data-checked:border-primary data-indeterminate:border-primary data-checked:bg-primary data-indeterminate:bg-primary",
				// 라벨이 있으면 라벨 묶음이 통째로 흐려지므로 상자는 따로 흐리지 않는다.
				!label && "data-disabled:opacity-40",
				proposal && "tone-ai",
			)}
			onMouseDown={onToggle ? keepTextUnselected : undefined}
			{...props}
			onCheckedChange={(checked, details) => {
				props.onCheckedChange?.(checked, details);
				onToggle?.(checked, { shiftKey: (details.event as Partial<PointerEvent>).shiftKey === true });
			}}
			aria-describedby={describedBy(props["aria-describedby"], markId)}
		>
			<CheckboxPrimitive.Indicator
				data-slot="checkbox-indicator"
				keepMounted={false}
				className={cn(
					"grid place-content-center text-current transition-none [&>svg]:size-3",
					variant === "badge" && CHOICE_BADGE_ICON,
				)}
			>
				{props.indeterminate ? <MinusIcon strokeWidth={2.75} /> : <CheckIcon strokeWidth={2.75} />}
			</CheckboxPrimitive.Indicator>
		</CheckboxPrimitive.Root>
	);
	return (
		<ProposedChoice markId={markId} name={label} proposal={proposal}>
			{label ? (
				<ChoiceLabel id={labelId} htmlFor={controlId} disabled={props.disabled} fullWidth={fullWidth && !proposal}>
					{box}
					{label}
				</ChoiceLabel>
			) : (
				box
			)}
		</ProposedChoice>
	);
}
