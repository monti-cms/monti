import type { HTMLAttributes, ReactNode } from "react";

export type BoxTag =
	| "div"
	| "section"
	| "article"
	| "aside"
	| "header"
	| "footer"
	| "main"
	| "nav"
	| "ul"
	| "ol"
	| "li"
	| "span"
	| "form"
	| "label"
	| "a";
type LayoutSpace = 0 | 2 | 4 | 6 | 8 | 10 | 12 | 16 | 20 | 24 | 32 | 40 | 48;
export interface LayoutProps {
	padding?: LayoutSpace;
	paddingX?: LayoutSpace;
	paddingY?: LayoutSpace;
	paddingTop?: LayoutSpace;
	paddingBottom?: LayoutSpace;
	background?: "page" | "tool" | "muted" | "selected" | "emphasis" | "warning-muted" | "danger-muted";
	border?: "all" | "top" | "bottom" | "bottom-contrast" | "left" | "right" | "x" | "y" | "danger" | "dashed";
	radius?: "sm" | "md" | "lg" | "xl" | "full";
	width?:
		| "full"
		| "auto"
		| "fit"
		| "menu"
		| "panel"
		| "side-panel"
		| "assistant"
		| "sheet"
		| "content"
		| "sidebar"
		| "rail";
	maxWidth?: "full" | "menu" | "panel" | "content" | "sheet";
	minWidth?: "0" | "page";
	height?: "full" | "auto" | "screen" | "control-lg" | "control-md" | "control-sm" | "control-xs";
	minHeight?: "0" | "full" | "screen" | "empty";
	maxHeight?: "list" | "half" | "menu";
	grow?: boolean;
	shrink?: boolean;
	overflow?: "auto" | "hidden" | "clip" | "y" | "x";
	position?: "relative" | "sticky";
	hideBelow?: "sm" | "md" | "lg";
	hideBelowContainer?: "xl" | "2xl";
	container?: boolean;
	hideFrom?: "sm" | "md" | "lg";
	place?: "top-left" | "top-right" | "bottom-right";
	hover?: boolean;
	span?: "all";
	dimmed?: boolean;
	centered?: boolean;
	divided?: boolean;
	band?: boolean;
}

type SafeElementProps = Omit<HTMLAttributes<HTMLElement>, "className" | "style">;
export interface BoxProps extends SafeElementProps, LayoutProps {
	as?: BoxTag;
	children?: ReactNode;
}
const LAYOUT_KEYS: (keyof LayoutProps)[] = [
	"padding",
	"paddingX",
	"paddingY",
	"paddingTop",
	"paddingBottom",
	"background",
	"border",
	"radius",
	"width",
	"maxWidth",
	"minWidth",
	"height",
	"minHeight",
	"maxHeight",
	"grow",
	"shrink",
	"overflow",
	"position",
	"hideBelow",
	"hideBelowContainer",
	"container",
	"hideFrom",
	"place",
	"hover",
	"span",
	"dimmed",
	"centered",
	"divided",
	"band",
];

function splitLayout<P extends LayoutProps>(props: P): [LayoutProps, Omit<P, keyof LayoutProps>] {
	const layout: Record<string, unknown> = {};
	const attributes: Record<string, unknown> = { ...props } as Record<string, unknown>;
	for (const key of LAYOUT_KEYS) {
		if (key in attributes) {
			layout[key] = attributes[key];
			delete attributes[key];
		}
	}
	return [layout as LayoutProps, attributes as Omit<P, keyof LayoutProps>];
}

function dataProps(layout: LayoutProps) {
	const data: Record<string, string | undefined> = {};
	for (const key of LAYOUT_KEYS) {
		const value = layout[key];
		if (value !== undefined && (value !== false || key === "shrink"))
			data[`data-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`] = String(value);
	}
	return data;
}

function removeStylingProps(props: object) {
	const {
		className: _className,
		style: _style,
		...rest
	} = props as { className?: unknown; style?: unknown } & Record<string, unknown>;
	return rest;
}

export function Box(input: BoxProps) {
	const { as: Tag = "div", children, ...inputProps } = input;
	const raw = removeStylingProps(inputProps);
	const [layout, attributes] = splitLayout(raw as BoxProps);
	return (
		<Tag {...attributes} {...dataProps(layout)} className="mt-box">
			{children}
		</Tag>
	);
}

export interface StackProps extends BoxProps {
	direction?: "column" | "row";
	gap?: LayoutSpace;
	align?: "start" | "center" | "end" | "baseline" | "stretch";
	justify?: "start" | "center" | "end" | "between";
	wrap?: boolean;
}

export function Stack(input: StackProps) {
	const {
		as: Tag = "div",
		direction = "column",
		gap = 12,
		align = "stretch",
		justify = "start",
		wrap,
		children,
		...inputProps
	} = input;
	const raw = removeStylingProps(inputProps);
	const [layout, attributes] = splitLayout(raw as StackProps);
	return (
		<Tag
			{...attributes}
			{...dataProps(layout)}
			className="mt-stack"
			data-direction={direction}
			data-gap={gap}
			data-align={align}
			data-justify={justify}
			data-wrap={wrap || undefined}
		>
			{children}
		</Tag>
	);
}

export interface InlineProps extends Omit<StackProps, "direction"> {}
export function Inline({ align = "center", ...props }: InlineProps) {
	return <Stack {...props} direction="row" align={align} />;
}

export interface GridProps extends BoxProps {
	columns?:
		| 1
		| 2
		| 3
		| 4
		| 6
		| "sidebar"
		| "rail"
		| "rail-wide"
		| "compare"
		| "tiles"
		| "folders"
		| "media"
		| "preview";
	gap?: LayoutSpace;
	responsive?: boolean;
	dense?: boolean;
	align?: "start" | "center" | "end" | "stretch";
}
export function Grid(input: GridProps) {
	const {
		as: Tag = "div",
		columns = 2,
		gap = 12,
		responsive = true,
		dense,
		align = "stretch",
		children,
		...inputProps
	} = input;
	const raw = removeStylingProps(inputProps);
	const [layout, attributes] = splitLayout(raw as GridProps);
	return (
		<Tag
			{...attributes}
			{...dataProps(layout)}
			className="mt-grid"
			data-columns={columns}
			data-gap={gap}
			data-responsive={responsive || undefined}
			data-dense={dense || undefined}
			data-align={align}
		>
			{children}
		</Tag>
	);
}
