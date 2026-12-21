import { ActionInput, Field, Input } from "@monti-cms/ui";
import { RefreshCw } from "lucide-react";
import { type ChangeEvent, useRef } from "react";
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

/**
 * 글 주소 칸. 칸 안 오른쪽의 `제목으로 만들기`는 지금 주소를 바로 바꾸고 값을 모두 골라, 마음에 들지 않으면 이어서 새로 칠 수 있게 한다.
 * 고칠 수 없는 칸에는 서지 않는다.
 */
export function SlugField({ value, title, error, disabled = false, onChange }: SlugFieldProps) {
	const m = useMessages().editor.panel;
	const input = useRef<HTMLInputElement>(null);
	const made = slugFromTitle(title);
	const props = {
		size: "md" as const,
		value: value ?? "",
		placeholder: m.slugPlaceholder,
		"aria-label": m.slug,
		"aria-invalid": Boolean(error) || undefined,
		onChange: (event: ChangeEvent<HTMLInputElement>) => {
			const raw = event.target.value;
			onChange(raw.trim() === "" ? null : raw);
		},
	};
	return (
		<Field label={m.slug} error={error}>
			{disabled ? (
				<Input {...props} disabled />
			) : (
				<ActionInput
					{...props}
					ref={input}
					action={{
						icon: RefreshCw,
						label: m.slugFromTitle,
						disabled: made === null || made === value,
						onClick: () => {
							// 새 값이 칸에 들어간 다음에 골라야 고른 것이 풀리지 않는다.
							flushSync(() => onChange(made));
							input.current?.focus();
							input.current?.select();
						},
					}}
				/>
			)}
		</Field>
	);
}
