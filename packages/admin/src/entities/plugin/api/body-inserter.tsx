import { createContext, type ReactNode, type RefObject, useContext, useRef } from "react";
import type { AdminPluginApi } from "../model/types.ts";

// `api.insertBodyBlocks`가 부를 편집기. 열린 초안 편집 화면이 자기 처리기를 꽂고 떠날 때 뺀다.

type InsertBodyBlocks = AdminPluginApi["insertBodyBlocks"];

const BodyInserterContext = createContext<RefObject<InsertBodyBlocks | null> | null>(null);

/** 열린 초안 편집기가 없을 때의 답. */
export const rejectInsertBodyBlocks: InsertBodyBlocks = () => false;

export function BodyInserterProvider({ children }: { children: ReactNode }) {
	const current = useRef<InsertBodyBlocks | null>(null);
	return <BodyInserterContext value={current}>{children}</BodyInserterContext>;
}

/** 편집 화면이 본문 삽입 처리기를 꽂는 자리. 공급자 밖이면 `null`이다. */
export function useBodyInserter(): RefObject<InsertBodyBlocks | null> | null {
	return useContext(BodyInserterContext);
}
