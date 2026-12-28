import { expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import seoAdmin, { createSeoAdminPlugin } from "../index.ts";
import { images, type MediaAnswer, openPreview, panel, sections, settle, toggle } from "./__test__/editor-host.tsx";

const uuid = (last: number) => `00000000-0000-4000-8000-00000000000${last}`;
const IMG_SEO = uuid(1);
const IMG_COVER = uuid(2);
const [IMG_OLD, IMG_NEW, IMG_BAD, IMG_PENDING] = [uuid(3), uuid(4), uuid(5), uuid(6)];

const png = (id: string, filename: string): MediaAnswer => ({
	id,
	mime_type: "image/png",
	url: `https://cdn.example/${filename}`,
	filename,
});

/** 요청을 손으로 끝내는 `media.get` 대역. 중단 신호는 기록만 하고 스스로 거절하지 않는다. */
function manualMedia() {
	const requests: { id: string; signal: AbortSignal; settle: PromiseWithResolvers<MediaAnswer> }[] = [];
	const get = ({ id }: { id: string }, { signal }: { signal: AbortSignal }) => {
		const request = { id, signal, settle: Promise.withResolvers<MediaAnswer>() };
		requests.push(request);
		return request.settle.promise;
	};
	/** `count`번째 요청. 올 때까지 기다린다. */
	const at = (count: number, id: string) =>
		vi.waitFor(() => {
			const request = requests[count - 1];
			if (request?.id !== id) throw new Error(`${count}번째 요청이 ${request?.id}이다`);
			return request;
		});
	return { get, at };
}

test("SEO-ADM-4 상태 줄을 통해 열린 SEO 팝업은 편집 화면의 실시간 입력 변경과 폴백·`noindex` 상태를 검색 결과와 공유 카드로 즉시 반영한다", async () => {
	const draft = { title: "폴백 제목", summary: "폴백 요약", seo_title: "", seo_description: "", seo_noindex: false };
	const custom = createSeoAdminPlugin({ follows: { title: "headline", description: "excerpt" } });
	const { close } = await openPreview(seoAdmin, draft);
	// SEO-ADM-4.1
	expect(sections()).toEqual(["검색 결과폴백 제목폴백 요약", "공유 카드폴백 제목폴백 요약"]);
	await page.getByRole("textbox", { name: "SEO 제목" }).fill("검색 전용 제목");
	await page.getByRole("textbox", { name: "SEO 설명" }).fill("검색 전용 설명");
	await page.getByRole("switch", { name: "검색 제외 필드" }).click();
	// SEO-ADM-4.2
	await expect
		.poll(sections)
		.toEqual(["검색 결과검색 전용 제목검색 전용 설명검색에서 제외", "공유 카드검색 전용 제목검색 전용 설명"]);
	close();
	await openPreview(custom, { ...draft, headline: "커스텀 제목", excerpt: "커스텀 요약" });
	// SEO-ADM-4.3
	expect(sections()).toEqual(["검색 결과커스텀 제목커스텀 요약", "공유 카드커스텀 제목커스텀 요약"]);
});

test('SEO-ADM-5 공유 이미지 UUID(`seo_image` 또는 폴백 `cover`)가 있으면 `api.resource("media").get({ id }, { signal })`로 이미지를 불러와 공유 카드에 표시하고, 없거나 비이미지·위험 URL이면 `<img>`를 그리지 않는다', async () => {
	const withSignal = { signal: expect.any(AbortSignal) };
	// 텍스트 필드인 `cover`의 글처럼 UUID가 아닌 값도 이미지가 없는 것이다.
	for (const fields of [{ title: "이미지 없는 글" }, { seo_image: null, cover: "표지 문구" }]) {
		const empty = await openPreview(seoAdmin, fields);
		await settle();
		// SEO-ADM-5.1
		expect(empty.getMedia).not.toHaveBeenCalled();
		// SEO-ADM-5.1
		expect(images()).toEqual([]);
		empty.close();
	}

	const cover = await openPreview(
		seoAdmin,
		{ seo_image: null, cover: IMG_COVER },
		{ get: async ({ id }) => png(id, "cover.png") },
	);
	// SEO-ADM-5.2
	await expect.poll(images).toEqual(["https://cdn.example/cover.png"]);
	// SEO-ADM-5.2
	expect(cover.getMedia).toHaveBeenCalledExactlyOnceWith({ id: IMG_COVER }, withSignal);
	cover.close();

	const own = await openPreview(
		seoAdmin,
		{ seo_image: IMG_SEO, cover: IMG_COVER },
		{ get: async ({ id }) => png(id, "card.png") },
	);
	// SEO-ADM-5.2
	await expect.poll(images).toEqual(["https://cdn.example/card.png"]);
	// SEO-ADM-5.2
	expect(own.getMedia).toHaveBeenCalledExactlyOnceWith({ id: IMG_SEO }, withSignal);
	own.close();

	const refused = [
		{ mime_type: "application/pdf" },
		{ url: "javascript:alert(1)" },
		{ url: "https://" },
		{ url: "\n/bad.png" },
	];
	for (const change of refused) {
		const preview = await openPreview(
			seoAdmin,
			{ seo_image: IMG_SEO },
			{ get: async ({ id }) => ({ ...png(id, "card.png"), ...change }) },
		);
		await vi.waitUntil(() => preview.getMedia.mock.settledResults[0]?.type === "fulfilled");
		await settle();
		// SEO-ADM-5.3
		expect(images()).toEqual([]);
		preview.close();
	}
});

test("SEO-ADM-6 공유 이미지가 바뀌거나 해제되거나 팝업이 닫힐 때 이전 요청의 `AbortSignal`을 중단하고 늦은 응답을 무시하며, 조회 실패 시 이전 이미지를 치우고 원문 오류나 비밀값을 노출하지 않는다", async () => {
	const media = manualMedia();
	const consoleError = vi.spyOn(console, "error");
	const { edit } = await openPreview(seoAdmin, { title: "글", seo_image: IMG_OLD }, { get: media.get });
	const old = await media.at(1, IMG_OLD);
	edit({ seo_image: IMG_NEW });
	const next = await media.at(2, IMG_NEW);
	// SEO-ADM-6.1
	await expect.poll(() => old.signal.aborted).toBe(true);
	next.settle.resolve(png(IMG_NEW, "new.png"));
	// SEO-ADM-6.2
	await expect.poll(images).toEqual(["https://cdn.example/new.png"]);
	old.settle.resolve(png(IMG_OLD, "old.png"));
	await settle();
	// SEO-ADM-6.2
	expect(images()).toEqual(["https://cdn.example/new.png"]);

	edit({ seo_image: IMG_BAD });
	const message = "secret-token-xyz: 저장소 연결이 끊겼다";
	(await media.at(3, IMG_BAD)).settle.reject(new Error(message));
	await settle();
	// SEO-ADM-6.3
	expect(images()).toEqual([]);
	// SEO-ADM-6.3
	expect(panel().element().textContent).toContain("공유 카드");
	for (const text of ["secret-token-xyz", message]) {
		// SEO-ADM-6.3
		expect(document.documentElement.outerHTML).not.toContain(text);
	}

	edit({ seo_image: IMG_PENDING });
	const cleared = await media.at(4, IMG_PENDING);
	edit({ seo_image: null });
	// SEO-ADM-6.1
	await expect.poll(() => cleared.signal.aborted).toBe(true);
	cleared.settle.resolve(png(IMG_PENDING, "pending.png"));
	await settle();
	// SEO-ADM-6.2
	expect(images()).toEqual([]);

	edit({ seo_image: IMG_PENDING });
	const closed = await media.at(5, IMG_PENDING);
	await toggle();
	// SEO-ADM-6.1
	await expect.poll(() => closed.signal.aborted).toBe(true);
	closed.settle.resolve(png(IMG_PENDING, "pending.png"));
	await settle();
	// SEO-ADM-6.2
	expect(images()).toEqual([]);
	// SEO-ADM-6.2
	expect(consoleError).not.toHaveBeenCalled();
	consoleError.mockRestore();
});

test("SEO-ADM-7 관리자 표시 언어(`api.language`)가 영어이면 팝업의 라벨과 안내 문구가 영어로 표시된다", async () => {
	await openPreview(seoAdmin, { seo_noindex: true }, { language: "en" });
	// SEO-ADM-7.1
	expect(sections()).toEqual([
		"Search resultNo titleNo descriptionHidden from search",
		"Share cardNo titleNo description",
	]);
});
