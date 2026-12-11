import { createContext, type ReactNode, useContext } from "react";
import { countByCollection } from "../fixtures/query.ts";
import { type Fixtures, fixturesOf, type Scenario } from "../fixtures/scenarios.ts";

// 데모 컨테이너가 데이터를 받는 곳: 고른 시나리오의 fixture 한 벌. 화면(view)은 이것을 모르고 props만 받는다.

const FixturesContext = createContext<Fixtures>(fixturesOf("default"));

export function FixturesProvider({ scenario, children }: { scenario: Scenario; children: ReactNode }) {
	return <FixturesContext value={fixturesOf(scenario)}>{children}</FixturesContext>;
}

export const useFixtures = (): Fixtures => useContext(FixturesContext);

/** 사이드바의 컬렉션 줄: 스키마의 차례, 보이는 이름(없으면 이름), 글 수. */
export function collectionRows(fixtures: Fixtures) {
	const counts = countByCollection(fixtures.entries);
	return Object.entries(fixtures.schema.collections).map(([name, collection]) => ({
		name,
		label: collection.label ?? name,
		count: counts[name] ?? 0,
	}));
}
