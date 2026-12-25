import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import type { InputProps } from "../components/ui/input.tsx";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../components/ui/input-group.tsx";
import { Icon } from "./icon.tsx";

export type SecretInputProps = Omit<InputProps, "type" | "diff"> & {
	/** 보기 토글 상태가 바뀔 때 불린다. */
	onShownChange?: (shown: boolean) => void;
};

/**
 * 비밀번호·API 키 칸. 값을 가리고, 칸 안 오른쪽의 보기 버튼으로 잠깐 드러낸다.
 * shadcn의 InputGroup이라 초점 고리는 바깥 칸 하나만 그린다.
 */
export function SecretInput({ size = "md", onShownChange, ...props }: SecretInputProps) {
	const [shown, setShown] = useState(false);
	return (
		<InputGroup size={size}>
			<InputGroupInput {...props} size={size} type={shown ? "text" : "password"} />
			<InputGroupAddon>
				<InputGroupButton
					aria-label="값 보기"
					aria-pressed={shown}
					disabled={props.disabled}
					onClick={() => {
						const next = !shown;
						setShown(next);
						onShownChange?.(next);
					}}
				>
					<Icon icon={shown ? EyeOff : Eye} />
				</InputGroupButton>
			</InputGroupAddon>
		</InputGroup>
	);
}
