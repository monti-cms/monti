import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ComponentProps, ReactNode } from "react";

export function Tabs(props: Omit<ComponentProps<typeof BaseTabs.Root>, "className" | "style">) {
	return <BaseTabs.Root {...props} />;
}

export function TabList(props: Omit<ComponentProps<typeof BaseTabs.List>, "className" | "style">) {
	return <BaseTabs.List {...props} className="monti-tab-list" />;
}

export interface TabProps extends Omit<ComponentProps<typeof BaseTabs.Tab>, "className" | "style" | "children"> {
	children: ReactNode;
	/** 이름 옆에 흐리게 붙는 개수. */
	count?: number;
}

export function Tab({ children, count, ...rest }: TabProps) {
	return (
		<BaseTabs.Tab {...rest} className="monti-tab">
			{children}
			{count === undefined ? null : <span className="monti-tab-count">{count}</span>}
		</BaseTabs.Tab>
	);
}

export function TabPanel(props: Omit<ComponentProps<typeof BaseTabs.Panel>, "className" | "style">) {
	return <BaseTabs.Panel {...props} className="monti-tab-panel" />;
}
