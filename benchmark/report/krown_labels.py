"""Labels, order and chart panels of the KROWN instances."""
import html, re


def family_of(key):
    for prefix, fam in [('raw_', 'raw'), ('duplicates_', 'duplicates'), ('empty_', 'empty'),
                        ('mappings_', 'mappings'), ('joins_perc', 'joins-percentage'),
                        ('joins_duplicates', 'joins-duplicates'), ('joins_relations', 'joins-relation'),
                        ('joins_mutiple', 'joins-multiple'), ('namedgraph_', 'named-graphs')]:
        if key.startswith(prefix):
            return fam
FAMILIES = [
    ('raw', 'Data size (raw data)', 'One triples map, one predicate-object map per column, subject template on <code>id</code>. Rows and columns vary.'),
    ('duplicates', 'Duplicates', '100K rows, 20 columns; the given share of rows is overwritten with the same values, so they collapse to one subject and 20 triples.'),
    ('empty', 'Empty values', '100K rows, 20 columns; the given share of rows is overwritten with the string <code>NULL</code> (not an empty cell, and the mapping declares no null value, so every engine must emit it as a literal).'),
    ('mappings', 'Mappings', '100K rows, 30 columns; 1 to 30 triples maps over the same file, each with 5 predicate-object maps and its own subject template.'),
    ('joins-percentage', 'Joins: share of joinable rows', 'Two files of 100K rows; one referencing object map with one join condition on <code>id</code>; 0 to 100% of the rows match (1-1).'),
    ('joins-duplicates', 'Joins: duplicates in the join', 'Two files of 100K rows; join on <code>p1</code>; the parent file contains groups of 5, 10 or 15 rows with the same id.'),
    ('joins-relation', 'Joins: relation cardinality', 'Two files of 100K rows; join on <code>p1</code> with N-M cardinality, 50% of the rows joinable.'),
    ('joins-multiple', 'Joins: number of join conditions', 'Two files of 100K rows; 5, 10 or 15 join conditions in one referencing object map, N-M cardinality, 50% joinable.'),
    ('named-graphs', 'Named graphs', '1M rows, 20 columns; graph maps <code>http://example.org/graph{p<i>i</i>}</code> on each predicate-object map; the number of predicate-object maps (POM) and graph maps per POM (NG) varies.'),
]


FAMILY_KEYS = [f[0] for f in FAMILIES]


def esc(s):
    return html.escape(str(s), quote=True)


def fmt_n(n):
    if n is None:
        return '–'
    return f'{n:,}'


def fmt_s(s):
    if s is None:
        return '–'
    return f'{s:.2f}' if s < 10 else f'{s:.1f}' if s < 100 else f'{s:.0f}'


def fmt_mb(m):
    if m is None:
        return '–'
    return f'{m / 1024:.2f} GB' if m >= 1024 else f'{m:.0f} MB'


def label(key):
    if m := re.fullmatch(r'raw_(\d+)_(\d+)_0', key):
        n = int(m[1])
        return f"{n // 1000:,}K rows × {m[2]} col" if n < 1_000_000 else f"{n // 1_000_000}M rows × {m[2]} col"
    if m := re.fullmatch(r'duplicates_([\d.]+)_percentage', key):
        return f'{float(m[1]):g}% duplicate rows'
    if m := re.fullmatch(r'empty_([\d.]+)_percentage', key):
        return f'{float(m[1]):g}% NULL rows'
    if m := re.fullmatch(r'mappings_(\d+)_(\d+)', key):
        return f'{m[1]} TM × {m[2]} POM'
    if m := re.fullmatch(r'joins_perc_1-1_([\d.]+)', key):
        return f'1-1, {float(m[1]):g}% joinable'
    if m := re.fullmatch(r'joins_duplicates_(\d+)_([\d.]+)', key):
        return f'{float(m[2]):g}% dup., groups of {m[1]}'
    if m := re.fullmatch(r'joins_relations_(\d+)-(\d+)_([\d.]+)', key):
        return f'{m[1]}-{m[2]}, {float(m[3]):g}%'
    if m := re.fullmatch(r'joins_mutiple_(\d+)-(\d+)_(\d+)jc_([\d.]+)', key):
        return f'{m[1]}-{m[2]}, {m[3]} conditions'
    if m := re.fullmatch(r'namedgraph_(\d+)SM-NG_(\d+)POM-NG_(\d+)TM_(\d+)POM_\w+', key):
        return f'{m[4]} POM × {m[2]} NG'
    return key


