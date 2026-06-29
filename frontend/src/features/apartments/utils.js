import toast from 'react-hot-toast';
import { MAX_FLOOR_PLAN_IMAGES } from './constants';

export const getTodayValue = () => new Date().toISOString().slice(0, 10);

export const getReservedUntilValue = () => {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return date.toISOString().slice(0, 10);
};

export const getFloorPlanImages = (apt) => {
  const gallery = Array.isArray(apt?.floor_plan_images) ? apt.floor_plan_images.filter(Boolean) : [];
  if (gallery.length) return gallery.slice(0, MAX_FLOOR_PLAN_IMAGES);
  return apt?.floor_plan_image ? [apt.floor_plan_image] : [];
};

export const getContractHtml = (sale) =>
  sale?.contractSnapshot?.html || sale?.documents?.find((doc) => doc.type === 'contract')?.content || '';

export function downloadContractDoc(sale) {
  const html = getContractHtml(sale);
  if (!html) return toast.error('Шартнома топилмади');
  const blob = new Blob([html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sale?.contractNumber || 'contract'}.doc`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
