import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { InboxCreateInput } from "../../types.ts";
import { mediaBlockForUpload, type OmniInput } from "../model/capture.ts";
import { ensureUploadFolder, inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";

// 옴니바에 적거나 올린 것을 조각으로 저장한다.

const memoBody = (text: string): InboxCreateInput["body"] => ({
	blocks: [{ id: crypto.randomUUID(), type: "paragraph", content: [{ type: "text", text }] }],
});

/** 주소의 미리보기. 조각을 고칠 때 다시 읽지 않도록 `inbox` 밖의 키를 쓴다. */
export function useLinkPreview(input: OmniInput) {
	const { api } = useInboxUi();
	const url = input.kind === "link" ? input.url : "";
	return useQuery({
		queryKey: ["inbox-link", url],
		queryFn: ({ signal }) => inboxOf(api).fetchLink({ url }, { signal }),
		enabled: url !== "",
		retry: false,
		staleTime: Number.POSITIVE_INFINITY,
	});
}

export function useCapture() {
	const { api, m, mediaFolder } = useInboxUi();
	const [pending, setPending] = useState<"save" | "upload">();
	const [error, setError] = useState<string>();
	// 눌림이 화면에 그려지기 전에 온 두 번째 누름도 막는다.
	const running = useRef(false);

	const run = async (kind: "save" | "upload", work: () => Promise<string | undefined>) => {
		if (running.current) return;
		running.current = true;
		setPending(kind);
		setError(undefined);
		setError(await work());
		running.current = false;
		setPending(undefined);
	};
	const create = async (input: InboxCreateInput) => {
		await inboxOf(api).create(input);
		void api.invalidate("inbox");
	};
	return {
		pending,
		error,
		/** 메모나 링크를 저장하고, 끝나면 `done`을 부른다. 미리보기가 없으면 주소만 저장한다. */
		save: (input: OmniInput, preview: InboxCreateInput["link"], done: () => void) =>
			run("save", async () => {
				try {
					if (input.kind === "memo") await create({ body: memoBody(input.text) });
					if (input.kind === "link") await create({ link: preview ?? { url: input.url } });
					done();
				} catch {
					return m.createError;
				}
			}),
		/** 파일마다 조각 하나를 만든다. 실패한 파일만 알리고 나머지는 이어 올린다. */
		upload: (files: readonly File[]) =>
			run("upload", async () => {
				const failed: string[] = [];
				for (const file of files) {
					try {
						const folderId = await ensureUploadFolder(api, mediaFolder);
						const media = await api.uploadMedia(file, { folderId });
						await create({ body: { blocks: [mediaBlockForUpload(media)] } });
					} catch {
						failed.push(file.name);
					}
				}
				return failed.length > 0 ? m.uploadError(failed.join(", ")) : undefined;
			}),
	};
}
