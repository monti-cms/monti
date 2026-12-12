import { Icon } from "@monti-cms/shared-ui";
import { CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";

// shadcn/ui(base-nova) alert. 테두리 대신 채운 면(field)이고, 오류는 테두리 없이 옅은 오류 색 면에 오류 색 글자다.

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
			className="flex min-h-9 w-full items-center gap-2 rounded-lg border border-transparent bg-field px-3 py-2 font-sans text-ink text-type-menu data-[tone=error]:bg-error/10 data-[tone=error]:text-error dark:data-[tone=error]:bg-error/15 [&>svg]:text-label data-[tone=error]:[&>svg]:text-current"
		>
			<Icon icon={tone === "error" ? CircleAlert : Info} />
			<div data-slot="alert-description" className="min-w-0 flex-1">
				{children}
			</div>
		</div>
	);
}
