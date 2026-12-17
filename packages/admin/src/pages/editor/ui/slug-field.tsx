import { Button, Field, Input } from "@monti-cms/ui";
import { useRef } from "react";
import { flushSync } from "react-dom";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { slugFromTitle } from "../model/slug.ts";

interface SlugFieldProps {
	value: string | null;
	/** 주소를 만들 글 제목. */
	title: string;
	error?: string;
	disabled?: boolean;
	onChange: (next: string | null) => void;
}

/** 글 주소 칸. `제목으로 만들기`는 지금 주소를 바로 바꾸고 값을 모두 골라, 마음에 들지 않으면 이어서 새로 칠 수 있게 한다. */
export function SlugField({ value, title, error, disabled = false, onChange }: SlugFieldProps) {
	const m = useMessages().editor.panel;
	const input = useRef<HTMLInputElement>(null);
	const made = slugFromTitle(title);
	const make = (
		<Button
			variant="quiet"
			size="xs"
			disabled={made === null || made === value}
			onClick={() => {
				// 새 값이 칸에 들어간 다음에 골라야 고른 것이 풀리지 않는다.
				flushSync(() => onChange(made));
				input.current?.focus();
				input.current?.select();
			}}
		>
			{m.slugFromTitle}
		</Button>
	);
	return (
		<Field label={m.slug} error={error} trail={disabled ? undefined : make}>
			<Input
				ref={input}
				size="md"
				value={value ?? ""}
				placeholder={m.slugPlaceholder}
				disabled={disabled}
				aria-label={m.slug}
				aria-invalid={Boolean(error) || undefined}
				onChange={(event) => {
					const raw = event.target.value;
					onChange(raw.trim() === "" ? null : raw);
				}}
			/>
		</Field>
	);
}
