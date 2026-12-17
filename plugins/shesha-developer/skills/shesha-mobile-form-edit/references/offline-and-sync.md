# Offline and sync - what a form author must do

Contents: how forms are cached · what must be synced · offline writes · authoring rules

## 1. How form markup is cached

- Markup is fetched with `GET /api/services/Shesha/FormConfiguration/GetByName?module=&name=` and stored in SQLite (`sha_form_configurations`). Cache-first; entries older than 15 minutes (always in `__DEV__`) are revalidated in the background and replaced when the server `cacheMd5` changes.
- The local lookup is case-insensitive; the backend request must match the stored module/name.
- After re-pushing a form during testing, the device may keep the first synced version - clear app data (`pm clear`) or reinstall before re-running.

## 2. Forms that must be synced

A form works offline only if it was opened once or is listed in `<ShaSync forms={['module/name', ...]} />` (inside `ShaDesigner`). The sync auto-expands forms found in markup (`subForm.formId`, `datalist.formId`, `map.layers[].quickViewForm`; it walks `components`, `columns`, `tabs[].components`, `steps[].components`, `header|content.components`) and reference lists used by `dropdown`/`radio` with `dataSourceType:"referenceList"`.

Still list explicitly: **every datalist row form, sub form and dialog form** you create - otherwise rows render blank offline. When you create such forms, tell the user which `module/name` strings to add to `ShaSync`.

Entity prefetch only extracts `propertyName` for these bound types: `text` (when `contentDisplay!=='content'`), `textField`, `textArea`, `autocomplete`, `image`, `statusTag`, `iconPicker`, `numberField`, `checkbox`, `switch`, `dateField`, `rate`, plus mustache paths in `text.content`. Bind row-card fields with these types so the offline projection includes them.

## 3. Offline writes

Failed writes are queued by `mobile.cache.cacheOnFail(mutation)` - call it from `onSubmitFailed` or the action's `onFail`:

```js
// onSubmitFailed
mobile.cache.cacheOnFail(mutation);
message.warning('Saved offline - will sync when online');
```

The mutation carries `apiPath, apiVerb, apiPayload, parentId, optimisticData, title`. Replays of non-idempotent **creates duplicate records** - tell the user when a create form queues offline.

## 4. Authoring rules

- Branch on `mobile.network.isConnected` where behaviour differs offline.
- Prefer `mobile.cache.getOrFetch` over raw `http` in `onBeforeDataLoad` for offline-first screens.
- Use `mobile.refreshOnFocus()` on lists that must refresh after a child create/edit.
- Default cache TTL is 5 minutes (`offline.defaultCacheTtl` on `ShaDesigner`, `defaultTtl` on `ShaSync` raise it).
- `sha-config-item-mode: latest` exposes draft forms - never ship production builds with it.
- Local SQLite data is not encrypted at rest.
