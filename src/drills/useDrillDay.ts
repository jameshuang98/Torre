import { useMemo } from 'react';
import { useRepertoire } from '../openings/repertoire';
import { repertoirePositions, type Position } from './positions';
import { useDrillProgress } from './store';
import { drillDay, type DrillDay } from './today';

/** Your repertoire's positions, and today's reviews of them. */
export function useDrillDay(): { positions: readonly Position[]; day: DrillDay } {
  const { slugs } = useRepertoire();
  const progress = useDrillProgress();
  const positions = useMemo(() => repertoirePositions(slugs), [slugs]);
  return { positions, day: drillDay(positions, progress) };
}
