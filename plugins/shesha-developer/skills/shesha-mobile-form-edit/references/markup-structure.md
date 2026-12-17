# Mobile form markup structure

Contents: record vs markup · formSettings · component node · property wrapper · nesting rules · ids and parentId · versions · minimal screen

A mobile form is a normal Shesha `FormConfiguration` stored in the Shesha backend. The mobile app has **no form designer** - `packages/designer` is a runtime player. Forms are authored as JSON (or on the web designer) and the app fetches them by `{module, name}`.

## 1. Record vs markup

Backend record: `id, name, module, moduleId, label, description, modelType, markup (STRING), versionNo, versionStatus, access, permissions, cacheMd5`.

`markup` has exactly two keys:

```json
{ "components": [ ...nested tree... ], "formSettings": { ... } }
```

There is **no** `flatStructure` / `allComponents` / `componentRelations` on mobile. The renderer flattens the nested tree itself. Do not author the flat web format.

Import/export file shape (see `assets/examples/*.json`) - `markup` is an object in the file, a JSON string on the wire:

```json
{ "id": "Module/mobile-name", "module": "Module", "name": "mobile-name", "label": "Screen title",
  "description": "...", "versionNo": 1, "versionStatus": 3, "modelType": null,
  "markup": { "components": [], "formSettings": {} } }
```

- `label` is the **screen title** (mustache-evaluated). Always set it.
- `versionStatus: 3` = Live. The app sends header `sha-config-item-mode: latest` in dev (newest saved) or `live` in production (published only). A saved-but-unpublished form is invisible in live mode.
- Naming: landing screen `Module/mobile-home`; prefix every mobile-only form `mobile-`.

## 2. formSettings

Safe default for forms with no entity binding (all 12 seeds use it):

```json
{ "layout":"horizontal","colon":true,"labelCol":{"span":6},"wrapperCol":{"span":18},
  "version":7,"access":null,"permissions":null,"dataLoaderType":"none","dataSubmitterType":"none" }
```

`layout, colon, labelCol, wrapperCol, size, showModeToggler` are **never read on mobile**. Keep them for web-designer compatibility; never rely on them.

Keys the runtime does read: `modelType`, `initialValues[{key,value}]`, `dataLoaderType` (`gql|custom|none`), `dataSubmitterType`, `dataLoadersSettings`, `dataSubmittersSettings`, `postUrl`/`putUrl` (legacy), `access` (`3` authenticated, `4` permissioned, `5` anonymous), `permissions`, and lifecycle scripts `onBeforeDataLoad`, `onAfterDataLoad`, `onValuesUpdate`, `onPrepareSubmitData`, `onBeforeSubmit`, `onSubmitSuccess`, `onSubmitFailed`. Details: [data-and-submit.md](data-and-submit.md), [scripts-and-expressions.md](scripts-and-expressions.md).

`onInitialized`, `onDataLoaded`, `onUpdate` are declared but dead on mobile.

## 3. Component node

Every node carries at least:

```json
{ "id":"firstName","type":"textField","propertyName":"firstName","componentName":"firstName",
  "label":"First name","labelAlign":"right","parentId":"identityCard",
  "hidden":false,"isDynamic":false,"version":5 }
```

| Key | Rule |
|---|---|
| `id` | unique in the form; `crypto.randomUUID()` for generated forms, stable slugs are fine for hand-authored |
| `type` | exact registered string - see [components.md](components.md). An unknown type renders **nothing** (silent; dev-only console warning) |
| `componentName` | the data-binding key. **Keep `componentName === propertyName`**. Validation is keyed by `componentName`, so a mismatch silently disables it |
| `propertyName` | binding path and testID source. Unique per form. Avoid dots unless loaded data is nested (dotted names are stored as flat keys) |
| `parentId` | `"root"` for top level; otherwise the container's `id`, or the tab / step / column / panel-slot `id` for slot children |
| `hidden` | boolean, or a property wrapper (below) |
| `visibility` | `'Yes'|'No'|'Removed'` - `No`/`Removed` are stripped before render |
| `editMode` | `editable|readOnly|inherited`; `customEnabled` is code returning boolean. `formMode` does **not** disable inputs on mobile |
| `permissions` | string[]; component is dropped unless the user holds one |
| `version` | integer, pinned per component type - see section 6 |
| `style` | **code string** returning an RN style object. See [styling-and-layout.md](styling-and-layout.md) |
| `validate` | `{required,minLength,maxLength,minValue,maxValue,message,validator}` |
| `testID` | optional explicit automation id |

