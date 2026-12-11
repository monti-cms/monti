import { z } from "zod";

/** A UUID in any case, stored lowercased so equality and jsonb matches do not depend on the input's case. */
export const uuidInput = z.uuid().overwrite((id) => id.toLowerCase());

/** An ISO 8601 date-time with a time zone offset. */
export const timestampInput = z.iso.datetime({ offset: true });

/** DB `integer` 열과 목록 `offset`이 담을 수 있는 가장 큰 값: PostgreSQL `integer`의 최대값. */
export const MAX_INTEGER = 2_147_483_647;
