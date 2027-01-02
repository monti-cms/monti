// ui의 기초 부품. shadcn/ui(base-nova, Base UI) 원본을 Monti 토큰으로 옮긴 부품(components/ui)과
// 그 위에 지은 Monti 부품(primitives). 겉에서는 className·style을 받지 않는다: 모양은 variant·size로만 고른다.

export { AiMark, type AiMarkProps } from "./components/ui/ai-mark.tsx";
export { Button, type ButtonProps, type ButtonVariant, type ControlSize } from "./components/ui/button.tsx";
export { Checkbox, type CheckboxProps } from "./components/ui/checkbox.tsx";
export {
	ContextMenu,
	ContextMenuItem,
	type ContextMenuItemProps,
	type ContextMenuProps,
	ContextMenuSeparator,
} from "./components/ui/context-menu.tsx";
export {
	Menu,
	MenuCheckboxItem,
	type MenuCheckboxItemProps,
	MenuItem,
	type MenuItemProps,
	type MenuProps,
	MenuRadioGroup,
	type MenuRadioGroupProps,
	MenuRadioItem,
	type MenuRadioItemProps,
	MenuSeparator,
	Submenu,
	type SubmenuProps,
} from "./components/ui/dropdown-menu.tsx";
export { Field, type FieldProps } from "./components/ui/field.tsx";
export { FieldSource, type FieldSourceLabels, type FieldSourceProps } from "./components/ui/field-source.tsx";
export { type FieldSize, Input, type InputProps } from "./components/ui/input.tsx";
export { Kbd } from "./components/ui/kbd.tsx";
export { MultiSelect, type MultiSelectProps } from "./components/ui/multi-select.tsx";
export {
	Popover,
	PopoverItem,
	type PopoverItemProps,
	type PopoverProps,
	PopoverRow,
} from "./components/ui/popover.tsx";
export { DiffAdded, DiffRemoved, type Proposal } from "./components/ui/proposal.tsx";
export { Radio, RadioGroup, type RadioProps } from "./components/ui/radio-group.tsx";
export { ScrollArea, type ScrollAreaProps, useScrollViewport } from "./components/ui/scroll-area.tsx";
export { Select, type SelectOption, type SelectProps } from "./components/ui/select.tsx";
export { Switch, type SwitchProps } from "./components/ui/switch.tsx";
export {
	Table,
	TableBody,
	TableCaption,
	TableCell,
	type TableCellProps,
	TableFooter,
	TableGroupRow,
	type TableGroupRowProps,
	TableHead,
	TableHeader,
	type TableHeadProps,
	type TableProps,
	TableRow,
	type TableRowProps,
	TableSpacerRow,
	type TableSpacerRowProps,
} from "./components/ui/table.tsx";
export { Tab, TabList, TabPanel, type TabProps, Tabs } from "./components/ui/tabs.tsx";
export { Textarea, type TextareaProps } from "./components/ui/textarea.tsx";
export { Tooltip, type TooltipProps, TooltipProvider } from "./components/ui/tooltip.tsx";
export { UiLanguageProvider } from "./lib/i18n.tsx";
export { ActionInput, type ActionInputProps } from "./primitives/action-input.tsx";
export {
	Badge,
	type BadgeProps,
	CountBadge,
	type CountBadgeProps,
	FieldAffix,
	type FieldAffixProps,
} from "./primitives/badge.tsx";
export {
	type BrandSize,
	MontiEyes,
	type MontiEyesProps,
	type MontiEyesState,
	type MontiFullState,
	MontiLogo,
	type MontiLogoProps,
} from "./primitives/brand.tsx";
export { ButtonLink, type ButtonLinkProps } from "./primitives/button-link.tsx";
export { Chip, type ChipProps } from "./primitives/chip.tsx";
export { CompactTile, type CompactTileProps } from "./primitives/compact-tile.tsx";
export { Branch, type BranchProps, Divider, type DividerProps } from "./primitives/divider.tsx";
export { FileRow, type FileRowProps, FileSlot, type FileSlotProps } from "./primitives/file-row.tsx";
export { Icon, type IconSize } from "./primitives/icon.tsx";
export { IconHint, type IconHintProps } from "./primitives/icon-hint.tsx";
export { ItemLink, type ItemLinkProps } from "./primitives/item-link.tsx";
export { LocaleBadge, type LocaleBadgeProps } from "./primitives/locale-badge.tsx";
export {
	MontiMotion,
	type MontiMotionProps,
	type MontiMotionState,
	ThinkingIndicator,
	type ThinkingIndicatorProps,
} from "./primitives/monti-motion.tsx";
export {
	type MontiSignInLook,
	MontiSignInMascot,
	type MontiSignInMascotProps,
	type MontiSignInOutcome,
} from "./primitives/monti-sign-in-mascot.tsx";
export { SecretInput, type SecretInputProps } from "./primitives/secret-input.tsx";
export {
	SegmentedControl,
	type SegmentedControlProps,
	type SegmentedOption,
} from "./primitives/segmented-control.tsx";
export { Skeleton, type SkeletonProps } from "./primitives/skeleton.tsx";
export {
	SourceDiff,
	SourceDiffMark,
	type SourceDiffMarkProps,
	type SourceDiffPart,
	type SourceDiffProps,
} from "./primitives/source-diff.tsx";
export {
	type SourceDiffItem,
	SourceDiffMedia,
	type SourceDiffMediaProps,
	SourceDiffTags,
	type SourceDiffTagsProps,
	SourceDiffValue,
	type SourceDiffValueProps,
	SourceMedia,
	type SourceMediaItem,
	type SourceMediaProps,
	SourceTags,
	type SourceTagsProps,
} from "./primitives/source-diff-values.tsx";
export { SplitButton, type SplitButtonProps } from "./primitives/split-button.tsx";
export {
	type PublishStatus,
	StatusDot,
	type StatusDotProps,
	type StatusDotValue,
	StatusLine,
} from "./primitives/status-dot.tsx";
export { Thumbnail, type ThumbnailProps } from "./primitives/thumbnail.tsx";
