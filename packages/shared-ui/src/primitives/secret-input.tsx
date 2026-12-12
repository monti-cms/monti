import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Button } from "./button.tsx";
import { Input, type InputProps } from "./field.tsx";
import { Icon } from "./icon.tsx";

export type SecretInputProps = Omit<InputProps, "type">;

/** 비밀번호·API 키 칸. 값을 가리고, 칸 안 오른쪽의 보기 버튼으로 잠깐 드러낸다. */
export function SecretInput({ size = "md", ...rest }: SecretInputProps) {
	const [shown, setShown] = useState(false);
	return (
		<span className="monti-secret monti:relative monti:flex monti:w-full monti:items-center">
			<Input {...rest} size={size} type={shown ? "text" : "password"} />
			<Button
				variant="quiet"
				size="xs"
				iconOnly
				aria-label="값 보기"
				aria-pressed={shown}
				disabled={rest.disabled}
				onClick={() => setShown((value) => !value)}
			>
				<Icon icon={shown ? EyeOff : Eye} />
			</Button>
		</span>
	);
}
