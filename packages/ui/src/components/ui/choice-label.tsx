import type { ReactNode } from "react";

/** 체크박스·라디오·스위치와 그 이름을 한 덩어리로 감싼다. 이름을 눌러도 켜지고, 꺼진 컨트롤이면 통째로 흐려진다. */
export function ChoiceLabel({ disabled, children }: { disabled?: boolean; children: ReactNode }) {
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: 컨트롤(Base UI 체크박스·라디오·스위치)이 children 안에 있다.
		<label
			data-slot="choice-label"
			data-disabled={disabled || undefined}
			className="inline-flex cursor-pointer items-center gap-2 text-ink text-type-body data-disabled:pointer-events-none data-disabled:opacity-40"
		>
			{children}
		</label>
	);
}
