export interface PreviewBannerProps {
	/** 지금 미리보기 중임을 알리는 글(`초안 미리보기`). */
	label: string;
	/** 종료 링크의 글(`미리보기 끝내기`). */
	exitLabel: string;
	/** 누르면 미리보기를 끝내는 주소(`/api/preview/exit`). */
	exitHref: string;
}

/**
 * 공개 사이트에서 초안 미리보기 중임을 알리고 끝내게 하는, 창 아래 가운데에 고정된 어두운 막대. 사이트에는 Monti의 토큰도
 * Tailwind도 없으므로 `theme.css`의 클래스 대신 제 값을 인라인으로 갖고 다닌다. 서버 컴포넌트에서 그대로 쓴다. 종료 링크는
 * 미리 불러오기만 해도 미리보기가 꺼지므로 프레임워크의 링크 대신 일반 `<a>`다.
 */
export function PreviewBanner({ label, exitLabel, exitHref }: PreviewBannerProps) {
	return (
		<div
			data-slot="preview-banner"
			style={{
				position: "fixed",
				insetInline: 0,
				bottom: 16,
				zIndex: 2147483647,
				display: "flex",
				justifyContent: "center",
				paddingInline: 16,
				pointerEvents: "none",
			}}
		>
			<div
				style={{
					pointerEvents: "auto",
					boxSizing: "border-box",
					display: "flex",
					alignItems: "center",
					gap: 12,
					maxWidth: "100%",
					padding: "6px 16px",
					border: "1px solid #6b6862",
					borderRadius: 999,
					background: "#1c1b19",
					color: "#faf9f5",
					font: "500 13px/24px system-ui, sans-serif",
				}}
			>
				<span>{label}</span>
				<a href={exitHref} style={{ flex: "none", color: "#faf9f5", textDecoration: "underline" }}>
					{exitLabel}
				</a>
			</div>
		</div>
	);
}
