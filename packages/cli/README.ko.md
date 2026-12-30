# `@monti-cms/cli`

`monti` 명령. 터미널에서 Monti 프로젝트의 작업과 마이그레이션, 정리를 실행한다. 프로젝트 폴더에서 실행하고, `.env.local`과 `.env`,
`monti.config.ts`, `monti.schema.ts`를 읽는다.

| 명령 | DB | 하는 일 |
|---|---|---|
| `monti <resource> <action> [options]` | 필요 | 코어나 플러그인의 작업을 실행한다. 입력은 `--input <json>`(`-`이면 표준 입력)이나 `--<key> <value>`로 주고, 쓰기에는 `--dry-run`을 붙일 수 있다 |
| `monti spec` | 불필요 | 모든 작업의 명세를 JSON으로 출력한다 |
| `monti migrate generate [name] [--dry-run]` | 불필요 | 스키마에서 바뀐 것의 SQL 마이그레이션을 쓴다 |
| `monti migrate status` | 읽기만 | 어느 마이그레이션이 적용됐는지 보여 준다 |
| `monti migrate up [--dry-run]` | 필요 | 아직 적용하지 않은 마이그레이션을 적용한다 |
| `monti clean-files` | 필요 | 더는 쓰지 않는 파일을 저장소에서 지운다 |
| `monti prepare [--out <dir>]` | 불필요 | 플러그인의 관리자 화면을 잇는다(아래 참고) |

`--config`, `--schema`, `--migrations`로 기본 경로를 바꾸고, `--help`는 모든 명령에 쓸 수 있다. 결과는 표준 출력에 JSON으로, 오류는 표준
오류로 나온다. 종료 코드는 성공이 `0`, 실패가 `1`, 잘못 쓴 명령이 `2`다.

## `monti prepare`

`monti.config.ts`의 플러그인 가운데 관리자 화면(`./admin`)이나 그 스타일(`./admin.css`)을 내보내는 것을 찾아 `admin-plugins.ts`와
`admin.css`를 `.monti`에, `--out`을 주면 그 폴더에 쓴다. 프로젝트에 `monti.blocks.tsx`(또는 `.ts`)가 있으면 `admin-blocks.ts`도 쓴다. 폴더와 찾은 패키지를 출력한다.

```json
{
  "outDir": "/site/.monti",
  "plugins": ["@monti-cms/revisions"],
  "css": ["@monti-cms/revisions"]
}
```

DB도 `monti.schema.ts`도 필요 없고 Next.js와 React를 불러오지 않는다. `@monti-cms/admin`은 설치되어 있어야 한다. Next.js 사이트에서는
`withMonti`([`@monti-cms/admin`](../admin))가 `next dev`와 `next build`에서 이미 이 일을 하고 `.monti`만 읽는다. 무엇을 찾는지 보거나 Next.js보다
먼저 파일이 있어야 할 때 이 명령을 쓴다. `--out`은 프로젝트 안의 폴더여야 하고, 가는 길에 심볼릭 링크가 없어야 한다.
