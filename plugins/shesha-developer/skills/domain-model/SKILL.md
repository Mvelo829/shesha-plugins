---
name: domain-model
description: Creates and modifies domain entities, reference lists, and database migrations in Shesha framework .NET applications. IMPORTANT — This skill MUST be invoked BEFORE any manual exploration or planning when the task involves creating, modifying, or implementing domain entities, entity properties, relationships, reference lists, or database migrations. Use when the user asks to create, scaffold, implement, or update the domain layer, domain model, entities, reference lists, or migrations in a Shesha project. Also use when the user asks to create, add, update, or modify a database migration, FluentMigrator migration, schema change, or table alteration — even without mentioning entities. Also use when implementing features from a PRD, specification, or API design that require new or modified entities or database schema changes.
---

# Shesha Domain Model Manager

## When to Use This Skill

- Creating new entities and domain models in a Shesha application
- **Updating existing entities** (adding, removing, or modifying properties)
- Implementing or modifying entity relationships and aggregates
- Adding **generic entity references** (`GenericEntityReference`) for polymorphic associations
- Creating database migrations for new or modified entities
- **Creating or updating standalone database migrations** (FluentMigrator migrations, schema changes, table alterations, column additions/removals) — even when no entity change is involved
- **Creating view-backed (flattened) entities** mapped to database views for read-only querying across joined tables
- Implementing or updating reference lists (code-based and data-based)
- Renaming or refactoring domain model properties

## Key Rules

