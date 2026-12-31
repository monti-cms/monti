import { defineEffect } from "@monti-cms/core";
import type { z } from "zod";
import { fetchPreview, systemNetwork } from "../link/fetch";
import type { InboxLink } from "../types";
import { fetchLinkInput } from "./inputs";

async function runFetchLink(input: z.infer<typeof fetchLinkInput>): Promise<InboxLink> {
	return fetchPreview(input.url, systemNetwork);
}

/** `inbox.fetchLink`: 외부 페이지의 제목·설명·이미지·사이트명을 읽는다. 저장하지 않는다. */
export const fetchLinkOperation = defineEffect({ input: fetchLinkInput, run: runFetchLink });
