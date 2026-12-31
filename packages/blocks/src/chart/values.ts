/** 차트의 종류. */
export const CHART_TYPES = Object.freeze(["bar", "line", "area", "pie"] as const);
export type ChartType = (typeof CHART_TYPES)[number];

/** 계열에 쓸 수 있는 색 이름. */
export const CHART_THEME_TOKENS = Object.freeze(["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"] as const);
export type ChartThemeToken = (typeof CHART_THEME_TOKENS)[number];

/** 색 이름의 CSS 값. `--monti-chart-N`이 없으면 사이트의 `--chart-N`이다. */
export const chartColor = (token: ChartThemeToken): string => `var(--monti-${token}, var(--${token}))`;
