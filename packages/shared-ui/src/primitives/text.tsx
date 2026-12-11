import { type ComponentProps, createContext, type ElementType, type ReactNode, useContext } from "react";

export type TextVariant =
	| "display"
	| "page"
	| "heading"
	| "subheading"
	| "reading"
	| "title"
	| "body"
	| "label"
	| "note"
	| "caption"
	| "micro"
	| "code";
export type TextTone = "default" | "muted" | "subtle" | "faint" | "danger" | "warning" | "success" | "ai" | "inherit";
const RoleContext = createContext<TextVariant>("body");

export interface TextProps extends Omit<ComponentProps<"span">, "className" | "style"> {
	as?: "span" | "p" | "div" | "label" | "dt" | "dd" | "li" | "code" | "time";
	variant?: TextVariant;
	tone?: TextTone;
	weight?: "medium" | "semibold";
	mono?: boolean;
	truncate?: boolean;
	lines?: 2 | 3;
	italic?: boolean;
	preserveLines?: boolean;
	align?: "start" | "center" | "end";
	srOnly?: boolean;
	htmlFor?: string;
}

export function Text(input: TextProps) {
	const {
		as: Tag = "span",
		variant,
		tone = "inherit",
		weight,
		mono,
		truncate,
		lines,
		italic,
		preserveLines,
		align,
		srOnly,
		children,
		title,
		className: _className,
		style: _style,
		...props
	} = input as TextProps & { className?: unknown; style?: unknown };
	const inherited = useContext(RoleContext);
	const role = variant ?? inherited;
	const elementProps = props as ComponentProps<"span">;
	const Element = Tag as ElementType;
	return (
		<RoleContext.Provider value={role}>
			<Element
				{...elementProps}
				className="mt-text"
				data-variant={role}
				data-tone={tone}
				data-weight={weight}
				data-mono={mono || undefined}
				data-truncate={truncate || undefined}
				data-lines={lines}
				data-italic={italic || undefined}
				data-preserve-lines={preserveLines || undefined}
				data-align={align}
				data-sr-only={srOnly || undefined}
				title={title ?? (truncate && typeof children === "string" ? children : undefined)}
			>
				{children}
			</Element>
		</RoleContext.Provider>
	);
}

export interface HeadingProps extends Omit<ComponentProps<"h2">, "className" | "style"> {
	as?: "h1" | "h2" | "h3" | "h4";
	variant?: "display" | "page" | "heading" | "subheading" | "title" | "label";
	tone?: TextTone;
	truncate?: boolean;
	children?: ReactNode;
}

export function Heading(input: HeadingProps) {
	const {
		as: Tag = "h2",
		variant = "title",
		tone = "default",
		truncate,
		children,
		title,
		className: _className,
		style: _style,
		...props
	} = input as HeadingProps & { className?: unknown; style?: unknown };
	const elementProps = props as ComponentProps<"h2">;
	return (
		<RoleContext.Provider value={variant}>
			<Tag
				{...elementProps}
				className="mt-heading"
				data-variant={variant}
				data-tone={tone}
				data-truncate={truncate || undefined}
				title={title ?? (truncate && typeof children === "string" ? children : undefined)}
			>
				{children}
			</Tag>
		</RoleContext.Provider>
	);
}
