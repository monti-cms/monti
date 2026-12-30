import { Button, Icon, Input } from "@monti-cms/ui";
import { CornerDownLeft } from "lucide-react";
import { type FormEvent, type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";

export interface LineFormProps {
	/** 폼의 이름. 칸 하나의 이름으로 충분하면 비운다. */
	name?: string;
	/** 칸의 이름. */
	label: string;
	placeholder: string;
	value: string;
	/** 칸 바로 아래에 보일 오류. */
	error: ReactNode;
	/** 내는 단추의 이름. */
	submitLabel: string;
	onChange: (value: string) => void;
	onSubmit: () => void;
	/** 내는 단추 뒤에 서는 단추. */
	action?: ReactNode;
}

/** 글 한 줄을 받는 작은 폼: 칸과 내는 단추가 한 줄에 서고 오류는 그 아래에 선다. 링크 주소와 속성 하나짜리 맞춤 마크가 함께 쓴다. */
export function LineForm({
	name,
	label,
	placeholder,
	value,
	error,
	submitLabel,
	onChange,
	onSubmit,
	action,
}: LineFormProps) {
	const input = useRef<HTMLInputElement>(null);
	/** 낸 횟수. 같은 오류로 다시 거절돼도 알림이 다시 간다. */
	const [tries, setTries] = useState(0);
	const submit = (event: FormEvent) => {
		event.preventDefault();
		event.stopPropagation();
		// 단추를 눌러 냈어도, 거절되면 바로 고칠 수 있게 초점을 칸에 둔다.
		input.current?.focus();
		setTries((was) => was + 1);
		onSubmit();
	};
	const keepComposing = (event: KeyboardEvent) => {
		if (event.key === "Enter" && isComposingKey(event.nativeEvent)) event.preventDefault();
	};
	return (
		<form aria-label={name} noValidate onSubmit={submit} onKeyDown={keepComposing} className="flex flex-col gap-1">
			<div className="flex items-center gap-1">
				<div className="w-56">
					<Input
						ref={input}
						size="sm"
						autoFocus
						value={value}
						placeholder={placeholder}
						aria-label={label}
						aria-invalid={error ? true : undefined}
						onChange={(event) => onChange(event.target.value)}
					/>
				</div>
				<Button type="submit" variant="primary" size="sm" iconOnly aria-label={submitLabel}>
					<Icon icon={CornerDownLeft} size="sm" />
				</Button>
				{action}
			</div>
			{error ? (
				<p key={tries} role="alert" className="m-0 text-danger text-type-caption">
					{error}
				</p>
			) : null}
		</form>
	);
}
