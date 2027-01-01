import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { type ComponentProps, type ReactNode, useId } from "react";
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
	/** 모서리에 서는 작은 점. 탭 안에 눈여겨볼 것이 남아 있음을 알린다. 탭의 폭은 달라지지 않는다. */
	dot?: boolean;
	/** 점의 뜻. 탭의 이름은 그대로 두고 접근성 설명으로만 알린다. */
	dotLabel?: string;
}

export function Tab({ children, count, dot = false, dotLabel, ...props }: TabProps) {
	const dotLabelId = useId();
	const isDescribed = dot && dotLabel !== undefined;
	return (
		<TabsPrimitive.Tab
			data-slot="tabs-trigger"
			aria-describedby={isDescribed ? dotLabelId : undefined}
			className={cn(
				"state-layer relative inline-flex h-8 cursor-pointer items-center justify-center whitespace-nowrap rounded-control border border-transparent px-label-3 font-medium text-ink-soft text-type-control outline-none hover:text-ink",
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
			{dot ? (
				<span
					data-slot="tab-dot"
					aria-hidden="true"
					className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary"
				/>
			) : null}
			{isDescribed ? (
				<span id={dotLabelId} hidden>
					{dotLabel}
				</span>
			) : null}
		</TabsPrimitive.Tab>
	);
}

export function TabPanel(props: Omit<ComponentProps<typeof TabsPrimitive.Panel>, "className" | "style">) {
	return <TabsPrimitive.Panel data-slot="tabs-content" className="flex-1 outline-none" {...props} />;
}
