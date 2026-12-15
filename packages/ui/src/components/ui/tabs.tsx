import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import type { ComponentProps, ReactNode } from "react";
import { cn, focusRing } from "../../lib/utils.ts";

// shadcn/ui(base-nova) tabs(Tabs · TabsList · TabsTrigger · TabsContent).

export function Tabs(props: Omit<ComponentProps<typeof TabsPrimitive.Root>, "className" | "style">) {
	return <TabsPrimitive.Root data-slot="tabs" className="group/tabs flex flex-col gap-4" {...props} />;
}

export function TabList(props: Omit<ComponentProps<typeof TabsPrimitive.List>, "className" | "style">) {
	return (
		<TabsPrimitive.List
			data-slot="tabs-list"
			className="group/tabs-list flex flex-wrap items-center gap-1"
			{...props}
		/>
	);
}

export interface TabProps extends Omit<ComponentProps<typeof TabsPrimitive.Tab>, "className" | "style" | "children"> {
	children: ReactNode;
	/** 이름 옆에 흐리게 붙는 개수. */
	count?: number;
}

export function Tab({ children, count, ...props }: TabProps) {
	return (
		<TabsPrimitive.Tab
			data-slot="tabs-trigger"
			className={cn(
				"relative inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-control border border-transparent px-3 font-medium text-ink-soft text-type-control outline-none transition-colors hover:bg-hover hover:text-ink",
				focusRing,
				"disabled:pointer-events-none disabled:opacity-40 aria-disabled:pointer-events-none aria-disabled:opacity-40 data-active:bg-fill data-active:font-semibold data-active:text-ink [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
			)}
			{...props}
		>
			{children}
			{count === undefined ? null : (
				<span data-slot="tab-count" className="font-medium text-ink-soft text-type-caption tabular-nums">
					{count}
				</span>
			)}
		</TabsPrimitive.Tab>
	);
}

export function TabPanel(props: Omit<ComponentProps<typeof TabsPrimitive.Panel>, "className" | "style">) {
	return <TabsPrimitive.Panel data-slot="tabs-content" className="flex-1 outline-none" {...props} />;
}
