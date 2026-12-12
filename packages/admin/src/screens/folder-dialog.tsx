import { Button, Field, Icon, Input, Menu, MenuItem } from "@monti-cms/shared-ui";
import { Dialog } from "@monti-cms/ui";
import { ChevronDown } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { useUpdateFixtures } from "../app/demo.tsx";
import type { Folder } from "../data/types.ts";
import { useMessages } from "../i18n/i18n.tsx";

/** 일괄 작업 막대 안의 폴더로 옮기기 메뉴(목록 · 미디어 공통). */
export function MoveFolderMenu({
	folders,
	rootLabel,
	onMove,
}: {
	folders: readonly Folder[];
	rootLabel: string;
	onMove: (folderId: string | null) => void;
}) {
	const m = useMessages();
	return (
		<Menu
			trigger={
				<Button variant="quiet">
					{m.list.bulk.move}
					<Icon icon={ChevronDown} />
				</Button>
			}
		>
			<MenuItem onClick={() => onMove(null)}>{rootLabel}</MenuItem>
			{folders.map((folder) => (
				<MenuItem key={folder.id} onClick={() => onMove(folder.id)}>
					{folder.name}
				</MenuItem>
			))}
		</Menu>
	);
}

/** 목록과 미디어가 함께 쓰는 새 폴더 만들기 대화상자. */
export function NewFolderDialog({
	open,
	onOpenChange,
	scope,
	parentId,
	onCreated,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	scope: string;
	parentId: string | null;
	onCreated: () => void;
}) {
	const m = useMessages();
	const update = useUpdateFixtures();
	const formId = useId();
	const [name, setName] = useState("");

	const close = () => {
		setName("");
		onOpenChange(false);
	};

	const submit = (event: FormEvent) => {
		event.preventDefault();
		const trimmed = name.trim();
		if (trimmed === "") return;
		update((prev) => ({
			...prev,
			folders: [
				...prev.folders,
				{
					id: `f-${crypto.randomUUID().slice(0, 8)}`,
					scope,
					parent_id: parentId,
					name: trimmed,
					created_at: new Date(),
				},
			],
		}));
		onCreated();
		close();
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => (next ? onOpenChange(true) : close())}
			title={m.list.newFolderTitle}
			actions={
				<>
					<Button variant="quiet" onClick={close}>
						{m.cancel}
					</Button>
					<Button variant="primary" type="submit" form={formId} disabled={name.trim() === ""}>
						{m.list.folderCreate}
					</Button>
				</>
			}
		>
			<form id={formId} onSubmit={submit} className="flex flex-col gap-3">
				<Field label={m.list.folderName}>
					<Input
						size="lg"
						value={name}
						placeholder={m.list.folderNamePlaceholder}
						onChange={(event) => setName(event.target.value)}
					/>
				</Field>
			</form>
		</Dialog>
	);
}
