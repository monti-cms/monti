import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { AnchorHTMLAttributes, HTMLAttributes, ReactNode } from "react";

const INSET = { page: "mt-tabs-inset-page", panel: "mt-tabs-inset-panel", none: "mt-tabs-inset-none" } as const;

type TabExtras = {
	count?: ReactNode;
	countTone?: "default" | "warning";
	countLabel?: string;
	dot?: "warning" | "proposal";
	dotLabel?: string;
};

function Tail({ count, countTone, countLabel, dot, dotLabel }: TabExtras) {
	return (
		<>
			{count !== undefined && (
				<>
					<span className="mt-count mt-mono" data-tone={countTone} aria-hidden={countLabel ? "true" : undefined}>
						{count}
					</span>
					{countLabel && <span className="mt-sr-only">{countLabel}</span>}
				</>
			)}
			{dot && (
				<>
					<span className="mt-change-dot" data-tone={dot} aria-hidden="true" />
					{dotLabel && <span className="mt-sr-only">{dotLabel}</span>}
				</>
			)}
		</>
	);
}

export type TabsProps = Omit<BaseTabs.Root.Props, "className" | "style">;

export function Tabs(props: TabsProps) {
	const { className: _className, style: _style, ...baseProps } = props as BaseTabs.Root.Props;
	return <BaseTabs.Root {...baseProps} className="mt-tabs" />;
}

export interface TabsListProps extends Omit<BaseTabs.List.Props, "className" | "style"> {
	variant?: "line" | "bar" | "toolbar";
	inset?: keyof typeof INSET;
}

export function TabsList({ variant = "line", inset = "panel", ...props }: TabsListProps) {
	const { className: _className, style: _style, ...baseProps } = props as BaseTabs.List.Props;
	return <BaseTabs.List {...baseProps} className="mt-tabs-list" data-variant={variant} data-inset={inset} />;
}

export interface TabsTriggerProps extends Omit<BaseTabs.Tab.Props, "className" | "style">, TabExtras {}

export function TabsTrigger({ count, countTone, countLabel, dot, dotLabel, children, ...props }: TabsTriggerProps) {
	const { className: _className, style: _style, ...baseProps } = props as BaseTabs.Tab.Props;
	return (
		<BaseTabs.Tab {...baseProps} className="mt-tab">
			<span className="mt-tab-label" data-toolbar-label={typeof children === "string" ? children : undefined}>
				<span className="mt-tab-label-text">{children}</span>
			</span>
			<Tail count={count} countTone={countTone} countLabel={countLabel} dot={dot} dotLabel={dotLabel} />
		</BaseTabs.Tab>
	);
}

export interface TabsContentProps extends Omit<BaseTabs.Panel.Props, "className" | "style"> {
	fill?: boolean;
	scroll?: boolean;
}

export function TabsContent({ fill, scroll, ...props }: TabsContentProps) {
	const { className: _className, style: _style, ...baseProps } = props as BaseTabs.Panel.Props;
	return (
		<BaseTabs.Panel
			{...baseProps}
			className="mt-tabs-content"
			data-fill={fill || undefined}
			data-scroll={scroll || undefined}
		/>
	);
}

export interface TabLinksProps extends Omit<HTMLAttributes<HTMLDivElement>, "className" | "style"> {
	variant?: "page" | "entry";
}

export function TabLinks({ variant = "page", ...props }: TabLinksProps) {
	const { className: _className, style: _style, ...baseProps } = props as HTMLAttributes<HTMLDivElement>;
	return <div {...baseProps} className="mt-tab-links" data-variant={variant} />;
}

export interface TabLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "style">, TabExtras {
	current?: boolean;
}

export function TabLink({ current, count, countTone, countLabel, dot, dotLabel, children, ...props }: TabLinkProps) {
	const { className: _className, style: _style, ...linkProps } = props as AnchorHTMLAttributes<HTMLAnchorElement>;
	return (
		<a {...linkProps} className="mt-tab" aria-current={current ? "page" : undefined} data-active={current || undefined}>
			<span className="mt-tab-label" data-toolbar-label={typeof children === "string" ? children : undefined}>
				<span className="mt-tab-label-text">{children}</span>
			</span>
			<Tail count={count} countTone={countTone} countLabel={countLabel} dot={dot} dotLabel={dotLabel} />
		</a>
	);
}
