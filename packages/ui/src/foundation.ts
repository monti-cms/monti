// ui의 기초 부품. shadcn/ui(base-nova, Base UI) 원본을 Monti 토큰으로 옮긴 부품(components/ui)과
// 그 위에 지은 Monti 부품(primitives). 겉에서는 className·style을 받지 않는다: 모양은 variant·size로만 고른다.
export { Button, type ButtonProps, type ButtonVariant, type ControlSize } from "./components/ui/button.tsx";
export { Card, type CardProps, type CardSurface } from "./components/ui/card.tsx";
export { Checkbox, type CheckboxProps } from "./components/ui/checkbox.tsx";
export {
	ContextMenu,
	ContextMenuItem,
	type ContextMenuItemProps,
	type ContextMenuProps,
	ContextMenuSeparator,
} from "./components/ui/context-menu.tsx";
export { Menu, MenuItem, type MenuItemProps, type MenuProps, MenuSeparator } from "./components/ui/dropdown-menu.tsx";
export { Field, type FieldProps } from "./components/ui/field.tsx";
export { type FieldSize, Input, type InputProps } from "./components/ui/input.tsx";
export { Kbd } from "./components/ui/kbd.tsx";
export { MultiSelect, type MultiSelectProps } from "./components/ui/multi-select.tsx";
export { Popover, PopoverItem, type PopoverItemProps, type PopoverProps } from "./components/ui/popover.tsx";
export { ProgressBar, type ProgressBarProps } from "./components/ui/progress.tsx";
export { Radio, RadioGroup, type RadioProps } from "./components/ui/radio-group.tsx";
export { ScrollArea, type ScrollAreaProps } from "./components/ui/scroll-area.tsx";
export { Select, type SelectOption, type SelectProps } from "./components/ui/select.tsx";
export { Switch, type SwitchProps } from "./components/ui/switch.tsx";
export {
	Table,
	TableBody,
	TableCaption,
	TableCell,
	type TableCellProps,
	TableFooter,
	TableHead,
	TableHeader,
	type TableHeadProps,
	type TableProps,
	TableRow,
	type TableRowProps,
} from "./components/ui/table.tsx";
export { Tab, TabList, TabPanel, type TabProps, Tabs } from "./components/ui/tabs.tsx";
export { Textarea, type TextareaProps } from "./components/ui/textarea.tsx";
export { AiText } from "./primitives/ai.tsx";
export { type BrandSize, MontiEyes, type MontiEyesProps, MontiLogo, type MontiLogoProps } from "./primitives/brand.tsx";
export { Chip, type ChipProps } from "./primitives/chip.tsx";
export { Icon, type IconSize } from "./primitives/icon.tsx";
export {
	MontiActor,
	type MontiActorHandle,
	type MontiActorPose,
	type MontiActorProps,
	type MontiActorReaction,
} from "./primitives/monti-actor.tsx";
export {
	MontiMotion,
	type MontiMotionProps,
	type MontiMotionState,
	ThinkingIndicator,
	type ThinkingIndicatorProps,
} from "./primitives/monti-motion.tsx";
export { SecretInput, type SecretInputProps } from "./primitives/secret-input.tsx";
export {
	SegmentedControl,
	type SegmentedControlProps,
	type SegmentedOption,
} from "./primitives/segmented-control.tsx";
export { SplitButton, type SplitButtonProps } from "./primitives/split-button.tsx";
export { type PublishStatus, StatusDot, type StatusDotProps, type StatusDotValue } from "./primitives/status-dot.tsx";
