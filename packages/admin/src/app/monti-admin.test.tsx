import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MontiAdmin } from "./monti-admin.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement | undefined;
let root: ReturnType<typeof createRoot> | undefined;

async function settle() {
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 25));
	});
}

async function openAt(hash: string) {
	window.location.hash = hash;
	host = document.createElement("div");
	document.body.appendChild(host);
	root = createRoot(host);
	await act(async () => {
		root?.render(<MontiAdmin />);
		await Promise.resolve();
	});
	await settle();
	return host;
}

function clickButton(container: HTMLElement, text: string) {
	const btn = [...container.querySelectorAll("button")].find((el) => el.textContent?.includes(text));
	if (!btn) throw new Error(`버튼을 찾지 못함: ${text}`);
	btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

function setNativeValue(input: HTMLInputElement, value: string) {
	const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
	setter?.call(input, value);
	input.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(() => {
	localStorage.clear();
});

afterEach(() => {
	if (root) {
		act(() => root?.unmount());
		root = undefined;
	}
	host?.remove();
	host = undefined;
	window.location.hash = "";
});

describe("MontiAdmin 화면 시나리오 테스트", () => {
	it("글 목록 화면이 사이드바 · 표 · 페이지네이션 · 열 조절과 함께 서고 ⌘B로 사이드바를 여닫는다", async () => {
		const el = await openAt("#/c/posts");
		expect(el.textContent).toContain("Monti 블로그");
		expect(el.textContent).toContain("API 키 넣기");
		expect(el.textContent).toContain("1 / 1");
		expect(el.querySelector('[data-slot="monti-launcher"]')).not.toBeNull();
		expect(el.querySelector('[data-slot="table-resize-handle"]')).not.toBeNull();
		expect(el.querySelector('th[draggable="true"]')).not.toBeNull();

		await act(async () => {
			window.dispatchEvent(new KeyboardEvent("keydown", { key: "b", metaKey: true, bubbles: true }));
		});
		expect(el.querySelector('[data-slot="sidebar"]')).toBeNull();
		const reopen = el.querySelector('button[aria-label="사이드바 열기 · ⌘B"]');
		expect(reopen).not.toBeNull();

		await act(async () => {
			reopen?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		});
		expect(el.querySelector('[data-slot="sidebar"]')).not.toBeNull();
	});

	it("목록에서 폴더를 열면 상위 폴더 행이 생기고, 글을 고른 뒤 AI에게 요청하면 선택 맥락 칩이 붙는다", async () => {
		const el = await openAt("#/c/posts");
		const check = el.querySelector('tbody [role="checkbox"]') as HTMLElement | null;
		expect(check).not.toBeNull();
		await act(async () => {
			check?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		});
		await act(async () => {
			clickButton(el, "AI에게 요청");
		});
		expect(el.textContent).toContain("글 1건");

		await act(async () => {
			clickButton(el, "안내");
		});
		await settle();
		expect(el.textContent).toContain("상위 폴더로");
	});

	it("로그인 화면은 비밀번호 보기 토글과 자격 증명 오류 · 3회 실패 잠김을 처리한다", async () => {
		const el = await openAt("#/sign-in");
		const toggle = el.querySelector('button[aria-label="값 보기"]');
		const input = el.querySelector('input[autocomplete="current-password"]') as HTMLInputElement | null;
		const form = el.querySelector("form");
		expect(toggle).not.toBeNull();
		expect(input?.type).toBe("password");
		await act(async () => {
			toggle?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		});
		expect(input?.type).toBe("text");

		if (input && form) {
			await act(async () => {
				setNativeValue(input, "wrong");
			});
			for (let attempt = 1; attempt <= 3; attempt++) {
				await act(async () => {
					form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
				});
			}
			expect(el.textContent).toContain("1분 뒤에 다시 시도해 주세요.");
			const submitBtn = el.querySelector('button[type="submit"]') as HTMLButtonElement | null;
			expect(submitBtn?.disabled).toBe(true);
		}
	});

	it("태그 컬렉션 편집기는 name 필드를 제목으로 읽고, 번역 탭은 영문 본문을 보여 준다", async () => {
		const tagsList = await openAt("#/c/tags");
		const firstTag = tagsList.querySelector("tbody tr td:nth-child(2) button") as HTMLElement | null;
		const tagName = firstTag?.textContent?.trim() ?? "";
		expect(tagName.length).toBeGreaterThan(0);
		await act(async () => {
			firstTag?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		});
		await settle();
		const titleArea = tagsList.querySelector('textarea[aria-label="제목"]') as HTMLTextAreaElement | null;
		expect(titleArea?.value).toBe(tagName);

		act(() => root?.unmount());
		host?.remove();

		const posts = await openAt("#/c/posts");
		await act(async () => {
			clickButton(posts, "초안과 발행본");
		});
		await settle();
		const enTab = [...posts.querySelectorAll('[role="tab"]')].find((el) => el.textContent?.includes("English"));
		await act(async () => {
			enTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		});
		await settle();
		expect(posts.textContent).toContain("This article explains drafts and published copies in Monti CMS.");
	});

	it("휴지통 미리보기 · 복원, 도구 데이터 백업, 미디어 · 설정 화면이 정상 동작한다", async () => {
		const trash = await openAt("#/trash");
		expect(trash.textContent).toContain("old-notice");
		expect(trash.textContent).toContain("남음");
		await act(async () => {
			clickButton(trash, "old-notice");
		});
		expect(trash.querySelector('[data-slot="floating-panel"]')).not.toBeNull();
		await act(async () => {
			const panel = trash.querySelector('[data-slot="floating-panel"]') as HTMLElement;
			clickButton(panel, "복원");
		});
		expect(trash.textContent).toContain("1개를 복원했어요");

		act(() => root?.unmount());
		host?.remove();

		const tools = await openAt("#/tools/data");
		expect(tools.textContent).toContain("데이터 백업");
		await act(async () => {
			clickButton(tools, "백업 받기");
		});
		expect(tools.textContent).toContain("백업 파일을 내려받았어요");

		act(() => root?.unmount());
		host?.remove();

		const media = await openAt("#/media");
		expect(media.textContent).toContain("screenshot-editor.png");

		act(() => root?.unmount());
		host?.remove();

		const settings = await openAt("#/settings/site");
		expect(settings.textContent).toContain("말투와 규칙");
	});
});
