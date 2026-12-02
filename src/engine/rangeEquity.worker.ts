/// <reference lib="webworker" />
import { createRangeEquity, type RangeEquityInput, type RangeEquityProgress } from './rangeEquity';

export interface RangeJob extends RangeEquityInput {
  id: number;
}
export interface RangeJobUpdate extends RangeEquityProgress {
  id: number;
}

/** Calcule en arrière-plan et envoie l'avancement régulièrement ; le fil principal arrête le worker si l'entrée change. */
self.onmessage = (e: MessageEvent<RangeJob>) => {
  const { id, ...input } = e.data;
  const eng = createRangeEquity(input);
  const tick = () => {
    const r = eng.run(120);
    (self as unknown as Worker).postMessage({ id, ...r } satisfies RangeJobUpdate);
    if (!r.done) setTimeout(tick, 0);
  };
  tick();
};
