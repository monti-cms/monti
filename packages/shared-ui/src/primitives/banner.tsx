import type { ReactNode } from "react";

export interface BannerProps {
	title: ReactNode;
	meta?: ReactNode;
	plainMeta?: boolean;
	tone?: "warning" | "danger" | "neutral";
	children?: ReactNode;
}

/** 페이지 전체에 관한 한 줄 상태를 알린다. */
export function Banner({ title, meta, plainMeta, tone = "warning", children }: BannerProps) {
	return (
		<div className="mt-banner" data-tone={tone} role="note">
			<span className="mt-banner-title" title={typeof title === "string" ? title : undefined}>
				<span className="mt-banner-dot" aria-hidden="true" />
				<span>{title}</span>
			</span>
			{meta !== undefined && (
				<span
					className="mt-banner-meta"
					data-plain={plainMeta || tone === "neutral" || undefined}
					title={typeof meta === "string" ? meta : undefined}
				>
					{meta}
				</span>
			)}
			{children && <span className="mt-banner-actions">{children}</span>}
		</div>
	);
}
