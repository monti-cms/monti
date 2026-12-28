import type { MontiConfig } from "@monti-cms/core";
import { revisions } from "@monti-cms/revisions";
import { transfer } from "@monti-cms/transfer";
import { loadEnvConfig } from "@next/env";
import { localFiles } from "./lib/files/storage";

// `monti` 명령은 `.env.local`을 `process.env`에 넣지 않고 이 파일을 읽는다. 사이트와 같은 저장소 설정을 보도록 Next.js의 규칙으로
// 직접 읽는다. Next.js 안에서는 이미 읽은 값을 그대로 쓴다.
loadEnvConfig(process.cwd(), process.env.NODE_ENV === "development");

// 사이트가 Monti를 돌리는 법. `name`은 개발 서버에서 관리자의 설정이 고쳐 쓰므로 글자 그대로 둔다.
export default {
	name: "Monti 블로그",
	// 구조와 이름은 개발 서버(`next dev`)에서만 바뀐다. 운영과 `monti` 명령은 마이그레이션 파일을 따른다.
	dev: process.env.NODE_ENV === "development",
	// 미디어 파일을 이 컴퓨터의 폴더에 둔다. `MONTI_STORAGE=off`면 저장소 없이 돈다.
	storage: process.env.MONTI_STORAGE === "off" ? undefined : localFiles,
	plugins: [
		revisions({
			onError: (error, event) => console.error("발행 이력을 기록하지 못했다:", event.operation, error),
		}),
		transfer(),
	],
} satisfies MontiConfig;
