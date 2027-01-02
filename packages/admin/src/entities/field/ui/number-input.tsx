import { Input } from "@monti-cms/ui";
import { useLayoutEffect, useRef } from "react";

/** 입력 중의 소수점과 지수 등은 브라우저가 들고, 숫자 값만 편집 상태에 넘긴다. */
export function NumberInput({
	value,
	onChange,
	label,
	disabled = false,
}: {
	value: unknown;
	onChange: (next: number | undefined) => void;
	label: string;
	disabled?: boolean;
}) {
	const input = useRef<HTMLInputElement>(null);
	const number = typeof value === "number" ? value : undefined;
	useLayoutEffect(() => {
		const element = input.current;
		if (!element) return;
		// 친 숫자가 되돌아온 경우에는 입력 중인 모양(0.0 등)을 덮어쓰지 않는다.
		const entered = Number.isNaN(element.valueAsNumber) ? undefined : element.valueAsNumber;
		if (entered !== number) element.value = number === undefined ? "" : String(number);
	}, [number]);
	return (
		<Input
			ref={input}
			size="md"
			type="number"
			step="any"
			defaultValue={number === undefined ? "" : String(number)}
			disabled={disabled}
			aria-label={label}
			onChange={(event) => {
				const next = event.currentTarget.valueAsNumber;
				onChange(Number.isNaN(next) ? undefined : next);
			}}
		/>
	);
}
