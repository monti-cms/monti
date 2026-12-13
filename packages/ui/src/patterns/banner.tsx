import { CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "../foundation.ts";

// 브랜드 시안(components-brand.html) 알림 띠: 높이 48px, r16, 오류는 소프트 벽돌 바탕 + 벽돌 글자.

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
			className="flex min-h-12 w-full items-center gap-2.5 rounded-2xl border border-transparent bg-fill py-2 ps-3.5 pe-2.5 font-sans font-semibold text-ink text-type-control data-[tone=error]:bg-danger-soft data-[tone=error]:text-danger [&>svg]:text-label data-[tone=error]:[&>svg]:text-current"
		>
			<Icon icon={tone === "error" ? CircleAlert : Info} />
			<div data-slot="alert-description" className="min-w-0 flex-1">
				{children}
			</div>
		</div>
	);
}
