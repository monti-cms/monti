import type { ReactNode } from "react";

/** 칸에서 포커스를 받는 글(입력, 고르기 칸 자신)과 칸 끝의 버튼. */
const FIELD_CONTROL = [".mt-field-input", ".mt-select"];
const FIELD_BUTTON = ".mt-field-action button";
const inside = (scope: string, selectors: readonly string[]) => selectors.map((selector) => `${scope} ${selector}`);

/**
 * 스토리 도구(배포하지 않는다). 상태 열은 `storybook-addon-pseudo-states`가 강제로 그린다:
 * `.sb-hover` 안은 가리킨 것, `.sb-focus` 안은 키보드 포커스, `.sb-active` 안은 누르는 중이다.
 * 칸에서는 한 번에 하나만 포커스를 받는다: `.sb-focus-input` 안은 칸의 글만, `.sb-focus-button` 안은 칸 끝 버튼만.
 */
export const PSEUDO = {
	pseudo: {
		hover: [".sb-hover *"],
		focus: [".sb-focus *", ...inside(".sb-focus-input", FIELD_CONTROL), ...inside(".sb-focus-button", [FIELD_BUTTON])],
		focusVisible: [
			".sb-focus *",
			...inside(".sb-focus-input", FIELD_CONTROL),
			...inside(".sb-focus-button", [FIELD_BUTTON]),
		],
		focusWithin: [
			".sb-focus *",
			...inside(".sb-focus-input", [".mt-field"]),
			...inside(".sb-focus-button", [".mt-field", ".mt-field-action"]),
		],
		active: [".sb-active *"],
	},
};

/** 한 상태를 스토리 전체에 강제한다. */
export const forced = (state: "hover" | "focusVisible" | "active") => ({
	pseudo: { [state]: true, ...(state === "focusVisible" ? { focus: true, focusWithin: true } : {}) },
});

/** 칸 하나에서 포커스를 강제한다: `input`은 칸의 글만, `button`은 칸 끝 버튼만. */
export const fieldFocus = (target: "input" | "button") => {
	const scope = target === "input" ? FIELD_CONTROL : [FIELD_BUTTON];
	return {
		pseudo: {
			focus: scope,
			focusVisible: scope,
			focusWithin: target === "input" ? [".mt-field"] : [".mt-field", ".mt-field-action"],
		},
	};
};

export type StateName = "rest" | "hover" | "focus" | "active" | "disabled";

export const STATES: readonly { name: StateName; title: string; className?: string }[] = [
	{ name: "rest", title: "rest" },
	{ name: "hover", title: "hover", className: "sb-hover" },
	{ name: "focus", title: "focus-visible", className: "sb-focus" },
	{ name: "active", title: "pressed", className: "sb-active" },
	{ name: "disabled", title: "disabled" },
];

/** 이름이 붙은 격자: 첫 줄은 열 이름, 줄마다 이름과 칸들. */
export function Sheet({
	title,
	columns,
	children,
}: {
	title?: string;
	columns: readonly string[];
	children: ReactNode;
}) {
	return (
		<section className="sb-sheet">
			{title && <h2 className="sb-sheet-title">{title}</h2>}
			<div className="sb-grid" style={{ gridTemplateColumns: `160px repeat(${columns.length}, max-content)` }}>
				<span />
				{columns.map((column) => (
					<span key={column} className="sb-col">
						{column}
					</span>
				))}
				{children}
			</div>
		</section>
	);
}

export function Row({ name, children }: { name: string; children: ReactNode }) {
	return (
		<>
			<span className="sb-name">{name}</span>
			{children}
		</>
	);
}

export function Cell({ className, children }: { className?: string; children: ReactNode }) {
	return <div className={className ? `sb-cell ${className}` : "sb-cell"}>{children}</div>;
}

/** 부품 하나를 다섯 상태(쉼, 가리킴, 포커스, 누름, 꺼짐)로 한 줄에 그린다. */
export function StateRow({ name, render }: { name: string; render: (disabled: boolean) => ReactNode }) {
	return (
		<Row name={name}>
			{STATES.map((state) => (
				<Cell key={state.name} className={state.className}>
					{render(state.name === "disabled")}
				</Cell>
			))}
		</Row>
	);
}

/** 세로로 쌓는 묶음(스토리 안의 여러 예). */
export function Stack({ children, gap = 16 }: { children: ReactNode; gap?: 8 | 16 | 24 }) {
	return <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap }}>{children}</div>;
}

/** 가로 줄. */
export function Line({ children }: { children: ReactNode }) {
	return <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>{children}</div>;
}

/** 정해진 너비의 자리(페이지 단처럼): 표와 머리는 자기 너비를 놓는 쪽에서 받는다. */
export function Width({ width = 960, children }: { width?: number; children: ReactNode }) {
	return <div style={{ width, maxWidth: "100%" }}>{children}</div>;
}

/** 개요의 한 절: 제목과, 개요 폭(1440 - 양옆 24)에 맞는 내용. `columns`면 같은 너비의 칸으로 나란히 둔다. */
export function Board({ title, columns = 1, children }: { title: string; columns?: 1 | 2 | 3; children: ReactNode }) {
	return (
		<section className="sb-sheet" style={{ width: 1392 }}>
			<h2 className="sb-sheet-title">{title}</h2>
			<div
				style={{
					display: "grid",
					gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
					gap: 32,
					alignItems: "start",
				}}
			>
				{children}
			</div>
		</section>
	);
}

/** 개요 칸 하나의 작은 이름. */
export function Caption({ children }: { children: ReactNode }) {
	return (
		<p className="sb-col" style={{ margin: "0 0 8px" }}>
			{children}
		</p>
	);
}
