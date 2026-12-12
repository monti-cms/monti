import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import type { FieldSize } from "./field.tsx";
import { Icon } from "./icon.tsx";

export interface SelectOption {
	value: string;
	label: string;
}

export interface SelectProps {
	options: readonly SelectOption[];
	value?: string | null;
	defaultValue?: string | null;
	onValueChange?: (value: string) => void;
	placeholder?: ReactNode;
	size?: FieldSize;
	disabled?: boolean;
	ai?: boolean;
	invalid?: boolean;
	"aria-label"?: string;
}

/** 목록에서 하나를 고른다. 접힌 쪽 끝에 Lucide 쐐기 아이콘이 선다. */
export function Select({ options, placeholder, size = "md", ai, invalid, onValueChange, ...rest }: SelectProps) {
	return (
		<BaseSelect.Root
			items={options as SelectOption[]}
			onValueChange={(next) => {
				if (typeof next === "string") onValueChange?.(next);
			}}
			disabled={rest.disabled}
			value={rest.value}
			defaultValue={rest.defaultValue}
		>
			<BaseSelect.Trigger
				className="monti-select-trigger"
				data-size={size}
				data-ai={ai || undefined}
				aria-invalid={invalid || undefined}
				aria-label={rest["aria-label"]}
			>
				<BaseSelect.Value>
					{(selected: string | null) =>
						selected ? (
							(options.find((option) => option.value === selected)?.label ?? selected)
						) : (
							<span data-placeholder>{placeholder}</span>
						)
					}
				</BaseSelect.Value>
				<BaseSelect.Icon className="monti-select-icon">
					<Icon icon={ChevronDown} />
				</BaseSelect.Icon>
			</BaseSelect.Trigger>
			<BaseSelect.Portal>
				<BaseSelect.Positioner className="monti-positioner" sideOffset={6} alignItemWithTrigger={false}>
					<BaseSelect.Popup className="monti-menu" data-monti-level="2">
						<BaseSelect.List>
							{options.map((option) => (
								<BaseSelect.Item key={option.value} value={option.value} className="monti-menu-item">
									<BaseSelect.ItemText>{option.label}</BaseSelect.ItemText>
									<BaseSelect.ItemIndicator className="monti-menu-trail">
										<Icon icon={Check} size="sm" />
									</BaseSelect.ItemIndicator>
								</BaseSelect.Item>
							))}
						</BaseSelect.List>
					</BaseSelect.Popup>
				</BaseSelect.Positioner>
			</BaseSelect.Portal>
		</BaseSelect.Root>
	);
}
