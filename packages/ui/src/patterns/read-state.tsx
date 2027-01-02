import { Button, MontiMotion } from "../foundation.ts";
import { cn } from "../lib/utils.ts";
import { EmptyState } from "./empty-state.tsx";

/** 바깥 여백은 화면이 맡고, 읽기 오류 안내와 다시 시도는 한곳에서 그린다. */
export function ReadFailure({
	title,
	description,
	retryLabel,
	onRetry,
	size = "lg",
	primary = true,
	presentation = "mascot",
}: {
	title: string;
	description?: string;
	retryLabel: string;
	onRetry?: () => void;
	size?: "lg" | "xl";
	primary?: boolean;
	presentation?: "mascot" | "plain" | "panel";
}) {
	const retry = onRetry ? (
		<Button
			variant={primary ? "primary" : "secondary"}
			size={presentation !== "mascot" && !primary ? "sm" : "md"}
			onClick={onRetry}
		>
			{retryLabel}
		</Button>
	) : undefined;
	if (presentation === "panel") {
		return (
			<div className="flex flex-col gap-3">
				<p className="m-0 text-ink-soft text-type-menu">{title}</p>
				{retry ? <div>{retry}</div> : null}
			</div>
		);
	}
	if (presentation === "plain") {
		return (
			<div className="flex flex-col items-center gap-3">
				<p className="m-0 text-ink-soft text-type-body">{title}</p>
				{retry}
			</div>
		);
	}
	return (
		<EmptyState
			illustration={<MontiMotion state="problem" size={size} />}
			title={title}
			description={description}
			action={retry}
		/>
	);
}

/** 내용의 구조를 알 수 없는 읽기에서 화면에 맞는 한 줄 안내. */
const LOADING_LAYOUT = {
	page: "flex items-center justify-center py-20 text-ink-soft text-type-menu",
	fill: "flex flex-1 items-center justify-center text-ink-soft text-type-body",
	side: "block py-8 text-center text-ink-soft text-type-body",
	document: "py-16 text-center text-ink-soft text-type-body",
	source: "py-12 text-center text-ink-soft text-type-body",
	inline: "text-ink-soft text-type-menu",
} as const;

export function ReadLoading({
	label,
	layout = "page",
	delayed = true,
}: {
	label: string;
	layout?: keyof typeof LOADING_LAYOUT;
	delayed?: boolean;
}) {
	return (
		<output data-slot="read-loading" className={cn(LOADING_LAYOUT[layout], delayed && "animate-delayed-reveal")}>
			{label}
		</output>
	);
}
