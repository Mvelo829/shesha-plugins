# Module Auto-Installer

Resolves the correct compatible version of one or more selected Shesha/Boxfusion NuGet modules, installs them into the right projects, registers them in the DI module tree, and centralizes version management in `Directory.Build.props` — with zero manual dependency wrangling.

## Trigger

Run this after the user selects one or more modules to add to the project — from this skill's [Module Registry Search](../SKILL.md#module-registry-search---domain-entity-reference) results, or from any other module catalog/picker (e.g. `SheshaElmahModule`, `SheshaImportModule`, `SheshaClickatellModule`).

**Not for local in-repo modules.** A module that already lives in the solution as its own project (e.g. under `src/Module/...`) is wired with a `ProjectReference`, not a NuGet `PackageReference` — this flow only applies to published `Shesha.*`/`Boxfusion.*` packages the project doesn't yet consume.

## Step 1 — Capture project context

Read the backend's root `Directory.Build.props` (typically `backend/Directory.Build.props`). Record every pinned version property already defined there — `SheshaVersion` plus any family-specific properties (e.g. `SheshaEnterpriseVersion`). These are the compatibility anchors for every version decision below. A module's package family isn't always obvious from its name — e.g. `Shesha.Ldap` pins against `$(SheshaEnterpriseVersion)`, not `$(SheshaVersion)` — resolve this from the module's real dependency data (Step 2), not from its package-id prefix.

## Step 2 — Get version & dependency data from the Module Registry

The Module Registry already indexed every module's full version and dependency history — use it as the primary source of truth instead of querying NuGet just to enumerate versions:

