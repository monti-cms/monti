import type { Schema } from "@monti-cms/core";
import schemaFile from "../monti.schema";

// 관리자의 설정이 고쳐 쓴 스키마 파일에는 타입 표시가 없어 `type`이 그냥 문자열로 읽힌다. 내용은 Monti가 시작할 때 검사하므로 모양은
// 여기서 정한다.
const file: unknown = schemaFile;

/** 사이트의 스키마(`monti.schema.ts`). */
export const schema = file as Schema;
