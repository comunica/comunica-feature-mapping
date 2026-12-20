import {
  addInstanceDurations,
  divideInstanceDurations,
  formatInstanceDuration,
  getInstanceDuration,
  getInstanceDurationsByName,
} from '../lib/instanceDurations';

describe('instanceDurations', () => {
  describe('getInstanceDuration', () => {
    it('gives the fastest measurement, or else the timeout', () => {
      expect(getInstanceDuration({ name: 'a', unit: 'ms', value: 1, timedOutAfterMs: 2 }))
        .toEqual({ durationMs: 1, timedOut: false });
      expect(getInstanceDuration({ name: 'a', unit: 'ms', value: null, timedOutAfterMs: 2 }))
        .toEqual({ durationMs: 2, timedOut: true });
    });

    it('gives nothing for an instance that failed otherwise', () => {
      expect(getInstanceDuration({ name: 'a', unit: 'ms', value: null })).toBeUndefined();
    });
  });

  describe('getInstanceDurationsByName', () => {
    it('keys the duration of each instance that has one by its name', () => {
      expect(getInstanceDurationsByName([
        { name: 'a', unit: 'ms', value: 1 },
        { name: 'b', unit: 'ms', value: null },
      ])).toEqual(new Map([[ 'a', { durationMs: 1, timedOut: false }]]));
    });
  });

  describe('formatInstanceDuration', () => {
    it('says if the duration is a timeout', () => {
      expect(formatInstanceDuration({ durationMs: 1.234, timedOut: false })).toBe('1.23 ms');
      expect(formatInstanceDuration({ durationMs: 2, timedOut: true })).toBe('timed out after 2 ms');
    });
  });

  describe('addInstanceDurations', () => {
    it('gives a sum that timed out if either duration did', () => {
      expect(addInstanceDurations({ durationMs: 1, timedOut: false }, { durationMs: 2, timedOut: false }))
        .toEqual({ durationMs: 3, timedOut: false });
      expect(addInstanceDurations({ durationMs: 1, timedOut: false }, { durationMs: 2, timedOut: true }))
        .toEqual({ durationMs: 3, timedOut: true });
    });
  });

  describe('divideInstanceDurations', () => {
    it('gives the ratio, which is a bound if either duration timed out', () => {
      expect(divideInstanceDurations({ durationMs: 3, timedOut: false }, { durationMs: 2, timedOut: false }))
        .toEqual({ value: 1.5 });
      expect(divideInstanceDurations({ durationMs: 3, timedOut: true }, { durationMs: 2, timedOut: false }))
        .toEqual({ value: 1.5, bound: 'at least' });
      expect(divideInstanceDurations({ durationMs: 3, timedOut: false }, { durationMs: 2, timedOut: true }))
        .toEqual({ value: 1.5, bound: 'at most' });
    });

    it('gives nothing if both durations timed out', () => {
      expect(divideInstanceDurations({ durationMs: 3, timedOut: true }, { durationMs: 2, timedOut: true }))
        .toBeUndefined();
    });
  });
});
