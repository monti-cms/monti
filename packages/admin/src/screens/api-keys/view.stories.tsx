import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, within } from "storybook/test";
import { StoryScreen, storyLauncher } from "../../app/story-kit.tsx";
import { fixturesOf } from "../../fixtures/scenarios.ts";
import { ApiKeysView, type CreatedKey } from "./view.tsx";

const keys = fixturesOf("default").keys;
const SECRET = "mk_3f9a0c1d7b2e4a6f8c0d1e2f3a4b5c6d";

/** API 키 하나: 만들면 정해 둔 키 값을 한 번 보인다. 만들기 · 복사 · 폐기는 부른 것도 남긴다. */
function KeysStory({
	empty,
	defaultCreating,
	onCreate,
	onCopySecret,
	onRevoke,
}: {
	empty: boolean;
	defaultCreating: boolean;
	onCreate: (input: { name: string; service: string }) => void;
	onCopySecret: (secret: string) => void;
	onRevoke: (id: string) => void;
}) {
	const [created, setCreated] = useState<CreatedKey | undefined>(undefined);
	return (
		<StoryScreen>
			<ApiKeysView
				keys={empty ? [] : keys}
				defaultCreating={defaultCreating}
				onCreate={(input) => {
					onCreate(input);
					setCreated({ name: input.name, secret: SECRET });
				}}
				created={created}
				onCopySecret={onCopySecret}
				onCreatedClose={() => setCreated(undefined)}
				onRevoke={onRevoke}
				headerEnd={storyLauncher}
			/>
		</StoryScreen>
	);
}

/** API 키: 키 표(끝 네 자리만), `새 키 만들기` 창과 한 번만 보이는 키 값, 폐기 확인 창, 빈 목록. */
const meta = {
	title: "Screens/API keys",
	component: KeysStory,
	args: { empty: false, defaultCreating: false, onCreate: fn(), onCopySecret: fn(), onRevoke: fn() },
} satisfies Meta<typeof KeysStory>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const Create: Story = {
	name: "새 키 만들기",
	args: { defaultCreating: true },
	play: async ({ args, userEvent }) => {
		const dialog = await screen.findByRole("dialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "만들기" }));
		await expect(within(dialog).getAllByText("채워 주세요.")).toHaveLength(2);
		await userEvent.type(within(dialog).getByLabelText("이름"), "배포 서버");
		await userEvent.type(within(dialog).getByLabelText("서비스"), "deploy");
		await userEvent.click(within(dialog).getByRole("button", { name: "만들기" }));
		await expect(args.onCreate).toHaveBeenCalledWith({ name: "배포 서버", service: "deploy" });
		const reveal = await screen.findByRole("dialog");
		await expect(within(reveal).getByText("이 키는 창을 닫으면 다시 볼 수 없습니다.")).toBeInTheDocument();
		await expect(within(reveal).getByLabelText("배포 서버 키")).toHaveValue(SECRET);
		await userEvent.click(within(reveal).getByRole("button", { name: "복사" }));
		await expect(args.onCopySecret).toHaveBeenCalledWith(SECRET);
	},
};

export const Revoke: Story = {
	name: "폐기 확인",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getAllByRole("button", { name: "폐기" })[0] as HTMLElement);
		const dialog = await screen.findByRole("alertdialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "폐기" }));
		await expect(args.onRevoke).toHaveBeenCalledWith(keys[0]?.id);
	},
};

export const Empty: Story = { name: "빈 목록", args: { empty: true } };