def order_key(key):
    nums = [float(x) for x in re.findall(r'\d+(?:\.\d+)?', key)]
    if key.startswith('namedgraph_'):
        return (0 if nums[1] == 1 else 1 if nums[3] == 1 else 2, nums[3], nums[1])
    if key.startswith('raw_'):
        return (nums[0], nums[1])
    if key.startswith('joins_duplicates'):
        return (nums[0] != 10, nums[1], nums[0])
    return tuple(nums)



def short_label(key):
    """x-axis label in a family chart."""
    if m := re.fullmatch(r'raw_(\d+)_(\d+)_0', key):
        n = int(m[1])
        return (f'{n // 1000}K' if n < 1_000_000 else f'{n // 1_000_000}M') + f'\n×{m[2]}'
    if m := re.fullmatch(r'(?:duplicates|empty)_([\d.]+)_percentage', key):
        return f'{float(m[1]):g}%'
    if m := re.fullmatch(r'mappings_(\d+)_(\d+)', key):
        return f'{m[1]}'
    if m := re.fullmatch(r'joins_perc_1-1_([\d.]+)', key):
        return f'{float(m[1]):g}%'
    if m := re.fullmatch(r'joins_duplicates_(\d+)_([\d.]+)', key):
        return f'{float(m[2]):g}%\ng{m[1]}'
    if m := re.fullmatch(r'joins_relations_(\d+)-(\d+)_([\d.]+)', key):
        return f'{m[1]}-{m[2]}'
    if m := re.fullmatch(r'joins_mutiple_(\d+)-(\d+)_(\d+)jc_([\d.]+)', key):
        return f'{m[1]}-{m[2]}\n{m[3]}'
    return key  # named graphs: see x_label


# family panels: (id, family, title, x description, key filter, connect points)
def ng(key):
    m = re.fullmatch(r'namedgraph_(\d+)SM-NG_(\d+)POM-NG_(\d+)TM_(\d+)POM_\w+', key)
    return int(m[4]), int(m[2])  # POMs, graph maps per POM


PANELS = [
    ('raw', 'raw', 'Data size', 'rows × columns (1 POM per column)', None, True),
    ('duplicates', 'duplicates', 'Duplicates', 'share of duplicate rows (100K × 20)', None, True),
    ('empty', 'empty', 'Empty values', 'share of NULL rows (100K × 20)', None, True),
    ('mappings', 'mappings', 'Mappings', 'triples maps, 5 POMs each (100K rows)', None, True),
    ('jperc', 'joins-percentage', 'Joins: joinable share', 'share of rows that join, 1-1 (100K)', None, True),
    ('jdup', 'joins-duplicates', 'Joins: duplicates', 'joinable share, group size g (100K)', None, False),
    ('jrel', 'joins-relation', 'Joins: cardinality', 'N-M relation, 50% joinable (100K)', None, False),
    ('jmul', 'joins-multiple', 'Joins: join conditions', 'N-M relation, number of conditions (100K)', None, False),
    ('ngpom', 'named-graphs', 'Named graphs: POMs', 'POMs, 1 graph map each (1M rows)', lambda k: ng(k)[1] == 1, True),
    ('ngng', 'named-graphs', 'Named graphs: graph maps', 'graph maps per POM, 1 POM (1M rows)', lambda k: ng(k)[0] == 1, True),
    ('ng5', 'named-graphs', 'Named graphs: 5 graph maps', 'POMs, 5 graph maps each (1M rows)', lambda k: ng(k)[1] == 5, True),
]


def x_label(panel_id, key):
    if panel_id in ('ngpom', 'ng5'):
        return str(ng(key)[0])
    if panel_id == 'ngng':
        return str(ng(key)[1])
    return short_label(key)
