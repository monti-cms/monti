import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { fixturesOf } from "../fixtures/scenarios.ts";
import { MontiAdmin } from "./monti-admin.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let roots: Root[] = [];

/** 라우터 · 포털 · 지연 그림이 자리 잡을 때까지 몇 차례 기다린다. */
async function settle() {
	for (let round = 0; round < 6; round += 1) {
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0));
		});
	}
}

/** 해시 주소의 관리자 앱 한 벌을 연다. */
async function open(hash: string) {
	window.location.hash = hash;
	const host = document.createElement("div");
	document.body.append(host);
	const root = createRoot(host);
	roots.push(root);
	await act(async () => root.render(<MontiAdmin />));
	await settle();
	return host;
}

/** 이름(글자 또는 aria-label)으로 버튼을 찾는다. `scope`를 주지 않으면 포털까지 문서 전체에서. */
function button(name: string, scope: ParentNode = document.body): HTMLElement {
	const found = [...scope.querySelectorAll<HTMLElement>("button, [role=tab], [role=switch]")].find(
		(el) => el.getAttribute("aria-label") === name || el.textContent?.trim() === name,
	);
	if (found === undefined) throw new Error(`버튼 "${name}"이 없다`);
	return found;
}

async function press(el: HTMLElement) {
	await act(async () => el.click());
	await settle();
}

async function type(input: HTMLInputElement, value: string) {
	const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
	await act(async () => {
		setter?.call(input, value);
		input.dispatchEvent(new Event("input", { bubbles: true }));
	});
	await settle();
}

/** 사이드바에서 `label` 줄의 글자(이름과 개수). */
const sidebarRow = (host: HTMLElement, label: string) =>
	[...host.querySelectorAll("nav button, aside button")].find((el) => el.textContent?.startsWith(label))?.textContent ??
	"";

const dialog = (role: "dialog" | "alertdialog") => {
	const found = document.body.querySelector<HTMLElement>(`[role=${role}]`);
	if (found === null) throw new Error(`${role}이 없다`);
	return found;
};

afterEach(() => {
	for (const root of roots) act(() => root.unmount());
	roots = [];
	document.body.innerHTML = "";
	localStorage.clear();
	window.location.hash = "";
});

const { media, trash, keys } = fixturesOf("default");

describe("관리자 앱의 남은 네 화면", () => {
	it("휴지통: 한 줄을 복원하면 표와 사이드바의 휴지통 수가 함께 준다", async () => {
		const host = await open("#/trash");
		expect(host.querySelector("h1")?.textContent).toContain(`${trash.length}개`);
		expect(sidebarRow(host, "휴지통")).toBe(`휴지통${trash.length}`);
		await press(button("복원", host.querySelector("tbody") ?? host));
		expect(host.querySelector("h1")?.textContent).toContain(`${trash.length - 1}개`);
		expect(sidebarRow(host, "휴지통")).toBe(`휴지통${trash.length - 1}`);
		expect(host.textContent).toContain("1개를 복원했어요");
	});

	it("미디어: 상세에서 삭제를 확인하면 파일이 휴지통으로 가고, 휴지통에서 복원하면 돌아온다", async () => {
		const file = media[0];
		const host = await open(`#/media?file=${file?.id}`);
		const panel = host.querySelector<HTMLElement>("[data-slot=floating-panel]");
		expect(panel?.textContent).toContain(file?.filename);
		await press(button("삭제", panel ?? host));
		await press(button("삭제", dialog("alertdialog")));
		expect(sidebarRow(host, "미디어")).toBe(`미디어${media.length - 1}`);
		expect(sidebarRow(host, "휴지통")).toBe(`휴지통${trash.length + 1}`);
		expect(host.querySelector("[data-slot=floating-panel]")).toBeNull();

		// happy-dom은 해시를 바꿔도 라우터가 듣는 이벤트를 쏘지 않으므로 직접 쏜다.
		await act(async () => {
			window.location.hash = "#/trash";
			window.dispatchEvent(new PopStateEvent("popstate"));
		});
		await settle();
		const row = [...host.querySelectorAll("tbody tr")].find((tr) => tr.textContent?.includes(file?.filename ?? ""));
		await press(button("복원", row as HTMLElement));
		expect(sidebarRow(host, "미디어")).toBe(`미디어${media.length}`);
	});

	it("API 키: 이름 · 서비스로 만들면 키 값을 한 번 보이고, 닫으면 끝 네 자리만 표에 남는다", async () => {
		const host = await open("#/tools/keys");
		await press(button("새 키 만들기", host));
		const form = dialog("dialog");
		const [name, service] = [...form.querySelectorAll("input")];
		await type(name as HTMLInputElement, "배포 서버");
		await type(service as HTMLInputElement, "deploy");
		await press(button("만들기", form));
		const reveal = dialog("dialog");
		expect(reveal.textContent).toContain("이 키는 창을 닫으면 다시 볼 수 없습니다.");
		const secret = reveal.querySelector("input")?.value ?? "";
		expect(secret).toMatch(/^mk_[0-9a-f]{32}$/);
		await press(button("완료", reveal));
		expect(document.body.querySelector("[role=dialog]")).toBeNull();
		expect(host.querySelector("h1")?.textContent).toContain(`${keys.length + 1}개`);
		expect(host.querySelector("tbody")?.textContent).toContain(`•••• ${secret.slice(-4)}`);
	});

	it("설정: 고친 사이트 이름은 탭을 옮겨도 변경 사항으로 남고, 저장하면 사이드바 머리가 바뀐다", async () => {
		const host = await open("#/settings/site");
		const input = host.querySelector<HTMLInputElement>("[role=tabpanel] input");
		await type(input as HTMLInputElement, "Monti 기술 블로그");
		expect(host.textContent).toContain("변경 사항 1");
		await press(button("언어", host));
		expect(window.location.hash).toBe("#/settings/languages");
		expect(host.textContent).toContain("변경 사항 1");
		await press(button("저장하고 적용", host));
		expect(host.textContent).not.toContain("변경 사항");
		expect(host.querySelector("aside")?.textContent).toContain("Monti 기술 블로그");
	});

	it("설정 · 관리자: Monti 펫 표시를 켜면 오른쪽 아래에 펫이 바로 선다", async () => {
		const host = await open("#/settings/admin");
		expect(host.querySelector("[data-slot=monti-pet]")).toBeNull();
		await press(button("Monti 펫 표시", host));
		expect(localStorage.getItem("monti.admin.showPet")).toBe("true");
		expect(host.querySelector("[data-slot=monti-pet]")).not.toBeNull();
	});
});
