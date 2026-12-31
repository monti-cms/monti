import type { EditorCodeBlockConfig, EditorMarkCardProps } from "@monti-cms/admin";
import type { CodeBlockSettings } from "../../code/types";

const known = new WeakMap<EditorCodeBlockConfig, CodeBlockSettings>();

/** 만든 코드 편집기의 설정을 적어 둔다. 코드 밖의 마크 단추와 카드도 같은 설정을 따른다. */
export function rememberSettings(config: EditorCodeBlockConfig, settings: CodeBlockSettings): EditorCodeBlockConfig {
	known.set(config, settings);
	return config;
}

/** 사이트의 코드 편집기에서 글과 코드 줄을 이을 수 있는지. 우리 편집기가 아니면 줄을 고르는 것을 받을 곳이 없다. */
export const canLinkCode = ({ codeEditor }: Pick<EditorMarkCardProps["site"], "codeEditor">): boolean =>
	codeEditor !== undefined && known.get(codeEditor)?.tools.links === true;
