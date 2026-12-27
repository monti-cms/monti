import { createContext, useContext } from "react";

// 대화 부품(보내기 칸 · 승인 상자)이 놓인 바탕. 바탕 위에 한 단계 다른 면으로 서려면 놓인 바탕을 알아야 하는데,
// `data-monti-surface`는 CSS만 읽을 수 있어 바탕을 그리는 판이 같은 값을 여기에도 알린다.

export type Surface = "frame" | "block";

const SurfaceContext = createContext<Surface>("frame");

/** 바탕을 그리는 판이 `data-monti-surface`와 같은 값으로 안을 감싼다. */
export const SurfaceProvider = SurfaceContext.Provider;

/** 바탕 위에 놓인 판 한 장의 면. 틀 위에서는 흰 판, 흰 판 위에서는 한 단계 짙은 채운 면이다. */
const RAISED = {
	frame: { face: "bg-block", inner: "block", divider: "border-line-soft" },
	block: { face: "bg-fill", inner: "frame", divider: "border-line" },
} as const;

/**
 * 놓인 바탕에 맞는 판의 색. `face`는 바탕의 채운 면 색이라 `data-monti-surface`가 없는 바깥 칸에 칠하고,
 * `inner`는 그 안쪽 칸의 `data-monti-surface`에 준다(채운 면은 틀과 같은 밝기라 안의 칩 · 버튼이 틀 위의 색으로 선다).
 */
export function useRaisedSurface() {
	return RAISED[useContext(SurfaceContext)];
}