- If this module was already surfaced by a prior [Module Registry Search](../SKILL.md#module-registry-search---domain-entity-reference) in this session, reuse that response's `versions[]` array for it directly (`versionNumber`, `publishedDate`, `dependencies` per entry) — don't re-fetch what you already have.
- If installing a module that wasn't part of a prior search (picked from some other catalog/picker), call `ModuleInfoSearch/Search` for it by name first to get the same `versions[]`/`dependencies` payload.
- **Only fall back to querying a NuGet feed directly** (Step 3 covers auth) when the registry has no version/dependency data at all for a module — not merely because the exact version you'd prefer isn't listed there; that's the Step 4 fallback, not this one.

## Step 3 — Authenticate to the private feed

`nuget.shesha.dev` is an Azure DevOps Artifacts feed — anonymous requests fail authorization, both for any direct-query fallback from Step 2 and for the actual `dotnet restore` in Step 9. It needs a **Personal Access Token (PAT)** with at least `Packaging (Read)` scope, used as the password in HTTP Basic auth (username can be any non-empty string, e.g. `pat`).

1. Look for a PAT already available before asking: a `packageSourceCredentials` entry for `nuget.shesha.dev` in the machine/user `NuGet.Config`, or an environment variable holding one (common names: `SHESHA_NUGET_PAT`, `AZURE_DEVOPS_PAT`, `NUGET_PAT`, `VSS_NUGET_EXTERNAL_FEED_ENDPOINTS`).
2. If none is found, ask the user for a PAT (or where it's stored) rather than guessing — never invent or reuse an unrelated token.
3. **Never write the PAT in plaintext into anything that gets committed** — not `nuget.config` inside the repo, not `Directory.Build.props`, not a `.csproj`, not a scratch file that could get staged. It belongs only in the user/machine-level NuGet config or an environment variable.
4. For any direct metadata query, send it as an HTTP Basic `Authorization` header: base64 of `:{PAT}` (empty username).
5. For the actual restore in Step 9, register the credential against the source once via:
   ```
   dotnet nuget update source nuget.shesha.dev --username pat --password $PAT --store-password-in-clear-text
   ```
   (drop `--store-password-in-clear-text` on Windows if DPAPI encryption is acceptable/expected; keep it for cross-platform/CI agents where DPAPI isn't available.) If the source isn't registered at all yet, use `dotnet nuget add source` with the same credentials instead of `update source`.

## Step 4 — Resolve the correct version per module

Using the `versions[]`/`dependencies` data from Step 2, take the **highest version whose own Shesha core dependency exactly matches** the project's pinned `SheshaVersion` (or the relevant family property from Step 1). If no version matches exactly, fall back to the **latest version whose Shesha dependency is `<=` the project's pinned version** — never pick a module version that requires a *newer* Shesha than the project has. Do not stop for manual review at this step; record that the fallback was used so it shows up in the final report.

## Step 5 — Determine target projects

Determine which existing backend project(s) actually consume the module's types (application services calling into it, domain entities extending/referencing it, etc.). **Always additionally target `*.Web.Core`** regardless of where else it's used — the module's class needs to be directly resolvable there because it's about to be listed in `WebCoreModule`'s `DependsOn` attribute (Step 8), and that requires the assembly to be referenced directly in that project, not just transitively through another project.

## Step 6 — Pin the resolved version in Directory.Build.props

Before adding a new version property, check whether the module's resolved version (Step 4) already matches the value of an existing property (e.g. it lines up with `$(SheshaEnterpriseVersion)` rather than `$(SheshaVersion)`) — if so, **reuse that property**, following the existing convention of grouping modules by version family rather than giving every module its own property. Only add a brand-new property when the module's version doesn't match any existing one, and merge it in rather than aborting if the file was concurrently edited elsewhere — never drop existing entries.

## Step 7 — Add the dynamic PackageReference to each target .csproj

For each project from Step 5, add `<PackageReference Include="{PackageId}" Version="$({Property})" />` inside the `ItemGroup` that already holds the other Shesha package references (not the general third-party-package group) — referencing the `Directory.Build.props` property from Step 6, never a hardcoded version string. Merge into a concurrently-edited `.csproj` rather than aborting; never drop existing entries.

## Step 8 — Register modules in WebCoreModule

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

## Step 9 — Make sure NuGet.Config has the private feed, then build

Check the solution's `NuGet.Config` (e.g. `backend/.nuget/NuGet.Config`) for a `<packageSources>` entry for `nuget.shesha.dev`:

```xml
<add key="nuget.shesha.dev" value="https://pkgs.dev.azure.com/boxfusion/_packaging/nuget.shesha.dev/nuget/v3/index.json" protocolVersion="3" />
```

If it's missing, add it — merge into the existing `<packageSources>` block, don't replace it or drop other sources (e.g. `nuget.org`, `DevExpress`). If any module fell back to `nuget.org` in Step 2, confirm that source is present too.

Then restore and build the target project(s) (using the Step 3 credentials) to confirm the resolved versions actually restore. If a target project has `<RestorePackagesWithLockFile>true</RestorePackagesWithLockFile>`, this is also where `packages.lock.json` gets regenerated (`dotnet restore --force-evaluate` on that project) — otherwise the build fails with a lock-file mismatch.

## Step 10 — Verify: build and run the whole solution

Per-project restore in Step 9 only proves the new packages resolve — it doesn't prove the solution still holds together. Finish with a full verification pass:

1. Build the **entire backend solution** (not just the target projects) — a bad `DependsOn` entry, a missing `using`, or a version conflict elsewhere in the dependency graph can break projects you didn't directly touch.
2. **Run it** — start the Web.Host project (or use this repo's `run` skill if one is set up) and confirm it actually boots. Module installation is a common source of *runtime* failures a compile can't catch: ABP module dependency-resolution errors, duplicate/conflicting IOC registrations, or a module's `PreInitialize`/`Initialize` throwing because expected configuration is missing.
3. **Fix whatever surfaces** — compile errors, missing usings, `DependsOn` ordering issues, startup exceptions — then rebuild/rerun. Loop until the solution both compiles clean and starts up without error.
4. **Never "fix" an error by undoing Steps 5–8** — don't remove or comment out the `PackageReference` you just added, don't drop the module from `WebCoreModule`'s `DependsOn`, don't revert the `Directory.Build.props` property. That makes the error disappear without actually installing anything, which defeats the entire point of this flow. Diagnose and fix the real cause instead — e.g. a genuine version conflict goes back to Step 4 (pick a different compatible version), a missing config value gets added or flagged to the user, a `DependsOn` ordering issue gets reordered (not deleted). The module must still be installed and registered when this step finishes.
5. Don't report the installation complete until this step passes; if something can't be resolved automatically (e.g. the module genuinely needs configuration only the user can supply), say so explicitly rather than declaring success — and still leave the module installed and registered, flagged as needing that follow-up, rather than removing it.

## Report back

After installing, summarize per module: whether its version data came from the Module Registry or a NuGet fallback query, the resolved version, whether it matched exactly or used the `<=` fallback, which project(s) received the `PackageReference`, the `Directory.Build.props` property used (existing or newly added), the `DependsOn` entry appended, and the final build/run verification result (including any errors that had to be fixed along the way).
