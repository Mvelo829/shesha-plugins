---
name: shesha-mobile-form-edit
description: Create and edit Shesha MOBILE form configurations (the JSON screens rendered by the React Native Shesha mobile framework - sheshamobile-framework / @shesha/mobile-designer) directly via the backend API. Knows the mobile markup shape, the ~50 registered mobile component types, flexbox styling, action configurations, data loading and submit, offline sync rules and the traps where the docs disagree with the code. Validates, pushes with read-back verification and reports what was proven. Use when the user asks to "create a mobile form", "build a mobile screen", "add a field to the mobile form", "edit the mobile-home form", "make a tile menu / home screen for the app", "mobile login or onboarding form", "fix a mobile form that renders blank", or names a form in a module used by a Shesha mobile app. For list/details/create CRUD screens use create-mobile-crud-form; to lint a form use clean-mobile-form-config; for WEB forms use shesha-form-edit; to scaffold the mobile app itself use create-mobile-app.
---

# Shesha mobile form edit

Create or modify **mobile** form configurations. A mobile form is an ordinary Shesha `FormConfiguration` (same backend, same API as web) whose `markup` is rendered by the React Native player in `packages/designer`. The mobile app has no designer UI - the JSON you push **is** the screen.

> Never start from a web form. Web markup uses different components, a different layout model and APIs that throw on mobile. Start from a seed in `assets/examples/` (real, e2e-tested forms) or build a screen with the recipe in [references/styling-and-layout.md](references/styling-and-layout.md).

Args received: $ARGUMENTS

## Non-interactive (headless) runs - read this first

If the task supplies a context block (`Backend URL`, `Username`, `Password`, `Module`, `Working directory`), run end to end: **never** call `AskUserQuestion`, treat the block as authoritative over discovery, and finish with a summary naming every form created or modified (module, name, id, versionStatus) plus the `ShaSync` form list (step 9). Otherwise ask only for what is missing.

## Step R - scale effort to the request

- One field/label/action tweak: fetch, edit, validate, push, read back. Skip steps 4-5.
- New screen: full flow, from a seed.
- 2+ forms: dispatch `mobile-form-author` per form; the web `form-auditor` is **not** suitable (web checks) - validate each draft with the script instead.

`SKILL_ROOT` below means this skill's directory (the one containing this SKILL.md).

## Step 1 - Backend URL and auth

Same as web: context block > `SHESHA_BACKEND_URL` > `launchSettings.json` > `appsettings.json` > `http://localhost:21021`. Authenticate (`POST /api/TokenAuth/Authenticate`, defaults `admin` / `123qwe` only if nothing was supplied) and keep the token in `$RUN_DIR/access-token`. Recipes: [references/api.md](references/api.md) (which points at the web `api.md` for the shared endpoints).

## Step 2 - Identify the form

A form is `{module, name}`. Convention: landing `Module/mobile-home`, every mobile-only form prefixed `mobile-`. If the user gives a screenshot or a web form, treat it as **requirements**, not markup.

## Step 3 - Fetch current markup (edits only)

`GetByName?module=&name=` with header `sha-config-item-mode: latest`. `result.markup` is a **string** - parse it (twice if you used the raw body). Stage under `$RUN_DIR/staged/`. If it contains `allComponents`/`componentRelations` it is a web form: stop, tell the user, and rebuild instead of editing.

## Step 4 - Backend prerequisites (data-bound forms only)

Entity-bound screens need a registered entity, correct `modelType`, and existing reference lists. Check with [references/api.md](references/api.md) entity endpoints; for anything missing dispatch `shesha-developer:fullstack-prereq-checker` and fix via `shesha-developer:domain-model`. Confirm every `formId` and `referenceListId` you will reference exists (create row/dialog/sub forms first).

## Step 5 - Apply requirements

1. Pick components with [references/components.md](references/components.md); confirm each `type` exists: `grep -n '"<type>"' ../clean-mobile-form-config/assets/components-index.json`.
2. Start from the closest seed (table below); change only what the requirement needs.
3. Follow the topic reference for what you touch:

| Touching | Read |
|---|---|
| structure, ids, nesting, `version` | [markup-structure.md](references/markup-structure.md) |
| styling, spacing, layout | [styling-and-layout.md](references/styling-and-layout.md) |
| buttons, navigation, dialogs | [actions.md](references/actions.md) |
| load, submit, validation, lists | [data-and-submit.md](references/data-and-submit.md) |
| any script / expression | [scripts-and-expressions.md](references/scripts-and-expressions.md) |
| offline behaviour, sync | [offline-and-sync.md](references/offline-and-sync.md) |
| converting from web, odd behaviour | [web-vs-mobile.md](references/web-vs-mobile.md) |

| Need | Seed in `assets/examples/` |
|---|---|
| home / tile menu | `mobile-e2e-home.json` |
| input form with validation, sections | `mobile-e2e-inputs.json` |
| conditional visibility / enablement / permissions | `mobile-e2e-visibility.json` |
| scripts, computed fields, `onChangeCustom` | `mobile-e2e-scripts.json` |
| navigate with parameters | `mobile-e2e-navigation.json` + `-target.json` |
| dialogs, confirmations, toasts | `mobile-e2e-actions.json`, `mobile-e2e-dialog.json` |
| entity list + row template | `mobile-e2e-list.json` + `mobile-e2e-list-item.json` |
| details with tabs, sub form, status buttons | `mobile-e2e-details.json` + `mobile-e2e-details-subform.json` |

