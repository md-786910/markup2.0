// The first workspace of an organization used to be called "General" whatever
// name was typed at sign-up. Gives those the organization's name, where it is
// the organization's only workspace. Runs once per database (marker in the
// `migrations` collection), so a workspace someone names "General" later stays.
const mongoose = require('mongoose');
const Workspace = require('../models/Workspace');
const Organization = require('../models/Organization');
const { DEFAULT_WORKSPACE_NAME, defaultWorkspaceName } = require('./workspaces');

const MARKER = 'name-default-workspaces';

async function nameDefaultWorkspaces() {
  const migrations = mongoose.connection.collection('migrations');
  if (await migrations.findOne({ _id: MARKER })) return 0;

  let renamed = 0;
  const cursor = Workspace.find({ isDefault: true, name: DEFAULT_WORKSPACE_NAME }).select('organization').lean().cursor();
  for await (const ws of cursor) {
    if (await Workspace.exists({ organization: ws.organization, _id: { $ne: ws._id } })) continue;
    const org = await Organization.findById(ws.organization).select('name').lean();
    const name = defaultWorkspaceName(org?.name);
    if (name === DEFAULT_WORKSPACE_NAME) continue;
    // Still "General": a rename made in the meantime wins
    const res = await Workspace.updateOne({ _id: ws._id, name: DEFAULT_WORKSPACE_NAME }, { $set: { name } });
    renamed += res.modifiedCount;
  }
  // Upsert: several workers may finish at the same time
  await migrations.updateOne({ _id: MARKER }, { $setOnInsert: { doneAt: new Date(), renamed } }, { upsert: true });
  if (renamed) console.log(`[migrate] named ${renamed} default workspace(s) after their organization`);
  return renamed;
}

module.exports = { nameDefaultWorkspaces };
