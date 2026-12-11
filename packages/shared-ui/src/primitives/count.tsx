import type { ReactNode } from "react";

export interface CountProps {
	children: ReactNode;
	tone?: "default" | "warning" | "danger";
	label?: string;
}

/** 숫자나 짧은 수치를 알약 없이 mono로 보인다. */
export function Count({ children, tone = "default", label }: CountProps) {
	return (
		<span className="mt-count mt-mono" data-tone={tone}>
			{label && <span className="mt-sr-only">{label} </span>}
			{children}
		</span>
	);
}
