import { useMemo } from 'react';
import { buildChart, type Chart } from '../core/chart';
import type { Design } from '../core/types';

export const useChart = (design: Design, sizeId: string): Chart => useMemo(() => buildChart(design, sizeId), [design, sizeId]);
