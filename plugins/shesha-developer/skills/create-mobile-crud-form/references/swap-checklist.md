# Swap checklist

Contents: tokens · list · row template · details · create/edit · wiring · final greps

Every seed uses `__TOKEN__` placeholders for entity-specific values. Replace **every** token and the example fields (`firstName`, `lastName`, `dateOfBirth`, `status`). Do not change structure, `version`s or styles unless the requirement says so.

## 1. Tokens

| Token | Replace with | Example |
|---|---|---|
| `__MODULE__` | the Shesha module that will own the forms | `Acme.Clinic` |
| `__ENTITY_CLASS__` | entity full class name (`fullClassName` from metadata) | `Acme.Clinic.Domain.Patient` |
| `__ENTITY__` | entity name in the dynamic CRUD URL (the class's short name) | `Patient` |
| `__LIST_FORM__` / `__ROW_FORM__` / `__DETAILS_FORM__` / `__FORM__` | form names, `mobile-<entity>-list`, `-list-item`, `-details`, `-form` | `mobile-patient-list` |
| `__LIST_TITLE__` etc. | screen titles (the `label` - shown in the app toolbar) | `Patients` |
| `__SECTION_TITLE__` | card heading | `Patient details` |

Also set the record's top-level `id` to `<module>/<name>`.

## 2. List (`sample-mobile-list.json`)

- `datatableContext`: `entityType` = `__ENTITY_CLASS__`; `endpoint` = `/api/dynamic/<module>/<Entity>/Crud/GetAll` (check the module segment - it is the entity's module); keep `sourceType:"Url"`.
- `permanentFilter` (JsonLogic): the seed filters `firstName` not empty - replace with a property that exists or drop to `{}`/remove.
- `tableViewSelector.filters[]`: rewrite names and `expression` against real properties (`{"==":[{"var":"status"},1]}`); keep a first "All" view with a null/empty expression if desired.
- Header texts (`title`, `titleLead`): human wording for the entity.
- `datalist.formId` = row form; `noDataText` / `noDataSecondaryText`: entity wording.
- Row tap `dblClickActionConfiguration` -> `Navigate` to details with `queryParameters:[{key:"id",value:"{{selectedRow.id}}"}]`. Keep.
- Add an Add button (optional): a `buttonGroup` item with `Navigate` to the edit form and **no** `queryParameters`.

## 3. Row template (`sample-mobile-list-item.json`)

- Replace bound properties (`fullName`, `emailAddress1`, `membershipStatus`, `memberMeta`) with 2-4 fields worth scanning. Use only `text`, `textField`, `statusTag`, `numberField`, `checkbox`, `switch`, `dateField`, `rate` for bound values (offline projection).
- `statusTag.mappings` is a **JSON string**; codes must match the reference list / enum values.
- Any bound property that is not a `text|textField|textArea` node: add it to `formSettings.dataLoadersSettings.gql.fieldsToFetch` (create the `dataLoadersSettings` if absent and set `dataLoaderType:"gql"`) or the row renders blank online.
- Keep mustache as `{{{prop}}}` / `{{prop}}` (not `{{data.prop}}`).

## 4. Details (`sample-mobile-details.json`)

- `formSettings.modelType` = `__ENTITY_CLASS__`; `fieldsToFetch` lists every property displayed (+ `id`).
- One `text` node per field: `label`, `content` mustache. Dates: set `dataType:"date"` + `dateFormat` instead of raw `{{dateOfBirth}}` when the raw value is ISO.
- Status: `statusTag` with `valueSource:"form"` and `mappings`.
- Edit button -> `Navigate` to `__FORM__` with `id={{id}}`.

## 5. Create / edit (`sample-mobile-form.json`)

- `modelType` (record **and** `formSettings.modelType`) = `__ENTITY_CLASS__`; `fieldsToFetch` = `id` + every editable property.
- For each editable property pick the component by data type (`dataType` from metadata):

| Metadata dataType | Component |
|---|---|
| string | `textField` (`textType:"email"` for emails); long text -> `textArea` |
| number (int/float) | `textField` with `textType:"number"`; stepper only if asked -> `numberField` |
| boolean | `switch` or `checkbox` |
| date / date-time | `dateField` (`showTime` for date-time) |
| reference list | `dropdown` `dataSourceType:"referenceList"`, `referenceListId:{module,name}`, `useRawValues:true` |
| entity reference | `autocomplete` `dataSourceType:"entitiesList"`, `entityTypeShortAlias`, `useRawValues:true`, `keyPropName:"id"` |

- `propertyName` = `componentName` = camelCase of the metadata path. Required fields get `validate.required` with a human `message`.
- Keep `Validate -> Submit -> message + navigateBack` and the `onFail` message. Do not move required fields into tabs.

## 6. Final greps (all must come back clean)

```bash
grep -n "__[A-Z_]*__" <file>                       # leftover tokens
grep -n -i "firstName\|lastName\|dateOfBirth\|membership" <file>   # leftover example fields (unless they are your fields)
node ../clean-mobile-form-config/scripts/validate-mobile-form.cjs <file>
```
