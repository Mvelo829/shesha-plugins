# Verifying a mobile form

Contents: what can be proven where · static gates · backend gate · device smoke · reporting

There is no browser route for a mobile form. Verification is layered; report which layers actually ran.

## 1. Static gates (always, no device)

1. `node ../scripts/stamp-tree.mjs <file> --write` - ids and `parentId`s consistent.
2. `node ../../clean-mobile-form-config/scripts/validate-mobile-form.cjs <file>` - exit 1 blocks the push. Checks types, aliases, nesting, scripts, binding rules.
3. JSON round-trip: `JSON.parse(JSON.stringify(x))` equal; UTF-8 without BOM.

(Paths shown relative to this `references/` folder.)

## 2. Backend gate

Push with `scripts/push-mobile-form.mjs`; it only succeeds on an independent read-back. Then for every `formId`/`referenceListId` the markup mentions, confirm it resolves:

```bash
curl -s -G "$BASE_URL/api/services/Shesha/FormConfiguration/GetByName" \
  --data-urlencode "module=$MOD" --data-urlencode "name=$NAME" \
  -H "Authorization: Bearer $TOKEN" -H "sha-config-item-mode: latest"
```

A referenced row/dialog/sub form that does not exist renders blank rows or a Retry placeholder on the device.

## 3. Device smoke (when an emulator/device is available)

Prerequisite: an app built from the mobile framework pointing at that backend (see `create-mobile-app`). In the framework repo's `apps/example`:

```bash
ENVFILE=.env.e2e ENTRY_FILE=index.tsx yarn android --mode release   # HOME_URL set to the form's Module/name
adb shell pm clear <applicationId>                                  # drop the cached markup
```

Then: launch, screenshot (`adb exec-out screencap -p > shot.png`), read logcat for `FATAL EXCEPTION` and `[shesha] No component registered for type`. A screenshot is the evidence - the absence of an error line is not.

Common causes of a blank or placeholder screen:

| Symptom | Cause |
|---|---|
| "No component registered for type" in dev logs | wrong/web type name (see [web-vs-mobile.md](web-vs-mobile.md)) |
| Placeholder with Retry | form not found: wrong module/name case, saved but unpublished in `live` mode, or stale cache |
| List empty | `datalist` outside `datatableContext`, wrong `entityType`, or row form not synced |
| Row cards blank | row form missing/unsynced, or bound fields not in the `properties` projection |
| Input never validates | `componentName` != `propertyName`, or field is inside a tab/wizard on Submit |
| Dropdown shows `[object Object]` or saves an object | missing `useRawValues:true` |
| Submit does nothing | no `dataSubmittersSettings.gql`; or entity not registered |
| Component permanently hidden | `await` in a `hidden` code wrapper |

## 4. Reporting

State, per form: module/name/id, what was pushed, `versionStatus`, which layers ran (static / backend / device) and which were skipped and why, any component types that were derived-not-observed, and the `ShaSync` form list the app owner must add. Never say a form "works on device" without a screenshot.
