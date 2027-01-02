import { CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon } from "../foundation.ts";

// 알림 띠: 높이 48px, 모서리는 안쪽 버튼 + 여백 2, 오류는 소프트 벽돌 바탕 + 벽돌 글자.

export interface BannerProps {
	tone?: "info" | "error";
	children: ReactNode;
}

/** 줄 하나의 알림. 오류는 alert로 바로 읽히고, 안내는 status로 조용히 알린다. 아이콘으로도 알린다. */
export function Banner({ tone = "info", children }: BannerProps) {
	return (
		<div
			data-slot="alert"
			data-tone={tone}
			role={tone === "error" ? "alert" : "status"}
			className="flex min-h-12 w-full items-center rounded-around-2 border border-transparent bg-fill px-label-4/2.5 py-2 font-sans font-semibold text-ink text-type-control has-[button]:pe-2.5 data-[tone=error]:border-danger-line data-[tone=error]:bg-danger-soft data-[tone=error]:text-danger [&>svg]:text-ink-soft data-[tone=error]:[&>svg]:text-current"
		>
			<Icon icon={tone === "error" ? CircleAlert : Info} />
			<div data-slot="alert-description" className="min-w-0 flex-1">
				{children}
			</div>
		</div>
	);
}

export interface LoadErrorBannerProps {
	title: string;
	retryLabel: string;
	onRetry: () => void;
	variant?: "standard" | "compact" | "small" | "inline";
	retrying?: boolean;
}

/** 읽기 실패와 다시 시도: 화면의 폭과 기존 단추 크기에 맞는 공용 표시. */
export function LoadErrorBanner({
	title,
	retryLabel,
	onRetry,
	variant = "compact",
	retrying = false,
}: LoadErrorBannerProps) {
	const standard = variant === "standard";
	const inline = variant === "inline";
	const content = (
		<div
			role={inline ? "alert" : undefined}
			className={
				inline
					? "flex max-w-60 items-center justify-between gap-2 px-1 py-1 text-type-menu"
					: standard
						? "flex items-center justify-between gap-3"
						: "flex items-center justify-between gap-2"
			}
		>
			<span className={inline ? "min-w-0 text-ink-soft" : "min-w-0"}>{title}</span>
			<Button
				variant={standard || variant === "small" ? "secondary" : "quiet"}
				size={standard ? "sm" : "xs"}
				loading={retrying}
				onClick={onRetry}
			>
				{retryLabel}
			</Button>
		</div>
	);
	return inline ? content : <Banner tone="error">{content}</Banner>;
}
