import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { InboxCreateInput } from "../../types.ts";
import { extractLinkUrl, mediaBlockForUpload, memoParagraphsOf } from "../model/capture.ts";
import { ensureUploadFolder, inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";

// Keep식 캡처 카드에 적거나 올린 것을 조각으로 저장한다.

/** URL을 치는 동안 글자마다 미리보기를 묻지 않도록 기다리는 시간(ms). */
const LINK_DEBOUNCE = 250;

const memoBody = (lines: readonly string[]): InboxCreateInput["body"] => ({
	blocks: lines.map((text) => ({ id: crypto.randomUUID(), type: "paragraph", content: [{ type: "text", text }] })),
});

export interface ComposerDraft {
	title: string;
	text: string;
	tags: readonly string[];
}

/** 주소의 미리보기. 입력이 잠시 멈춘 뒤 한 번만 묻고, 조각을 고칠 때 다시 읽지 않도록 `inbox` 밖의 키를 쓴다. */
export function useLinkPreview(rawUrl: string | null) {
	const { api } = useInboxUi();
	const raw = rawUrl ?? "";
	const [url, setUrl] = useState("");
	useEffect(() => {
		if (raw === "") {
			setUrl("");
			return;
		}
		const timer = setTimeout(() => setUrl(raw), LINK_DEBOUNCE);
		return () => clearTimeout(timer);
	}, [raw]);
	const settled = raw !== "" && raw === url;
	const query = useQuery({
		queryKey: ["inbox-link", url],
		queryFn: ({ signal }) => inboxOf(api).fetchLink({ url }, { signal }),
		enabled: settled,
		retry: false,
		staleTime: Number.POSITIVE_INFINITY,
	});
	// 디바운스 중에는 이전 URL의 캐시된 미리보기(`query.data`)를 새 URL 저장에 섞어 쓰지 않는다.
	return {
		...query,
		data: settled ? query.data : undefined,
		isError: settled ? query.isError : false,
	};
}

export function useCapture() {
	const { api, m, mediaFolder } = useInboxUi();
	const [saving, setSaving] = useState(false);
	const [uploading, setUploading] = useState(false);
	const [error, setError] = useState<string>();
	// 저장과 업로드는 서로 막지 않고, 같은 작업의 중복 제출만 막는다. 추가 드롭된 파일은 줄에 세운다.
	const savingRef = useRef(false);
	const uploadingRef = useRef(false);
	const uploadQueue = useRef<{ file: File; onCreated?: () => void }[]>([]);

	const create = async (input: InboxCreateInput) => {
		await inboxOf(api).create(input);
		void api.invalidate("inbox");
	};
	const drainUploads = async () => {
		if (uploadingRef.current) return;
		uploadingRef.current = true;
		setUploading(true);
		const failed: string[] = [];
		try {
			while (uploadQueue.current.length > 0) {
				const next = uploadQueue.current.shift();
				if (!next) break;
				try {
					const folderId = await ensureUploadFolder(api, mediaFolder);
					const media = await api.uploadMedia(next.file, { folderId });
					await create({ body: { blocks: [mediaBlockForUpload(media)] } });
					next.onCreated?.();
				} catch {
					failed.push(next.file.name);
				}
			}
		} finally {
			uploadingRef.current = false;
			setUploading(false);
		}
		if (failed.length > 0) setError(m.uploadError(failed.join(", ")));
	};
	return {
		saving,
		uploading,
		error,
		clearError: () => setError(undefined),
		/** 제목 · 메모 · 링크 · 태그를 조각 하나로 저장한다. 성공하면 `true`다. */
		save: async (draft: ComposerDraft, preview: InboxCreateInput["link"], done?: () => void): Promise<boolean> => {
			const title = draft.title.trim();
			const url = extractLinkUrl(draft.text);
			const lines = memoParagraphsOf(draft.text, url);
			if (title === "" && url === null && lines.length === 0) return false;
			if (savingRef.current) return false;
			savingRef.current = true;
			setSaving(true);
			setError(undefined);
			try {
				const input: InboxCreateInput = {
					...(title !== "" && { title }),
					...(url !== null && { link: preview ?? { url } }),
					...(lines.length > 0 && { body: memoBody(lines) }),
					...(draft.tags.length > 0 && { tags: [...draft.tags] }),
				};
				await create(input);
				done?.();
				return true;
			} catch {
				setError(m.createError);
				return false;
			} finally {
				savingRef.current = false;
				setSaving(false);
			}
		},
		/** 파일마다 조각 하나를 만든다. 올리는 중에 더 놓은 파일도 줄에 세워 이어 올린다. */
		upload: (files: readonly File[], onCreated?: () => void) => {
			if (files.length === 0) return;
			setError(undefined);
			uploadQueue.current.push(...files.map((file) => ({ file, onCreated })));
			void drainUploads();
		},
	};
}
