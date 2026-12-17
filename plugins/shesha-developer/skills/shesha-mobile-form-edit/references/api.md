# Backend API for mobile forms

Contents: shared with web · mobile deltas · push · read-back · config-mode · entity discovery

A mobile form **is** a Shesha `FormConfiguration`. Every authoring endpoint is the same as for web forms - do not duplicate them here; read [../../shesha-form-edit/references/api.md](../../shesha-form-edit/references/api.md) for: backend-URL resolution, `POST /api/TokenAuth/Authenticate`, `Module/GetAll`, `GetByName` / `Get` / `GetJson` (parse counts), `Create`, `UpdateMarkup`, `ImportJson`, ABP error envelope, and build-JSON-in-Node pitfalls.

Defaults when nothing is supplied: `admin` / `123qwe`. Task-supplied credentials always win.

## Mobile deltas

| Topic | Web | Mobile |
|---|---|---|
| Markup | web tree (flat structure may appear) | nested `{components, formSettings}` only - no `flatStructure` |
| Fetch by the app | `/dynamic/<module>/<form>` in browser | `GET FormConfiguration/GetByName?module=&name=` with header `sha-config-item-mode: latest|live` |
| Visibility of a saved form | draft/ready/live semantics in the admin UI | app in `live` mode only sees **published** (`versionStatus: 3`); `latest` mode sees the newest save |
| Cache | IndexedDB in browser | SQLite on device, 15 min staleness, `cacheMd5` revalidation; `pm clear` between test runs |
| Smoke test | Playwright route | device/emulator (see [verification.md](verification.md)) |
| Backend version | 0.45 line: `GetByName` | 0.46 removed `GetByName`; use the `shesha-developer-0-46` plugin's push path |

## Pushing

Use the bundled script - it creates the form if missing, sets markup, then reads it back:

```bash
node SKILL_ROOT/scripts/push-mobile-form.mjs <form.json> --backend $BASE_URL --token-file $RUN_DIR/access-token
# --dry-run to only check existence; --access 5 for anonymous (pre-login) forms
```

It exits non-zero unless an **independent read-back** shows identical `components`. It reports `versionStatus`; if not `3` tell the user the form is saved but unpublished (invisible to `live`-mode apps). This skill does not publish: the framework's own push script (referenced by its e2e README but absent from the repo) publishes after replacing markup, and no publish endpoint has been verified here. Publish through the Shesha admin's configuration-item publish flow, or push with the app in `latest` mode during development.

Anonymous forms (login/onboarding screens loaded before sign-in): set `formSettings.access: 5` **and** push with `--access 5`, then confirm `result.access === 5` on read-back.

## Entity metadata (for list/details/create forms)

Same endpoints as web, from `shesha-form-edit/references/api.md` section on entity discovery:
- `GET /api/services/app/EntityConfig/GetMainDataList?maxResultCount=500` - find the entity `fullClassName`.
- `GET /api/services/app/Metadata/GetProperties?container=<fullClassName>` - property names (PascalCase `path` -> camelCase `propertyName`), `dataType`, `referenceListName`, `entityType`.
- `GET /api/services/app/Entities/GetAll?entityType=<fullClassName>&maxResultCount=1` - proves rows come back.
- `GET /api/dynamic/<module>/<Entity>/Crud/GetAll?maxResultCount=1` - 400 means the entity is not registered / dynamic CRUD off.

On mobile the **default** loader/submit endpoints come from entity metadata (`apiEndpoints.read|create|update`), so an unregistered entity gives a form that shows params only and cannot submit. Verify with `shesha-developer:fullstack-prereq-checker` before building CRUD forms.

Reference lists: `GET /api/services/app/ReferenceList/GetByName?module=&name=` (items `{item,itemValue,id}`); confirm any `referenceListId` you use exists.
