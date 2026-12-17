#!/usr/bin/env node
// stamp-tree.mjs - repair ids and parentIds in a mobile form markup tree.
//
// Usage: node stamp-tree.mjs <form.json> [--write]
//
// Accepts either the import-file shape ({ module, name, markup:{components,formSettings} })
// or a bare markup ({ components, formSettings }). Without --write it only reports.
//
// Rules (see references/markup-structure.md section 5):
//   top-level component                  parentId = "root"
//   container / datatableContext /...    children in components[]        parentId = container id
//   columns                              columns[].components[]          parentId = column id
//   tabs                                 tabs[].components[]             parentId = tab id
//   wizard                               steps[].components[]            parentId = step id
//   collapsiblePanel                     header|content|customHeader     parentId = slot id
// Missing ids are generated with crypto.randomUUID(). Button items (items[]) are not components
// and are left alone. Exit: 0 ok / fixed, 1 problems remain, 2 usage error.

import fs from 'node:fs';
import crypto from 'node:crypto';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const write = args.includes('--write');
if (!file) {
  console.error('usage: node stamp-tree.mjs <form.json> [--write]');
  process.exit(2);
}

let raw;
try {
  raw = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
} catch (e) {
  console.error(`cannot read ${file}: ${e.message}`);
  process.exit(2);
}
let doc;
try {
  doc = JSON.parse(raw);
} catch (e) {
  console.error(`not valid JSON: ${e.message}`);
  process.exit(2);
}

let markup = doc.markup ?? doc;
if (typeof markup === 'string') {
  try {
    markup = JSON.parse(markup);
    doc.markup = markup;
  } catch (e) {
    console.error(`markup string is not valid JSON: ${e.message}`);
    process.exit(2);
  }
}
if (!Array.isArray(markup.components)) {
  console.error('no components[] array found - is this the flat web format? Mobile needs the nested tree.');
  process.exit(2);
}

const fixes = [];
const seen = new Map();

function ensureId(node, path) {
  if (!node.id) {
    node.id = crypto.randomUUID();
    fixes.push(`${path}: generated id ${node.id}`);
  }
  return node.id;
}

function setParent(node, parentId, path) {
  if (node.parentId !== parentId) {
    fixes.push(`${path} (${node.type ?? 'slot'} ${node.id}): parentId ${JSON.stringify(node.parentId)} -> ${JSON.stringify(parentId)}`);
    node.parentId = parentId;
  }
}

function walkList(list, parentId, path) {
  if (!Array.isArray(list)) return;
  list.forEach((node, i) => walkNode(node, parentId, `${path}[${i}]`));
}

function walkNode(node, parentId, path) {
  if (!node || typeof node !== 'object') return;
  const id = ensureId(node, path);
  if (seen.has(id)) fixes.push(`${path}: DUPLICATE id ${id} (also at ${seen.get(id)}) - needs manual fix`);
  else seen.set(id, path);
  setParent(node, parentId, path);

  walkList(node.components, id, `${path}.components`);

  if (Array.isArray(node.columns)) {
    node.columns.forEach((col, i) => {
      const cid = ensureId(col, `${path}.columns[${i}]`);
      walkList(col.components, cid, `${path}.columns[${i}].components`);
    });
  }
  if (Array.isArray(node.tabs)) {
    node.tabs.forEach((tab, i) => {
      const tid = ensureId(tab, `${path}.tabs[${i}]`);
      if (!tab.key) { tab.key = tid; fixes.push(`${path}.tabs[${i}]: key set to id`); }
      walkList(tab.components, tid, `${path}.tabs[${i}].components`);
    });
  }
  if (Array.isArray(node.steps)) {
    node.steps.forEach((step, i) => {
      const sid = ensureId(step, `${path}.steps[${i}]`);
      walkList(step.components, sid, `${path}.steps[${i}].components`);
    });
  }
  for (const slot of ['header', 'content', 'customHeader']) {
    if (node[slot] && typeof node[slot] === 'object' && Array.isArray(node[slot].components)) {
      const sid = ensureId(node[slot], `${path}.${slot}`);
      walkList(node[slot].components, sid, `${path}.${slot}.components`);
    }
  }
}

walkList(markup.components, 'root', 'components');

const dupes = fixes.filter((f) => f.includes('DUPLICATE'));
for (const f of fixes) console.log(f);
console.log(`${fixes.length} change(s)${write ? '' : ' (dry run - pass --write to apply)'}; ${seen.size} component(s) walked`);

if (write && fixes.length) {
  fs.writeFileSync(file, JSON.stringify(doc, null, 2) + '\n', 'utf8');
  console.log(`wrote ${file}`);
}
process.exit(dupes.length ? 1 : 0);
