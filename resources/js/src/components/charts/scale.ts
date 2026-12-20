/** Clean integer axis ticks from 0 up to a rounded top (counts only). */
export const niceTicks = (max: number, count = 4): number[] => {
    if (max <= 0) return [0, 1, 2, 3, 4];
    const rough = max / count;
    const mag = 10 ** Math.floor(Math.log10(rough));
    const step = Math.max(1, [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= rough) ?? 10 * mag);
    const ticks: number[] = [];
    for (let v = 0; v < max + step; v += step) ticks.push(v);
    return ticks;
};
