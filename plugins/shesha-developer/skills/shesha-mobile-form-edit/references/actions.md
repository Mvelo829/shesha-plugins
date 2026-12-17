# Action configurations

Contents: shape · implemented actions · not implemented · chaining rules · where actions attach · recipes

## 1. Shape

```json
{ "_type":"action-config", "actionOwner":"shesha.common", "actionName":"Navigate",
  "actionArguments":{ },
  "handleSuccess":false, "handleFail":false,
  "onSuccess":{ "_type":"action-config", "...":"..." },
  "onFail":   { "_type":"action-config", "...":"..." } }
```

An unregistered owner/name is a **silent no-op** - nothing errors. Spell owners and names exactly.

## 2. Implemented

| Owner | Name | Arguments / behaviour |
|---|---|---|
| `shesha.common` | `Navigate` | `navigationType:"form"|"url"`, `formId:{module,name}`, `url`, `queryParameters:[{key,value}]` (mustache, e.g. `{{selectedRow.id}}`). Fires **both** `onSuccess` and `onFail` |
| | `Show Confirmation Dialog` | `title, content, okText, cancelText`; OK -> `onSuccess`, Cancel -> `onFail` |
| | `Show Dialog` | `formId`, `modalTitle`, `footerButtons:"default"|"none"|"custom"` (+ `buttons`), `formArguments` (script returning an object merged over `selectedRow`), `modalWidth`. Never chains |
| | `Close Dialog` | no args. Never chains |
| | `Execute Script` | `expression`. Run through **Mustache first**, so a literal `{{` in JS is interpolated. Normal return -> `onSuccess`; throw/reject -> `onFail` with `actionError` |
| | `API Call` | `url, verb(get|post|put|patch|delete), parameters:[{key,value}], headers, sendStandardHeaders` |
| | `Sign In` | `parameters` |
| | `Show Message` | `message`, `type:"success"|"error"|"warning"|"info"` |
| `shesha.form` | `Submit`, `Validate`, `Refresh`, `Reset`, `Start Edit`, `Cancel Edit` | no args. `Start Edit`/`Cancel Edit` do **not** enable/disable inputs on mobile |
| `shesha.workflow` (alias `workflows`) | `Start Workflow`, `Complete User Task`, `Save User Task`, `Suspend Workflow`, `Resume Workflow`, `Cancel Workflow` | see `docs/workflow.md` in the framework repo |
| `<wizard component id>` | `Next`, `Back`, `Done` (and `Reset Steps`, `Close`, `Cancel`, `Validate`) | only while that wizard is mounted |
| `<datatableContext id>` | `Refresh table` | |
| `<drawer id>` | `Open drawer`, `Close drawer` | |
| `<subForm id>` | `Get form data`, `Post form data`, `Update form data` | |

## 3. Declared but NOT implemented (silently ignored)

`shesha.configurationFramework/*`, `Refresh list items`, `Save list items`, `Add list items`. Do not author them.

## 4. Chaining rules

- `Navigate` fires both chains - do not hang "on success, toast" on it expecting failure to be distinct.
- `Show Dialog` / `Close Dialog` never chain. To act after a dialog, have the dialog call `mobile.closeDialog({...})` and react via `onValuesUpdate` on the parent, or re-read data.
- Put validation first: `Validate` with `onSuccess` -> `Submit` -> `onSuccess` -> `Show Message` / `Navigate`; give each write an `onFail`.
- Prefer configured actions over `Execute Script`; prefer `application.navigator.*` over `mobile.navigate*`; prefer `form.reloadData()` over `form.refresh()`.

## 5. Where actions attach

`button.actionConfiguration`; `buttonGroup|toolbar|tileMenu` `items[].actionConfiguration`; `datalist.actionConfiguration` and `dblClickActionConfiguration`; `datatable.onRowClick`, `columns[].actionConfiguration`; `calendar.onSlotClick|onViewChange|layers[].onSelect`; `drawer.onOkAction|onCancelAction`; `wizard.steps[].before|after{Next,Back,Done,Cancel}ActionConfiguration`.

A button **item** inside a group/toolbar/tile menu:

```json
{ "id":"btn-save","itemType":"item","sortOrder":0,"name":"btnSave","label":"Save",
  "itemSubType":"button","buttonType":"primary","editMode":"inherited",
  "actionConfiguration":{ } }
```

`name` is the testID and the `mobile.setLoading(true,'btnSave')` handle. Items use `itemType:"item"`.

## 6. Recipes

Navigate to a details screen with the row id:

```json
{ "_type":"action-config","actionOwner":"shesha.common","actionName":"Navigate",
  "actionArguments":{ "navigationType":"form","formId":{"module":"Mod","name":"mobile-details"},
    "queryParameters":[{"key":"id","value":"{{selectedRow.id}}"}] } }
```

Validate -> submit -> message -> go back:

```json
{ "_type":"action-config","actionOwner":"shesha.form","actionName":"Validate",
  "onSuccess":{ "_type":"action-config","actionOwner":"shesha.form","actionName":"Submit",
    "onSuccess":{ "_type":"action-config","actionOwner":"shesha.common","actionName":"Execute Script",
      "actionArguments":{ "expression":"message.success('Saved'); mobile.navigateBack();" } },
    "onFail":{ "_type":"action-config","actionOwner":"shesha.common","actionName":"Show Message",
      "actionArguments":{ "message":"Could not save","type":"error" } } } }
```

Confirm, then act: `Show Confirmation Dialog` with `onSuccess` = the destructive action.
