import { createContext, type ReactNode, useContext } from "react";

type DescriptionVariant = "default" | "summary";
const Variant = createContext<DescriptionVariant>("default");

export interface DescriptionListProps {
	/** `default`: 76px 레이블 열, 조용한 레이블과 한 단계 진한 값. `summary`: 무엇이 얼마나 담겼는지(120px, 값은 잉크, 뒤에 흐린 메모). */
	variant?: DescriptionVariant;
	children: ReactNode;
}

/** 이름과 값을 늘어놓는 목록(복원 미리보기, 전송 기록). 긴 값은 줄을 바꾼다. */
export function DescriptionList({ variant = "default", children }: DescriptionListProps) {
	return (
		<Variant value={variant}>
			<dl className="mt-dl" data-variant={variant}>
				{children}
			</dl>
		</Variant>
	);
}

export interface DescriptionItemProps {
	/** 레이블. 줄을 바꾸고 자르지 않는다. */
	label: ReactNode;
	/** 값. 줄을 바꾼다(끊김 없는 값도 칸 안에서 끊는다). */
	children: ReactNode;
	/** 적힌 그대로의 값(주소, 모델 이름). */
	mono?: boolean;
	/** `summary`의 값 뒤 흐린 메모. */
	note?: ReactNode;
}

export function DescriptionItem({ label, children, mono, note }: DescriptionItemProps) {
	const variant = useContext(Variant);
	return (
		<div className="mt-dl-item">
			<dt className="mt-dl-label">{label}</dt>
			<dd className="mt-dl-value" data-mono={mono || undefined}>
				{children}
				{note !== undefined && variant === "summary" && <span className="mt-dl-note">{note}</span>}
			</dd>
		</div>
	);
}

/** 종류마다 개수를 세는 한 줄(내보내기의 "담기는 것"): 왼쪽에 종류, 오른쪽 끝에 mono 개수. */
export function CountRow({ label, count }: { label: ReactNode; count: ReactNode }) {
	return (
		<div className="mt-count-row">
			<span className="mt-count-row-label">{label}</span>
			<span className="mt-count-row-count">{count}</span>
		</div>
	);
}