For non-input layout nodes the seeds use `"label":"","labelAlign":"right","isDynamic":false`.

## 4. Property wrapper (dynamic properties)

Any property can be made dynamic:

```json
"hidden": { "_mode":"code", "_code":"return data?.status !== 1;", "_value": false }
```

`_mode:'code'` runs `_code` (falls back to `_value` if it throws); `_mode:'value'` returns `_value`. Works inside `desktop|tablet|mobile` tiers too. This is the **only** working way to make visibility dynamic - `customVisibility` is never read. Never `await` in a property expression (a pending Promise is truthy -> permanently hidden/disabled).

Static `hidden:true` removes the node before render; a wrapper is evaluated reactively.

## 5. Nesting - where children live

| Container | Children property | Children's `parentId` |
|---|---|---|
| `container`, `datatableContext`, `drawer`, `userTaskContext` | `components[]` | the container id |
| `columns` | `columns[].components[]` (`{id,flex,offset,push,pull,components}`) | the column id |
| `tabs` | `tabs[].components[]` (`{id,key,name,title,icon,sortOrder,scrollable,components}`) | the tab id |
| `wizard` | `steps[].components[]` | the step id |
| `collapsiblePanel` | `header.components`, `content.components`, `customHeader.components` (each `{id,components}`) | the slot id |
| `buttonGroup`, `toolbar`, `tileMenu` | `items[]` (buttons, **not** components) | n/a |

Rules that bite:
- Top level -> `"parentId":"root"`. A wrong `parentId` orphans the node (it never renders). Run the stamp pass in `scripts/stamp-tree.mjs`.
- `permissions` arrays and static `visibility:'No'` are **not** applied inside `tabs[].components` / `steps` / `columns` (the pre-filters recurse only `components`, `items`, `childItems`). Whole-form validation (`Submit`, `Validate`) also skips tab and wizard children, so a `required` field inside a tab is not enforced on Submit. Keep must-validate fields outside tabs/wizards, or re-check them in `onBeforeSubmit`/a script.
- `datatable`, `datalist`, `datatable.quickSearch`, `tableViewSelector` render empty unless they sit **inside** a `datatableContext`.

## 6. Component `version`

Each component carries an integer `version`. Keep it equal to the live value: the web designer runs migrations on older versions that rewrite markup (`textType`, mustache `content`, gql loader settings). Read it from an existing form of the same type, or from `clean-mobile-form-config/assets/components-index.json` (`version`, null when never observed). Values seen in the seeds: container 6, text 2, textField 5, dateField 5, dropdown 7, sectionSeparator 0, buttonGroup 10, tabs 3, subForm 3, datalist 8, datatableContext 7, tableViewSelector 2, datatable.quickSearch 1, statusTag 2, alert 4, formSettings 7.

## 7. Minimal screen

```json
{ "id":"screen","type":"container","propertyName":"screen","componentName":"screen","label":"","labelAlign":"right",
  "parentId":"root","hidden":false,"isDynamic":false,"version":6,
  "style":"return { flex: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28, gap: 14 };",
  "direction":"vertical","justifyContent":"left","overflow":"scroll","components":[ ] }
```

One root scrolling `container`, then cards (bordered, rounded `container`s) with `sectionSeparator` headings - the pattern of every seed form.
