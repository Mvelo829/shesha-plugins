#!/usr/bin/env node
/* validate-mobile-form.cjs - static validator for Shesha MOBILE form markup.
 *
 * Usage: node validate-mobile-form.cjs <form.json|-> [--index <components-index.json>] [--json] [--strict]
 *   <form.json>  import-file shape ({module,name,markup:{...}}) or bare markup ({components,formSettings})
 *   --strict     treat warnings as errors
 *   --json       machine-readable output
 * Exit: 0 ok (warnings allowed) / 1 errors - do NOT push / 2 usage or unreadable input.
 *
 * Every rule maps to a documented behaviour of the mobile runtime (packages/designer/src); see
 * shesha-mobile-form-edit/references/*.md. Add a rule only with the doc line that justifies it.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : undefined; };
const has = (n) => argv.includes('--' + n);
const file = argv.find((a, i) => (!a.startsWith('--') && !['--index'].includes(argv[i - 1])) || a === '-');
if (!file) { console.error('usage: node validate-mobile-form.cjs <form.json|-> [--index p] [--json] [--strict]'); process.exit(2); }

let raw;
try { raw = file === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(file, 'utf8'); }
catch (e) { console.error('cannot read input: ' + e.message); process.exit(2); }
let doc;
try { doc = JSON.parse(raw.replace(/^﻿/, '')); } catch (e) { console.error('not valid JSON: ' + e.message); process.exit(2); }

const indexPath = flag('index') || path.join(__dirname, '..', 'assets', 'components-index.json');
let index = null;
try { index = JSON.parse(fs.readFileSync(indexPath, 'utf8')); } catch { /* handled below */ }

const findings = [];
const add = (level, rule, where, msg) => findings.push({ level, rule, where, msg });
const err = (r, w, m) => add('error', r, w, m);
const warn = (r, w, m) => add('warn', r, w, m);

if (!index) warn('V0', 'index', `component index not found at ${indexPath}; type and prop checks skipped`);

let markup = doc.markup !== undefined ? doc.markup : doc;
if (typeof markup === 'string') { try { markup = JSON.parse(markup); } catch { err('V1', 'markup', 'markup string is not valid JSON'); } }
if (!markup || typeof markup !== 'object') { finish(); }

if (markup.allComponents || markup.componentRelations || markup.flatStructure) {
  err('V1', 'markup', 'flat web format (allComponents/componentRelations/flatStructure) - mobile reads only the nested components tree');
}
if (!Array.isArray(markup.components)) { err('V1', 'markup.components', 'components[] array missing'); finish(); }
const fs_ = markup.formSettings;
if (!fs_ || typeof fs_ !== 'object') warn('V1', 'markup.formSettings', 'formSettings missing (seeds always include it)');

const comps = (index && index.components) || {};
const aliases = (index && index.typeAliases) || {};
const baseProps = new Set((index && index.baseProps) || []);
const nodes = []; // {node, path, parentExpected, ancestors[]}

// ---- walk -----------------------------------------------------------------
function walkList(list, parentId, p, anc, inSlotTab) {
  if (!Array.isArray(list)) return;
  list.forEach((n, i) => walk(n, parentId, `${p}[${i}]`, anc, inSlotTab));
}
function walk(n, parentId, p, anc, inTab) {
  if (!n || typeof n !== 'object') { err('V3', p, 'component is not an object'); return; }
  nodes.push({ n, p, parentId, anc, inTab });
  const nextAnc = anc.concat(n.type);
  walkList(n.components, n.id, `${p}.components`, nextAnc, inTab);
  if (Array.isArray(n.columns)) n.columns.forEach((c, i) => walkList(c && c.components, c && c.id, `${p}.columns[${i}].components`, nextAnc, inTab));
  if (Array.isArray(n.tabs)) n.tabs.forEach((t, i) => walkList(t && t.components, t && t.id, `${p}.tabs[${i}].components`, nextAnc, true));
  if (Array.isArray(n.steps)) n.steps.forEach((s, i) => walkList(s && s.components, s && s.id, `${p}.steps[${i}].components`, nextAnc, true));
  for (const slot of ['header', 'content', 'customHeader']) {
    if (n[slot] && Array.isArray(n[slot].components)) walkList(n[slot].components, n[slot].id, `${p}.${slot}.components`, nextAnc, inTab);
  }
}
walkList(markup.components, 'root', 'components', [], false);

