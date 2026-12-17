---
name: create-mobile-crud-form
description: Build canonical Shesha MOBILE CRUD screens for an entity - a list screen with search and view filters, its row-template card, a read-only details screen, and a create/edit form - by COPYING the sample-mobile-* seeds and swapping only the entity-specific bits, then validating, pushing and reading back. Use when the user asks for a "mobile list", "mobile list of <entity>", "mobile CRUD", "mobile create form", "mobile edit screen", "mobile details page", "list of cards in the app", "add an entity screen to the mobile app", or several of these for one entity. Route anything non-canonical (home menus, wizards, dashboards, dialogs, scripted flows) to shesha-mobile-form-edit; for WEB CRUD use create-crud-form. Args accept the standard headless context block (Backend URL / Username / Password / Module / Working directory).
---

# Create mobile CRUD forms

One rule: **copy a seed, run the swap checklist, validate, push, read back.**

Args received: $ARGUMENTS

Shared knowledge (markup shape, actions, data binding, offline, traps) lives in `shesha-mobile-form-edit/references/`. Read the file for the topic you touch instead of re-deriving it. In this skill `SKILL_ROOT` is this directory and `EDIT_ROOT` is `../shesha-mobile-form-edit`.

## The four forms of one entity

A mobile entity "CRUD" is **four separate form configurations** that reference each other by `{module,name}`:

| User asks for | Seed (`assets/examples/`) | Form it creates | Proven? |
|---|---|---|---|
| a list / table / cards of records | `sample-mobile-list.json` | `mobile-<entity>-list` | derived from the rendering e2e list |
| each row's card layout | `sample-mobile-list-item.json` | `mobile-<entity>-list-item` | derived from the rendering e2e row |
| a read-only record page | `sample-mobile-details.json` | `mobile-<entity>-details` | **derived** - not rendered in an app |
| create and edit | `sample-mobile-form.json` | `mobile-<entity>-form` (no `id` = create, `id` = load + update) | **derived** - not rendered in an app |

"A list" always means list **and** row form. Create/edit is one form on purpose: the default loader skips the fetch when there is no `id`, and Submit chooses create vs update from whether the payload has an `id`. Say in the summary which forms are derived-not-proven and ask the user to smoke-test them first.

Wiring: list row tap -> details (`Navigate` with `id={{selectedRow.id}}`) -> Edit button -> form (`id={{id}}`). Add an "Add" button on the list that Navigates to the form with no params.

## Steps

### 1. Context and backend
Backend URL, auth and token file exactly as in `EDIT_ROOT/SKILL.md` step 1 and `EDIT_ROOT/references/api.md`. Headless: never `AskUserQuestion`; finish with a summary listing every form (module, name, id).

### 2. Resolve the entity
Find the entity's `fullClassName` and properties with the metadata endpoints in `EDIT_ROOT/references/api.md`. Confirm the dynamic CRUD endpoint answers: `GET /api/dynamic/<module>/<Entity>/Crud/GetAll?maxResultCount=1` must return 200 (400 = not registered - fix with `shesha-developer:domain-model` or run `shesha-developer:fullstack-prereq-checker`). Do not guess property names; a missing property is a blocker.

### 3. Copy the seed and run the swap checklist
Copy each needed seed to `$RUN_DIR/staged/`, then replace tokens and fields per [references/swap-checklist.md](references/swap-checklist.md). Never read a seed beyond what you need (they are small).

### 4. Stamp, validate (blocking)
```bash
node EDIT_ROOT/scripts/stamp-tree.mjs <file> --write
node ../clean-mobile-form-config/scripts/validate-mobile-form.cjs <file>
```
Exit 1 blocks. Leftover `__TOKEN__` strings are a blocker too: `grep -n "__[A-Z_]*__" <file>` must print nothing.

### 5. Push, in dependency order
Row, details and form first, **list last** (it references them): `node EDIT_ROOT/scripts/push-mobile-form.mjs <file> --backend $BASE_URL --token-file $RUN_DIR/access-token`. Each must read back OK.

### 6. Report
Per form: module/name/id, versionStatus, layers verified. Always include the `ShaSync` list the app owner must add: the row form, details form and edit form (`module/name`), plus the offline caveat from `EDIT_ROOT/references/offline-and-sync.md`.

## Hard rules

1. List = `datatableContext` > (`datatable.quickSearch`, `tableViewSelector`, `datalist`). The `datalist` row template is a **separate** form via `formId:{module,name}` with `formSelectionMode:"name"`.
2. Use the proven list source: `sourceType:"Url"`, `endpoint:"/api/dynamic/<module>/<Entity>/Crud/GetAll"`, plus `entityType`. `sourceType:"Entity"` is documented but no seed exercises it - use it only if asked, and flag it as unverified.
3. A submitting form needs `dataSubmitterType:"gql"` and `dataSubmittersSettings.gql.endpointType:"default"`, `formSettings.modelType` = the entity class, and a failure path on every write.
4. Dropdowns bound to enums, ids or reference lists: `useRawValues:true`. Reference lists: `referenceListId:{module,name}` copied from entity metadata `referenceListName` - never invented.
5. Row-card fields shown in the list must be bound types that the offline projection extracts (`text`, `textField`, `statusTag`, ...), and any property not of type `text|textField|textArea` goes in the row form's `fieldsToFetch`.
6. Must-block required fields stay outside `tabs`/`wizard`.
7. Prefix names `mobile-`; `componentName === propertyName`; unique ids.
8. Never push to a backend or module the user did not name; never edit forms they did not ask for.

## Multi-form runs

2+ entities: dispatch one `shesha-developer:mobile-form-author` per form (pass `SKILL_ROOT` = `../shesha-mobile-form-edit`, the seed path and this skill's swap checklist), then validate and push each yourself. Build in waves: row form -> details -> edit form -> list.
