import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { X, FileText, Ruler, DoorOpen, Edit2, MapPin, Hash, TrendingUp, Home, BadgeCheck, Wallet, Images, Tag, Loader2, Car, Warehouse, History, ZoomIn } from 'lucide-react';
import { formatCurrency, formatDate } from '../../../utils/format';
import { downloadApartmentPdf } from '../../../utils/apartmentPdf';
import { STATUS_SOLID, STATUS_LABEL, PAYMENT_TYPE_LABELS, DEAL_TYPE_META } from '../constants';
import { getFloorPlanImages, getContractHtml } from '../utils';
import { FloorPlanLightbox } from './FloorPlanLightbox';
import { LinkedUnitSection } from './LinkedUnitSection';
import { GeneratedContractsList } from './GeneratedContractsList';

export function ApartmentPanel({ apt, sale, project, tenant, isAdmin, canProcessDeal, onEdit, onClose, onCreateDeal, onViewContract, onShowHistory, linkedUnit, availableUnitsForLink, onLink, onUnlink, linkedBasement, availableBasementsForLink, onLinkBasement, onUnlinkBasement }) {
  if (!apt) return null;
  const floorPlanImages = getFloorPlanImages(apt);
  const [activeFloorPlanIdx, setActiveFloorPlanIdx] = useState(0);
  const activeFloorPlan = floorPlanImages[Math.min(activeFloorPlanIdx, floorPlanImages.length - 1)] || '';
  const [pdfLoading, setPdfLoading] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState(null);

  const handleDownloadPdf = useCallback(async () => {
    setPdfLoading(true);
    try {
      await downloadApartmentPdf({ apt, project, tenant, sale });
    } catch (e) {
      console.error('PDF error:', e);
      toast.error('PDF юклашда хатолик');
    } finally {
      setPdfLoading(false);
    }
  }, [apt, project, tenant, sale]);

  useEffect(() => {
    setActiveFloorPlanIdx(0);
  }, [apt?._id]);

  useEffect(() => {
    if (activeFloorPlanIdx > floorPlanImages.length - 1) setActiveFloorPlanIdx(0);
  }, [activeFloorPlanIdx, floorPlanImages.length]);


  return (
    <div className="w-80 shrink-0 bg-white rounded-xl border border-slate-200 shadow-sm self-start sticky top-4 overflow-hidden">

      <div className={`px-5 py-4 ${STATUS_SOLID[apt.status] || 'bg-slate-500'}`}>
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <span className="text-white font-bold text-sm">{apt.number}</span>
            </div>
            <div>
              <p className="text-white font-bold text-base">№{apt.number}</p>
              <p className="text-white/70 text-xs">{apt.floor}-қават • {apt.entrance}-подъезд</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex items-center justify-center w-8 h-8 rounded-lg bg-white/20 text-white hover:bg-white/30 transition-colors"
          >
            <X size={15} />
          </button>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-white/20 text-white text-xs font-semibold">
            {STATUS_LABEL[apt.status]}
          </span>
          {apt.unitType === 'parking' ? (
            <span className="px-2.5 py-1 rounded-full bg-white/20 text-white text-xs font-semibold flex items-center gap-1">
              <Car size={10} />Тураргох
            </span>
          ) : apt.unitType === 'basement' ? (
            <span className="px-2.5 py-1 rounded-full bg-white/20 text-white text-xs font-semibold flex items-center gap-1">
              <Warehouse size={10} />Подвал
            </span>
          ) : apt.rooms > 0 ? (
            <span className="px-2.5 py-1 rounded-full bg-white/20 text-white text-xs font-semibold">
              {apt.rooms}-хонали
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 border-b border-slate-100">
        {(apt.unitType === 'parking' ? [
          { icon: <Ruler size={14} className="text-blue-500" />, label: 'Майдон', value: `${apt.area} м²` },
          { icon: <Car size={14} className="text-teal-500" />, label: 'Тур', value: 'Тураргох' },
          { icon: <Hash size={14} className="text-slate-400" />, label: 'Қават', value: `${apt.floor}-қ` },
          { icon: <MapPin size={14} className="text-slate-400" />, label: 'Рақам', value: apt.number },
        ] : apt.unitType === 'basement' ? [
          { icon: <Ruler size={14} className="text-blue-500" />, label: 'Майдон', value: `${apt.area} м²` },
          { icon: <Warehouse size={14} className="text-amber-500" />, label: 'Тур', value: 'Подвал' },
          { icon: <Hash size={14} className="text-slate-400" />, label: 'Қават', value: `${apt.floor}-қ` },
          { icon: <MapPin size={14} className="text-slate-400" />, label: 'Рақам', value: apt.number },
        ] : [
          { icon: <Ruler size={14} className="text-blue-500" />, label: 'Майдон', value: `${apt.area} м²` },
          { icon: <DoorOpen size={14} className="text-violet-500" />, label: 'Хоналар', value: `${apt.rooms || 1}-хонали` },
          { icon: <Hash size={14} className="text-slate-400" />, label: 'Қават', value: `${apt.floor}-қ` },
          { icon: <MapPin size={14} className="text-slate-400" />, label: 'Подъезд', value: `${apt.entrance}-п` },
        ]).map((s) => (
          <div key={s.label} className="px-4 py-3 flex items-center gap-2">
            {s.icon}
            <div>
              <p className="text-[10px] text-slate-400">{s.label}</p>
              <p className="text-sm font-semibold text-slate-800">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      {(() => {
        const aptIsParking = apt.floor <= -2 || apt.unitType === 'parking';
        const aptIsBasement = apt.floor === -1 || apt.unitType === 'basement';
        const isRegularApt = !aptIsParking && !aptIsBasement;
        const parkingPrice = isRegularApt ? (linkedUnit?.totalPrice || 0) : 0;
        const basementPrice = isRegularApt ? (linkedBasement?.totalPrice || 0) : 0;
        const hasAddons = parkingPrice > 0 || basementPrice > 0;
        const combinedTotal = (apt.totalPrice || 0) + parkingPrice + basementPrice;
        return (
          <div className="px-5 py-4 border-b border-slate-100">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
              <TrendingUp size={12} />Нарх маълумотлари
            </p>
            <div className="space-y-2">
              {apt.pricePerSqm > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500">1 м² нархи</span>
                  <span className="font-medium text-slate-700">{formatCurrency(apt.pricePerSqm)}</span>
                </div>
              )}
              {apt.totalPrice > 0 && hasAddons && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500 flex items-center gap-1"><Home size={11} />Квартира</span>
                  <span className="font-semibold text-slate-700">{formatCurrency(apt.totalPrice)}</span>
                </div>
              )}
              {isRegularApt && linkedUnit?.totalPrice > 0 && (
                <div className="flex items-center justify-between text-sm px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-100">
                  <span className="flex items-center gap-1.5 text-teal-700 font-medium"><Car size={11} />Паркинг №{linkedUnit.number}</span>
                  <span className="font-semibold text-teal-700">+{formatCurrency(linkedUnit.totalPrice)}</span>
                </div>
              )}
              {isRegularApt && linkedBasement?.totalPrice > 0 && (
                <div className="flex items-center justify-between text-sm px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-100">
                  <span className="flex items-center gap-1.5 text-amber-700 font-medium"><Warehouse size={11} />Подвал №{linkedBasement.number}</span>
                  <span className="font-semibold text-amber-700">+{formatCurrency(linkedBasement.totalPrice)}</span>
                </div>
              )}
              {combinedTotal > 0 ? (
                <div className={`flex items-center justify-between p-3 rounded-xl ${hasAddons ? 'bg-slate-900 text-white' : 'bg-emerald-50 border border-emerald-100'}`}>
                  <span className={`text-sm font-semibold ${hasAddons ? 'text-slate-300' : 'text-emerald-800'}`}>Жами нарх</span>
                  <span className={`text-base font-bold ${hasAddons ? 'text-emerald-400' : 'text-emerald-700'}`}>{formatCurrency(combinedTotal)}</span>
                </div>
              ) : (
                <div className="flex items-center justify-center py-3 rounded-xl bg-slate-50 border border-dashed border-slate-200">
                  <span className="text-xs text-slate-400">Нарх белгиланмаган</span>
                </div>
              )}
              {apt.costPrice > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500">Таннарх</span>
                  <span className="font-medium text-slate-600">{formatCurrency(apt.costPrice)}</span>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {floorPlanImages.length > 0 && (
        <div className="px-5 py-4 border-b border-slate-100">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2.5 flex items-center gap-1.5">
            <Images size={12} />Қават режаси
          </p>
          <button
            type="button"
            onClick={() => setLightboxIdx(activeFloorPlanIdx)}
            className="group relative w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-50 cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-blue-400"
          >
            <img
              src={activeFloorPlan}
              alt="Floor plan"
              className="w-full h-36 object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <span className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
            <span className="absolute bottom-2 right-2 flex items-center gap-1 px-2 py-1 rounded-md bg-black/55 backdrop-blur-sm text-white text-[10px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity duration-200">
              <ZoomIn size={11} />Катталаштириш
            </span>
            {floorPlanImages.length > 1 && (
              <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-white text-[10px] font-semibold">
                {activeFloorPlanIdx + 1} / {floorPlanImages.length}
              </span>
            )}
          </button>
          {floorPlanImages.length > 1 && (
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {floorPlanImages.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setActiveFloorPlanIdx(idx)}
                  className={`relative overflow-hidden rounded-lg border-2 transition-colors ${idx === activeFloorPlanIdx ? 'border-blue-500' : 'border-slate-200 hover:border-slate-300'
                    }`}
                >
                  <img src={img} alt={`Floor plan ${idx + 1}`} className="w-full h-12 object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <FloorPlanLightbox
        images={floorPlanImages}
        index={lightboxIdx}
        onIndexChange={setLightboxIdx}
        onClose={() => setLightboxIdx(null)}
      />


      {(() => {
        const aptIsBasement = apt.floor === -1 || apt.unitType === 'basement';
        if (aptIsBasement) return null;
        return (
          <LinkedUnitSection
            apt={apt}
            sectionType="parking"
            linked={linkedUnit}
            available={availableUnitsForLink}
            isAdmin={isAdmin}
            onLink={onLink}
            onUnlink={onUnlink}
          />
        );
      })()}

      {(() => {
        const aptIsParking = apt.floor <= -2 || apt.unitType === 'parking';
        const aptIsBasement = apt.floor === -1 || apt.unitType === 'basement';
        if (aptIsParking) return null;
        return (
          <LinkedUnitSection
            apt={apt}
            sectionType="basement"
            linked={aptIsBasement ? linkedUnit : linkedBasement}
            available={aptIsBasement ? availableUnitsForLink : availableBasementsForLink}
            isAdmin={isAdmin}
            onLink={aptIsBasement ? onLink : onLinkBasement}
            onUnlink={aptIsBasement ? onUnlink : onUnlinkBasement}
          />
        );
      })()}

      {apt.notes && (
        <div className="px-5 py-4 border-b border-slate-100">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
            <FileText size={12} />Изоҳ
          </p>
          <p className="text-sm text-slate-700 leading-relaxed">{apt.notes}</p>
        </div>
      )}

      <div className="px-5 py-4 space-y-3">
        {sale && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 flex items-center gap-1"><Wallet size={12} />Битим</span>
              <span className="font-semibold text-slate-700">{DEAL_TYPE_META[sale.dealType]?.title || sale.dealType}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Тўлов</span>
              <span className="font-semibold text-slate-700">{PAYMENT_TYPE_LABELS[sale.paymentType] || sale.paymentType}</span>
            </div>
            {sale.originalPrice > 0 && sale.promoDiscount > 0 && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Асосий нарх</span>
                <span className="font-medium text-slate-500 line-through">{formatCurrency(sale.originalPrice)}</span>
              </div>
            )}
            {sale.promoCode && (
              <div className="rounded-lg bg-violet-50 border border-violet-200 px-2.5 py-2 space-y-1">
                <div className="flex items-center gap-1.5">
                  <Tag size={11} className="text-violet-600 shrink-0" />
                  <span className="text-xs font-bold text-violet-800 tracking-widest">{sale.promoCode}</span>
                  <span className="ml-auto text-[10px] font-semibold text-violet-600 bg-violet-100 px-1.5 py-0.5 rounded-full">
                    {sale.promoCodeType === 'percent' ? `${sale.promoCodeValue}%` : formatCurrency(sale.promoCodeValue)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-violet-600">Чегирма суммаси</span>
                  <span className="text-xs font-bold text-emerald-600">-{formatCurrency(sale.promoDiscount)}</span>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Жами нарх</span>
              <span className="font-semibold text-emerald-700">{formatCurrency(sale.totalPrice)}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Сана</span>
              <span className="font-semibold text-slate-700">{formatDate(sale.contractDate || sale.createdAt)}</span>
            </div>
            {sale.salesManagerId && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Сотувчи</span>
                <span className="font-semibold text-slate-700">{sale.salesManagerId?.firstName} {sale.salesManagerId?.lastName}</span>
              </div>
            )}
            {getContractHtml(sale) && (
              <button
                onClick={onViewContract}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
              >
                <BadgeCheck size={13} />
                Шартномани очиш
              </button>
            )}
            <GeneratedContractsList saleId={sale._id} />
          </div>
        )}

        {canProcessDeal && apt.status !== 'blocked' && apt.status !== 'sold' && (
          <button
            onClick={onCreateDeal}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors shadow-md shadow-emerald-200"
          >
            <BadgeCheck size={15} />
            Брон / харид
          </button>
        )}

        {apt.status !== 'sold' && (
          isAdmin ? (
            <button
              onClick={onEdit}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors shadow-md shadow-blue-200"
            >
              <Edit2 size={15} />
              Таҳрирлаш
            </button>
          ) : (
            <div className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-100 text-slate-400 text-xs">
              <Edit2 size={13} />
              Таҳрирлаш фақат Admin учун
            </div>
          )
        )}

        <button
          onClick={handleDownloadPdf}
          disabled={pdfLoading}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-sm font-semibold hover:bg-rose-100 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {pdfLoading ? (
            <><Loader2 size={15} className="animate-spin" />PDF тайёрланмоқда...</>
          ) : (
            <><FileText size={15} />PDF юклаш</>
          )}
        </button>

        <button
          onClick={onShowHistory}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-semibold hover:bg-slate-50 transition-colors"
        >
          <History size={15} />
          Сотув тарихи
        </button>
      </div>
    </div>
  );
}