**Framework-First**: Always leverage Shesha's built-in capabilities before implementing custom solutions. Use existing entities (`Person`, `Organisation`, `Account`, `Address`, `StoredFile`, `OtpAuditItem`, etc.) and the framework's metadata-driven approach. Search the Module Registry (see [Module Registry Search](#module-registry-search---domain-entity-reference) below) before creating new entities.

**Use Framework File Management**: The Shesha framework provides built-in file management via `StoredFile`, `StoredFileVersion`, `IStoredFileService`, and `StoredFileController`. Do NOT create custom file entities, upload/download endpoints, or file storage logic. See [reference/DomainModelling.md](reference/DomainModelling.md) § File and Document Management for patterns and details.

**MANDATORY: Database Migrations for Every Domain Change**
Whenever making changes to domain model entity classes — whether creating new entities, adding/removing/renaming properties, changing relationships, or updating reference lists — you MUST ALWAYS create the corresponding database migration classes. No domain model change is complete without its migration.

**MANDATORY: Accurate Migration Timestamps**
Migration IDs use the format `YYYYMMDDHHmmss` and MUST reflect the **actual current UTC time**. Before creating any migration, run `date -u +"%Y%m%d%H%M%S"` (or `scripts/migration-timestamp.sh`) to get the correct timestamp. Do NOT use placeholder or rounded values — the hour, minute, and second components must be accurate. For multiple migrations in one session, increment the seconds by 1.

**MANDATORY: Offer API-based Reference List Creation for Data-Driven Reference Lists**
When a domain model change introduces a new data-driven reference list property, you MUST ask the user whether they want the reference list created via the **API** (recommended when the backend server is running) or via a **database migration**. If the user chooses the API approach, follow the [reference/ReferenceLists.md](reference/ReferenceLists.md) § Creating Data-Based Reference Lists via API section. Do NOT create migration-based reference list seeding unless the user explicitly requests it.

**MANDATORY: Report Feedback for Every Reference List Operation**
When creating or updating reference lists (via API or migration), you MUST always print clear feedback to the user showing:
- The reference list name and module
- Each item created/updated with its value and display text
- The final status (e.g., "Live") after marking it active
- Any errors encountered

## Reference Documentation

Detailed implementation patterns and examples are in these files — read the relevant ones based on the task:

- [reference/DomainModelling.md](reference/DomainModelling.md) — Entity classes, base classes, attributes, property conventions, generic entity references, file placement
- [reference/DomainService.md](reference/DomainService.md) — Domain service/manager classes
- [reference/ReferenceLists.md](reference/ReferenceLists.md) — Code-based (enum) and data-based reference lists, **including API-based creation**
- [reference/DatabaseMigrations.md](reference/DatabaseMigrations.md) — FluentMigrator migrations, table/column naming, examples
- [reference/ModuleAutoInstaller.md](reference/ModuleAutoInstaller.md) — Resolving compatible versions and installing selected Shesha/Boxfusion NuGet modules (PackageReference, `Directory.Build.props`, `WebCoreModule` `DependsOn`)

## Module Registry Search - Domain Entity Reference

Instead of static local manifest files, existing Shesha/Boxfusion modules, their domain entities, APIs, settings, and reference lists (enums) are discovered live via the **Module Registry**'s semantic search API. It's Pinecone-indexed, so `query` is natural language describing what you're building, not a keyword match — describe the feature/domain, not an entity name.

```
POST https://shesha-moduleregisty-api-test.shesha.app/api/services/ModuleRegistry/ModuleInfoSearch/Search
Content-Type: application/json

{ "query": "{text}", "topK": {n} }
```

No authentication required. Default to `topK=20` so you see the full breadth of candidate modules before asking the user to pick — only go narrower than that for a very specific, unambiguous lookup.

### Calling it

```bash
curl -s -X POST "https://shesha-moduleregisty-api-test.shesha.app/api/services/ModuleRegistry/ModuleInfoSearch/Search" \
  -H "Content-Type: application/json" \
  -d '{"query": "case management with SLA tracking and articles", "topK": 20}' \
  -o /tmp/module-search.json

python3 -c "
import json
with open('/tmp/module-search.json', encoding='utf-8-sig') as f:
    d = json.load(f)
for item in d['result']:
    m = item['module']
    print(f\"{m['moduleManifestName']}  (score={item['score']:.2f})  entities={len(m.get('entities') or [])}\")
"
```

### Response shape

```json
{
  "result": [
    {
      "score": 0.39,
      "module": {
        "moduleManifestName": "Shesha.Core",
        "description": "Human-authored summary of what the module does and what it's for",
        "entities": [
          { "entityName": "X", "namespace": "Full.Namespace", "baseClass": "FullAuditedEntity<Guid>", "isAbstract": false, "properties": [ { "propertyName": "Name", "propertyType": "string" } ] }
        ],
        "apis": [
          { "name": "XCreate", "route": "/api/dynamic/{module}/X/Crud/Create", "httpMethod": "POST", "category": "Crud" }
        ],
        "settings": [ { "name": "SettingName", "description": "..." } ],
        "enums": [ { "enumName": "RefListGender", "values": [ { "name": "Male", "value": 1 }, { "name": "Female", "value": 2 } ] } ],
        "versions": [ { "versionNumber": "5.1.2", "publishedDate": "...", "dependencies": [] } ]
      }
    }
  ],
  "success": true
}
```

Use the top-scoring modules' `entities`/`enums`/`apis`/`settings` to:
- **Identify reusable entities** — extend or reference an existing one (via `namespace` + `entityName`) instead of creating a new one
- **Find correct base classes** — each entity's `baseClass` shows exactly what it extends (including through an abstract intermediate base — `isAbstract: true` marks those; they're informational only, not instantiable)
- **Reuse reference lists** — `enums[].enumName` + `.values[]` gives the exact enum name and members without guessing
- **Understand what's already exposed** — `apis[]` shows whether CRUD or custom endpoints already exist for something similar

### MANDATORY: Let the user pick which modules to reuse before proceeding

Do **not** silently decide for yourself which modules are "relevant" based on score alone — but do filter out noise before showing the list. After running the search:

1. Drop two kinds of rows before presenting: (a) **any test-only module** — judge this by what the module actually is (its name, description, entities), not a fixed keyword list; if it exists to support testing rather than to be reused in a real domain, drop it, **no exception, ever** — not even for core Shesha modules; (b) modules with **weak reasoning** — the Reason you'd write is tenuous/generic, not a real overlap with the query, so the module wouldn't make sense to a reader of the list. **Exception to (b) only**: never drop a core Shesha module (`Shesha`, `Shesha.*`) for weak reasoning alone — keep those even when the match is weak, since they're foundational and worth surfacing. That exception never overrides (a): a Shesha test module is still dropped.
2. Present the remaining modules as a single **markdown table** — not as bullets or prose. Columns: Module, Score, Entities, Enums, What it does, Reason. Keep "What it does" and "Reason" each to a short phrase (≤12 words) so the table stays a table and doesn't wrap into multi-line prose per cell. Reason is *why this specific module matched the query* (e.g. which of its entities/enums/apis names or description text overlap with what's being built) — write it fresh per module relative to the current query, don't just repeat "What it does". Note below the table how many rows were dropped and why (e.g. "N test-only modules and M weak/unrelated matches omitted").
3. Ask the user which of these are relevant to what's being built, using a multi-select question (tick the ones to reuse/reference; none is a valid answer). The options offered **must cover every module row in the table** — none silently left out. The multi-select tool itself caps out at a handful of options per call, so when the table has more rows than one call can hold, issue **multiple multi-select questions back to back** (batches of the table's rows) until every module has appeared in one of them, then combine the picks across batches before continuing.
4. Wait for the user's selection before continuing — do not proceed on an assumed or default selection.
5. Only after the user submits their picks, check whether each picked module is already referenced in this project (`PackageReference` or `ProjectReference`). For any that aren't, run the [Module Auto-Installer](reference/ModuleAutoInstaller.md) before proceeding. Then use the selected modules' `entities`/`enums`/`apis`/`settings` to inform entity design, and resume the rest of the workflow (New Entity / Entity Update) with that context.

