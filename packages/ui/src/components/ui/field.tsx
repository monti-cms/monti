import { Field as FieldPrimitive } from "@base-ui/react/field";
import { type ReactNode, useId } from "react";
import { AiMark, FieldMarkId } from "./ai-mark.tsx";
import { type Proposal, ProposalActions, ProposalMark } from "./proposal.tsx";

// shadcn/ui(base-nova) field의 세로 배치(Field · FieldLabel · FieldDescription · FieldError).
// Base UI Field 부품으로 그려 라벨과 칸이 저절로 이어지고 오류가 칸의 aria-invalid로 옮겨 간다.

export interface FieldProps {
	label?: ReactNode;
	/** 안에 글이나 고르기를 받는 칸이 없으면(버튼 · 미디어 줄만 있으면) `false`. 이름이 가리킬 칸이 없는 `<label>` 대신 `<span>`으로 선다. */
	htmlLabel?: boolean;
	help?: ReactNode;
	/** 오류 문구. 칸 아래 빨간 글자로 서고, 칸은 옅은 빨간 바탕에 빨간 선이 선다(모든 오류가 같은 모양). */
	error?: ReactNode;
	/** Monti의 제안이 걸려 있으면 라벨 옆에 한 고리, 줄 끝에 `거절 | 수락`이 선다. 바뀌는 내용은 칸의 `diff`로 보인다. */
	proposal?: Proposal;
	/** 라벨 줄의 오른쪽 끝에 서는 것: 글자 수(`7 / 80`)나 `추가` 버튼. 라벨 밖이라 칸의 이름은 라벨 그대로 남는다. */
	trail?: ReactNode;
	/** `trail`의 색. 글자 수가 한도를 넘으면 `danger`를 준다. 안 주면 옅은 글자다. */
	trailTone?: "danger";
	/** 번역 칸의 원문 상태 단추(FieldSource). 라벨(과 고리) 바로 뒤에 라벨 밖으로 서서, 눌러도 칸에 초점이 가지 않는다. */
	source?: ReactNode;
	children: ReactNode;
}

/** 라벨, 칸, 도움말 문구를 묶는다. 칸은 안에 Input, Textarea, Select를 넣는다. */
export function Field({
	label,
	htmlLabel = true,
	help,
	error,
	proposal,
	trail,
	trailTone,
	source,
	children,
}: FieldProps) {
	const markId = useId();
	return (
		<FieldPrimitive.Root
			data-slot="field"
			data-orientation="vertical"
			invalid={Boolean(error)}
			className="flex w-full min-w-0 flex-col gap-1.5"
		>
			{label || proposal || trail || source ? (
				// 라벨 · 고리 · 원문 단추가 앞에 모이고 `거절 | 수락` · `trail`이 끝에 선다. 좁으면 라벨만 말줄임된다.
				<div className="flex min-w-0 items-center gap-1">
					{label ? (
						<FieldPrimitive.Label
							data-slot="field-label"
							nativeLabel={htmlLabel}
							render={htmlLabel ? undefined : <span />}
							className="flex min-w-0 select-none items-center gap-2 font-semibold text-ink text-type-label"
						>
							<span className="min-w-0 truncate">{label}</span>
						</FieldPrimitive.Label>
					) : null}
					{proposal ? (
						// 라벨 밖에 두고 설명(aria-describedby)으로 이어, 칸의 이름은 라벨 그대로 남는다.
						<ProposalMark name={label} proposal={proposal}>
							<FieldPrimitive.Description id={markId} data-slot="field-ai" render={<span />} className="flex flex-none">
								<AiMark label={proposal.markLabel} />
							</FieldPrimitive.Description>
						</ProposalMark>
					) : null}
					{source ? (
						// 단추(20px)가 서도 라벨 줄의 높이(16px)는 다른 칸과 같다.
						<div data-slot="field-source-slot" className="-my-0.5 flex flex-none items-center">
							{source}
						</div>
					) : null}
					{proposal ? (
						<>
							<span className="flex-1" />
							<ProposalActions name={label} {...proposal} />
						</>
					) : null}
					{trail ? (
						// 버튼(20px)이 서도 라벨 줄의 높이(16px)는 다른 칸과 같다.
						<div
							data-slot="field-trail"
							data-tone={trailTone}
							className="-my-0.5 flex flex-none grow items-center justify-end text-ink-soft text-type-caption tabular-nums data-[tone=danger]:text-danger"
						>
							{trail}
						</div>
					) : null}
				</div>
			) : null}
			<FieldMarkId.Provider value={markId}>{children}</FieldMarkId.Provider>
			{error ? (
				<FieldPrimitive.Error data-slot="field-error" match className="text-danger text-type-caption">
					{error}
				</FieldPrimitive.Error>
			) : help ? (
				<FieldPrimitive.Description data-slot="field-description" className="text-ink-soft text-type-caption">
					{help}
				</FieldPrimitive.Description>
			) : null}
		</FieldPrimitive.Root>
	);
}
