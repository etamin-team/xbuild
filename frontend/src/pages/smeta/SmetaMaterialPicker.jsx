import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Combobox } from '../../components/common/Combobox';
import api from '../../api';
import { materialCardLabel, materialCardSubLabel } from '../../utils/materialCard';

export function useSmetaMaterialCatalog() {
  return useQuery({
    queryKey: ['smeta-material-catalog'],
    queryFn: () => api.get('/materials?limit=500'),
    select: (r) => r?.data || [],
    staleTime: 60_000,
  });
}

export function SmetaMaterialPicker({
  value,
  onSelect,
  materials = [],
  selectedMaterial = null,
  disabled = false,
  placeholder = 'Омбор карточкасини танланг',
}) {
  const options = useMemo(() => {
    const list = Array.isArray(materials) ? [...materials] : [];
    const selectedId = selectedMaterial?._id || value;
    if (selectedId && !list.some((m) => String(m._id) === String(selectedId))) {
      if (selectedMaterial && typeof selectedMaterial === 'object' && selectedMaterial.name) {
        list.unshift(selectedMaterial);
      }
    }
    return list;
  }, [materials, selectedMaterial, value]);

  return (
    <Combobox
      value={value || ''}
      onChange={(id) => {
        if (!id) {
          onSelect(null);
          return;
        }
        const mat = options.find((m) => String(m._id) === String(id)) || null;
        onSelect(mat);
      }}
      options={options}
      optionId={(m) => String(m._id)}
      optionLabel={materialCardLabel}
      optionSubLabel={materialCardSubLabel}
      optionSearchText={(m) => [m.name, m.brand, m.manufacturer, m.sku, m.unit].filter(Boolean).join(' ')}
      placeholder={placeholder}
      searchPlaceholder="Номи, марка, ишлаб чиқарувчи..."
      emptyMessage="Омбор карточкаси топилмади"
      disabled={disabled}
      required
      className="w-full [&_button]:text-xs [&_button]:min-h-0 [&_button]:py-1.5 [&_button]:px-2"
    />
  );
}
