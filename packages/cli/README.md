# `@monti-cms/cli`

The `monti` command: runs a Monti project's operations, migrations and clean-up from the terminal. Run it in the project folder. It reads
`.env.local` and `.env`, `monti.config.ts` and `monti.schema.ts`.

| Command | Database | What it does |
|---|---|---|
| `monti <resource> <action> [options]` | yes | Runs an operation of the core or a plugin. Input is `--input <json>` (`-` reads standard input) or `--<key> <value>`; writes take `--dry-run` |
| `monti spec` | no | Prints every operation as JSON |
| `monti migrate generate [name] [--dry-run]` | no | Writes the SQL migration for what changed in the schema |
| `monti migrate status` | read only | Shows which migrations are applied |
| `monti migrate up [--dry-run]` | yes | Applies the pending migrations |
| `monti clean-files` | yes | Removes files nothing uses any more from the storage |
| `monti prepare [--out <dir>]` | no | Connects the plugins' admin screens (see below) |

`--config`, `--schema` and `--migrations` change the default paths, and `--help` works on every command. Results go to standard output as JSON
and errors to standard error. The exit code is `0` for success, `1` for a failure and `2` for wrong usage.

## `monti prepare`

Finds which plugins in `monti.config.ts` export an admin screen (`./admin`) or its styles (`./admin.css`), and writes `admin-plugins.ts` and
`admin.css` to `.monti`, or to the folder given with `--out`. With a `monti.blocks.tsx` (or `.ts`) in the project it also writes
`admin-blocks.ts`. It prints the folder and the packages it found:

```json
{
  "outDir": "/site/.monti",
  "plugins": ["@monti-cms/revisions"],
  "css": ["@monti-cms/revisions"]
}
```

It needs neither a database nor `monti.schema.ts`, and loads neither Next.js nor React. `@monti-cms/admin` has to be installed. On a Next.js
site `withMonti` ([`@monti-cms/admin`](../admin)) already does this for `next dev` and `next build`, and reads only `.monti`: use the command to see
what is found or to have the files before Next.js runs. `--out` has to be a folder inside the project, with no symbolic link on the way.
