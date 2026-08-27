# Module Auto-Installer

Resolves the correct compatible version of one or more selected Shesha/Boxfusion NuGet modules, installs them into the right projects, registers them in the DI module tree, and centralizes version management in `Directory.Build.props` — with zero manual dependency wrangling.

## Trigger

Run this after the user selects one or more modules to add to the project — from this skill's [Module Registry Search](../SKILL.md#module-registry-search---domain-entity-reference) results, or from any other module catalog/picker (e.g. `SheshaElmahModule`, `SheshaImportModule`, `SheshaClickatellModule`).

**Not for local in-repo modules.** A module that already lives in the solution as its own project (e.g. under `src/Module/...`) is wired with a `ProjectReference`, not a NuGet `PackageReference` — this flow only applies to published `Shesha.*`/`Boxfusion.*` packages the project doesn't yet consume.

## Step 1 — Capture project context

Read the backend's root `Directory.Build.props` (typically `backend/Directory.Build.props`). Record every pinned version property already defined there — `SheshaVersion` plus any family-specific properties (e.g. `SheshaEnterpriseVersion`). These are the compatibility anchors for every version decision below. A module's package family isn't always obvious from its name — e.g. `Shesha.Ldap` pins against `$(SheshaEnterpriseVersion)`, not `$(SheshaVersion)` — so resolve this from the module's own NuGet dependency graph (Step 2), not from its package-id prefix.

## Step 2 — Authenticate to the private feed

`nuget.shesha.dev` is an Azure DevOps Artifacts feed — anonymous requests to it fail authorization, both for metadata lookups (Step 3) and for the actual `dotnet restore` later (Step 6). It needs a **Personal Access Token (PAT)** with at least `Packaging (Read)` scope, used as the password in HTTP Basic auth (username can be any non-empty string, e.g. `pat`).

1. Look for a PAT already available before asking: a `packageSourceCredentials` entry for `nuget.shesha.dev` in the machine/user `NuGet.Config`, or an environment variable holding one (common names: `SHESHA_NUGET_PAT`, `AZURE_DEVOPS_PAT`, `NUGET_PAT`, `VSS_NUGET_EXTERNAL_FEED_ENDPOINTS`).
2. If none is found, ask the user for a PAT (or where it's stored) rather than guessing — never invent or reuse an unrelated token.
3. **Never write the PAT in plaintext into anything that gets committed** — not `nuget.config` inside the repo, not `Directory.Build.props`, not a `.csproj`, not a scratch file that could get staged. It belongs only in the user/machine-level NuGet config or an environment variable.
4. For the raw metadata queries in Step 3, send it as an HTTP Basic `Authorization` header: base64 of `:{PAT}` (empty username).
5. For the actual restore in Step 6, register the credential against the source once via:
   ```
   dotnet nuget update source nuget.shesha.dev --username pat --password $PAT --store-password-in-clear-text
   ```
   (drop `--store-password-in-clear-text` on Windows if DPAPI encryption is acceptable/expected; keep it for cross-platform/CI agents where DPAPI isn't available.) If the source isn't registered at all yet, use `dotnet nuget add source` with the same credentials instead of `update source`.

## Step 3 — Fetch and cache module metadata

For each selected module, look it up on `nuget.shesha.dev` (authenticated per Step 2) for:
- every published version of the package
- each version's own dependency list — specifically which `Shesha.*` core package(s) it depends on, and at what version
- package id, the module's class/namespace (for the `DependsOn` entry), and any inter-module dependencies (module A requires module B)

**If a module isn't found on `nuget.shesha.dev` at all** (no matching package id, not just no matching version — and not an auth failure, which means Step 2 needs fixing first), fall back to the public feed (`nuget.org`) for that module and fetch the same metadata from there instead. Only fall back per-module when the private feed has nothing for it — don't fall back for a module that exists privately just because the version you want isn't published yet (that's the Step 4 fallback, not this one). Note in the final report which feed each installed module actually came from.

Persist all of this to a scratch file as soon as it's fetched, before any install step runs, so version resolution and conflict analysis have the full picture without re-querying mid-install.

## Step 4 — Resolve the correct version per module

For each selected module, take the **highest version whose own Shesha core dependency exactly matches** the project's pinned `SheshaVersion` (or the relevant family property). If no version matches exactly, fall back to the **latest version whose Shesha dependency is `<=` the project's pinned version** — never pick a module version that requires a *newer* Shesha than the project has. Do not stop for manual review at this step; record that the fallback was used so it shows up in the final report.

## Step 5 — Install into the correct target projects

Determine which existing backend project(s) actually consume the module's types (application services calling into it, domain entities extending/referencing it, etc.) and add a `PackageReference` there. **Always additionally add every selected module to `*.Web.Core`** regardless of where else it's used — the module's class needs to be directly resolvable there because it's about to be listed in `WebCoreModule`'s `DependsOn` attribute (Step 7), and that requires the assembly to be referenced directly in that project, not just transitively through another project.

## Step 6 — Centralize versions in Directory.Build.props

Before adding a new version property, check whether the module's resolved version (Step 4) already matches the value of an existing property (e.g. it lines up with `$(SheshaEnterpriseVersion)` rather than `$(SheshaVersion)`) — if so, **reuse that property**, following the existing convention of grouping modules by version family rather than giving every module its own property. Only add a brand-new property when the module's version doesn't match any existing one.

Then, for each target `.csproj` from Step 5:
- Add `<PackageReference Include="{PackageId}" Version="$({Property})" />` inside the `ItemGroup` that already holds the other Shesha package references (not the general third-party-package group).
- Never hardcode a version string directly on the `PackageReference` — it must always come from the `Directory.Build.props` property.
- If `Directory.Build.props` or the target `.csproj` was concurrently edited elsewhere, merge the property/reference additions in rather than aborting — never drop existing entries.
- If the project has `<RestorePackagesWithLockFile>true</RestorePackagesWithLockFile>`, regenerate its `packages.lock.json` after adding the reference (`dotnet restore --force-evaluate` on that project, using the credentials from Step 2) — otherwise the build fails with a lock-file mismatch or an authorization error.

## Step 7 — Register modules in WebCoreModule

In the project's `*WebCoreModule : AbpModule` class — the one already carrying the big `[DependsOn(...)]` list — add `typeof(<ModuleClassName>)` for every newly installed module to the end of that list, and add the matching `using <Namespace>;` at the top of the file. Preserve every existing entry in its existing order; append only, never reorder or deduplicate what's already there.

```csharp
[DependsOn(
    typeof(SheshaFrameworkModule),
    typeof(SheshaApplicationModule),
    // ...existing entries, unchanged...
    typeof(SheshaElmahModule),      // newly added
    typeof(SheshaClickatellModule)  // newly added
)]
public class XyzWebCoreModule : AbpModule
```

## Report back

After installing, summarize per module: the resolved version, whether it matched exactly or used the `<=` fallback, which project(s) received the `PackageReference`, the `Directory.Build.props` property used (existing or newly added), and the `DependsOn` entry appended.
