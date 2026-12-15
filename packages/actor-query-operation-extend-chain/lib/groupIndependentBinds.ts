import type { ChainBind } from '@comunica/utils-mapping';

/**
 * Group the binds of an EXTEND chain into the fewest groups that bind what the chain binds when evaluated one after
 * another, every bind of a group on the same solution.
 * A bind joins the group after the last one writing a variable it reads, and no group before one reading its variable.
 * @param binds The binds of the chain, in evaluation order.
 * @return The groups, in evaluation order.
 */
export function groupIndependentBinds<B extends Pick<ChainBind, 'variable' | 'reads'>>(binds: readonly B[]): B[][] {
  const groups: B[][] = [];
  const groupWriting = new Map<string, number>();
  const lastGroupReading = new Map<string, number>();
  for (const bind of binds) {
    // A bind evaluated before this one reads its variable unbound, so this one may join its group, but not precede it.
    let groupIndex = lastGroupReading.get(bind.variable.value) ?? 0;
    for (const variableName of bind.reads) {
      const writer = groupWriting.get(variableName);
      if (writer !== undefined) {
        groupIndex = Math.max(groupIndex, writer + 1);
      }
    }
    groupWriting.set(bind.variable.value, groupIndex);
    for (const variableName of bind.reads) {
      lastGroupReading.set(variableName, Math.max(lastGroupReading.get(variableName) ?? 0, groupIndex));
    }
    (groups[groupIndex] ??= []).push(bind);
  }
  return groups;
}
