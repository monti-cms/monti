import { SecretInput, UiLanguageProvider } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { flushSync } from "react-dom";
import { expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import { idOf } from "../fixtures/builders.ts";
import { writePref } from "../shared/settings/prefs.ts";
import { MontiAdminDemo } from "./monti-admin-demo.tsx";

const meta = {
	title: "Tests/App/UiLanguage",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		const href = window.location.href;
		localStorage.clear();
		writePref("language", "en");
		openScene("sign-in");
		return () => window.history.replaceState(null, "", href);
	},
	globals: { language: "ko" },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;
type Scene = "sign-in" | "list" | "languages" | "editor" | "labels";

let showScene: (scene: Scene) => void;

/** 실제 공개 데모의 주소를 먼저 바꾸고 각 화면을 연다. */
function openScene(scene: Scene) {
	if (scene === "labels") return;
	const hashes = {
		"sign-in": "#/sign-in",
		list: "#/c/posts",
		languages: "#/settings/languages",
		editor: `#/c/posts/${idOf(1, 16)}`,
	};
	const query = new URLSearchParams(window.location.search);
	if (scene === "sign-in") query.set("signedOut", "1");
	else query.delete("signedOut");
	const search = query.toString();
	window.history.replaceState(null, "", `${window.location.pathname}${search ? `?${search}` : ""}${hashes[scene]}`);
}

function EnglishAdmin() {
	const [scene, setScene] = useState<Scene>("sign-in");
	showScene = (next) =>
		flushSync(() => {
			openScene(next);
			setScene(next);
		});
	if (scene === "labels")
		return (
			<div className="flex max-w-sm flex-col gap-3 p-4">
				<SecretInput aria-label="Standalone" />
				<UiLanguageProvider language="en">
					<SecretInput aria-label="Explicit" showLabel="Explicit show" hideLabel="Explicit hide" />
				</UiLanguageProvider>
			</div>
		);
	return <MontiAdminDemo key={scene} />;
}

function groupOf(input: HTMLElement): HTMLElement {
	const group = input.closest<HTMLElement>("[data-slot=input-group]");
	if (!group) throw new Error("입력칸 묶음이 없다");
	return group;
}

function required(selector: string): HTMLElement {
	const node = document.querySelector<HTMLElement>(selector);
	if (!node) throw new Error(`화면 부품이 없다: ${selector}`);
	return node;
}

export const SharedUiUsesAdminLanguage: Story = {
	name: "ADM-APP-82 관리자 언어가 공용 UI의 기본 표시와 접근성 이름에도 적용된다",
	render: () => <EnglishAdmin />,
	play: async () => {
		const password = (await screen.findByLabelText("Password")) as HTMLInputElement;
		const passwordGroup = within(groupOf(password));
		await userEvent.click(passwordGroup.getByRole("button", { name: "Show value" }));
		const shown = password.type;
		await userEvent.click(passwordGroup.getByRole("button", { name: "Hide value" }));
		// ADM-APP-82.1
		expect([shown, password.type]).toEqual(["text", "password"]);

		showScene("list");
		await waitFor(() => required("[data-slot=list-table-canvas]"));
		const handle = required("[data-slot=table-resize-handle]");
		// ADM-APP-82.2
		expect([handle.getAttribute("aria-label"), handle.getAttribute("aria-roledescription")]).toEqual([
			"Resize 제목 column",
			"Column resize handle",
		]);
		fireEvent.contextMenu(required("[data-slot=list-table-canvas]"));
		await userEvent.click(await screen.findByRole("menuitem", { name: "New folder" }));
		const dialog = await screen.findByRole("dialog", { name: "Create folder" });
		const close = within(dialog).getByRole("button", { name: "Close" });
		writePref("language", "ko");
		const koreanDialog = await screen.findByRole("dialog", { name: "새 폴더 만들기" });
		const koreanClose = within(koreanDialog).getByRole("button", { name: "닫기" });
		writePref("language", "en");
		const englishDialog = await screen.findByRole("dialog", { name: "Create folder" });
		// ADM-APP-82.3
		expect([
			koreanDialog === dialog,
			koreanClose === close,
			englishDialog === dialog,
			within(englishDialog).getByRole("button", { name: "Close" }) === close,
		]).toEqual([true, true, true, true]);
		await userEvent.click(close);
		await waitFor(() => {
			if (screen.queryByRole("dialog", { name: "Create folder" })) throw new Error("창이 아직 닫히지 않았다");
		});
		// ADM-APP-82.1
		expect(screen.queryByRole("dialog", { name: "Create folder" })).toBeNull();

		showScene("languages");
		await userEvent.click(await screen.findByRole("button", { name: "Add language" }));
		const search = (await screen.findByRole("searchbox", { name: "Search by name or code" })) as HTMLInputElement;
		await userEvent.type(search, "Jap");
		await userEvent.click(within(groupOf(search)).getByRole("button", { name: "Clear" }));
		// ADM-APP-82.2
		expect(search.value).toBe("");

		showScene("editor");
		await screen.findByRole("textbox", { name: "Title" });
		await userEvent.click(await screen.findByRole("button", { name: /^Language:/ }));
		const korean = await screen.findByRole("menuitemradio", { name: /한국어/ });
		const english = await screen.findByRole("menuitemradio", { name: /English/ });
		const stateOf = (node: HTMLElement) => node.querySelector("[data-slot=locale-menu-status] .sr-only")?.textContent;
		const states = [stateOf(korean), stateOf(english)];
		await userEvent.click(english);
		const title = await screen.findByDisplayValue("Adding footnotes");
		// ADM-APP-82.2
		expect([states, title.getAttribute("aria-label"), window.location.hash.includes("locale=en")]).toEqual([
			["Published", "Draft"],
			"Title",
			true,
		]);

		// 관리자를 내리고 독립 부품과 명시적 라벨을 넘긴 부품을 그린다.
		showScene("labels");
		const standalone = await screen.findByLabelText("Standalone");
		const explicit = screen.getByLabelText("Explicit");
		const standaloneButton = within(groupOf(standalone)).getByRole("button", { name: "값 보기" });
		const explicitButton = within(groupOf(explicit)).getByRole("button", { name: "Explicit show" });
		await userEvent.click(explicitButton);
		// ADM-APP-82.4
		expect([standaloneButton.getAttribute("aria-label"), explicitButton.getAttribute("aria-label")]).toEqual([
			"값 보기",
			"Explicit hide",
		]);
	},
};
