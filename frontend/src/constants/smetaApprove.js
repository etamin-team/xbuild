import { getStageFloorBinding } from './stageFloorBinding';

/** TZ §4.1d — warehouse follows one approved budget source. */
export function omborLimitSourceForStage(stage) {
  const mode = getStageFloorBinding(stage?.type);
  const unbound = stage?.floorNumber == null;
  if (mode === 'general' || unbound) return 'stage';
  return 'floor';
}

export const OMBOR_REVOKE_MESSAGE =
  'Тасдиқ бекор бўлади. Омбор 105% лимити ўчирилади (лойиҳа ҳолатида чеклов йўқ). Қайта тасдиқлаш керак.';

export function stageOmborHelp(stage) {
  const source = omborLimitSourceForStage(stage);
  if (source === 'stage') {
    return {
      title: 'Омбор лимити — шу босқич тасдиғи',
      body: 'Умумий / қаватга боғланмаган босқичда омбор 105% лимити шу ердаги тасдиқдан ишлайди. Сақлаш тасдиқни ўчирмайди. Тасдиқни бекор қилсангизгина лимит ўчирилади.',
    };
  }
  return {
    title: 'Омбор лимити — Қават сметаси',
    body: 'Қаватли босқичда омбор қават лимити /қават сметаси тасдиғидан ишлайди. Бу ердаги тасдиқ босқич режасини қулфлайди, қават лимити эмас.',
  };
}

export const FLOOR_OMBOR_HELP = {
  title: 'Омбор қават лимити — шу тасдиқ',
  body: 'Қаватга боғланган чиқим шу ердаги тасдиқланган сметадан чекланади. Лойиҳа ҳолатида қават лимити ўчиқ. Сақлаш тасдиқни ўчирмайди.',
};
