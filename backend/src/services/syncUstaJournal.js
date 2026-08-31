const Apartment = require('../models/Apartment');
const Project = require('../models/Project');
const WorkJournalRow = require('../models/WorkJournalRow');
const WorkJournalZoneAssign = require('../models/WorkJournalZoneAssign');
const { assignedBlockIds } = require('../utils/blockScope');
const { listProjectFloorNumbers } = require('../utils/floors');

function idList(value) {
  return (value || []).map((b) => String(b._id || b)).filter(Boolean);
}

async function assignIfEmpty({ tenantId, projectId, zone, floorNumber, ustaId, apts = [] }) {
  const filter = { tenantId, projectId, zone, floorNumber };
  const current = await WorkJournalZoneAssign.findOne(filter).select('seniorUstaId').lean();
  if (current?.seniorUstaId) return;

  await WorkJournalZoneAssign.findOneAndUpdate(
    filter,
    { $set: { tenantId, projectId, zone, floorNumber, seniorUstaId: ustaId } },
    { upsert: true, setDefaultsOnInsert: true },
  );

  if (zone !== 'ichki') return;
  for (const apt of apts) {
    const row = await WorkJournalRow.findOne({ tenantId, apartmentId: apt._id }).select('seniorUstaId').lean();
    if (row?.seniorUstaId) continue;
    await WorkJournalRow.findOneAndUpdate(
      { tenantId, apartmentId: apt._id },
      { $set: { tenantId, projectId, apartmentId: apt._id, seniorUstaId: ustaId } },
      { upsert: true, setDefaultsOnInsert: true },
    );
  }
}

async function applyUstaToEmptyFloors(tenantId, projectId, ustaId) {
  const project = await Project.findOne({ _id: projectId, tenantId }).lean();
  if (!project) return;

  const apts = await Apartment.find({ tenantId, projectId }).select('_id floor').lean();
  const aptFloors = [...new Set(apts.map((a) => a.floor).filter((n) => Number.isFinite(n)))];
  const listed = listProjectFloorNumbers(project);
  const floors = listed.length
    ? listed.filter((f) => aptFloors.includes(f))
    : aptFloors.sort((a, b) => a - b);

  for (const zone of ['ichki', 'tashqi']) {
    for (const floor of floors) {
      await assignIfEmpty({
        tenantId,
        projectId,
        zone,
        floorNumber: floor,
        ustaId,
        apts: apts.filter((a) => a.floor === floor),
      });
    }
  }

  await assignIfEmpty({
    tenantId,
    projectId,
    zone: 'koridor',
    floorNumber: null,
    ustaId,
  });
}

async function clearUstaFromBlock(tenantId, projectId, ustaId) {
  await WorkJournalZoneAssign.updateMany(
    { tenantId, projectId, seniorUstaId: ustaId },
    { $set: { seniorUstaId: null } },
  );
  await WorkJournalRow.updateMany(
    { tenantId, projectId, seniorUstaId: ustaId },
    { $set: { seniorUstaId: null } },
  );
}

async function syncUstaAssignedBlocks(tenantId, ustaId, prevBlocks, nextBlocks) {
  const prev = new Set(idList(prevBlocks));
  const next = new Set(idList(nextBlocks));
  for (const projectId of next) {
    if (!prev.has(projectId)) await applyUstaToEmptyFloors(tenantId, projectId, ustaId);
  }
  for (const projectId of prev) {
    if (!next.has(projectId)) await clearUstaFromBlock(tenantId, projectId, ustaId);
  }
}

function ustaBelongsToBlock(user, projectId) {
  if (!user || user.role !== 'usta') return false;
  return assignedBlockIds(user).includes(String(projectId));
}

module.exports = {
  syncUstaAssignedBlocks,
  ustaBelongsToBlock,
  applyUstaToEmptyFloors,
  clearUstaFromBlock,
};
