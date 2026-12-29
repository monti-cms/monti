import { expect, onTestFinished, test, vi } from "vitest";
import { page } from "vitest/browser";
import { block, code, kept, paragraph } from "../../__test__/docs.ts";
import { KEPT, KEPT_HTML } from "../../constants.ts";
import mdxAdmin, { createMdxAdminPlugin } from "../index.ts";
import { button, editorContext, interceptClipboard, openView, shownSource } from "./__test__/harness.tsx";

const TWEET = '<Tweet id="1" />';

const post = (line: string) =>
	editorContext(
		{ title: "첫 글" },
		paragraph(line),
		code("const a = 1;", "ts"),
		code(TWEET, KEPT),
		code("<div>raw</div>", KEPT_HTML),
		block("callout", { attrs: { tone: "info" }, children: [paragraph("안쪽")] }),
		kept(TWEET),
	);

const sourceWith = (line: string, callout: string) => `${line}

\`\`\`ts
const a = 1;
\`\`\`

\`\`\`${KEPT}
${TWEET}
\`\`\`

\`\`\`${KEPT_HTML}
<div>raw</div>
\`\`\`

${callout}

${TWEET}
`;

const JSX = '<Callout tone="info">\n\n안쪽\n\n</Callout>';

test('MDX-ADM-4 편집기 MDX 보기 화면은 실제 글 제목과 본문 MDX(커스텀 블록 기본 JSX 및 `syntax: "directive"` 선택)를 프런트매터 없이 실시간으로 표시하고 닫기를 누르면 편집기로 돌아간다', async () => {
	const { close, move, onClose } = openView(mdxAdmin, post("처음 문단"));
	// MDX-ADM-4.1
	await expect.poll(() => page.getByRole("heading", { name: "첫 글", exact: true }).element()).toBeVisible();
	// MDX-ADM-4.1
	await expect.poll(shownSource).toBe(sourceWith("처음 문단", JSX));
	move(post("바꾼 문단"));
	// MDX-ADM-4.2
	await expect.poll(shownSource).toBe(sourceWith("바꾼 문단", JSX));
	await button("초안으로 돌아가기").click();
	// MDX-ADM-4.3
	expect(onClose).toHaveBeenCalledOnce();
	close();
	openView(createMdxAdminPlugin({ syntax: "directive" }), post("처음 문단"));
	// MDX-ADM-4.4
	await expect.poll(shownSource).toBe(sourceWith("처음 문단", ':::callout{tone="info"}\n안쪽\n:::'));
});

test("MDX-ADM-5 복사 단추를 누르면 현재 본문 MDX 문자열을 클립보드에 복사하고 완료 상태를 알린다", async () => {
	const copied = interceptClipboard(async () => {});
	const { close } = openView(mdxAdmin, post("처음 문단"));
	await button("복사").click();
	// MDX-ADM-5.1
	expect(copied.mock.calls).toEqual([[sourceWith("처음 문단", JSX)]]);
	// MDX-ADM-5.2
	await expect.poll(() => button("복사했어요").element()).toBeVisible();
	close();
	// 좁은 화면에서는 이름이 툴팁으로 보인다.
	await page.viewport(900, 800);
	openView(mdxAdmin, post("처음 문단"));
	await button("복사").hover();
	await vi.waitUntil(() => page.getByText("복사", { exact: true }).query());
	await button("복사").click();
	// MDX-ADM-5.2
	await expect.poll(() => page.getByText("복사했어요", { exact: true }).elements().length).toBe(2);
});

test("MDX-ADM-7 관리자 표시 언어(`api.language`)가 영어이면 MDX 보기 화면의 단추·안내 문구가 영어로 표시된다", async () => {
	const { move } = openView(mdxAdmin, editorContext({}), "en");
	// MDX-ADM-7.1
	await expect.poll(() => page.getByText("Nothing here yet").element()).toBeVisible();
	move(post("처음 문단"));
	// MDX-ADM-7.1
	await expect.poll(() => button("Copy").element()).toBeVisible();
	// MDX-ADM-7.1
	await expect.poll(() => button("Back to draft").element()).toBeVisible();
});

test("MDX-ADM-6 본문이 비어 있거나 클립보드 복사가 거절되어도 화면이 깨지지 않고 원문 오류나 비밀값을 노출하지 않는다", async () => {
	interceptClipboard(() => Promise.reject(new Error("secret-clipboard-err")));
	const { move } = openView(mdxAdmin, editorContext({ title: "초안" }));
	// MDX-ADM-6.1
	await expect.poll(() => page.getByText("아직 내용이 없어요").element()).toBeVisible();
	// MDX-ADM-6.1
	await expect.poll(() => page.getByRole("heading", { name: "초안", exact: true }).element()).toBeVisible();
	// MDX-ADM-6.1
	await expect.poll(() => page.getByText("MDX", { exact: true }).element()).toBeVisible();
	move(post("처음 문단"));
	await button("복사").click();
	// MDX-ADM-6.2
	await expect.poll(() => page.getByText("복사하지 못했어요").element()).toBeVisible();
	// MDX-ADM-6.2
	expect([shownSource(), document.documentElement.outerHTML.includes("secret-clipboard-err")]).toEqual([
		sourceWith("처음 문단", JSX),
		false,
	]);
	const toast = () => document.body.textContent?.includes("복사하지 못했어요");
	const copyAgain = [...document.querySelectorAll("button")].find(({ textContent }) => textContent === "복사");
	vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
	onTestFinished(() => void vi.useRealTimers());
	const shown: unknown[] = [];
	// 실패 토스트는 6초 뜬다. 뜬 지 4초마다 다시 실패하면 그때부터 6초를 다시 센다.
	for (const wait of [4_000, 4_000, 1_900, 200]) {
		if (wait === 4_000) copyAgain?.click();
		// 거절된 결과가 화면에 반영된 뒤에 시간을 흘린다.
		for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame);
		await vi.advanceTimersByTimeAsync(wait);
		shown.push(toast());
	}
	// MDX-ADM-6.2
	await expect.poll(toast).toBe(false);
	// MDX-ADM-6.2
	expect(shown.slice(0, 3)).toEqual([true, true, true]);
});
