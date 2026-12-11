import type { FixtureState } from "./state.ts";
import type { Uuid } from "./util.ts";

/** 작업이 받는 것: 상태, 지금 시각, 새 id. */
export interface FixtureContext {
	state: FixtureState;
	now: () => Date;
	newId: () => Uuid;
}
