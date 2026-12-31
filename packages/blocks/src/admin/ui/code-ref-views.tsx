"use client";

import type { EditorMarkDraftViewProps, EditorMarkReadViewProps } from "@monti-cms/admin";
import { useSyncExternalStore } from "react";
import { CodeRef } from "../../react/ui/code-ref";
import { isBrokenRef } from "../model/code-refs";
import { readerCount, watchReaders } from "./code/drawn-readers";
import type { CodeRefAttrs } from "./code-ref-card";

/** 고치는 본문의 코드 연결. 글자를 고칠 수 있게 단추로 감싸지 않고, 끊겼으면 붉은 점선을 긋는다. */
export const CodeRefDraftView = ({ attrs, doc, blockLinks, children }: EditorMarkDraftViewProps<CodeRefAttrs>) => (
	<span data-code-ref={isBrokenRef({ doc, blockLinks }, attrs) ? "broken" : "valid"}>{children}</span>
);

/** 읽기 전용 본문의 코드 연결. 블로그처럼 이 본문의 코드 줄로 옮겨 간다. */
export function CodeRefReadView({ type, attrs, blockLinks, scope, children }: EditorMarkReadViewProps<CodeRefAttrs>) {
	// 편집기는 코드 블록을 글보다 늦게 그린다. 코드가 그려질 때마다 가리키는 줄을 다시 찾는다.
	useSyncExternalStore(watchReaders, readerCount, readerCount);
	return (
		<CodeRef kind="mark" type={type} mark={{ type, ...attrs }} attrs={attrs} blockLinks={blockLinks} scope={scope}>
			{children}
		</CodeRef>
	);
}
