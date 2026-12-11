import { Icon } from "@monti-cms/shared-ui";
import { CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";

export interface BannerProps {
	tone?: "info" | "error";
	children: ReactNode;
}

/** 줄 하나의 알림. 오류는 글자와 얇은 테두리가 오류 색이고, 아이콘으로도 알린다. */
export function Banner({ tone = "info", children }: BannerProps) {
	return (
		<div className="monti-banner" data-tone={tone} role={tone === "error" ? "alert" : "status"}>
			<Icon icon={tone === "error" ? CircleAlert : Info} />
			<span>{children}</span>
		</div>
	);
}
