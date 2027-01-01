import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { expect, userEvent } from "storybook/test";
import type { Field } from "../../../data/types.ts";
import { HERO, KIND } from "../../../fixtures/schema-rig.ts";
import { createStoryQueryClient } from "../../../fixtures/story-helpers.ts";
import { createMemoryClient, memoryTransport } from "../../../shared/api/memory-client.ts";
import { AdminClientProvider } from "../../../shared/api/provider.tsx";
import { I18nProvider } from "../../../shared/i18n/i18n.tsx";
import { MediaWorkspace } from "../../media/ui/media-workspace.tsx";
import { SchemaFields } from "./schema-fields.tsx";

// 글 설정의 스키마 칸들이 오류와 한도를 어떻게 보이는지.

const FIELDS: Record<string, Field> = {
	summary: { type: "text", label: "요약", max: 5, required: true },
	views: { type: "number", label: "조회수", required: true },
	pinned: { type: "boolean", label: "상단 고정", required: true },
	publishedOn: { type: "date", label: "발행일", required: true },
	kind: { ...KIND, required: true },
	topic: { type: "relation", label: "주제", to: "tags", required: true },
	cover: { type: "media", label: "표지", required: true },
	hero: { ...HERO, required: true },
};

function Fields({ missingKeys }: { missingKeys?: readonly string[] }) {
	const [values, setValues] = useState<Record<string, unknown>>({});
	return (
		<SchemaFields
			fields={FIELDS}
			values={values}
			missingKeys={missingKeys}
			onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
		/>
	);
}

const meta = {
	title: "Tests/Entities/SchemaFields",
	component: Fields,
	render: (args) => {
		const [client] = useState(() => createMemoryClient());
		const [queryClient] = useState(createStoryQueryClient);
		return (
			<QueryClientProvider client={queryClient}>
				<I18nProvider language="ko">
					<AdminClientProvider client={client} transport={memoryTransport}>
						<MediaWorkspace>
							<div className="max-w-80">
								<Fields {...args} />
							</div>
						</MediaWorkspace>
					</AdminClientProvider>
				</I18nProvider>
			</QueryClientProvider>
		);
	},
} satisfies Meta<typeof Fields>;
export default meta;

type Story = StoryObj<typeof meta>;

export const MissingInEveryType: Story = {
	name: "회귀: 비어 있는 필수 칸은 참·거짓을 포함한 모든 종류에서 오류 문구가 서고 스위치도 오류 모양이 된다",
	args: { missingKeys: Object.keys(FIELDS) },
	play: async ({ canvas, canvasElement }) => {
		const errors = [...canvasElement.querySelectorAll('[data-slot="field-error"]')].map((error) => error.textContent);
		await expect(errors).toEqual(Object.values(FIELDS).map(({ label }) => label));
		await expect(canvas.getByRole("switch", { name: "상단 고정" })).toBeInvalid();
	},
};

export const OverTheLimit: Story = {
	name: "회귀: 글자 수가 한도를 넘으면 숫자가 빨갛게 바뀌고 한도까지는 그대로다",
	play: async ({ canvas }) => {
		const input = canvas.getByRole("textbox", { name: "요약" });
		await userEvent.type(input, "가나다라마");
		await expect(canvas.getByText("5 / 5")).not.toHaveAttribute("data-tone");
		await userEvent.type(input, "바");
		await expect(canvas.getByText("6 / 5")).toHaveAttribute("data-tone", "danger");
	},
};
