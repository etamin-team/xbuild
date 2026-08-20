import { z } from 'zod';

export const MAX_FLOOR_PLANS = 5;

export const optNum = (min = 0) => z.preprocess(
  (v) => (v === '' || v === undefined || v === null || (typeof v === 'number' && Number.isNaN(v)) ? undefined : Number(v)),
  z.number().min(min).optional()
);

export const projectFormSchema = z.object({
  name: z.string().min(3, 'Камида 3 та белги киритинг'),
  address: z.string().min(5, 'Манзилни тўлиқ киритинг'),
  blockName: z.string().optional(),
  floors: optNum(1),
  basementFloors: optNum(0),
  podvalFloors: optNum(0),
  parkingFloors: optNum(0),
  entrances: optNum(1),
  apartments: optNum(1),
  totalArea: optNum(0),
  livingArea: optNum(0),
  budget: z.object({ planned: optNum(0) }).optional(),
  status: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  createDefaultStages: z.boolean().optional(),
  isComplex: z.boolean().optional(),
  parentId: z.string().optional(),
  pricePerSqm: optNum(0),
  defaultArea: optNum(0),
});

export function projectToDefaults(project, parentProject = null) {
  if (!project) return {
    status: 'planned',
    createDefaultStages: true,
    blockName: '',
    isComplex: false,
    parentId: parentProject ? String(parentProject._id) : undefined,
  };
  return {
    name: project.name || '',
    address: project.address || '',
    blockName: project.blockName || '',
    floors: project.floors || '',
    basementFloors: project.basementFloors || '',
    podvalFloors: project.podvalFloors || '',
    parkingFloors: project.parkingFloors || '',
    entrances: project.entrances || '',
    apartments: project.apartments || '',
    totalArea: project.totalArea || '',
    livingArea: project.livingArea || '',
    budget: { planned: project.budget?.planned || '' },
    status: project.status || 'planned',
    startDate: project.startDate ? project.startDate.slice(0, 10) : '',
    endDate: project.endDate ? project.endDate.slice(0, 10) : '',
    createDefaultStages: false,
    isComplex: project.isComplex || false,
    parentId: project.parentId ? String(project.parentId) : undefined,
    pricePerSqm: '',
    defaultArea: '',
  };
}
