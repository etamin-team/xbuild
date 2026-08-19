const mongoose = require('mongoose');
const Apartment = require('../models/Apartment');
const WorkJournalRow = require('../models/WorkJournalRow');
const WorkJournalCell = require('../models/WorkJournalCell');
const { floorLabelFor, undergroundConfig } = require('./floors');

function personName(user) {
  if (!user) return '';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim();
}

function uniqueNames(names) {
  const seen = new Set();
  const out = [];
  for (const name of names) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

function sortFloorNumbers(nums) {
  return [...nums].sort((a, b) => {
    const rank = (n) => {
      if (n > 0) return 0;
      if (n === 0) return 1;
      return 2;
    };
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    if (a < 0 && b < 0) return b - a;
    return a - b;
  });
}

function floorNumbersFor(project, apartmentFloors) {
  const above = Math.max(0, Math.floor(Number(project && project.floors) || 0));
  const ugFromApts = apartmentFloors.reduce((max, n) => (
    n < 0 ? Math.max(max, Math.abs(n)) : max
  ), 0);
  const underground = Math.max(undergroundConfig(project).total, ugFromApts);
  const set = new Set();
  for (let i = 1; i <= above; i += 1) set.add(i);
  for (let i = 1; i <= underground; i += 1) set.add(-i);
  for (const n of apartmentFloors) {
    if (!Number.isFinite(n)) continue;
    if (n === 0) set.add(0);
    else set.add(n);
  }
  return sortFloorNumbers(set);
}

function emptyOccupancy() {
  return { floors: [], emptyCount: 0, occupiedCount: 0 };
}

/**
 * Read-only occupancy per block floor.
 * Occupied = journal row has старший уста / сифат назоратчиси,
 * or any journal cell on that floor has progress / closed work.
 * Does not invent floor assignments and does not use sales aptStats.
 */
async function mapFloorOccupancy(projects, tenantId) {
  const result = new Map();
  if (!projects || !projects.length) return result;

  const projectIds = projects.map((p) => p._id).filter(Boolean);
  if (!projectIds.length) return result;

  const tenantObjectId = new mongoose.Types.ObjectId(String(tenantId));

  const [apartments, rows, cells] = await Promise.all([
    Apartment.find({ tenantId: tenantObjectId, projectId: { $in: projectIds } })
      .select('_id projectId floor')
      .lean(),
    WorkJournalRow.find({ tenantId: tenantObjectId, projectId: { $in: projectIds } })
      .populate('seniorUstaId', 'firstName lastName')
      .populate('inspectorId', 'firstName lastName')
      .lean(),
    WorkJournalCell.find({
      tenantId: tenantObjectId,
      projectId: { $in: projectIds },
      $or: [
        { ustaPercent: { $gt: 0 } },
        { inspectorPercent: { $gt: 0 } },
        { closedAt: { $ne: null } },
      ],
    }).select('projectId apartmentId').lean(),
  ]);

  const aptById = new Map(apartments.map((a) => [String(a._id), a]));
  const aptFloorsByProject = new Map();
  for (const apt of apartments) {
    const pid = String(apt.projectId);
    if (!aptFloorsByProject.has(pid)) aptFloorsByProject.set(pid, []);
    aptFloorsByProject.get(pid).push(apt.floor);
  }

  const slots = new Map();
  const slotFor = (projectId, floor) => {
    const key = `${projectId}:${floor}`;
    if (!slots.has(key)) slots.set(key, { ustas: [], inspectors: [], busy: false });
    return slots.get(key);
  };

  for (const row of rows) {
    const apt = aptById.get(String(row.apartmentId));
    if (!apt) continue;
    const slot = slotFor(String(row.projectId), apt.floor);
    const usta = personName(row.seniorUstaId);
    const inspector = personName(row.inspectorId);
    if (usta) {
      slot.ustas.push(usta);
      slot.busy = true;
    }
    if (inspector) {
      slot.inspectors.push(inspector);
      slot.busy = true;
    }
  }

  for (const cell of cells) {
    const apt = aptById.get(String(cell.apartmentId));
    if (!apt) continue;
    slotFor(String(cell.projectId), apt.floor).busy = true;
  }

  for (const project of projects) {
    if (!project || !project._id) continue;
    if (project.isComplex) {
      result.set(String(project._id), emptyOccupancy());
      continue;
    }
    const pid = String(project._id);
    const aptFloors = aptFloorsByProject.get(pid) || [];
    const floors = floorNumbersFor(project, aptFloors).map((n) => {
      const slot = slots.get(`${pid}:${n}`) || { ustas: [], inspectors: [], busy: false };
      return {
        floor: n,
        label: floorLabelFor(project, n),
        empty: !slot.busy,
        ustas: uniqueNames(slot.ustas),
        inspectors: uniqueNames(slot.inspectors),
      };
    });
    result.set(pid, {
      floors,
      emptyCount: floors.filter((f) => f.empty).length,
      occupiedCount: floors.filter((f) => !f.empty).length,
    });
  }

  return result;
}

function attachFloorOccupancy(projects, occupancyMap) {
  return (projects || []).map((project) => ({
    ...project,
    floorOccupancy: occupancyMap.get(String(project._id)) || emptyOccupancy(),
  }));
}

module.exports = { mapFloorOccupancy, attachFloorOccupancy, emptyOccupancy };
