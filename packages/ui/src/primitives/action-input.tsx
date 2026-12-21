import type { LucideIcon } from "lucide-react";
import type { InputProps } from "../components/ui/input.tsx";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../components/ui/input-group.tsx";
import { Tooltip } from "../components/ui/tooltip.tsx";
import { Icon } from "./icon.tsx";

export interface ActionInputProps extends Omit<InputProps, "diff"> {
	/** 칸 안 오른쪽의 24px 아이콘 버튼. `label`이 버튼의 접근성 이름이자 말풍선이다. */
	action: {
		icon: LucideIcon;
		label: string;
		onClick: () => void;
		disabled?: boolean;
	};
}

/**
 * 칸 안 오른쪽에 아이콘 버튼 하나가 서는 입력칸(주소의 `제목으로 만들기`). SecretInput의 보기 버튼과 같은 자리 · 크기다.
 * shadcn의 InputGroup이라 초점 고리는 바깥 칸 하나만 그린다. `ref`는 안의 `<input>`을 가리킨다.
 */
export function ActionInput({ size = "md", action, ...props }: ActionInputProps) {
	return (
		<InputGroup size={size}>
			<InputGroupInput {...props} size={size} />
			<InputGroupAddon>
				<Tooltip label={action.label}>
					<InputGroupButton
						aria-label={action.label}
						disabled={props.disabled || action.disabled}
						onClick={action.onClick}
					>
						<Icon icon={action.icon} />
					</InputGroupButton>
				</Tooltip>
			</InputGroupAddon>
		</InputGroup>
	);
}
