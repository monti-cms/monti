import type { AdminDiagnoseContext, AdminPlugin, AdminPluginApi } from "@monti-cms/admin";
import { Field, Input, Switch, TooltipProvider } from "@monti-cms/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import { PluginsProvider } from "../../../../../admin/src/entities/plugin/ui/plugins-provider.tsx";
import { StatusBarScope, useStatusBarContext } from "../../../../../admin/src/entities/plugin/ui/status-bar-scope.tsx";
import type { AdminCall } from "../../../../../admin/src/shared/api/call.ts";
import { createMemoryClient, memoryTransport } from "../../../../../admin/src/shared/api/memory-client.ts";
import { AdminClientProvider, createAdminQueryClient } from "../../../../../admin/src/shared/api/provider.tsx";
import { I18nProvider } from "../../../../../admin/src/shared/i18n/i18n.tsx";
import "../../../../dev/styles.css";

// 글 하나를 편집하는 화면 아래에 관리자의 진짜 상태 줄을 세우고 플러그인을 꽂는다. 상태 줄은 관리자 패키지 밖으로 나오지 않는
// 부품이라 소스에서 바로 가져온다. 서버로 가는 호출은 `media.get` 하나만 대역이 받는다.

type Fields = Record<string, unknown>;

/** `media.get`의 답 가운데 미리보기가 읽는 부분. */
export interface MediaAnswer {
	id: string;
	mime_type: string;
	url: string;
	filename: string;
}

type GetMedia = (input: { id: string }, options: { signal: AbortSignal }) => Promise<MediaAnswer>;

/** 브라우저에 코어의 런타임을 들이지 않도록 `seoFields()`의 이름과 종류를 직접 적는다. */
const posts: AdminDiagnoseContext["collectionSchema"] = {
	fields: {
		title: { type: "text" },
		summary: { type: "text" },
		cover: { type: "media" },
		seo_title: { type: "text" },
		seo_description: { type: "text" },
		seo_image: { type: "media" },
		seo_canonical: { type: "text" },
		seo_noindex: { type: "boolean" },
	},
};

function Editor({ initial, onReady }: { initial: Fields; onReady: (edit: (change: Fields) => void) => void }) {
	const [fields, setFields] = useState(initial);
	const edit = (change: Fields) => setFields((now) => ({ ...now, ...change }));
	onReady(edit);
	useStatusBarContext({
		screen: "editor",
		collection: "posts",
		collectionSchema: posts,
		entryId: "e1",
		locale: "ko",
		draft: { slug: "hello", fields },
	});
	return (
		<div className="flex w-85 flex-col gap-4 p-4">
			<Field label="SEO 제목">
				<Input value={String(fields.seo_title ?? "")} onChange={(event) => edit({ seo_title: event.target.value })} />
			</Field>
			<Field label="SEO 설명">
				<Input
					value={String(fields.seo_description ?? "")}
					onChange={(event) => edit({ seo_description: event.target.value })}
				/>
			</Field>
			<Switch
				label="검색 제외 필드"
				checked={fields.seo_noindex === true}
				onCheckedChange={(checked) => edit({ seo_noindex: checked })}
			/>
		</div>
	);
}

// 관리자는 데스크톱 화면이다.
beforeEach(() => page.viewport(1440, 900));

const unreachable: GetMedia = async () => {
	throw new Error("부르지 않을 작업이다");
};

/** 편집 화면을 띄우고 상태 줄의 `SEO` 단추를 눌러 팝업을 연다. `edit`는 편집기의 다른 입력이 초안을 고친 것과 같다. */
export async function openPreview(
	plugin: AdminPlugin,
	fields: Fields,
	{ get = unreachable, language = "ko" }: { get?: GetMedia; language?: AdminPluginApi["language"] } = {},
) {
	const getMedia = vi.fn(get);
	const call: AdminCall = async ({ resource, action }, input, options) => {
		if (`${resource}.${action}` !== "media.get") throw new Error("없는 작업이다");
		return getMedia(input as { id: string }, options as { signal: AbortSignal });
	};
	let edit = (_change: Fields) => {};
	const container = document.body.appendChild(document.createElement("div"));
	const root = createRoot(container);
	const close = () => {
		root.unmount();
		container.remove();
	};
	onTestFinished(close);
	root.render(
		<QueryClientProvider client={createAdminQueryClient()}>
			<AdminClientProvider client={Object.assign(createMemoryClient(), { call })} transport={memoryTransport}>
				<I18nProvider language={language}>
					<TooltipProvider>
						<PluginsProvider plugins={[plugin]}>
							<div className="flex h-dvh flex-col">
								<StatusBarScope>
									<Editor
										initial={fields}
										onReady={(next) => {
											edit = next;
										}}
									/>
								</StatusBarScope>
							</div>
						</PluginsProvider>
					</TooltipProvider>
				</I18nProvider>
			</AdminClientProvider>
		</QueryClientProvider>,
	);
	await toggle();
	await panel().findElement();
	return { getMedia, edit: (change: Fields) => edit(change), close };
}

/** 상태 줄의 `SEO` 단추를 눌러 팝업을 여닫는다. */
export const toggle = () => page.getByRole("button", { name: "SEO", exact: true }).click();

export const panel = () => page.getByRole("region", { name: "SEO", exact: true });

/** 팝업의 두 구역(검색 결과, 공유 카드)에 보이는 글. */
export const sections = () =>
	[...document.querySelectorAll('[data-slot="floating-panel"] [data-slot="stack-section"]')].map(
		(section) => section.textContent,
	);

/** 화면에 그려진 이미지들의 주소. */
export const images = () => [...document.querySelectorAll("img")].map((image) => image.getAttribute("src"));

/** 화면이 다 그려질 만큼 기다린다. `일어나지 않는다`를 확인하기 전에 쓴다. */
export const settle = () => new Promise((resolve) => setTimeout(resolve, 80));
