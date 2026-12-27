import path from "node:path";
import { attachNextRevalidation } from "@monti-cms/admin/next";
import { startMonti } from "@monti-cms/core";
import config from "../monti.config";
import { db } from "./db";
import { schema } from "./schema";

/** 사이트의 Monti. 관리자 API와 페이지가 함께 쓴다. */
export const monti = startMonti({
	db,
	schema,
	config,
	schemaFile: path.resolve("monti.schema.ts"),
	configFile: path.resolve("monti.config.ts"),
	secret: process.env.MONTI_SECRET || undefined,
});

// 발행처럼 방문자에게 보이는 쓰기가 끝나면 저장해 둔 페이지를 다시 그리게 한다.
attachNextRevalidation(monti, {
	onError: (error, event) => console.error("페이지를 새로 고치지 못했다:", event.operation, error),
});
