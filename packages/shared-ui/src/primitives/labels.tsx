import { createContext, type ReactNode, useContext, useMemo } from "react";

/**
 * 부품이 스스로 쓰는 말: 화면 읽기 이름과 기본 버튼 이름뿐이다. 기본은 영어이고, 앱은 자기 말 사전에서
 * `UiLabelsProvider`로 넘긴다. 부품마다 같은 말을 prop으로 받을 수도 있고, 그쪽이 이긴다.
 */
export interface UiLabels {
	/** 일하는 중인 컨트롤의 이름(글자 버튼에 말이 없을 때). */
	loading: string;
	/** 칸의 글자를 지우는 ×. */
	clear: string;
	/** 칩을 빼는 ×. */
	remove: string;
	/** 토스트를 닫는 ×. */
	close: string;
	/** 비밀 값 보기. */
	show: string;
	/** 비밀 값 가리기. */
	hide: string;
}

export const DEFAULT_UI_LABELS: UiLabels = {
	loading: "Loading",
	clear: "Clear",
	remove: "Remove",
	close: "Close",
	show: "Show",
	hide: "Hide",
};

const UiLabelsContext = createContext<UiLabels>(DEFAULT_UI_LABELS);

/** 앱의 말을 부품에 넘긴다. 일부만 줘도 되고, 나머지는 바깥 provider나 영어 기본값이다. */
export function UiLabelsProvider({ labels, children }: { labels: Partial<UiLabels>; children: ReactNode }) {
	const outer = useContext(UiLabelsContext);
	const value = useMemo(() => ({ ...outer, ...labels }), [outer, labels]);
	return <UiLabelsContext value={value}>{children}</UiLabelsContext>;
}

export function useUiLabels(): UiLabels {
	return useContext(UiLabelsContext);
}
