#!/usr/bin/env node
// Read-only data check, meant for after a database restore (and safe to run any
// time): document counts, broken references between collections, data written
// by older app versions, and indexes the models expect. It never writes.
//
//   node scripts/checkData.js            (uses MONGODB_URI from the root .env)
//   docker compose exec server node scripts/checkData.js
//
// Exit code 0 = no errors (warnings may be listed), 1 = errors found,
// 2 = could not run (no connection).
const path = require('path');
const fs = require('fs');
require('../config/env');
const mongoose = require('mongoose');
const { normalizePageUrl } = require('../utils/pageUrl');

// [collection, field, target collection, severity, filter]
// REQUIRED: the field must be set (a record without it is invisible in the app)
// error: the record is unreachable or broken without its parent
// warn: a person was deleted (their content is kept by design) or a soft link
const REFERENCES = [
  ['projects', 'organization', 'organizations', 'error'],
  ['workspaces', 'organization', 'organizations', 'error'],
  ['users', 'organization', 'organizations', 'error', { role: { $ne: 'superadmin' } }],
  ['invitations', 'organization', 'organizations', 'error'],
  ['integrations', 'organization', 'organizations', 'error'],
  ['invoices', 'organization', 'organizations', 'warn'],
  ['pins', 'project', 'projects', 'error'],
  ['comments', 'pin', 'pins', 'error'],
  ['versions', 'project', 'projects', 'error'],
  ['projects', 'workspace', 'workspaces', 'warn'],
  ['projects', 'owner', 'users', 'warn'],
  ['pins', 'createdBy', 'users', 'warn'],
  ['pins', 'assignee', 'users', 'warn'],
  ['pins', 'version', 'versions', 'warn'],
  ['comments', 'author', 'users', 'warn'],
  ['comments', 'parentComment', 'comments', 'warn'],
];

const REQUIRED = new Set(['projects.organization', 'workspaces.organization', 'pins.project', 'comments.pin', 'versions.project']);

async function orphanCount(db, [coll, field, target, , filter = {}]) {
  const res = await db.collection(coll).aggregate([
    { $match: { ...filter, [field]: { $ne: null } } },
    { $lookup: { from: target, localField: field, foreignField: '_id', as: '_t', pipeline: [{ $project: { _id: 1 } }] } },
    { $match: { _t: { $size: 0 } } },
    { $count: 'n' },
  ]).toArray();
  return res[0]?.n || 0;
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) { console.error('MONGODB_URI is not set'); process.exit(2); }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  } catch (err) {
    console.error(`Cannot connect to MongoDB: ${err.message}`);
    process.exit(2);
  }
  const db = mongoose.connection.db;
  let errors = 0;
  let warnings = 0;
  const problem = (level, msg) => {
    if (level === 'error') errors += 1; else warnings += 1;
    console.log(`  ${level === 'error' ? 'ERROR' : 'warn '}  ${msg}`);
  };

  console.log(`Database: ${db.databaseName}\n\nCollections`);
  const names = (await db.listCollections({ type: 'collection' }).toArray())
    .map((c) => c.name).filter((n) => !n.startsWith('system.')).sort();
  for (const n of names) {
    console.log(`  ${n.padEnd(24)} ${String(await db.collection(n).countDocuments()).padStart(8)}`);
  }

  console.log('\nReferences');
  for (const ref of REFERENCES) {
    const [coll, field, target, level] = ref;
    if (!names.includes(coll)) continue;
    const n = await orphanCount(db, ref);
    if (n) problem(level, `${n} ${coll}.${field} point to a missing ${target} record`);
    if (REQUIRED.has(`${coll}.${field}`)) {
      const unset = await db.collection(coll).countDocuments({ [field]: null });
      if (unset) problem('error', `${unset} ${coll} have no ${field} (older data): nobody can see them in the app`);
    }
  }

  console.log('\nOlder data formats');
  if (names.includes('projects')) {
    const noType = await db.collection('projects').countDocuments({ projectType: { $exists: false } });
    if (noType) problem('warn', `${noType} projects have no projectType (read as "website")`);
  }
  if (names.includes('pins')) {
    let oldUrls = 0;
    for await (const p of db.collection('pins').find({ pageUrl: /^https?:\/\//i }, { projection: { pageUrl: 1 } })) {
      if (normalizePageUrl(p.pageUrl) !== p.pageUrl) oldUrls += 1;
    }
    if (oldUrls) problem('warn', `${oldUrls} pins have a page URL in the older form (trailing slash, #hash or tracking query); the app matches them`);
  }

  console.log('\nIndexes (created by the API at startup when missing)');
  const modelsDir = path.join(__dirname, '..', 'models');
  fs.readdirSync(modelsDir).filter((f) => f.endsWith('.js')).forEach((f) => require(path.join(modelsDir, f)));
  for (const name of mongoose.modelNames().sort()) {
    const model = mongoose.model(name);
    if (!names.includes(model.collection.collectionName)) continue;
    try {
      const diff = await model.diffIndexes();
      if (diff.toCreate.length) problem('warn', `${model.collection.collectionName}: ${diff.toCreate.length} index(es) not built yet`);
    } catch (err) {
      problem('warn', `${model.collection.collectionName}: could not compare indexes (${err.message})`);
    }
  }

  console.log(`\n${errors ? `${errors} error(s)` : 'No errors'}, ${warnings} warning(s).`);
  await mongoose.disconnect();
  process.exit(errors ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
