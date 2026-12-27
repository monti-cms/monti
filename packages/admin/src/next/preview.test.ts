import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeMonti, SIGNED_OUT } from "./__test__/fake-monti.ts";
import { isDraftPreview } from "./preview.ts";

const next = vi.hoisted(() => ({ draftMode: vi.fn(), cookies: vi.fn() }));
vi.mock("next/headers", () => next);

beforeEach(() => {
	vi.resetAllMocks();
	next.draftMode.mockResolvedValue({ isEnabled: false });
});

/** 초안 모드를 켜고 요청의 쿠키를 `jar`로 둔다. */
function openDraft(jar: Record<string, string>) {
	next.draftMode.mockResolvedValue({ isEnabled: true });
	next.cookies.mockResolvedValue(new Map(Object.entries(jar).map(([name, value]) => [name, { name, value }])));
}

describe("isDraftPreview 핵심 요구사항", () => {
	it("ADM-NXT-30 초안 모드가 꺼져 있으면 쿠키나 세션을 조회하지 않고 발행본 보기를 돌려준다", async () => {
		const { monti, sessionGet } = fakeMonti();
		const result = await isDraftPreview(monti);
		// ADM-NXT-30.1
		expect(result).toBe(false);
		// ADM-NXT-30.2
		expect(next.cookies).not.toHaveBeenCalled();
		// ADM-NXT-30.3
		expect(sessionGet).not.toHaveBeenCalled();
	});

	it("ADM-NXT-31 초안 모드가 켜져 있고 유효한 관리자 세션 쿠키가 있으면 초안 보기를 돌려준다", async () => {
		openDraft({ custom_sess: "valid-tok" });
		const { monti, sessionGet } = fakeMonti();
		const result = await isDraftPreview(monti, { cookieName: "custom_sess" });
		// ADM-NXT-31.1
		expect(sessionGet).toHaveBeenCalledWith({ token: "valid-tok" });
		// ADM-NXT-31.2
		expect(result).toBe(true);
	});
});

describe("isDraftPreview 경계 · 방어 검증", () => {
	it("ADM-NXT-34 초안 모드가 켜져 있어도 세션 쿠키가 없으면 세션을 조회하지 않고 초안 보기를 차단한다", async () => {
		openDraft({});
		const { monti, sessionGet } = fakeMonti();
		const result = await isDraftPreview(monti);
		// ADM-NXT-34.1
		expect(result).toBe(false);
		// ADM-NXT-34.2
		expect(sessionGet).not.toHaveBeenCalled();
	});

	it("ADM-NXT-35 초안 모드가 켜져 있어도 세션이 만료되었으면 초안을 보여주지 않는다", async () => {
		openDraft({ monti_session: "expired" });
		const { monti } = fakeMonti(async () => SIGNED_OUT);
		// ADM-NXT-35.1
		expect(await isDraftPreview(monti)).toBe(false);
	});

	it("ADM-NXT-36 초안 미리보기 판별 중 세션 조회가 실패하면 발행본 보기로 안전하게 차단한다", async () => {
		openDraft({ monti_session: "tok" });
		const { monti } = fakeMonti(async () => {
			throw new Error("db down");
		});
		// ADM-NXT-36.1
		await expect(isDraftPreview(monti)).resolves.toBe(false);
	});

	it("세션 쿠키가 빈 값이면 세션을 조회하지 않고 초안 보기를 차단한다", async () => {
		openDraft({ monti_session: "" });
		const { monti, sessionGet } = fakeMonti();
		const result = await isDraftPreview(monti);
		expect(result).toBe(false);
		expect(sessionGet).not.toHaveBeenCalled();
	});
});
