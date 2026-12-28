create table "post" (
		id uuid primary key,
		source_locale text not null,
		folder_id uuid references folders(id),
		trashed_at timestamptz
	);

comment on table "post" is 'monti:collection';

create table "post_data" (
		entry_id uuid not null references "post"(id) on delete cascade,
		locale text not null,
		status text not null,
		slug text,
		published_at timestamptz,
		created_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		updated_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		translation_seen jsonb not null default '{}'::jsonb,
		primary key (entry_id, locale, status)
	);

create table "post_rels" (
		entry_id uuid not null,
		locale text not null,
		status text not null,
		path text not null,
		position integer not null,
		primary key (entry_id, locale, status, path, position),
		foreign key (entry_id, locale, status)
			references "post_data"(entry_id, locale, status) on delete cascade
	);

create table "memo" (
		id uuid primary key,
		source_locale text not null,
		folder_id uuid references folders(id),
		trashed_at timestamptz
	);

comment on table "memo" is 'monti:collection';

create table "memo_data" (
		entry_id uuid not null references "memo"(id) on delete cascade,
		locale text not null,
		status text not null,
		slug text,
		published_at timestamptz,
		created_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		updated_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		translation_seen jsonb not null default '{}'::jsonb,
		primary key (entry_id, locale, status)
	);

create table "memo_rels" (
		entry_id uuid not null,
		locale text not null,
		status text not null,
		path text not null,
		position integer not null,
		primary key (entry_id, locale, status, path, position),
		foreign key (entry_id, locale, status)
			references "memo_data"(entry_id, locale, status) on delete cascade
	);

create table "category" (
		id uuid primary key,
		source_locale text not null,
		folder_id uuid references folders(id),
		trashed_at timestamptz
	);

comment on table "category" is 'monti:collection';

create table "category_data" (
		entry_id uuid not null references "category"(id) on delete cascade,
		locale text not null,
		status text not null,
		slug text,
		published_at timestamptz,
		created_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		updated_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		translation_seen jsonb not null default '{}'::jsonb,
		primary key (entry_id, locale, status)
	);

create table "category_rels" (
		entry_id uuid not null,
		locale text not null,
		status text not null,
		path text not null,
		position integer not null,
		primary key (entry_id, locale, status, path, position),
		foreign key (entry_id, locale, status)
			references "category_data"(entry_id, locale, status) on delete cascade
	);

alter table "post_data" add column "body" jsonb;

alter table "post_data" add column "title" text;

alter table "post_data" add column "summary" text;

alter table "post_data" add column "cover" uuid references "media"(id) on delete set null;

alter table "post_data" add column "category" uuid references "category"(id) on delete set null;

alter table "post_rels" add column "media_id" uuid references "media"(id) on delete cascade;

alter table "memo_data" add column "body" jsonb;

alter table "memo_data" add column "title" text;

alter table "memo_rels" add column "media_id" uuid references "media"(id) on delete cascade;

alter table "category_data" add column "title" text;

alter table "category_rels" add column "media_id" uuid references "media"(id) on delete cascade;
