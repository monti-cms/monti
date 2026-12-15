import { createContext, type ReactNode, useCallback, useContext, useState } from "react";
import type { MediaItem } from "../../../data/types.ts";
import type { UploadTransport } from "../api/upload.ts";
import { MediaLibraryProvider } from "./media-library.tsx";
import { MediaPickerDialog } from "./media-picker-dialog.tsx";
import type { MediaPickerMode } from "./use-media-picker.ts";

interface MediaPickRequest extends MediaPickerMode {
	/** 고르고 `선택`을 눌렀을 때. 고르지 않고 닫으면 부르지 않는다. */
	onPick: (items: readonly MediaItem[]) => void;
}

const PickMediaContext = createContext<((request: MediaPickRequest) => void) | null>(null);

/** 미디어 피커를 여는 함수. */
export function usePickMedia(): (request: MediaPickRequest) => void {
	const pick = useContext(PickMediaContext);
	if (pick === null) throw new Error("MediaWorkspace 안에서만 쓸 수 있다");
	return pick;
}

/**
 * 글 편집 화면이 쓰는 미디어: 조회 · 업로드와 피커 하나. 피커는 여는 쪽이 아니라 여기서 그린다. 입력칸 묶음(`Field`) 안에서 그리면
 * 피커 안의 고르기 칸들이 모두 그 묶음의 이름과 이어져, 이름을 눌러도 골라지지 않는다.
 */
export function MediaWorkspace({
	uploadTransport,
	children,
}: {
	uploadTransport?: UploadTransport;
	children: ReactNode;
}) {
	const [request, setRequest] = useState<MediaPickRequest | null>(null);
	const close = useCallback(() => setRequest(null), []);
	return (
		<MediaLibraryProvider uploadTransport={uploadTransport}>
			<PickMediaContext value={setRequest}>{children}</PickMediaContext>
			{request ? <MediaPickerDialog {...request} onClose={close} /> : null}
		</MediaLibraryProvider>
	);
}