If the user ticks nothing, treat that as explicit confirmation that nothing existing is reusable, and proceed to create new entities from scratch.

**Known gaps** (this is a live regex-based scan of each module's own source, not a hand-curated catalog): built-in framework entities that don't follow the standard `FullAuditedEntity<T>`/`AuditedEntity<T>`/etc. inheritance pattern the scanner looks for may not appear even though they exist and are perfectly reusable (e.g. core identity/person-type entities defined deep in framework internals). **Absence from search results is not proof an entity doesn't exist** — if a well-known Shesha entity you'd expect doesn't turn up, say so and check the actual module source (or ask the user) before assuming it needs to be created from scratch, rather than silently duplicating something that already exists.

### Using search results in practice

**Example: reusing a reference list found via search**
```bash
curl -s -X POST "https://shesha-moduleregisty-api-test.shesha.app/api/services/ModuleRegistry/ModuleInfoSearch/Search" \
  -H "Content-Type: application/json" \
  -d '{"query": "core person and organisation entities", "topK": 20}' -o /tmp/core-search.json
```
Real result from `Shesha.Core`: `enums[]` includes `RefListGender` with values `Male` (1), `Female` (2), `NotDisclosed` (3) — confirmed live, so it's safe to reference directly rather than re-declaring it:
```csharp
using Shesha.Domain.Enums;

public class MyEntity : FullAuditedEntity<Guid>
{
    public virtual RefListGender Gender { get; set; }
}
```

**Example: extending an entity found via search** — once search surfaces a candidate (say `entityName: "Case"`, `namespace: "Boxfusion.ServiceManagement.Domain.Cases"`), reference it the same way:
```csharp
using Boxfusion.ServiceManagement.Domain.Cases;

public class MyEntity : FullAuditedEntity<Guid>
{
    public virtual Case RelatedCase { get; set; }
}
```
Always use the exact `namespace`/`entityName` the search result returned — don't guess at a namespace from memory, since module structure changes over time and the registry reflects the current source.

## MANDATORY: Rebuild + restart, THEN test, after every domain model change

A code-first domain change (new/changed entity, property, reflist, migration) is **not live** until
the backend is **rebuilt and restarted** — Shesha applies migrations and seeds `EntityConfig` on
startup. So the sequence is: make the change + migration → **rebuild + restart** → verify.

**Restart correctly — this is the biggest cost/failure sink when improvised:**
- **Ephemeral / shesha-agent sandbox:** if `$SHESHA_AGENT_API_URL` is set, never rebuild or restart
  yourself — trigger and wait for the restart over shesha-agent's own API instead. See the runbook's
  "Ephemeral / shesha-agent sandbox" section below for the exact commands.
- **Never relaunch IIS Express outside Visual Studio** — `hostingModel=InProcess` + `processPath="%LAUNCHER_PATH%"` gives `HTTP 500.0 ANCM in-process` failure. 
- **Headless / CI:** stop the port holder → `dotnet build` the Web.Host → launch `ASPNETCORE_ENVIRONMENT=Development ASPNETCORE_URLS=http://localhost:<port> dotnet <App>.Web.Host.dll` in the background → poll `/swagger/index.html` for 200.
- **A brand-new entity needs TWO boots** — its dynamic CRUD controller registers only on the boot *after* its `EntityConfig` is seeded; poll `…/api/dynamic/<module>/<Entity>/Crud/GetAll` and restart once more if it 404s.
- **Attended / Visual Studio dev:** don't kill VS's host — ask the developer to rebuild + restart in VS (twice for a new entity), then continue.
- Full runbook (shared with the form skill): `shesha-developer/skills/shesha-form-edit/references/backend-restart.md`.

After the restart, you **MUST ALWAYS** run the `test-entity-crud-api` skill to verify that the changes work correctly (it needs the entity live to hit its CRUD endpoints).

## Workflow

Determine the type of change, then follow the appropriate path:

**Creating a new entity?** Follow the New Entity workflow.
**Creating a view-backed (flattened) entity?** Follow the View-Backed Entity workflow.
**Modifying an existing entity?** Follow the Entity Update workflow.

### New Entity Workflow

```
- [ ] Search the Module Registry (`ModuleInfoSearch/Search`) for reusable entities and reference lists
- [ ] Present all returned modules to the user and let them tick which ones are relevant; wait for submission before continuing
- [ ] For file/document properties, use StoredFile (direct property or Owner pattern) — do NOT create custom file entities
- [ ] Create entity class with correct base class, attributes, and properties
- [ ] Create enum-based reference lists if needed (no migration required for these)
- [ ] For data-based reference lists: ask user whether to create via API or migration
      - API (recommended if server is running): see reference/ReferenceLists.md § API section
      - Migration: create FluentMigrator migration with ReferenceListCreate
- [ ] Create database migration for new table(s) and columns
- [ ] Run `/test-entity-crud-api` to verify all CRUD endpoints work
```

### View-Backed Entity Workflow

Use this when creating a read-only entity that flattens data from multiple tables via a database view.

```
- [ ] Read the source entities to understand all properties and their types
- [ ] Check the actual database table columns (via migrations) — do NOT assume columns like TenantId exist
- [ ] Create entity class with:
      - [Table("ModulePrefix_vw_ViewName")] attribute mapping to the view
      - [Entity] attribute with GenerateApplicationService and FriendlyName
      - [ReadonlyProperty] on ALL properties (view is read-only)
      - Nullable types for all flattened properties from joined tables
- [ ] Create database migration with CREATE OR ALTER VIEW using Execute.Sql
      - Use LEFT JOIN for all joined tables
      - Alias columns correctly: Lkp suffix for reference lists, Id suffix for FKs
      - Do NOT include TenantId unless verified to exist on the source table
      - Include audit columns from the primary table only
- [ ] Run `/test-entity-crud-api` to verify the endpoint works
```

See [reference/DomainModelling.md](reference/DomainModelling.md) § View-Backed (Flattened) Entities and [reference/DatabaseMigrations.md](reference/DatabaseMigrations.md) § Creating Database Views for detailed patterns and examples.

### Entity Update Workflow

```
- [ ] Read existing entity class and identify current migration history
- [ ] Make property/relationship changes to the entity class
- [ ] Create enum-based reference lists if needed (no migration required for these)
- [ ] For data-based reference lists: ask user whether to create via API or migration
      - API (recommended if server is running): see reference/ReferenceLists.md § API section
      - Migration: create FluentMigrator migration with ReferenceListCreate
- [ ] Create database migration to alter existing table (add/rename/modify columns)
- [ ] Run `/test-entity-crud-api` to verify all CRUD endpoints still work
```

If tests fail, use the auto-fix capabilities of the test skill or manually resolve the issues, then re-run until all tests pass. The domain model change is **not considered complete** until tests pass.
