window.BENCHMARK_DATA = {
  "lastUpdate": 1796928115080,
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
      },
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
          "id": "02a20d1130a461faba9ffd3b7178a60014be4926",
          "message": "Store the performance history of every commit on main (#34)\n\n* Never cancel CI runs on the main branch\n\nA merge cancelled the run of the previous commit on main, which then\nnever got its performance history.\n\n* Register timeouts in the performance history instead of failing\n\nA benchmark instance that timed out on main made the conversion of the\nresults throw, so no result of that commit was stored. A timeout now\ncounts as a duration of the timeout, which the entry says, and an\ninstance that fails otherwise is left out with a warning.\n\n* Count omitted instances in the performance history and give timeout bounds as ranges\n\nWarnings expire with the run, and github-action-benchmark shows only the\nrange, not the extra text, in its alerts and summaries.\n\n* Store the performance history of main commits in order\n\nRuns on main now overlap, and github-action-benchmark appends results\nas they arrive, comparing each with the one before.",
          "timestamp": "2026-12-10T17:38:58+01:00",
          "tree_id": "8bb37056b0183d3c1bb07ba7a0a9132b4322d6dc",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/02a20d1130a461faba9ffd3b7178a60014be4926"
        },
        "date": 1796921147584,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.9991281123872097,
            "unit": "ratio to reference",
            "extra": "Current: 8165.95 ms, 98460e8: 8173.08 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.9336735136864621,
            "unit": "ratio to reference",
            "extra": "Current: 3201.41 ms, 98460e8: 3428.83 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 1.0408309333489298,
            "unit": "ratio to reference",
            "extra": "Current: 22632.31 ms, 98460e8: 21744.46 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 1.007837172740162,
            "unit": "ratio to reference",
            "extra": "Current: 6939.41 ms, 98460e8: 6885.45 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 1.0052160930103051,
            "unit": "ratio to reference",
            "extra": "Current: 7780.52 ms, 98460e8: 7740.15 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.9538596373767745,
            "unit": "ratio to reference",
            "extra": "Current: 10697.89 ms, 98460e8: 11215.37 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.9902052452756174,
            "unit": "ratio to reference",
            "extra": "Current: 18887.09 ms, 98460e8: 19073.91 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          }
        ]
      }
    ],
    "Comunica RML": [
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
          "id": "819de549d2861e37ad574b6d1710a90d423213b4",
          "message": "Track the performance of RML mappings as virtual sources on GTFS-Madrid-Bench (#32)\n\n* Track the performance of RML mappings as virtual sources on GTFS-Madrid-Bench\n\nQueries of GTFS-Madrid-Bench over its mapping, as a virtual source of\n@comunica/query-sparql-rml, are measured next to the materialization of\nKROWN instances, on pull requests and the main branch.\n\n- Convert the scale 1 dump of the benchmark into CSV files, as its\n  generator needs MySQL and Java, and translate its mapping into RML-Core.\n- Measure an instance with a query by querying its mapping.\n- Leave instances that fail on either commit out of the history, rather\n  than failing the job, and name the history after both benchmarks.\n- Let one Renovate manager track the commits of both benchmarks.\n\n* Share the naming, writing and relativizing of benchmark instances\n\n- Name, write and relativize the instances of both benchmarks with\n  helpers in benchmarkInstances.ts.\n- Pass the mapping and query to the measuring process as paths.\n- Fail the history on an instance that only fails on the current commit,\n  and leave out those that fail on the reference too.\n- Cache the GTFS-Madrid-Bench instances, and fetch their files at once.\n- Require every option of run-benchmarks.\n\n* Fix the findings of the code review of the GTFS-Madrid-Bench benchmarks\n\n- Unescape the control characters of MySQL strings.\n- Translate full IRIs of the legacy RML vocabularies too.\n- Fail the history on an instance without an entry of the reference.\n- Require a positive integer number of rounds.\n- Note that q18 has no solutions, and that a query reads its mapping in\n  its measured time.\n\n* Measure GTFS-Madrid-Bench with JBR, as base Comunica measures its engines\n\nA JBR experiment sends the queries of GTFS-Madrid-Bench to the SPARQL\nendpoint of @comunica/query-sparql-rml of the current commit and of the\nbaseline, and psbr converts its results into the entries that\nperformance-comparison reads, next to those of KROWN.\n\n- Add comunica-sparql-rml and comunica-sparql-rml-http to the engine.\n- Start the endpoint of any commit with a script of the current one,\n  as earlier commits have no binary for it.\n- Root the sources of the GTFS-Madrid-Bench mapping in its directory,\n  and remove blank lines from its queries, which separate queries in JBR.\n- Restore the materialization runner of KROWN.\n- Compare the history from the entries of the reference, as psbr leaves\n  out queries that failed in every replication.\n\n* Simplify the GTFS-Madrid-Bench experiment and the history conversion\n\n- Vary only the repository directory across the JBR combinations.\n- Pair the entries of the history with the rows of performance-comparison,\n  so that both agree on which instances failed.\n- Only tolerate missing GTFS-Madrid-Bench results of the baseline.\n- Take every JBR benchmark in performance/ as a workspace.\n- Drop the .git suffix of the KROWN harness, and its Renovate special case.\n\n* Fix the findings of the code review of the JBR experiment\n\n- Regenerate the JBR combinations in CI, so they follow their template.\n- Exit with an error when the SPARQL endpoint of the engine fails to start.\n- Reject a dump that inserts rows into a table it does not create.\n\n* Fetch GTFS-Madrid-Bench from a fork, so CI does not depend on upstream",
          "timestamp": "2026-12-10T18:49:07+01:00",
          "tree_id": "e6d3b7bb575279ec061847a4fe7b8af516a888a7",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/819de549d2861e37ad574b6d1710a90d423213b4"
        },
        "date": 1796928114675,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.995676387513968,
            "unit": "ratio to reference",
            "extra": "Current: 13035.23 ms, 98460e8: 13091.83 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.9824338702092922,
            "unit": "ratio to reference",
            "extra": "Current: 5805.7 ms, 98460e8: 5909.51 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.9901499591064369,
            "unit": "ratio to reference",
            "extra": "Current: 36197.17 ms, 98460e8: 36557.26 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 1.0064084468360608,
            "unit": "ratio to reference",
            "extra": "Current: 12153.87 ms, 98460e8: 12076.48 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.9927711631834346,
            "unit": "ratio to reference",
            "extra": "Current: 13955.93 ms, 98460e8: 14057.55 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.987290905281295,
            "unit": "ratio to reference",
            "extra": "Current: 18667.54 ms, 98460e8: 18907.84 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 1.0089689042593377,
            "unit": "ratio to reference",
            "extra": "Current: 28053.88 ms, 98460e8: 27804.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 6,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 failed on the current commit\nGTFS-Madrid-Bench - q12 failed on the current commit\nGTFS-Madrid-Bench - q13 failed on the current commit\nGTFS-Madrid-Bench - q18 failed on the current commit\nGTFS-Madrid-Bench - q3 failed on the current commit\nGTFS-Madrid-Bench - q4 failed on the current commit"
          }
        ]
      }
    ]
  }
}