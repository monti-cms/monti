import type { Meta, StoryObj } from "@storybook/react-vite";
import { useId, useState } from "react";
import { expect, screen, waitFor } from "storybook/test";
import { Icon, Input } from "../foundation.ts";
import { COMMANDS, type Command, Paper, PROSE } from "../stories/editor-demo.tsx";
import { Anchored } from "./anchored.tsx";
import { CommandList, CommandListEmpty, CommandListGroup, CommandListItem } from "./command-list.tsx";

const meta = {
	title: "Editor/SlashCommand",
	parameters: { layout: "padded" },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

const GROUPS = ["기본", "미디어", "고급"];

function SlashDemo({ initial, label }: { initial: string; label: string }) {
	const id = useId();
	const [text, setText] = useState(initial);
	const [active, setActive] = useState(0);
	const [chosen, setChosen] = useState<string | null>(null);
	const [line, setLine] = useState<HTMLInputElement | null>(null);
	const query = text.startsWith("/") ? text.slice(1).trim() : null;
	const found = query === null ? [] : COMMANDS.filter((command) => command.label.includes(query));
	const choose = (command: Command | undefined) => {
		if (!command) return;
		setChosen(command.label);
		setText("");
	};
	return (
		<div className="min-w-0 flex-1 pb-100">
			<input
				ref={setLine}
				role="combobox"
				aria-label={label}
				aria-expanded={query !== null}
				aria-controls={`${id}-list`}
				aria-activedescendant={found[active] ? `${id}-${active}` : undefined}
				value={text}
				placeholder={chosen ? `${chosen} 블록을 넣었어요. 다시 /를 눌러 보세요` : "/를 눌러 블록을 넣어요"}
				onChange={(event) => {
					setText(event.target.value);
					setActive(0);
				}}
				onKeyDown={(event) => {
					// 한글을 조합하는 중의 Enter는 글자를 확정할 뿐이다.
					if (event.nativeEvent.isComposing || event.keyCode === 229 || found.length === 0) return;
					if (event.key === "ArrowDown") setActive((active + 1) % found.length);
					else if (event.key === "ArrowUp") setActive((active - 1 + found.length) % found.length);
					else if (event.key === "Enter") choose(found[active]);
					else return;
					event.preventDefault();
				}}
				className={`${PROSE} w-full border-0 bg-transparent p-0 outline-none placeholder:text-ink-soft`}
			/>
			<Anchored anchor={query === null ? null : line} place="below-start">
				<CommandList id={`${id}-list`} label="블록 넣기">
					{found.length === 0 ? <CommandListEmpty /> : null}
					{GROUPS.filter((group) => found.some((command) => command.group === group)).map((group) => (
						<CommandListGroup key={group} heading={group}>
							{found.map((command, index) =>
								command.group === group ? (
									<CommandListItem
										key={command.label}
										id={`${id}-${index}`}
										icon={<Icon icon={command.icon} />}
										label={command.label}
										hint={command.hint}
										active={index === active}
										onHover={() => setActive(index)}
										onSelect={() => choose(command)}
									/>
								) : null,
							)}
						</CommandListGroup>
					))}
				</CommandList>
			</Anchored>
		</div>
	);
}

export const SlashCommandPalette: Story = {
	name: "슬래시 메뉴",
	render: () => (
		<Paper>
			<div className="flex gap-12">
				<SlashDemo initial="/" label="본문" />
				<SlashDemo initial="/지도" label="맞는 것이 없는 본문" />
			</div>
		</Paper>
	),
	play: async ({ canvas, userEvent }) => {
		const body = canvas.getByRole("combobox", { name: "본문" });
		const list = await screen.findByRole("listbox", { name: "블록 넣기" });
		await expect(screen.getByText("맞는 블록이 없어요")).toBeVisible();

		await userEvent.click(body);
		const activeOption = () => screen.getByRole("option", { selected: true });
		await expect(activeOption()).toHaveTextContent("문단");
		await userEvent.keyboard("{ArrowDown}{ArrowDown}");
		await expect(activeOption()).toHaveTextContent("제목 2");
		await expect(body).toHaveAttribute("aria-activedescendant", activeOption().id);

		// 위로 넘어가면 맨 끝 줄로 가고, 목록이 따라 스크롤한다. 초점은 본문에 남는다.
		await userEvent.keyboard("{ArrowUp}{ArrowUp}{ArrowUp}");
		await expect(activeOption()).toHaveTextContent("각주");
		const inside = activeOption().getBoundingClientRect().bottom <= list.getBoundingClientRect().bottom;
		await expect(inside).toBe(true);
		await expect(body).toHaveFocus();

		await userEvent.keyboard("{ArrowDown}");
		await expect(screen.getByText("기본").getBoundingClientRect().top).toBeGreaterThanOrEqual(
			list.getBoundingClientRect().top,
		);

		await userEvent.hover(screen.getByRole("option", { name: "인용" }));
		await expect(activeOption()).toHaveTextContent("인용");
		await userEvent.click(activeOption());
		await expect(body).toHaveFocus();
		await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
		await userEvent.type(body, "/");
		await expect(await screen.findByRole("listbox", { name: "블록 넣기" })).toBeVisible();
	},
};

export const WithSearch: Story = {
	name: "찾는 칸이 있는 목록",
	render: () => (
		<CommandList
			id="languages"
			label="언어"
			search={<Input size="sm" role="combobox" aria-label="언어 찾기" aria-expanded aria-controls="languages" />}
		>
			{Array.from({ length: 20 }, (_, index) => `언어 ${index + 1}`).map((label) => (
				<CommandListItem key={label} label={label} active={label === "언어 20"} onSelect={() => {}} />
			))}
		</CommandList>
	),
	play: async ({ canvas }) => {
		const list = canvas.getByRole("listbox", { name: "언어" });
		// 맨 끝 줄까지 스크롤해도 찾는 칸은 목록 위에 그대로 있다.
		await expect(list.scrollTop).toBeGreaterThan(0);
		const { bottom } = canvas.getByRole("combobox", { name: "언어 찾기" }).getBoundingClientRect();
		await expect(bottom).toBeLessThanOrEqual(list.getBoundingClientRect().top);
	},
};
