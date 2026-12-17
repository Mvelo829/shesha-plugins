# Data binding, loading, submit, validation

Contents: binding · data loading · submit · validation · contexts · list rows

## 1. Binding

- A component's value key is `componentName || propertyName`. Reads try the flat key, then a dotted walk. Writes always use flat keys.
- Form data lives in a per-form store; scripts read it as `data`.
- `context` on a node binds it to another store: `pageContext`, `appContext`, `formContext`. **Anything else (a web `dataContext` GUID) is unsupported** - the value reads undefined and the write is dropped with a console warning.
- Mustache (`{{x}}`) sees form data at top level and under `data`, plus `pageContext, contexts, appContext, form, user, moment, mobile, globalState`. `{{x}}` HTML-escapes; `{{{x}}}` does not. Write `{{firstName}}`, not `{{data.firstName}}`.

## 2. Loading data - `formSettings.dataLoaderType`

| Value | Behaviour |
|---|---|
| `none` | no fetch. If navigation/row params exist they become the form data |
| `custom` | `dataLoadersSettings.custom.onDataLoad` script; its return value is the data |
| `gql` | legacy name - it is a **REST GET**, no GraphQL |

`gql` settings (`dataLoadersSettings.gql`):
- `endpointType:"default"` - URL is the entity metadata's `apiEndpoints.read.url` for `formSettings.modelType`, with `id` as a query param and `fieldsToFetch` as the `properties` projection. **No `id` -> no fetch** (that is create mode, not an error). Missing metadata -> one-time warning, params-only form.
- `endpointType:"static"` - `staticEndpoint:{url,httpVerb}`; `"dynamic"` - `dynamicEndpoint` script returns the URL.
- Network-first when an id exists, otherwise stale-while-revalidate. `mobile.preferCache()` in `onBeforeDataLoad` flips to SWR.

`id` resolves from top-level `id`, `params.id`, or `?id=` in the path. Navigation params are written into the form store **before** the load, so `{{id}}` / `data.id` already exist in `onBeforeDataLoad`.

`formSettings.modelType` is the entity class name (`Boxfusion.X.Domain.Member`) - an object `{name,module}` is also accepted by the backend; mobile reads the string. `formSettings.initialValues:[{key,value}]` seeds fields.

Lifecycle:
- `onBeforeDataLoad` - **not awaited**; write needed state synchronously, before any `await`. Runs always. Put create-mode defaults here.
- `onAfterDataLoad` - only when real data arrived. Create-mode forms never fire it.
- `onValuesUpdate` - fires on every data/markup change; guard writes to avoid loops.

To trim payloads set `dataLoadersSettings.gql.fieldsToFetch` (on the **item** form for list rows - see list rows below).

## 3. Submit

Action `shesha.form` / `Submit`: validate -> `onPrepareSubmitData` -> resolve endpoint -> request -> `onSubmitSuccess`/`onSubmitFailed` -> the action's `onSuccess`/`onFail`.

A form that submits **must** declare:

```json
"dataSubmitterType":"gql",
"dataSubmittersSettings":{"gql":{"endpointType":"default"}}
```

Without `dataSubmittersSettings.gql` the submit logs "Please specify data submitter settings." and does nothing.

- Create vs update is decided by whether the payload has a usable `id` (non-empty, non-empty-GUID). `default` uses `postUrl`/`putUrl` if set, else metadata `apiEndpoints.create|update` for `modelType`.
- `static`: `staticEndpoint:{url,httpVerb}`. `dynamic`: script returns a URL string or `{url,httpVerb}`. **Do not** write `form.defaultApiEndpoints.update` - that member does not exist on mobile and throws. Return explicit URL strings.
- `onPrepareSubmitData` return value **replaces** the payload; omit `return` and an empty payload is sent. Its `form` parameter is the markup (it shadows the API).
- `onBeforeSubmit` runs only for `API Call` with post/put/patch - **not** for `Submit`.
- `onSubmitSuccess` fires only if `success && result`; `onSubmitFailed` only if `error`.
- If `onPrepareSubmitData` is defined, its payload is merged into **every** `API Call` of that form, including GET query strings.
- Payload = whole form store (not page/app-context-bound components).
- Always give writes a failure path (`onFail` / `onSubmitFailed`); queue offline with `mobile.cache.cacheOnFail(mutation)` - see [offline-and-sync.md](offline-and-sync.md).

`API Call` action: `parameters:[{key,value}]` - values are mustache/script-evaluated then JSON-parsed; `get` sends them as query params, others as body.

## 4. Validation

Built from `validate` via async-validator:

- `required` (message = `validate.message` or "This field is required"), `minLength`/`maxLength` (strings), `minValue`/`maxValue` (numbers), `validator` (function **body** with params `rule, value, callback, data`; call `callback()` or `callback('message')`; synchronous only).
- `minValue: 0` / `maxValue: 0` are ignored (falsy check).
- `dateField` supports only `validate.required`.
- Rules are keyed by `componentName` - keep it equal to `propertyName`.
- Whole-form validation (`Submit`, `Validate`, `Sign In`) recurses `components` and `columns` only. **Tab and wizard children are skipped** - their inline per-field validation still shows while editing, but Submit will not block on them.
- Add a `validationErrors` component for a summary; fields display their own messages.

## 5. Contexts

- `pageContext`: `routeParams`, `queryParams`, `selectedRow`, `getFieldValue/setFieldValue/setFieldsValue`. Use this instead of `form.formArguments` (disabled).
- `appContext`: shared across screens (treat as possibly persisted).
- `formContext` / `contexts.formContext`: parent form's data (use from a row template or dialog).

## 6. List rows and dialogs

- `datatableContext` feeds its `datalist`. Proven recipe: `sourceType:"Url"` + `endpoint:"/api/dynamic/<module>/<Entity>/Crud/GetAll"` + `entityType` (class name). `sourceType:"Entity"` is documented but unexercised by any seed. The row layout is a **separate form** referenced by `datalist.formId:{module,name}` (`formSelectionMode:"name"`).
- Each row renders in an **isolated data scope**; parent data via `contexts.formContext.data`.
- The online `properties` projection only auto-includes bound fields of types `text, textField, textArea`. For any other bound property in a row form, add it to that row form's `formSettings.dataLoadersSettings.gql.fieldsToFetch` or set `pageContext.setFieldValue('<componentName>:properties','id a b { c }')`.
- Row press: `datalist.actionConfiguration` (or the legacy-named `dblClickActionConfiguration`, which also fires on single tap). Pass the row with `queryParameters:[{key:"id",value:"{{selectedRow.id}}"}]`.
- Dialog result: from the dialog, Execute Script `mobile.closeDialog({ reason: data.reason })` writes the object into the **parent** form store.
- `dropdown` writes the whole option object `{id,label,value}` unless `useRawValues:true` - set it whenever the bound field is an id, enum or reference-list value.
- `textField.initialValue`, when non-empty, **always** overrides what the user typed. Use it only for read-only/computed fields; for defaults use `onBeforeDataLoad` or `formSettings.initialValues`.
