import { useState } from "react";
import type { AdminPlugin } from "../entities/plugin/plugin.ts";
import { scenarioOf } from "../fixtures/scenarios.ts";
import { createHttpAdminClient } from "../shared/api/http-client.ts";
import { createMemoryClient, memoryTransport } from "../shared/api/memory-client.ts";
import { createAdminQueryClient } from "../shared/api/provider.tsx";
import { createAdminHashHistory } from "./admin-hash-history.ts";
import { MontiAdminApp } from "./monti-admin.tsx";
import { useConnectedHistory } from "./use-connected-history.ts";

// 서버 없이 픽스처로 도는 관리자. 로컬 데모 앱(`src/main.tsx`)과 카탈로그 스토리만 쓰고, 공개 진입점은 가져오지 않는다.

/** 주소의 `?delay=<ms>`: 메모리 클라이언트의 응답 지연. 없거나 숫자가 아니면 0. */
function delayOf(search: string): number {
	const value = Number(new URLSearchParams(search).get("delay"));
	return Number.isFinite(value) && value > 0 ? value : 0;
}

/** 주소의 `?signedOut=1`: 로그아웃 상태로 데모를 시작한다(로그인 화면 확인용). */
function signedOutOf(search: string): boolean {
	return new URLSearchParams(search).get("signedOut") === "1";
}

/** 주소의 `?dev=0`: 운영 서버(읽기 전용 설정) 모드로 데모를 시작한다. */
function devModeOf(search: string): boolean {
	return new URLSearchParams(search).get("dev") !== "0";
}

/** 데모 데이터 한 벌: 주소의 `?scenario=` · `?delay=` · `?signedOut=` · `?dev=`로 고른 메모리 클라이언트와 그 전송기. */
function createDemo(search: string) {
	return {
		client: createMemoryClient({
			scenario: scenarioOf(search),
			dev: devModeOf(search),
			delayMs: delayOf(search),
			signedIn: !signedOutOf(search),
		}),
		transport: memoryTransport,
	};
}

/**
 * 관리자 앱 한 벌(데모). 데이터는 주소의 `?scenario=default|extreme|empty`로 고른 메모리 픽스처이고, `?delay=<ms>`로 응답을 늦추고
 * `?signedOut=1`로 로그아웃한 채, `?dev=0`으로 운영 서버처럼 시작한다. `api`를 주면 픽스처 대신 그 서버에 붙는다. 어느 쪽이든 고른 쿼리가
 * 화면을 옮겨도 남도록 해시 주소(`#/...`)로 움직인다.
 */
export function MontiAdminDemo({ api, plugins }: { api?: string; plugins?: readonly AdminPlugin[] }) {
	const [demo] = useState(() => ({
		...(api === undefined
			? createDemo(window.location.search)
			: { client: createHttpAdminClient({ baseUrl: api }), baseUrl: api }),
		queryClient: createAdminQueryClient(api === undefined ? "memory" : "http"),
	}));
	const connected = useConnectedHistory(createAdminHashHistory);
	return connected && <MontiAdminApp key={connected.key} {...demo} history={connected.history} plugins={plugins} />;
}
