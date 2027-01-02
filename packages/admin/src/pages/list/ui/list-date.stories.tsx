import { Button } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { expect, waitFor, within } from "storybook/test";
import type { CoreEntry, Schema } from "../../../data/types.ts";
import { PluginsProvider } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { fixtureVersions, idOf } from "../../../fixtures/builders.ts";
import { createMemoryClient, memoryTransport } from "../../../shared/api/memory-client.ts";
import { AdminClientProvider } from "../../../shared/api/provider.tsx";
import { I18nProvider, type Language } from "../../../shared/i18n/i18n.tsx";
import type { ListSearch } from "../model/query.ts";
import { ListPage } from "./list-page.tsx";

const year = new Date().getFullYear();
const schema: Schema = {
	locales: ["ko"],
	collections: {
		posts: {
			body: true,
			fields: {
				title: { type: "text" },
				day: { type: "date", label: "Day" },
				day2: { type: "date", label: "Day 2" },
				day3: { type: "date", label: "Day 3" },
			},
		},
	},
};

const entry = (title: string, offset: number): CoreEntry => {
	const day = new Date(year + offset, 10, 14, 12);
	const published = new Date(year + offset, 0, 20, 12);
	return {
		id: idOf(1, offset + 10),
		collection: "posts",
		locale: "ko",
		source_locale: "ko",
		folder_id: null,
		slug: title,
		published_at: published,
		published_updated_at: published,
		created_at: day,
		updated_at: day,
		...fixtureVersions(true),
		locales: { ko: "published" },
		fields: { title, day, day2: day, day3: day },
	};
};

function DateList() {
	const [language, setLanguage] = useState<Language>("ko");
	const [search, setSearch] = useState<ListSearch>({});
	const [client] = useState(() => {
		const memory = createMemoryClient({ scenario: "empty" });
		memory.updateSnapshot((previous) => ({
			...previous,
			schema,
			entries: [entry("Old", -2), entry("Current", 0), entry("Future", 1)],
			folders: [],
			templates: [],
		}));
		return memory;
	});
	const [query] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
	return (
		<QueryClientProvider client={query}>
			<I18nProvider language={language}>
				<AdminClientProvider client={client} transport={memoryTransport}>
					<div data-testid="date-list-frame" className="flex h-screen flex-col">
						<Button onClick={() => setLanguage(language === "ko" ? "en" : "ko")}>
							{language === "ko" ? "English" : "한국어"}
						</Button>
						<div className="min-h-0 flex-1">
							<PluginsProvider plugins={[]}>
								<ListPage collection="posts" {...search} onSearchChange={setSearch} />
							</PluginsProvider>
						</div>
					</div>
				</AdminClientProvider>
			</I18nProvider>
		</QueryClientProvider>
	);
}

const meta = { title: "Tests/List dates", component: DateList, parameters: { layout: "fullscreen" } } satisfies Meta<
	typeof DateList
>;
export default meta;
type Story = StoryObj<typeof meta>;

const names = ["Old", "Current", "Future"];

export const CalendarYear: Story = {
	name: "ADM-LST-55 목록에서 글의 날짜를 연도와 함께 구별한다",
	render: () => {
		localStorage.clear();
		localStorage.setItem(
			"monti.admin.listColumns",
			JSON.stringify({
				posts: {
					order: ["title", "status", "created_at", "day", "updated_at", "day2", "day3"],
					hidden: ["slug"],
					widths: {},
				},
			}),
		);
		return <DateList />;
	},
	play: async ({ canvas, userEvent }) => {
		await canvas.findByRole("link", { name: "Old" });
		const heads = () => canvas.getAllByRole("columnheader").map((head) => head.textContent?.trim() ?? "");
		const cells = (name: string) =>
			within(canvas.getByRole("link", { name }).closest("tr") as HTMLElement).getAllByRole("cell");
		const values = (columns: string[]) =>
			names.map((name) => columns.map((col) => cells(name)[heads().indexOf(col)]?.textContent));
		const headersKo = heads().filter(Boolean);
		const rows = () => canvas.getAllByRole("row").flatMap((row) => within(row).queryByRole("link")?.textContent ?? []);
		const descending = rows();
		const koDates = values(["생성일", "Day", "수정일", "Day 2", "Day 3"]);
		await userEvent.click(canvas.getByRole("button", { name: "English" }));
		await canvas.findByRole("button", { name: "Created" });
		const enDates = values(["Created", "Day", "Updated", "Day 2", "Day 3"]);
		// ADM-LST-55.1
		expect([koDates, enDates]).toEqual([
			[`${year - 2}. 11. 14`, "11. 14", `${year + 1}. 11. 14`].map((date) => Array(5).fill(date)),
			[`11/14/${year - 2}`, "11/14", `11/14/${year + 1}`].map((date) => Array(5).fill(date)),
		]);
		const headersEn = heads().filter(Boolean);
		await userEvent.click(canvas.getByRole("button", { name: "Created" }));
		await waitFor(() => {
			if (rows().join(",") !== names.join(",")) throw new Error("waiting for sort");
		});
		// ADM-LST-55.2
		expect({ headersKo, headersEn, descending, ascending: rows(), created: values(["Created"]) }).toEqual({
			headersKo: ["제목", "상태", "생성일", "Day", "수정일", "Day 2", "Day 3"],
			headersEn: ["Title", "Status", "Created", "Day", "Updated", "Day 2", "Day 3"],
			descending: ["Future", "Current", "Old"],
			ascending: names,
			created: [[`11/14/${year - 2}`], ["11/14"], [`11/14/${year + 1}`]],
		});
	},
};
