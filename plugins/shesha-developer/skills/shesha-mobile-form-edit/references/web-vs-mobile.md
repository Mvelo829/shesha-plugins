# Web form vs mobile form - differences and doc-versus-code traps

Contents: what differs · wrong type names · framework docs that disagree with the code · migrating web markup

The framework's own docs (`docs/guide/*.md`) are mostly right but contain errors. Where they disagree with the code, this file records the code's behaviour. Re-verify against `packages/designer/src` if a rule matters to a release.

## 1. What differs from a web form

1. No designer UI on mobile; only the types in `clean-mobile-form-config/assets/components-index.json` exist. An unregistered `type` renders nothing.
2. Layout is RN flexbox; `layout/labelCol/wrapperCol/colon/size/labelAlign` ignored.
3. `formMode` never disables inputs. Use `editMode` / `customEnabled`. `Start Edit`/`Cancel Edit` do not toggle anything.
4. `form.formArguments` is disabled; use `pageContext.routeParams/queryParams` or `{{id}}` in the store.
5. `application.entities`, `.database`, `.settings` throw. Use `http`.
6. Custom `dataContext` GUIDs unsupported; `context` must be `pageContext`, `appContext` or `formContext`.
7. `customVisibility` ignored - use a `hidden` property wrapper.
8. Tabs: `position` top|bottom only. Wizard actions are component-owned.
9. List rows, sub forms and dialogs are **separate form configurations**; each must exist and be synced.
10. Mobile-only: `mobile.*` API, `tileMenu`, `address` (needs `apiKeys.googlePlaces`), `map` (needs `apiKeys.mapbox`), `calendar`, camera/picker uploads, `drawer`, `timeline`, workflow components, `refreshOnFocus`, `preferCache`, offline queue.
11. Style tiers: `mobile` > `tablet` > `desktop`; first non-empty wins.

## 2. Type names that do not render

| Docs / web name | Use |
|---|---|
| `counter` | `numberField` (renders a stepper; for a numeric text box use `textField` with `textType:"number"`) |
| `rating` | `rate` |
| `fileListUpload` | `attachmentsEditor` |
| `dataTable` (web grid) | `datatable` inside `datatableContext`; for mobile lists use `datalist` |
| `entityPicker` | `autocomplete` (`dataSourceType:"entitiesList"`) |
| `checkboxGroup`, `richText`, `codeEditor`, `chart`, `dynamicView`, `columns` grids | no mobile equivalent - redesign |

`icon`, `list`, `loader` appear in an exclusion list but are not registered components.

## 3. Docs that disagree with the code

| Doc claim | Reality |
|---|---|
| `customVisibility` hides a component | never read |
| `application.hasPermission(...)` / `application.message.*` on the global | only on `contexts.application`; use `user.grantedPermissions` / `message.*` |
| `form.defaultApiEndpoints.update/create` for dynamic submit | member does not exist, script throws |
| `application.settings` returns settings | throws |
| `form.formArguments` | disabled |
| `onInitialized`, `onDataLoaded`, `onUpdate` | never wired |
| tileMenu `size:"medium"` | not in the type union (`small|middle|large`) |
| checkbox sample sets `title` | the hook reads `label` |
| `fileListUpload` | not registered |

## 4. Migrating web markup to mobile

Web-authored markup often carries: `onBeforeDataLoad: "form.setFieldsValue({...form.formArguments});"` (harmless no-op), `dataSubmittersSettings.gql.dynamicEndpoint` using `form.defaultApiEndpoints` (breaks - replace with explicit URLs), `application.entities` (throws), `customVisibility` (dead), custom `context` GUIDs (dropped), `entityPicker`/`dataTable` types (invisible), and the **flat** `allComponents/componentRelations` format (not read). Convert to the nested `components` tree. Do **not** simply copy a web form to a mobile module; rebuild with mobile components and re-run the validator.
