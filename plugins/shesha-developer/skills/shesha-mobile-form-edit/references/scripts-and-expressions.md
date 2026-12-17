# Scripts and expressions on mobile

Contents: two modes · compiled signature · globals · events · traps

## 1. Two expression modes - never mix

| Mode | Where | Syntax |
|---|---|---|
| **Code** | `hidden._code`, `customEnabled`, `style`, `onChangeCustom`, form lifecycle scripts, `Execute Script` | JS function **body**; use `return` for values |
| **Mustache** | `text.content`, `label`, `initialValue`, action arguments (`queryParameters`, `message`) | `{{field}}` (escaped), `{{{field}}}` (raw). Only evaluated if the string contains `{{` |

`style` and `customEnabled` are code strings (`"return { gap: 14 };"`), **not** mustache.

## 2. Compiled signature

Every script is `new Function(<params>, body)` with exactly these params, in order:

`data, form, application, formMode, globalState, http, moment, user, getUserLocation, setGlobalState, mobile, message, pageContext, contexts, appContext, formContext`

then the event's own params are appended: `onChangeCustom` -> `value, fieldName, componentId`; submit/API events -> `actionResponse, actionError, mutation`; `onBeforeSubmit` -> `payload`; `onPrepareSubmitData` -> `initialValues` (and `form` = the **markup**, shadowing the API); row actions -> `selectedRow, routeParams`; `Execute Script` `onFail` -> `actionError`.

`async`/`await` work in event scripts (generator transform). **Never** `await` in a property expression.

## 3. Globals

- `data` - live proxy of the form store merged with row data. Reference fields by literal name (`data.status`, not `data[key]` or spreads) or the component re-renders on every keystroke.
- `form`: `data`, `getFieldValue`, `getFieldsValue`, `setFieldValue`, `setFieldsValue` (no-op on empty), `setFormPayload`, `reset`, `refresh`, `reloadData(pathId?, silent?)`, `validate`, `clearFieldsValue`, `setFormValidationErrors`, `showLoader`. **No** `form.submit()` (use the `Submit` action), **no** `form.formArguments`, **no** `form.defaultApiEndpoints`.
- `http` - Axios instance. Use `/api/services/app/...` or `/api/dynamic/...` for backend calls.
- `message.success|error|info|warning` - toast (same as `mobile.message`).
- `moment` - date handling.
- `user` - login user. Permission check that works: `(user?.grantedPermissions ?? []).some(p => p.permission === 'X')`, or use the node's `permissions[]`.
- `application`: `user` (with `hasPermissionAsync`, `hasRoleAsync`), `navigator` (`navigateToForm({module,name}, params)`, `navigateToUrl`, `goBack`, `push`, `replace`, `pop`, `popToTop`, `canGoBack`, `getCurrentRoute`, `getFormUrl`, `prepareUrl`), `utils`. **`application.settings`, `.entities`, `.database` throw.** `application.hasPermission` / `application.message` exist only on `contexts.application`, not the global.
- `mobile`: `navigateTo(path,params)`, `navigateBack()`, `navigateCustom`, `toast`, `message`, `setLoading(loading, componentName?)`, `storage{get,set,remove,clear}`, `network` (`isConnected`), `permissions`, `platform`, `linking`, `location.reverseGeocode`, `auth{...}`, `refreshUser`, `cache{getOrFetch,get,set,remove,clear,cacheOnFail}`, `closeDialog(params?)`, `preferCache()`, `refreshOnFocus(idOrOptions?)`.
- `pageContext`, `appContext`, `formContext`, `contexts` - see [data-and-submit.md](data-and-submit.md).
- `getUserLocation`, `globalState`/`setGlobalState`.

## 4. Component and form events

Component: `onChangeCustom` (textField, textArea, checkbox, numberField, dateField, dropdown, radio, rate, autocomplete, address - user changes only, **per keystroke** for text, ignores programmatic writes; **`switch` never fires it** - it writes straight to the store, so drive side effects from `onValuesUpdate` or a button). `onFocusCustom`/`onBlurCustom` are typed on textField/textArea but **never read** - do not rely on them; debounce HTTP inside `onChangeCustom` or trigger it from an action. `onSelectCustom` (address), `onFileChanged` (attachmentsEditor), `onCreated`/`onUpdated` (subForm).

Form-level: see [data-and-submit.md](data-and-submit.md).

## 5. Traps

- `Execute Script` text is Mustache-rendered first - avoid literal `{{` in JS (object spread of nested braces `{{` also trips it); keep `{ a: { b } }` spaced.
- A script that throws in a **property** expression falls back to `_value` (wrapper) or breaks the render path - keep them tiny, synchronous, and null-safe (`data?.x`).
- `onBeforeDataLoad` is not awaited. `onValuesUpdate` can loop - guard with a value compare.
- Run `node --check` on every script string before pushing (`validate-mobile-form.cjs` does this). Wrap bodies containing `return`/`await` in an async function for the check.
- No `console.log` in shipped scripts.
