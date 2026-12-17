# Mobile component guide

Contents: pick-a-component table · inputs · display · layout · actions · data/list · advanced · workflow · provenance

The authoritative list of registered types, valid props and versions is `../../clean-mobile-form-config/assets/components-index.json` (grep it - do not read it whole). This guide says **which to pick and what bites**. Exact type strings matter: an unregistered `type` renders nothing.

Provenance: props come from each component's `interface.ts` plus the defaults its hook reads. Types seen in the real seed forms (`assets/examples/`) are battle-tested; the rest are **derived from code and not yet rendered in an app** - when you use one, say so in your summary and smoke-test it.

## 1. Pick-a-component

| User need | Use | Notes |
|---|---|---|
| single-line text / email / password / number | `textField` | `textType: text|email|number|password` |
| multi-line text | `textArea` | `autoSize` |
| integer stepper | `numberField` | "Counter"; **not** a text box |
| yes/no | `switch` or `checkbox` | checkbox label comes from `label` |
| date / time | `dateField` | `mode: date|time|datetime`, `dateFormat` moment pattern |
| pick from fixed options | `dropdown` (`dataSourceType:"values"`) or `radio` | |
| pick from a reference list | `dropdown`/`radio` with `dataSourceType:"referenceList"`, `referenceListId:{module,name}` | |
| pick an entity | `autocomplete` (`dataSourceType:"entitiesList"`, `entityTypeShortAlias`) | |
| rating | `rate` | |
| read-only value / label | `text` | `contentDisplay:"content"` + mustache `content`, or bound value |
| coloured status | `statusTag` | `mappings` is a JSON **string** |
| heading inside a card | `sectionSeparator` | shows `label` unless `hideLabel:true` (the seeds' `showLabel` is not read) |
| message banner | `alert` | `alertType: success|info|warning|error` |
| form-level error summary | `validationErrors` | no props |
| buttons | `buttonGroup` (`isInline:true`) or `button` | |
| home menu of tiles | `tileMenu` | `columns` 1-4, `size: small|middle|large` |
| list of records | `datatableContext` > `datalist` | row layout is a separate form |
| search / filters on a list | `datatable.quickSearch`, `tableViewSelector` | inside the same context |
| sections that collapse | `collapsiblePanel` | |
| tabs | `tabs` | position top/bottom only; see validation caveat |
| multi-step | `wizard` | actions are wizard-owned |
| embed another form | `subForm` | `formId:{module,name}` |
| photo / files | `attachmentsEditor` (list) or `fileUpload` | needs `componentsConfig` in the app |
| address search | `address` | needs `apiKeys.googlePlaces` |
| map | `map` | needs `apiKeys.mapbox` |

## 2. Inputs

- All are data-bound through `propertyName` (= `componentName`). Always set `label`, `placeholder` where it exists, and `validate` for required fields.
- `dropdown`: set `useRawValues:true` for id/enum/ref-list fields, else the whole option object is stored. `values:[{id,label,value}]`. `valueFormat` default `listItem`.
- `textField.initialValue` always wins over typed input - read-only/computed only.
- `dateField` validates `required` only; `defaultToMidnight` and `resolveToUTC` (present in a seed) are not read.
- `textArea` honours only `placeholder, hideLabel, validate, customEnabled, editMode, style, desktop.size`; `textField` also passes placeholder/readOnly/hideBorder to the input. Neither reads `onFocusCustom`/`onBlurCustom`.
- `switch` never fires `onChangeCustom`.
- `numberField.validate.minValue:0` is ignored.
- `checkbox`: label text from `label` (the seed's `title` is ignored).

## 3. Display

- `text`: `contentDisplay` unset shows the bound field; `"content"` renders the mustache `content`. `textType: span|paragraph|title`; `textAlign`; `dataType` + `dateFormat`/`numberFormat` format bound values.
- `statusTag`: `valueSource:"form"` + `propertyName`, `mappings` as a string such as `"{\"mapping\":[{\"code\":0,\"text\":\"New\",\"color\":\"#9CA3AF\"}],\"default\":{\"text\":\"Unknown\",\"color\":\"#6B7280\"}}"`.
- `image`: `dataSource: url|storedFileId|base64`. `iconPicker`: Ant icon name.

## 4. Layout

- `container` is the workhorse (flexbox). See [styling-and-layout.md](styling-and-layout.md).
- `tabs`: children under `tabs[].components` with `parentId` = tab id; **required validation and permission filters skip tab children**.
- `collapsiblePanel`: slots `header`/`content`.
- `columns`/`wizard`/`drawer` exist; `drawer` is deprecated, and so is `toolbar` (use `buttonGroup`). Of the wizard texts only step-level `nextButtonText`/`backButtonText` are read - `doneButtonText`, `cancelButtonText`, `allowCancel`, `subTitle` are not.

## 5. Actions

- `button`, and **items** of `buttonGroup`/`toolbar`/`tileMenu`: see [actions.md](actions.md). `buttonType: default|primary|ghost|dashed|link|text`.
- `tileMenu` items: `{id,itemType:"item",sortOrder,name,label,itemSubType:"button",buttonType:"link",editMode:"inherited",icon,style,permissions,actionConfiguration}`.

## 6. Data and lists

Canonical list screen:

```
container (screen)
  datatableContext {sourceType:"Url", endpoint:"/api/dynamic/<module>/<Entity>/Crud/GetAll", entityType:"Full.Class.Name", dataFetchingMode:"paging", defaultPageSize:10, sortMode:"standard"}
    datatable.quickSearch
    tableViewSelector {filters:[{id,sortOrder,name,expression:<JsonLogic>}]}
    datalist {formSelectionMode:"name", formId:{module,name}, selectionMode:"none", actionConfiguration:<Navigate>}
```

- `sourceType`: **`Url`** is the proven source (the rendering e2e list uses it with the dynamic `/Crud/GetAll` endpoint plus `entityType`; paging tokens `{{skipCount}}`/`{{maxResultCount}}`/`{{page}}` in `queryParams`). `Entity` is documented but no seed exercises it - derived, unverified. `Form` likewise. `dataFetchingMode` is typed but not read.
- `permanentFilter` is JsonLogic: `{"and":[{"==":[{"var":"status"},1]}]}`.
- `datalist`/`datatable` outside a `datatableContext` render empty without error.
- Prefer `datalist` over `datatable` on a phone.
- Row template form: root `container` with `text` nodes using `{{{field}}}`; list of bound field types for offline - see [offline-and-sync.md](offline-and-sync.md).

## 7. Advanced and workflow

`calendar`, `address`, `map`, `fileUpload`, `attachmentsEditor`, `notes`, `timeline`, `workflowStatusBadge`, `workflowProgressIndicator`, `workflowTimeline`, `userTaskDecisions`, `workflowMessages`, `userTaskContext`: author only when asked; each needs app-level config or a running workflow. Read the matching `props` entry in the index, then the framework docs (`docs/components/*.md`, `docs/workflow.md`) before writing.
