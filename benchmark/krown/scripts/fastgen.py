#!/usr/bin/env python3
"""Run the official KROWN generator (harness/exgentool) with the per-cell
pandas loops in six generators replaced by equivalent vectorised assignments.

Why: the official code assigns cells one at a time with DataFrame.loc
(about 2.5 ms per assignment here), which would take hours for the 100K-row
duplicates / empty-values / join instances. Each replacement below keeps every
random.* call, its arguments and its order exactly as in the original, and
only replaces "for i, j in zip(...): df.loc[j, col] = ..." by one
df.loc[rows, col] = values assignment over the same rows and values (the
target rows are drawn without replacement, so no row is written twice and
no read depends on an earlier write). scripts/verify_fastgen.py checks that
the output is byte-identical to the unmodified generator at reduced sizes.

The join generators iterate over a Python set of strings, whose order depends
on PYTHONHASHSEED; generation is therefore run with PYTHONHASHSEED=0.

Usage: PYTHONHASHSEED=0 fastgen.py <exgentool arguments...>
"""
import os, random, sys
import numpy

HARNESS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'harness')
sys.path.insert(0, HARNESS)

from bench_generator import duplicates, empty_values, joins_percentage, \
    joins_duplicate, joins_relation, joins_multiple  # noqa: E402


def dup_update(self, dataframe):
    percentage_members = self._number_of_members * (self._percentage / 100.0)
    sample = dataframe.iloc[random.sample(list(dataframe.index), int(percentage_members))]
    idx = list(sample.index)
    if idx:
        for j in range(1, self._number_of_properties + 1):
            dataframe.loc[idx, f'p{j}'] = 'DUPLICATE'
        dataframe.loc[idx, 'id'] = numpy.iinfo(numpy.int64).max
    return dataframe


def empty_update(self, dataframe):
    percentage_members = self._number_of_members * (self._percentage / 100.0)
    sample = dataframe.iloc[random.sample(list(dataframe.index), int(percentage_members))]
    idx = list(sample.index)
    if idx:
        for j in range(1, self._number_of_properties + 1):
            dataframe.loc[idx, f'p{j}'] = 'NULL'
    return dataframe


def perc_update(self, dataframe1, dataframe2):
    if self._percentage == 0.0:
        return dataframe1, dataframe2
    percentaged_members = self._number_of_members * (self._percentage / 100.0)
    sample1 = dataframe1.iloc[random.sample(list(dataframe1.index), int(percentaged_members))]
    sample2 = dataframe2.iloc[random.sample(list(dataframe2.index), int(percentaged_members))]
    i_idx, j_idx = list(sample1.index), list(sample2.index)
    n = min(len(i_idx), len(j_idx))
    if n:
        dataframe2.loc[j_idx[:n], 'id'] = dataframe1.loc[i_idx[:n], 'id'].values
    return dataframe1, dataframe2


def jdup_update(self, dataframe1, dataframe2):
    duplicates_ = self._number_of_members * (self._percentage / 100.0)
    num_P1s = duplicates_ / self._number_of_duplicates
    n = min(num_P1s * (self._number_of_duplicates + 1), self._number_of_members)
    sample1 = dataframe1.iloc[random.sample(list(dataframe1.index), int(n))]
    sample2 = dataframe2.iloc[random.sample(list(dataframe2.index), int(n))]
    values = list(set([m[1]['p1'] for m in sample1.iterrows()]))
    if len(values) > self._number_of_members:
        values = values[:self._number_of_members]
    member_id = -1
    member_count = 0
    rows, ids, vals = [], [], []
    orig_id = dataframe2['id']
    for i, j in zip(values, list(sample2.index)):
        if member_id == -1:
            member_id = int(orig_id.loc[j])  # row j not written before (rows are distinct)
        rows.append(j); ids.append(member_id); vals.append(i)
        member_count += 1
        if member_count >= self._number_of_duplicates:
            member_id = -1
            member_count = 0
    if rows:
        dataframe2.loc[rows, 'id'] = ids
        dataframe2.loc[rows, 'p1'] = vals
    return dataframe1, dataframe2


def _many_on_many(self, dataframe1, dataframe2, cols):
    if self._percentage == 0.0:
        return dataframe1, dataframe2
    percentaged_members = self._number_of_members * (self._percentage / 100.0)
    sample1 = dataframe1.iloc[random.sample(list(dataframe1.index), int(percentaged_members))]
    sample1_v = sample1.reset_index(drop=True)
    sample2 = dataframe2.iloc[random.sample(list(dataframe2.index), int(percentaged_members))]
    sample2_v = sample2.reset_index(drop=True)
    number_of_members_n = self._number_of_members * (self._percentage / 100.0)
    number_of_members_m = self._number_of_members * (self._percentage / 100.0)
    members_to_join_n = number_of_members_n / self._n
    members_to_join_m = number_of_members_m / self._m
    k = max(int(members_to_join_n + 0.5), int(members_to_join_m + 0.5))
    sample_members = sample1_v.iloc[random.sample(list(sample1_v.index), k)]
    values = list(set([m[1]['p1'] for m in sample_members.iterrows()]))[:int(members_to_join_m + 0.5)]
    values = values * self._m
    if len(values) > self._number_of_members:
        values = values[:self._number_of_members]
    sample2_v = dataframe2.iloc[random.sample(list(dataframe2.index), len(values))]
    js = list(sample2_v.index)
    n = min(len(values), len(js))
    for c in cols:
        if n:
            dataframe2.loc[js[:n], c] = values[:n]
    values = list(set([m[1]['p1'] for m in sample_members.iterrows()]))[:int(members_to_join_n + 0.5)]
    values = values * self._n
    if len(values) > self._number_of_members:
        values = values[:self._number_of_members]
    sample1_v = dataframe1.iloc[random.sample(list(dataframe1.index), len(values))]
    js = list(sample1_v.index)
    n = min(len(values), len(js))
    for c in cols:
        if n:
            dataframe1.loc[js[:n], c] = values[:n]
    return dataframe1, dataframe2


def rel_update(self, dataframe1, dataframe2):
    return _many_on_many(self, dataframe1, dataframe2, ['p1'])


def mult_update(self, dataframe1, dataframe2):
    return _many_on_many(self, dataframe1, dataframe2, [f'p{jc}' for jc in range(1, self._jc + 1)])


PATCHES = [(duplicates.Duplicates, '_update_dataframe', dup_update),
           (empty_values.EmptyValues, '_update_dataframe', empty_update),
           (joins_percentage.JoinsPercentage, '_update_one_on_one', perc_update),
           (joins_duplicate.JoinsDuplicate, '_update_duplicates', jdup_update),
           (joins_relation.JoinsRelation, '_update_many_on_many', rel_update),
           (joins_multiple.JoinsMultiple, '_update_many_on_many', mult_update)]


def apply():
    for cls, name, fn in PATCHES:
        assert hasattr(cls, name), (cls, name)
        setattr(cls, name, fn)


if __name__ == '__main__':
    if os.environ.get('PYTHONHASHSEED') != '0':
        os.environ['PYTHONHASHSEED'] = '0'
        os.execv(sys.executable, [sys.executable] + sys.argv)
    if os.environ.get('KROWN_ORIGINAL_GENERATOR') != '1':
        apply()
    sys.argv = [os.path.join(HARNESS, 'exgentool')] + sys.argv[1:]
    os.chdir(HARNESS)
    import runpy
    runpy.run_path(os.path.join(HARNESS, 'exgentool'), run_name='__main__')
