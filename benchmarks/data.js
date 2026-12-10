window.BENCHMARK_DATA = {
  "lastUpdate": 1796920464861,
  "repoUrl": "https://github.com/comunica/comunica-feature-mapping",
  "entries": {
    "KROWN": [
      {
        "commit": {
          "author": {
            "email": "35114273+jitsedesmet@users.noreply.github.com",
            "name": "Jitse De Smet",
            "username": "jitsedesmet"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": true,
          "id": "3e34f1eaebc6d944f9ac23483a310d2c00902dae",
          "message": "Point the repository links to comunica/comunica-feature-mapping (#33)\n\n* Point the repository links to comunica/comunica-feature-mapping\n\nThe repository moved from jitsedesmet/comunica-feature-rml, so the CI\nguards skipped the performance jobs on main.\n\n* Exclude forks from the benchmarks without naming the repository\n\nA guard on the repository name silently skipped the benchmarks after\nthe move, and the history job already depends on the benchmarks.\n\n* Exclude copies of the repository from the benchmarks on main\n\nA copy that is not a fork has no gh-pages branch to store the history.",
          "timestamp": "2026-12-10T17:09:11+01:00",
          "tree_id": "22269c518abacb58f9c4af2c75830ee520cf7bda",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/3e34f1eaebc6d944f9ac23483a310d2c00902dae"
        },
        "date": 1796920464510,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.9931719534134724,
            "unit": "ratio to reference",
            "extra": "Current: 12789.86 ms, 98460e8: 12877.79 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.9988476725303546,
            "unit": "ratio to reference",
            "extra": "Current: 5742.48 ms, 98460e8: 5749.1 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.9925421811553591,
            "unit": "ratio to reference",
            "extra": "Current: 36228.1 ms, 98460e8: 36500.31 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 1.0041338957996666,
            "unit": "ratio to reference",
            "extra": "Current: 12071.46 ms, 98460e8: 12021.77 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 1.0014174435930885,
            "unit": "ratio to reference",
            "extra": "Current: 13900.86 ms, 98460e8: 13881.19 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.9754504877349388,
            "unit": "ratio to reference",
            "extra": "Current: 18644.96 ms, 98460e8: 19114.2 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 1.0069534079257911,
            "unit": "ratio to reference",
            "extra": "Current: 27871.47 ms, 98460e8: 27679.01 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          }
        ]
      }
    ]
  }
}