import { useState } from "react";
import { useMessages } from "../i18n/i18n.tsx";
import { TrashView } from "../screens/trash/view.tsx";
import { AiLauncher } from "./ai-dock.tsx";
import { useFixtures, useToast, useUpdateFixtures } from "./demo.tsx";

// 휴지통의 데모 컨테이너: 복원 · 영구 삭제 · 비우기는 앱 한 벌의 데모 데이터에서 그 줄을 빼므로 사이드바의 개수도 함께 바뀐다.
// 서버가 오면 `trash.restore` · `trash.delete` Operation이 맡는다.

export function TrashRoute() {
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const t = useMessages().trash;
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const [toast, notify] = useToast();
	const items = [...fixtures.trash].sort((a, b) => b.trashed_at.getTime() - a.trashed_at.getTime());

	/** 휴지통에서 `ids`를 빼고 고른 것도 비운다. 복원이면 데모에서 옮겨 둔 파일은 미디어로 돌아간다. */
	const drop = (ids: readonly string[], restore: boolean) => {
		const gone = new Set(ids);
		update((prev) => ({
			...prev,
			trash: prev.trash.filter((item) => !gone.has(item.id)),
			media: restore ? [...prev.trashedMedia.filter((file) => gone.has(file.id)), ...prev.media] : prev.media,
			trashedMedia: prev.trashedMedia.filter((file) => !gone.has(file.id)),
		}));
		setSelected(new Set());
	};

	return (
		<TrashView
			items={items}
			selected={selected}
			onSelectedChange={setSelected}
			onRestore={(ids) => {
				drop(ids, true);
				notify(t.restored(ids.length));
			}}
			onDeleteForever={(ids) => {
				drop(ids, false);
				notify(t.removed(ids.length));
			}}
			onEmptyTrash={() => {
				drop(
					items.map((item) => item.id),
					false,
				);
				notify(t.emptied);
			}}
			toast={toast}
			headerEnd={<AiLauncher />}
		/>
	);
}
