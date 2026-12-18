import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { CheckIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, use, useId } from "react";
import { cn, focusRing } from "../../lib/utils.ts";
import { FieldMarkId } from "./ai-mark.tsx";
import { CHOICE_BADGE, CHOICE_BADGE_ICON, ChoiceLabel, type ChoiceVariant } from "./choice-label.tsx";

// shadcn/ui(base-nova) radio-group(RadioGroup · RadioGroupItem). 18px 원, 켜지면 primary(ink) 테두리와 가운데 점. 제안이 걸리면 제안한 쪽이 빨갛게, 지금 쪽이 흐리게 선다.
// `variant="badge"`는 카드 모서리에 서는 24px 원(체크박스와 같은 모양): 켜지면 primary로 차고 흰 체크가 선다.

export function RadioGroup(props: Omit<ComponentProps<typeof RadioGroupPrimitive>, "className" | "style">) {
	return <RadioGroupPrimitive data-slot="radio-group" className="flex flex-col gap-2.5" {...props} />;
}

export interface RadioProps
	extends Omit<ComponentProps<typeof RadioPrimitive.Root>, "className" | "style" | "children"> {
	label?: ReactNode;
	/** Monti의 제안이 걸려 있을 때: 고르자고 한 쪽은 `to`(빨갛게, 묶음의 값으로 준다), 지금 고른 쪽은 `from`(점이 흐리게 남는다). */
	proposed?: "to" | "from";
	/** `box`(기본)는 18px 원과 가운데 점, `badge`는 카드 위 24px 둥근 표시. */
	variant?: ChoiceVariant;
}

export function Radio({ label, proposed, variant = "box", id, ...props }: RadioProps) {
	const badge = variant === "badge";
	const fallbackId = useId();
	const controlId = id ?? fallbackId;
	const labelId = `${controlId}-label`;
	const markId = use(FieldMarkId);
	return (
		<ChoiceLabel id={labelId} htmlFor={controlId} disabled={props.disabled}>
			<RadioPrimitive.Root
				id={controlId}
				data-slot="radio-group-item"
				// 이름을 바로 잇는다. 없으면 Field 안의 라디오가 모두 Field의 라벨로 읽힌다.
				aria-labelledby={label ? labelId : undefined}
				className={cn(
					"peer relative flex aspect-square size-4.5 shrink-0 cursor-pointer items-center justify-center rounded-full border-[length:var(--monti-stroke-control)] border-line-strong bg-block outline-none transition-colors after:absolute after:-inset-x-3 after:-inset-y-2",
					badge && `${CHOICE_BADGE} after:hidden`,
					focusRing,
					"aria-invalid:tone-danger aria-invalid:border-danger-line aria-invalid:not-data-checked:bg-danger-soft data-disabled:cursor-not-allowed data-checked:border-primary",
					proposed === "to" && "tone-ai",
					proposed === "from" && "opacity-40",
				)}
				// Field의 설명은 묶음 안 모든 라디오에 이어진다. 고리의 설명은 고르자고 한 쪽에만 남긴다.
				render={({ "aria-describedby": described, ...root }) => (
					<span {...root} aria-describedby={proposed === "to" ? described : without(described, markId)} />
				)}
				{...props}
			>
				{badge ? (
					<RadioPrimitive.Indicator
						data-slot="radio-group-indicator"
						className={cn("grid place-content-center text-current", CHOICE_BADGE_ICON)}
					>
						<CheckIcon strokeWidth={2.75} />
					</RadioPrimitive.Indicator>
				) : (
					<RadioPrimitive.Indicator
						data-slot="radio-group-indicator"
						className="flex size-2 items-center justify-center rounded-full bg-primary"
					/>
				)}
				{proposed === "from" ? (
					<span aria-hidden="true" className="in-data-checked:hidden size-2 rounded-full bg-primary" />
				) : null}
			</RadioPrimitive.Root>
			{label}
		</ChoiceLabel>
	);
}

function without(ids: string | undefined, id: string | undefined) {
	return (
		ids
			?.split(" ")
			.filter((each) => each !== id)
			.join(" ") || undefined
	);
}