// ---- script helpers ---------------------------------------------------------
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
function checkScript(code, where, opts) {
  opts = opts || {};
  if (typeof code !== 'string' || !code.trim()) return;
  let src = code;
  if (opts.action && src.includes('{{')) {
    warn('V8', where, 'Execute Script text is Mustache-rendered before running; "{{" in JS will be interpolated');
  }
  if (opts.sync && /\bawait\b/.test(src)) err('V9', where, 'await in a property expression yields a pending Promise (always truthy) - component stays hidden/disabled');
  try { new AsyncFunction(src); } catch (e) { err('V8', where, 'script does not parse: ' + e.message); }
  if (/\bform\s*\.\s*formArguments\b/.test(src)) err('V9', where, 'form.formArguments is disabled on mobile - use pageContext.routeParams or data');
  if (/\bform\s*\.\s*defaultApiEndpoints\b/.test(src)) err('V9', where, 'form.defaultApiEndpoints does not exist on mobile - return explicit URLs');
  if (/\bapplication\s*\.\s*(entities|database|settings)\b/.test(src)) err('V9', where, 'application.entities/database/settings throw on mobile - use http');
  if (/\bapplication\s*\.\s*hasPermission\b|\bapplication\s*\.\s*message\b/.test(src)) warn('V9', where, 'application.hasPermission / application.message are not on the global application - use user.grantedPermissions / message.*');
  if (/\bform\s*\.\s*submit\s*\(/.test(src)) err('V9', where, 'form.submit() does not exist on mobile - use the shesha.form Submit action');
  if (/\bconsole\s*\.\s*log\b/.test(src)) warn('V8', where, 'console.log left in script');
}

const SCRIPT_PROPS = new Set(['style', 'customEnabled', 'onChangeCustom', 'onFocusCustom', 'onBlurCustom', 'onSelectCustom', 'onFileChanged',
  'onCreated', 'onUpdated', 'labelCustomJs', 'incomeCustomJs', 'outcomeCustomJs', 'textStyle', 'arrowIconStyle', 'dropDownContainerStyle',
  'valueStyle', 'titleStyle', 'containerStyle', 'innerContainerStyle', 'wrapperStyle', 'formIdExpression']);
const SYNC_PROPS = new Set(['style', 'customEnabled', 'valueStyle', 'titleStyle', 'containerStyle', 'innerContainerStyle', 'wrapperStyle', 'textStyle']);

// ---- action configs -----------------------------------------------------------
const OWNERS_OK = new Set(['shesha.common', 'shesha.form', 'shesha.workflow', 'workflows']);
const COMMON = new Set(['Navigate', 'Show Confirmation Dialog', 'Show Dialog', 'Close Dialog', 'Execute Script', 'API Call', 'Sign In', 'Show Message']);
const FORM = new Set(['Submit', 'Validate', 'Refresh', 'Reset', 'Start Edit', 'Cancel Edit']);
const WORKFLOW = new Set(['Start Workflow', 'Complete User Task', 'Save User Task', 'Suspend Workflow', 'Resume Workflow', 'Cancel Workflow']);
const NOT_IMPL = new Set(['Refresh list items', 'Save list items', 'Add list items']);
const compIds = new Set(nodes.map((x) => x.n.id));
let hasSubmitAction = false;

function checkAction(a, where) {
  if (!a || typeof a !== 'object') return;
  if (a.actionOwner || a.actionName) {
    if (a._type !== 'action-config') warn('V12', where, 'action configuration missing "_type":"action-config"');
    const o = a.actionOwner, nme = a.actionName;
    if (!o || !nme) err('V12', where, 'action needs both actionOwner and actionName (otherwise it is a silent no-op)');
    else if (o === 'shesha.configurationFramework' || NOT_IMPL.has(nme)) err('V12', where, `"${o}/${nme}" is declared but not implemented on mobile (silently ignored)`);
    else if (o === 'shesha.common' && !COMMON.has(nme)) err('V12', where, `unknown shesha.common action "${nme}" (silent no-op). Known: ${[...COMMON].join(', ')}`);
    else if (o === 'shesha.form' && !FORM.has(nme)) err('V12', where, `unknown shesha.form action "${nme}" (silent no-op). Known: ${[...FORM].join(', ')}`);
    else if ((o === 'shesha.workflow' || o === 'workflows') && !WORKFLOW.has(nme)) warn('V12', where, `unrecognised workflow action "${nme}"`);
    else if (!OWNERS_OK.has(o) && !compIds.has(o)) warn('V12', where, `actionOwner "${o}" is neither a known owner nor a component id in this form`);
    if (o === 'shesha.form' && nme === 'Submit') hasSubmitAction = true;
    if (o === 'shesha.common' && nme === 'Navigate') {
      const args = a.actionArguments || {};
      if (args.navigationType === 'form' && !(args.formId && args.formId.name)) err('V12', where, 'Navigate to a form needs actionArguments.formId {module,name}');
      if (a.onFail && a.onSuccess) warn('V12', where, 'Navigate fires BOTH onSuccess and onFail - do not rely on them being exclusive');
    }
    if (o === 'shesha.common' && nme === 'Execute Script') checkScript(a.actionArguments && a.actionArguments.expression, where + '.actionArguments.expression', { action: true });
    if (o === 'shesha.common' && nme === 'Show Dialog' && !(a.actionArguments && a.actionArguments.formId && a.actionArguments.formId.name)) err('V12', where, 'Show Dialog needs actionArguments.formId {module,name}');
  }
  if (a.onSuccess) checkAction(a.onSuccess, where + '.onSuccess');
  if (a.onFail) checkAction(a.onFail, where + '.onFail');
}

// ---- per-node rules -------------------------------------------------------------
const seenIds = new Map();
const seenProps = new Map();
for (const { n, p, parentId, anc, inTab } of nodes) {
  const where = `${p} (${n.type || '?'}${n.id ? ' ' + n.id : ''})`;

  // identity / nesting
  if (!n.id) err('V3', where, 'missing id');
  else if (seenIds.has(n.id)) err('V3', where, `duplicate id (also ${seenIds.get(n.id)})`);
  else seenIds.set(n.id, p);
  if (n.parentId !== parentId) err('V4', where, `parentId is ${JSON.stringify(n.parentId)} but must be ${JSON.stringify(parentId)} (run stamp-tree.mjs --write)`);

  // type
  const t = n.type;
  if (!t) { err('V2', where, 'missing type'); continue; }
  if (index) {
    if (!comps[t]) {
      if (Object.prototype.hasOwnProperty.call(aliases, t)) {
        err('V2', where, aliases[t] ? `type "${t}" is not registered on mobile (renders nothing) - use "${aliases[t]}"` : `type "${t}" has no mobile equivalent (renders nothing)`);
      } else err('V2', where, `type "${t}" is not a registered mobile component (renders nothing)`);
    } else {
      const c = comps[t];
      if (c.requiresAncestor && !anc.includes(c.requiresAncestor)) err('V5', where, `${t} must be inside a ${c.requiresAncestor} (renders empty otherwise)`);
      if (typeof n.version === 'number' && typeof c.version === 'number' && n.version !== c.version) warn('V6', where, `version ${n.version} differs from index ${c.version} - keep it equal to the live value`);
      const known = new Set([...(c.props || []), ...baseProps]);
      if (known.size > baseProps.size) {
        for (const k of Object.keys(n)) {
          if (!known.has(k)) warn('V7', where, `property "${k}" is not in the index for ${t} (may be ignored)`);
        }
      }
    }
  }
  if (n.version === undefined) warn('V6', where, 'no version (keep it pinned to the live value)');
  else if (!Number.isInteger(n.version)) err('V6', where, 'version must be an integer');

  // dead / wrong properties
  if (n.customVisibility !== undefined) err('V10', where, 'customVisibility is never read on mobile - use hidden {"_mode":"code","_code":"return ...;","_value":false}');
  if (n.hidden && typeof n.hidden === 'object') {
    if (n.hidden._mode === 'code') { if (!n.hidden._code) warn('V10', where, 'hidden wrapper in code mode has no _code'); else checkScript(n.hidden._code, where + '.hidden._code', { sync: true }); }
  }
  if (t === 'checkbox' && n.title !== undefined && n.label === undefined) warn('V10', where, 'checkbox text comes from label; title is ignored');
  if (t === 'tileMenu' && n.size === 'medium') warn('V10', where, 'tileMenu size "medium" is not valid (small|middle|large)');
  if (t === 'statusTag' && n.mappings !== undefined && typeof n.mappings !== 'string') err('V10', where, 'statusTag.mappings must be a JSON string, not an object');
  if (t === 'textField' && n.initialValue) warn('V10', where, 'textField.initialValue always overrides what the user types - use for read-only/computed fields only');

  // binding
  if (n.propertyName && n.componentName && n.propertyName !== n.componentName) {
    (n.validate && Object.keys(n.validate).length ? err : warn)('V11', where, `componentName "${n.componentName}" != propertyName "${n.propertyName}" (validation is keyed by componentName and will not match)`);
  }
  if (n.propertyName && comps[t] && ['input', 'data'].includes(comps[t].kind)) {
    if (seenProps.has(n.propertyName)) warn('V11', where, `propertyName "${n.propertyName}" also used at ${seenProps.get(n.propertyName)} (testIDs and binding collide)`);
    else seenProps.set(n.propertyName, p);
  }
  if (n.context && !['pageContext', 'page', 'appContext', 'app', 'application', 'formContext', 'form'].includes(n.context)) {
    err('V11', where, `context "${n.context}" is unsupported on mobile - the write is dropped`);
  }
  if (t === 'dropdown' && n.propertyName && !n.useRawValues) warn('V13', where, 'dropdown without useRawValues:true stores the whole option object {id,label,value}; set it for id/enum/reference-list fields');
  if (inTab && n.validate && n.validate.required) warn('V14', where, 'required validation inside tabs/wizard is skipped by Submit/Validate - keep must-block fields outside, or recheck in a script');

  // scripts and style
  if (n.style !== undefined && typeof n.style !== 'string') err('V15', where, 'style must be a code string returning an RN style object (e.g. "return { gap: 8 };")');
  for (const k of Object.keys(n)) {
    if (SCRIPT_PROPS.has(k) && typeof n[k] === 'string') checkScript(n[k], `${where}.${k}`, { sync: SYNC_PROPS.has(k) });
  }
  for (const tier of ['mobile', 'tablet', 'desktop']) {
    if (n[tier] && typeof n[tier].style === 'string') checkScript(n[tier].style, `${where}.${tier}.style`, { sync: true });
  }

  // actions
  for (const k of ['actionConfiguration', 'dblClickActionConfiguration', 'onRowClick', 'onOkAction', 'onCancelAction', 'onSlotClick', 'onViewChange']) {
    if (n[k]) checkAction(n[k], `${where}.${k}`);
  }
  if (Array.isArray(n.items)) {
    n.items.forEach((it, i) => {
      if (!it || typeof it !== 'object') return;
      const iw = `${where}.items[${i}]`;
      if (['buttonGroup', 'toolbar', 'tileMenu'].includes(t)) {
        if (!it.name) warn('V12', iw, 'item has no name (name is the testID and setLoading handle)');
        if (!it.itemType) warn('V12', iw, 'item has no itemType (seeds use "item")');
      }
      if (it.actionConfiguration) checkAction(it.actionConfiguration, iw + '.actionConfiguration');
      (it.childItems || []).forEach((c, j) => c && c.actionConfiguration && checkAction(c.actionConfiguration, `${iw}.childItems[${j}].actionConfiguration`));
    });
  }
  if (t === 'buttonGroup' && n.isInline === undefined) warn('V12', where, 'buttonGroup.isInline is unset (seeds use true)');
  if (t === 'wizard' && Array.isArray(n.steps)) n.steps.forEach((s, i) => ['beforeNext', 'afterNext', 'beforeBack', 'afterBack', 'beforeDone', 'afterDone', 'beforeCancel', 'afterCancel'].forEach((k) => s && s[k + 'ActionConfiguration'] && checkAction(s[k + 'ActionConfiguration'], `${where}.steps[${i}].${k}ActionConfiguration`)));

  // list wiring
  if (t === 'datalist') {
    const fid = n.formId;
    if ((n.formSelectionMode || 'name') === 'name' && !(fid && fid.name)) err('V16', where, 'datalist needs formId {name,module} (row template form) when formSelectionMode is "name"');
    if (fid && fid.name && !fid.module) warn('V16', where, 'datalist.formId has no module');
  }
  if (t === 'datatableContext') {
    if (!n.sourceType) err('V16', where, 'datatableContext.sourceType is required (Entity|Url|Form)');
    if (n.sourceType === 'Entity' && !n.entityType) err('V16', where, 'sourceType Entity needs entityType (full class name)');
    if (n.sourceType === 'Url' && !n.endpoint) err('V16', where, 'sourceType Url needs endpoint');
  }
  if (t === 'subForm' && !(n.formId && n.formId.name)) err('V16', where, 'subForm needs formId {name,module}');
  if ((t === 'dropdown' || t === 'radio') && n.dataSourceType === 'referenceList' && !(n.referenceListId && n.referenceListId.name)) err('V16', where, 'referenceList source needs referenceListId {module,name}');
  if (t === 'tabs' && n.position && !['top', 'bottom'].includes(n.position)) err('V16', where, 'tabs position supports only top|bottom on mobile');
}

// ---- formSettings ------------------------------------------------------------------
if (fs_ && typeof fs_ === 'object') {
  for (const k of ['onBeforeDataLoad', 'onAfterDataLoad', 'onValuesUpdate', 'onPrepareSubmitData', 'onBeforeSubmit', 'onSubmitSuccess', 'onSubmitFailed']) {
    if (typeof fs_[k] === 'string') checkScript(fs_[k], `formSettings.${k}`);
  }
  for (const k of ['onInitialized', 'onDataLoaded', 'onUpdate']) if (fs_[k]) warn('V17', `formSettings.${k}`, `${k} is never wired on mobile`);
  if (fs_.dataLoaderType === 'gql' && !fs_.modelType && !(fs_.dataLoadersSettings && fs_.dataLoadersSettings.gql && ['static', 'dynamic'].includes(fs_.dataLoadersSettings.gql.endpointType))) {
    err('V17', 'formSettings', 'dataLoaderType "gql" with the default endpoint needs formSettings.modelType (entity class name)');
  }
  if (fs_.dataLoaderType === 'custom' && !(fs_.dataLoadersSettings && fs_.dataLoadersSettings.custom && fs_.dataLoadersSettings.custom.onDataLoad)) err('V17', 'formSettings', 'dataLoaderType "custom" needs dataLoadersSettings.custom.onDataLoad');
  const gqlDyn = fs_.dataSubmittersSettings && fs_.dataSubmittersSettings.gql;
  if (hasSubmitAction && fs_.dataSubmitterType !== 'custom' && !gqlDyn) err('V18', 'formSettings', 'form has a Submit action but no dataSubmittersSettings.gql (submit logs "Please specify data submitter settings." and does nothing)');
  if (hasSubmitAction && fs_.dataSubmitterType !== 'gql' && fs_.dataSubmitterType !== 'custom') warn('V18', 'formSettings', `Submit action present but dataSubmitterType is "${fs_.dataSubmitterType}" (expected "gql")`);
  const dyn = gqlDyn && gqlDyn.dynamicEndpoint;
  if (typeof dyn === 'string') checkScript(dyn, 'formSettings.dataSubmittersSettings.gql.dynamicEndpoint');
  if (fs_.onPrepareSubmitData && !/\breturn\b/.test(fs_.onPrepareSubmitData)) err('V18', 'formSettings.onPrepareSubmitData', 'must return the payload (omitting return sends an empty payload)');
}

// ---- record-level -------------------------------------------------------------------
if (doc.markup !== undefined) {
  if (!doc.name) warn('V19', 'record', 'no name');
  if (!doc.module) warn('V19', 'record', 'no module');
  if (doc.name && !doc.name.includes('__') && !/^mobile-|^_mobile-/.test(doc.name)) warn('V19', 'record.name', 'mobile-only forms are conventionally prefixed "mobile-"');
  if (!doc.label) warn('V19', 'record.label', 'label is the screen title - set it');
}

finish();

function finish() {
  const errors = findings.filter((f) => f.level === 'error');
  const warns = findings.filter((f) => f.level === 'warn');
  const failed = errors.length > 0 || (has('strict') && warns.length > 0);
  if (has('json')) {
    console.log(JSON.stringify({ ok: !failed, errors: errors.length, warnings: warns.length, findings, componentsChecked: nodes.length }, null, 2));
  } else {
    for (const f of findings) console.log(`[${f.level === 'error' ? 'ERROR' : 'warn '} ${f.rule}] ${f.where}: ${f.msg}`);
    console.log(`${nodes.length} component(s) checked; ${errors.length} error(s), ${warns.length} warning(s)${failed ? ' - BLOCKED, do not push' : ' - OK'}`);
  }
  process.exit(failed ? 1 : 0);
}