Seeds are read-only fixtures with `modelType:null` and `dataLoaderType:"none"`; for entity-bound screens add `modelType`, loader and submitter settings per [data-and-submit.md](references/data-and-submit.md). Never read a multi-thousand-line seed whole - grep or use offsets.

4. New or moved nodes: run `node SKILL_ROOT/scripts/stamp-tree.mjs <file> --write` (assigns ids, repairs every `parentId`, including tab/step/column/panel slots).

## Step 6 - Validate (blocking)

```bash
node SKILL_ROOT/../clean-mobile-form-config/scripts/validate-mobile-form.cjs <file>
```

Exit 1 = do not push; fix and re-run. Exit 0 with warnings: mention them. Invoke the `clean-mobile-form-config` skill for the full lint when you edited an existing form heavily.

## Step 7 - Push

```bash
node SKILL_ROOT/scripts/push-mobile-form.mjs <file> --backend $BASE_URL --token-file $RUN_DIR/access-token
```

Success means an independent read-back matched. Pre-login screens (login, onboarding): `formSettings.access: 5` and `--access 5`. If `versionStatus != 3` tell the user it is saved but unpublished (see [references/api.md](references/api.md)). On failure surface the ABP `error.message`/`details` and stop.

## Step 8 - Verify

Static + backend gates always; device smoke when an emulator/device exists. Say exactly which ran. [references/verification.md](references/verification.md) has the symptom table. Never claim "works on device" without a screenshot.

## Step 9 - Report

For each form: module/name/id, versionStatus, layers verified, derived-not-observed component types used, **the `module/name` strings to add to `<ShaSync forms={[...]}/>`** for every row/dialog/sub form, and anything the app owner must configure (`apiKeys.mapbox`, `apiKeys.googlePlaces`, `componentsConfig`).

## Non-negotiables

Renderer-fatal (the screen is blank or wrong):
1. `type` is an exact registered string. Never `counter`, `rating`, `fileListUpload`, `entityPicker`, `dataTable`, `customVisibility`.
2. Nested `components` tree only; `parentId` correct (`"root"` at top, container/tab/step/column/slot id below).
3. `datalist`, `datatable`, `datatable.quickSearch`, `tableViewSelector` only inside a `datatableContext`.
4. Scripts parse (`node --check`), never `await` in property expressions, no `form.formArguments` / `form.defaultApiEndpoints` / `application.entities|settings|database`.

Behavioural (it renders but misbehaves):
5. `componentName === propertyName`, unique per form.
6. `dropdown`/`autocomplete` bound to ids use `useRawValues:true`.
7. A submitting form declares `dataSubmitterType:"gql"` + `dataSubmittersSettings.gql`; every write has an `onFail`/`onSubmitFailed`.
8. Required fields that must block Submit are not inside `tabs`/`wizard`.
9. Visibility is a `hidden` property wrapper, not `customVisibility`; enablement uses `editMode`/`customEnabled`, not `formMode`.
10. `style` is a code string with RN keys; no CSS-only keys.

Fidelity:
11. Keep each component's `version` equal to the live/index value.
12. Row, dialog and sub forms exist before they are referenced, and are reported for `ShaSync`.
13. Use `label` for the screen title; prefix mobile-only names with `mobile-`.
14. Do not edit forms the user did not name. Never push to a backend the user did not specify.

## Agents and sibling skills

| Trigger | Invoke | Strength |
|---|---|---|
| entity/reference list missing | `shesha-developer:domain-model` (inline, via Skill) | MUST |
| unsure backend is ready | `shesha-developer:fullstack-prereq-checker` | SHOULD |
| CRUD list/details/create screens | `shesha-developer:create-mobile-crud-form` | MUST (route there) |
| heavy edit of an existing form | `shesha-developer:clean-mobile-form-config` | SHOULD |
| 2+ new forms in parallel | `shesha-developer:mobile-form-author` (one per form; pass `SKILL_ROOT` = this skill's directory) | SHOULD |
| bulk change to many forms | `shesha-developer:fleet-transformer`, telling it these are MOBILE forms and to use `validate-mobile-form.cjs` as its safety assertion | SHOULD |
| need the backend restarted | `shesha-form-edit/references/backend-restart.md` | ASK |

Do **not** use `shesha-developer:form-auditor`, `design-critic`, `shesha-design-system`, `shesha-claude-designer` or `shesha-design-comprehension` on mobile forms - their rules are web/AntD/DOM-specific.

## Doc fallback

Framework docs live in the mobile framework repo: `docs/guide/04`-`12`, `docs/components/*.md`, `packages/designer/docs/form-runtime-design.md`. Where they disagree with this skill, this skill records what the **code** does ([web-vs-mobile.md](references/web-vs-mobile.md)); re-verify in `packages/designer/src` before overriding it.
