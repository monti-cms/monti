import { Button, FloatingPanel, PageHeader, PageShell } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { configure, expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import { deployPlugin, mdxPlugin, seoPlugin } from "../../../fixtures/plugins.tsx";
import { I18nProvider } from "../../../shared/i18n/i18n.tsx";
import { SETTINGS_PREFIX } from "../../../shared/settings/keys.ts";
import type { AdminPluginContext } from "../model/types.ts";
import type { AdminPlugin } from "../plugin.ts";
import { PluginsProvider } from "./plugins-provider.tsx";
import { StatusBarScope, useStatusBarContext } from "./status-bar-scope.tsx";

// 앱 공통 상태 줄의 플러그인 단추와 우하단 팝업. 화면 하나를 띄우고, 화면 안 단추로 맥락을 바꿔 본다.

// `findBy*`와 `waitFor`가 기다리는 최대 시간. 기본값 1초는 느린 CI에서 팝오버가 다 닫히기 전에 끝난다(편집 화면은 `story-harness.tsx`).
configure({ asyncUtilTimeout: 5000 });

const CONTEXTS = {
	posts: { screen: "list", collection: "posts" },
	tags: { screen: "list", collection: "tags" },
	editor: { screen: "editor", collection: "posts", entryId: "e1" },
} satisfies Record<string, AdminPluginContext>;

/** 맥락과 오른쪽 보조 패널을 단추로 바꾸는 화면 하나. */
function DemoScreen({ initial }: { initial: keyof typeof CONTEXTS }) {
	const [context, setContext] = useState<AdminPluginContext>(CONTEXTS[initial]);
	const [sideOpen, setSideOpen] = useState(false);
	useStatusBarContext(context);
	return (
		<PageShell
			flushBottom
			header={<PageHeader title="화면" />}
			sidePanel={
				sideOpen ? (
					<FloatingPanel title="상세 패널" onClose={() => setSideOpen(false)}>
						<p className="m-0">오른쪽 보조 패널</p>
					</FloatingPanel>
				) : undefined
			}
		>
			<div className="flex gap-2 pt-4">
				<Button onClick={() => setContext(CONTEXTS.tags)}>태그 목록으로</Button>
				<Button onClick={() => setContext(CONTEXTS.posts)}>글 목록으로</Button>
				<Button onClick={() => setSideOpen((prev) => !prev)}>보조 패널 토글</Button>
			</div>
		</PageShell>
	);
}

function HostDemo({
	plugins,
	initial = "posts",
}: {
	plugins: readonly AdminPlugin[];
	initial?: keyof typeof CONTEXTS;
}) {
	return (
		<I18nProvider language="ko">
			<PluginsProvider plugins={plugins}>
				<div className="flex h-screen flex-col">
					<StatusBarScope>
						<DemoScreen initial={initial} />
					</StatusBarScope>
				</div>
			</PluginsProvider>
		</I18nProvider>
	);
}

const meta = {
	title: "Entities/Plugin/StatusBarHost",
	component: HostDemo,
	parameters: { layout: "fullscreen" },
	args: { plugins: [deployPlugin, seoPlugin] },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta<typeof HostDemo>;
export default meta;

type Story = StoryObj<typeof meta>;

const statusBar = () => within(document.querySelector('[data-slot="status-bar"]') as HTMLElement);
const deployButton = () => statusBar().getByRole("button", { name: /^배포/ });
const deployPopup = () => screen.queryByRole("region", { name: "배포" });

async function openDeploy() {
	await userEvent.click(await statusBar().findByRole("button", { name: /^배포/ }));
	await screen.findByRole("region", { name: "배포" });
}

export const OpensPopup: Story = {
	name: "ADM-PLG-1 상태 줄에 등록한 플러그인 단추를 누르면 우하단에 해당 팝업을 연다",
	play: async () => {
		await openDeploy();
		const names = statusBar()
			.getAllByRole("button")
			.map((button) => button.getAttribute("aria-label") ?? button.textContent);
		// ADM-PLG-1.1
		expect(names).toEqual(["배포2", "SEO", "Monti"]);
		// ADM-PLG-1.2
		expect(deployButton()).toHaveAttribute("aria-pressed", "true");
		// ADM-PLG-1.3
		expect(deployPopup()).toBeVisible();
	},
};

export const OnePopupAtATime: Story = {
	name: "ADM-PLG-2 다른 상태 줄 단추를 누르면 열려 있던 팝업을 닫고 새 팝업만 연다",
	args: { plugins: [deployPlugin] },
	play: async () => {
		await openDeploy();
		await userEvent.click(statusBar().getByRole("button", { name: "Monti" }));
		// ADM-PLG-2.1
		await waitFor(() => expect(deployPopup()).toBeNull());
		// ADM-PLG-2.2
		expect(deployButton()).toHaveAttribute("aria-pressed", "false");
		// ADM-PLG-2.3
		expect(screen.getByRole("region", { name: "새 대화" })).toBeVisible();
	},
};

export const KeepsInputAcrossContext: Story = {
	name: "ADM-PLG-3 화면 맥락이 바뀌어도 열려 있는 플러그인 팝업의 입력 상태는 유지되고 새 맥락이 전달된다",
	args: { plugins: [deployPlugin] },
	play: async () => {
		await openDeploy();
		const popup = within(deployPopup() as HTMLElement);
		await userEvent.type(popup.getByRole("textbox", { name: "메모" }), "1차 배포");
		await userEvent.click(screen.getByRole("button", { name: "태그 목록으로" }));
		// ADM-PLG-3.1
		expect(within(deployPopup() as HTMLElement).getByRole("textbox", { name: "메모" })).toHaveValue("1차 배포");
		// ADM-PLG-3.2
		await waitFor(() => expect(within(deployPopup() as HTMLElement).getByText("컬렉션: tags")).toBeVisible());
	},
};

export const ClosesWithCloseButton: Story = {
	name: "ADM-PLG-4 열린 플러그인 팝업의 닫기 단추를 누르면 팝업이 닫힌다",
	args: { plugins: [deployPlugin] },
	play: async () => {
		await openDeploy();
		await userEvent.click(within(deployPopup() as HTMLElement).getByRole("button", { name: "닫기" }));
		// ADM-PLG-4.1
		await waitFor(() => expect(deployPopup()).toBeNull());
		// ADM-PLG-4.2
		expect(deployButton()).toHaveAttribute("aria-pressed", "false");
	},
};

export const ClosesWithEscape: Story = {
	name: "ADM-PLG-5 열린 플러그인 팝업에서 Escape 키를 누르면 팝업이 닫힌다",
	args: { plugins: [deployPlugin] },
	play: async () => {
		await openDeploy();
		await userEvent.keyboard("{Escape}");
		// ADM-PLG-5.1
		await waitFor(() => expect(deployPopup()).toBeNull());
		// ADM-PLG-5.2
		expect(deployButton()).toHaveAttribute("aria-pressed", "false");
	},
};

export const HidesWhenConditionFails: Story = {
	name: "ADM-PLG-6 플러그인의 표시 조건이 거짓이 되면 단추를 숨기고 열려 있던 팝업도 닫는다",
	args: { plugins: [mdxPlugin], initial: "editor" },
	play: async () => {
		await userEvent.click(await statusBar().findByRole("button", { name: "MDX" }));
		await screen.findByRole("region", { name: "MDX" });
		await userEvent.click(screen.getByRole("button", { name: "글 목록으로" }));
		// ADM-PLG-6.1
		await waitFor(() => expect(statusBar().queryByRole("button", { name: "MDX" })).toBeNull());
		// ADM-PLG-6.2
		expect(screen.queryByRole("region", { name: "MDX" })).toBeNull();
	},
};

export const KeyboardReordersAndCoversSidePanel: Story = {
	name: "회귀: Alt+화살표 키로 단추 순서를 바꾸고 오른쪽 보조 패널이 열려도 팝업은 제자리에서 그 위에 뜬다",
	play: async () => {
		const seo = await statusBar().findByRole("button", { name: "SEO" });
		seo.focus();
		fireEvent.keyDown(seo, { key: "ArrowLeft", altKey: true });
		await waitFor(() =>
			expect(
				statusBar()
					.getAllByRole("button")
					.map((button) => button.textContent),
			).toEqual(["SEO", "배포2", "Monti"]),
		);

		await openDeploy();
		const popup = screen.getByRole("region", { name: "배포" });
		const { right } = popup.getBoundingClientRect();
		await userEvent.click(screen.getByRole("button", { name: "보조 패널 토글" }));
		const side = await screen.findByRole("region", { name: "상세 패널" });
		const box = popup.getBoundingClientRect();
		expect(box.right).toBe(right);
		expect(side.getBoundingClientRect().left).toBeLessThan(box.right);
		expect(popup.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))).toBe(true);
	},
};

