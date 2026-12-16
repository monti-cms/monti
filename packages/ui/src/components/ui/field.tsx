import { Field as FieldPrimitive } from "@base-ui/react/field";
import { type ReactNode, useId } from "react";
import { AiMark, FieldMarkId } from "./ai-mark.tsx";
import { type Proposal, ProposalActions, ProposalMark } from "./proposal.tsx";

// shadcn/ui(base-nova) field의 세로 배치(Field · FieldLabel · FieldDescription · FieldError).
// Base UI Field 부품으로 그려 라벨과 칸이 저절로 이어지고 오류가 칸의 aria-invalid로 옮겨 간다.

export interface FieldProps {
	label?: ReactNode;
	help?: ReactNode;
	/** 오류 문구. 칸 아래 빨간 글자로 서고, 칸은 옅은 빨간 바탕에 빨간 선이 선다(모든 오류가 같은 모양). */
	error?: ReactNode;
	/** Monti의 제안이 걸려 있으면 라벨 옆에 한 고리, 줄 끝에 `거절 | 수락`이 선다. 바뀌는 내용은 칸의 `diff`로 보인다. */
	proposal?: Proposal;
	/** 라벨 줄의 오른쪽 끝에 서는 것: 글자 수(`7 / 80`)나 `추가` 버튼. 라벨 밖이라 칸의 이름은 라벨 그대로 남는다. */
	trail?: ReactNode;
	children: ReactNode;
}

/** 라벨, 칸, 도움말 문구를 묶는다. 칸은 안에 Input, Textarea, Select를 넣는다. */
export function Field({ label, help, error, proposal, trail, children }: FieldProps) {
	const markId = useId();
	return (
		<FieldPrimitive.Root
			data-slot="field"
			data-orientation="vertical"
			invalid={Boolean(error)}
			className="group/field flex w-full min-w-0 flex-col gap-1.5"
		>
			{label || proposal || trail ? (
				<div className="flex items-center gap-1">
					{label ? (
						<FieldPrimitive.Label
							data-slot="field-label"
							className="flex min-w-0 select-none items-center gap-2 font-semibold text-ink text-type-label group-data-disabled/field:opacity-40"
						>
							{label}
						</FieldPrimitive.Label>
					) : null}
					{proposal ? (
						<>
							{/* 라벨 밖에 두고 설명(aria-describedby)으로 이어, 칸의 이름은 라벨 그대로 남는다. */}
							<ProposalMark name={label} proposal={proposal}>
								<FieldPrimitive.Description
									id={markId}
									data-slot="field-ai"
									render={<span />}
									className="flex flex-none"
								>
									<AiMark label={proposal.markLabel} />
								</FieldPrimitive.Description>
							</ProposalMark>
							<span className="flex-1" />
							<ProposalActions name={label} {...proposal} />
						</>
					) : null}
					{trail ? (
						// 버튼이 서도 라벨 줄의 높이(16px)는 다른 칸과 같다.
						<div
							data-slot="field-trail"
							className="-my-1 flex flex-none grow items-center justify-end text-ink-soft text-type-caption"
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
