import { Field, Input } from "@monti-cms/ui";
import { type ReactNode, useState } from "react";
import { datetimeLocalToIso, isoToDatetimeLocal } from "../model/datetime.ts";

interface DateFieldProps {
	label: string;
	error?: string;
	/** 칸 아래의 설명. 오류가 있으면 오류가 대신 선다. */
	help?: string;
	value: unknown;
	disabled: boolean;
	/** 칸 이름 옆에 서는 표시(`필수`, 원문 상태 단추). */
	source?: ReactNode;
	/** 온전한 날짜면 오프셋이 붙은 ISO 문자열, 지웠으면 `undefined`다. */
	onChange: (next: string | undefined) => void;
}

/**
 * 스키마 `date` 필드. 치는 동안의 값(`0002-…`)은 이 칸이 들고 있고, 연도 네 자리까지 온전한 날짜가 되거나 모두 지웠을 때만 넘긴다.
 * 다 치지 않고 칸을 나가면 저장된 날짜로 돌아간다.
 */
export function DateField({ label, error, help, value, disabled, source, onChange }: DateFieldProps) {
	// 어떤 값을 고치던 글인지 함께 적는다. 최신본을 불러오는 것처럼 밖에서 값이 바뀌면 치던 글은 버린다.
	const [typing, setTyping] = useState<{ text: string; from: unknown } | null>(null);

	/** 넘길 수 있는 값이면 넘긴다. 일부 칸만 비었을 때도 브라우저는 빈 글을 주므로 `badInput`으로 가려낸다. */
	const commit = ({ value: text, validity }: HTMLInputElement) => {
		const next = datetimeLocalToIso(text);
		const done = next !== undefined || (text === "" && !validity.badInput);
		if (done) onChange(next);
		return done;
	};

	return (
		<Field label={label} error={error} help={help} source={source}>
			<Input
				size="md"
				type="datetime-local"
				max="9999-12-31T23:59"
				value={typing && typing.from === value ? typing.text : isoToDatetimeLocal(value)}
				disabled={disabled}
				aria-label={label}
				onChange={({ target }) => setTyping(commit(target) ? null : { text: target.value, from: value })}
				onBlur={({ target }) => {
					// 빈 글에서 빈 글로 가는 동안에는 `change`가 오지 않아, 나머지 칸까지 지운 것을 여기서 안다.
					if (typing && target.value === "") commit(target);
					setTyping(null);
				}}
			/>
		</Field>
	);
}