/** `source`를 끌어 `target` 한가운데에 놓는다. 6px 넘게 움직여야 끌기가 시작된다. */
function dragOnto(source: HTMLElement, target: HTMLElement) {
	const from = source.getBoundingClientRect();
	const to = target.getBoundingClientRect();
	const start = { clientX: from.left + from.width / 2, clientY: from.top + from.height / 2 };
	const end = { clientX: to.left + to.width / 2, clientY: to.top + to.height / 2 };
	const pointer = { bubbles: true, isPrimary: true, button: 0 };
	fireEvent.pointerDown(source, { ...pointer, ...start });
	fireEvent.pointerMove(document, { ...pointer, clientX: start.clientX - 10, clientY: start.clientY });
	fireEvent.pointerMove(document, { ...pointer, ...end });
	fireEvent.pointerUp(document, { ...pointer, ...end });
}

export const DragReorders: Story = {
	name: "ADM-PLG-12 상태 줄의 플러그인 단추를 끌어 놓으면 순서가 바뀌고 브라우저에 저장된다",
	play: async () => {
		const seo = await statusBar().findByRole("button", { name: "SEO" });
		dragOnto(seo, deployButton());
		const order = () =>
			statusBar()
				.getAllByRole("button")
				.map((button) => button.textContent);
		// ADM-PLG-12.1
		await waitFor(() => expect(order()).toEqual(["SEO", "배포2", "Monti"]));
		// ADM-PLG-12.2
		expect(JSON.parse(localStorage.getItem(`${SETTINGS_PREFIX}statusBarTools`) ?? "{}").order).toEqual([
			"seo:main",
			"deploy:main",
		]);
	},
};
