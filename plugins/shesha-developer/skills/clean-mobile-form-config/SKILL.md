---
name: clean-mobile-form-config
description: Statically validates and lints a Shesha MOBILE form configuration (nested components tree rendered by the React Native mobile framework) with a deterministic script and a 50-type component index. Detects web-only or misspelt component types that render nothing (counter, rating, fileListUpload, entityPicker), wrong or orphaned parentIds, duplicate ids, widgets outside their datatableContext, dead properties (customVisibility, formArguments, form.defaultApiEndpoints, application.entities), script syntax errors, await inside property expressions, unimplemented or unknown actions, missing submit settings, dropdowns that store option objects, validation that will never match, and required fields hidden inside tabs. Use when asked to "validate a mobile form", "lint the mobile form", "check why this mobile form renders blank", "clean the mobile form config", "audit mobile forms before pushing", or as the blocking pre-push gate called by shesha-mobile-form-edit and create-mobile-crud-form. Read-only: reports findings and never pushes; for WEB forms use clean-form-config.
---

# Clean mobile form config

A static gate for mobile form markup. It does **not** push, edit the backend, or call `AskUserQuestion`. It reports; the calling skill fixes and pushes.

Args received: $ARGUMENTS

## Run it

```bash
node SKILL_ROOT/scripts/validate-mobile-form.cjs <form.json|-> [--json] [--strict] [--index <components-index.json>]
```

- `<form.json>`: the import-file shape (`{module,name,markup:{...}}`) or bare markup. `-` reads stdin.
- Exit `0` = no errors (warnings allowed), `1` = errors, **do not push**, `2` = unreadable input. `--strict` makes warnings fail too. `--json` for machines.
- `SKILL_ROOT` is this skill's directory.

To audit a **live** form, fetch it first (`GetByName`, parse `result.markup`, write to a file - see `../shesha-mobile-form-edit/references/api.md`) and validate the file.

## What it checks

Rule ids are stable; each maps to a documented behaviour of the mobile runtime (`../shesha-mobile-form-edit/references/`).

| Rule | Level | Finds |
|---|---|---|
| V1 | error | flat web format (`allComponents`/`componentRelations`/`flatStructure`), missing `components[]` |
| V2 | error | `type` not registered (with the correct alias, e.g. `counter` -> `numberField`) |
| V3 | error | missing or duplicate `id` |
| V4 | error | `parentId` wrong for its slot (`root`, container, tab, step, column, panel slot) |
| V5 | error | `datalist`/`datatable`/`datatable.quickSearch`/`tableViewSelector` outside `datatableContext` |
| V6 | warn/error | missing `version` (warn), non-integer (error), differs from the index (warn) |
| V7 | warn | property not in the index for that type (probably ignored) |
| V8 | error/warn | script does not parse; `console.log`; `{{` inside `Execute Script` |
| V9 | error | `await` in a property expression; `form.formArguments`, `form.defaultApiEndpoints`, `form.submit()`, `application.entities|database|settings` |
| V10 | error/warn | `customVisibility`; `statusTag.mappings` not a string; `textField.initialValue`; checkbox `title` |
| V11 | error/warn | `componentName != propertyName` (error when `validate` exists); duplicate `propertyName`; unsupported `context` |
| V12 | error/warn | action config: unimplemented owner/name, unknown name (silent no-op), Navigate/Show Dialog without `formId`, items missing `name`/`itemType` |
| V13 | warn | `dropdown` without `useRawValues:true` |
| V14 | warn | `validate.required` inside tabs/wizard (skipped by Submit) |
| V15 | error | `style` not a code string |
| V16 | error | `datalist` without row `formId`; `datatableContext` without `sourceType`/`entityType`/`endpoint`; `subForm` without `formId`; ref-list source without `referenceListId`; tabs `position` left/right |
| V17 | error/warn | `dataLoaderType:"gql"` without `modelType`; custom loader without script; dead lifecycle hooks (`onInitialized`...) |
| V18 | error/warn | Submit action without `dataSubmittersSettings.gql`; `onPrepareSubmitData` without `return` |
| V19 | warn | record name/module/label missing, `mobile-` prefix |

It is a lint, not a render test. A clean run proves the markup is well-formed against the documented runtime rules, not that a device renders it - see `../shesha-mobile-form-edit/references/verification.md`.

## Workflow when invoked directly

1. Obtain the markup file (given path, or fetch a live form).
2. Run the script; keep the full output.
3. Group findings: **blocking** (errors), **likely bugs** (warnings V10-V14), **hygiene** (V6, V7, V19).
4. For each error give the file location (`where`), why it breaks on mobile, and the one-line fix. Offer to apply mechanical fixes (`stamp-tree.mjs --write` for V3/V4); never apply semantic ones silently.
5. Hand the result back. Do **not** push.

## The index

`assets/components-index.json` is the authority for registered types, valid props, container slots, ancestor requirements and `version`s. It is derived from `packages/designer/src` of the mobile framework (see `_meta`). Do not read it whole - grep for one type:

```bash
node -e "const i=require('./assets/components-index.json');console.log(JSON.stringify(i.components['datalist'],null,1))"
```

Fields per type: `name, group, kind, container{slot,childParent}, requiresAncestor, version (null when never observed in a live form), props, scriptProps, mustacheProps, notes`. Top level: `baseProps`, `deadProps`, `typeAliases` (web/doc names -> registered type or `null` = no mobile equivalent).

### Keeping it current

Regenerate or hand-edit when the mobile framework adds or changes components: diff `type:` strings in `packages/designer/src/components/*/index.tsx` and each `interface.ts` against the index, bump `_meta.version`, and add a validator rule only together with the doc line that justifies it (`../shesha-mobile-form-edit/references/`). A rule without a documented runtime behaviour is a guess - do not add it.
