import { Popover as BasePopover } from "@base-ui/react/popover";
import type { HTMLAttributes } from "react";

type PopoverRootProps = Omit<BasePopover.Root.Props, "className" | "style">;
export function Popover(props: PopoverRootProps) {
	return <BasePopover.Root {...props} />;
}

export type PopoverTriggerProps = Omit<BasePopover.Trigger.Props, "className" | "style">;
export function PopoverTrigger(props: PopoverTriggerProps) {
	const { className: _className, style: _style, ...triggerProps } = props as BasePopover.Trigger.Props;
	return <BasePopover.Trigger {...triggerProps} className="mt-popover-trigger" />;
}

export interface PopoverContentProps extends Omit<BasePopover.Popup.Props, "className" | "style"> {
	width?: "sm" | "md" | "lg" | "auto" | "anchor";
	padding?: "default" | "menu" | "none";
	side?: BasePopover.Positioner.Props["side"];
	align?: BasePopover.Positioner.Props["align"];
	sideOffset?: number;
	alignOffset?: number;
	anchor?: BasePopover.Positioner.Props["anchor"];
}

export function PopoverContent({
	width = "md",
	padding = "default",
	side = "bottom",
	align = "center",
	sideOffset = 4,
	alignOffset = 0,
	anchor,
	...props
}: PopoverContentProps) {
	const { className: _className, style: _style, ...popupProps } = props as BasePopover.Popup.Props;
	return (
		<BasePopover.Portal>
			<BasePopover.Positioner
				className="mt-popover-positioner"
				anchor={anchor}
				side={side}
				align={align}
				sideOffset={sideOffset}
				alignOffset={alignOffset}
				collisionPadding={8}
			>
				<BasePopover.Popup
					{...popupProps}
					className="mt-popover"
					data-width={width}
					data-padding={padding}
					data-shape="square"
				>
					{props.children}
				</BasePopover.Popup>
			</BasePopover.Positioner>
		</BasePopover.Portal>
	);
}

export type PopoverHeaderProps = Omit<HTMLAttributes<HTMLDivElement>, "className" | "style">;
export function PopoverHeader(props: PopoverHeaderProps) {
	const { className: _className, style: _style, ...headerProps } = props as HTMLAttributes<HTMLDivElement>;
	return <div {...headerProps} className="mt-popover-header" />;
}

export type PopoverTitleProps = Omit<BasePopover.Title.Props, "className" | "style">;
export function PopoverTitle(props: PopoverTitleProps) {
	const { className: _className, style: _style, ...titleProps } = props as BasePopover.Title.Props;
	return <BasePopover.Title {...titleProps} className="mt-popover-title" />;
}

export type PopoverDescriptionProps = Omit<BasePopover.Description.Props, "className" | "style">;
export function PopoverDescription(props: PopoverDescriptionProps) {
	const { className: _className, style: _style, ...descriptionProps } = props as BasePopover.Description.Props;
	return <BasePopover.Description {...descriptionProps} className="mt-popover-description" />;
}
