import { formatTime } from '@comunica/utils-monorepo/lib/performanceComparison';
import type { BenchmarkEntry } from './benchmarkRunner';

/**
 * The duration of an instance: its fastest measurement, or the timeout that its measurement exceeded.
 */
export interface InstanceDuration {
  durationMs: number;
  timedOut: boolean;
}

/**
 * Determine the duration of an instance from its entry.
 * @param entry The entry of the instance.
 * @return The duration, or undefined if the instance failed without timing out.
 */
export function getInstanceDuration(entry: BenchmarkEntry): InstanceDuration | undefined {
  if (typeof entry.value === 'number') {
    return { durationMs: entry.value, timedOut: false };
  }
  if (entry.timedOutAfterMs !== undefined) {
    return { durationMs: entry.timedOutAfterMs, timedOut: true };
  }
}

/**
 * Determine the duration of each instance from its entry.
 * @param entries The entries of the instances.
 * @return The duration of each instance that has one, keyed by its name.
 */
export function getInstanceDurationsByName(entries: BenchmarkEntry[]): Map<string, InstanceDuration> {
  return new Map(entries.flatMap((entry) => {
    const duration = getInstanceDuration(entry);
    return duration ? [[ entry.name, duration ]] : [];
  }));
}

/**
 * Format the duration of an instance, saying if it timed out.
 * @param duration The duration.
 * @return The formatted duration.
 */
export function formatInstanceDuration(duration: InstanceDuration): string {
  const formatted = `${formatTime(duration.durationMs)} ms`;
  return duration.timedOut ? `timed out after ${formatted}` : formatted;
}

/**
 * Add two durations, whose sum is a lower bound if either timed out.
 * @param left A duration.
 * @param right Another duration.
 * @return Their sum.
 */
export function addInstanceDurations(left: InstanceDuration, right: InstanceDuration): InstanceDuration {
  return { durationMs: left.durationMs + right.durationMs, timedOut: left.timedOut || right.timedOut };
}
