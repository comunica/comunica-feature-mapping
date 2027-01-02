window.BENCHMARK_DATA = {
  "lastUpdate": 1798901488925,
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
          "id": "2b18af73546e6f7fa06dd9985cc4c51a1038f940",
          "message": "Prune mappings on constants: pull up extends, fold static expressions, prune empty operations (#35)\n\n* init cpVars from view-unfold work\n\n* Add an optimize actor that pulls up extends\n\nMove pullUpExtends of the view unfolding into its own actor, and register it\nafter the unfolding of views. It substitutes terms into the expressions it\npasses without simplifying them, which is left to another actor.\n\nThe analysis of cpVars caches per optimization instead of in the metadata of\noperations, which Comunica uses for sources, traverses with the transformer of\nComunica, and handles SOURCE and other operations of extensions.\n\n* Simplify the pull-up of extends\n\n- Float through every operation with one driver, which skips operations\n  without binds, and rebuild an operation by copying it, which keeps its\n  metadata, such as its source.\n- Type Comunica's transformer with the SPARQL algebra once, instead of\n  casting in every callback.\n- Return queries without extends and orderings as they are.\n- Create variable names only for transformations that coin variables.\n- Share the variables of a SOURCE operation, and reuse the cached sets of\n  an input instead of copying them.\n\n* Keep a bind where its term cannot be written into a reader\n\n- A term that a triple term cannot hold in a position, such as a literal\n  subject, makes the construction raise; written in, it would be a ground\n  term that does not. admitsTermSubstitution refuses it, and bound of an\n  uncertain variable.\n- Cache what an operation binds per expression range and generalized RDF.\n- Keep an OPTIONAL without condition without an expression key.\n\n* Fold static expressions and prune empty operations after pulling up extends\n\nTwo optimize actors run after the pull-up of extends:\n- fold-static-expressions evaluates every expression without variables\n  through the expression evaluator factory, and folds a conjunction with a\n  false operand and a disjunction with a true one;\n- prune-empty-operations, the filterFalse pass of the view unfolding,\n  replaces every operation without solutions by FILTER(FALSE), and also\n  treats the union without operands that Comunica writes as empty.\n\nA pattern with a constant predicate over a view then only reads the\nlogical sources of the triples maps that generate that predicate.\n\n* Drop the type-only @rdfjs/types dependency of fold-static-expressions\n\n* Optimize the operation of a mapping before materializing it\n\nThe materialize engine now passes the parsed mapping through the optimize\nbus, with the pull-up of extends, the folding of static expressions and the\npruning of empty operations. A constant graph then empties the construct of\na relation for the other kind of graph, so its logical source is no longer\nread twice.\n\nAn operation without solutions is now the union without operands, which\nComunica evaluates as nothing, instead of FILTER(FALSE) over the empty BGP,\nwhich the materialize engine cannot evaluate.\n\n* cleanup\n\n* Prune empty operations within the actor, from its action context\n\nThe pruning moves into the actor and only needs the factories of the action\ncontext. It no longer prunes an operation that certainly binds a variable\nto an empty range, which needed the binding analysis; it prunes on\nFILTER(FALSE), empty operands and VALUES without rows. An EXISTS pattern is\npruned in the same traversal, as nothing depends on its scope any more.\n\n* Prune by what an operation binds again, with an analysis context\n\nThe actor builds operations from its action context, and only creates the\ncontext of the binding analysis for cpMetaOf. An operation that certainly\nbinds a variable to no term is empty again, and an EXISTS pattern is read in\nthe solution it is evaluated for, which the analysis needs.\n\n* Give every operation type the default prune callback with forEveryNodeType\n\n* Export cpVars through its own index, and keep the ranges of mapping functions with their names\n\n* cleaner\n\n* Simplify the optimize actors, and fold each static expression once\n\n* Leave SERVICE patterns as they are, and keep a variable part of to-iri\n\n* revert early optimization",
          "timestamp": "2026-12-11T16:47:56+01:00",
          "tree_id": "2b42bac5da2de4ae6d74d3d0e71073a0cc0f2254",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/2b18af73546e6f7fa06dd9985cc4c51a1038f940"
        },
        "date": 1797005431314,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.5545648142088752,
            "unit": "ratio to reference",
            "extra": "Current: 5519.17 ms, 98460e8: 9952.25 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.5681779955055584,
            "unit": "ratio to reference",
            "extra": "Current: 2314.01 ms, 98460e8: 4072.68 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.5625172071065402,
            "unit": "ratio to reference",
            "extra": "Current: 15427.99 ms, 98460e8: 27426.69 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.5008250131556061,
            "unit": "ratio to reference",
            "extra": "Current: 4498.17 ms, 98460e8: 8981.53 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.5233403199405332,
            "unit": "ratio to reference",
            "extra": "Current: 5373.12 ms, 98460e8: 10266.98 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.5581192294367426,
            "unit": "ratio to reference",
            "extra": "Current: 7739.75 ms, 98460e8: 13867.56 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.48810338807294124,
            "unit": "ratio to reference",
            "extra": "Current: 10665.87 ms, 98460e8: 21851.65 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 6,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q12 has no duration on 98460e8\nGTFS-Madrid-Bench - q13 has no duration on 98460e8\nGTFS-Madrid-Bench - q18 has no duration on 98460e8\nGTFS-Madrid-Bench - q3 has no duration on 98460e8\nGTFS-Madrid-Bench - q4 has no duration on 98460e8\nGTFS-Madrid-Bench - q1 failed on the current commit"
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
          "id": "61959ba213c0b0a5df00e9acb09807360dbd5b93",
          "message": "Bump Comunica to 5.6.0 (#38)\n\n* Bump Comunica to 5.6.0\n\nComunica 5.6.0 keeps the solutions of a MINUS or OFFSET over an input\nthat estimates zero results, so logical sources now report a zero\nestimate instead of one.\n\n* Use the default configuration of Comunica 5.6.0 in the query engine\n\nThis adds the filter equality join, the optional bind source join and\nthe free variables join entry sort.\n\n* Share the expected people of the relative IRI mapping between its tests\n\n* Let reference formulation actors report the type of their record count\n\nThe bus gives a QueryResultCardinality instead of an estimated number,\nso an empty CSV or JSON source gives an exact zero cardinality, which\nlets Comunica skip the other inputs of a join with it.\n\n* Only trust a zero record count that is exact\n\nEstimates stay above zero, as join actors take any zero as an empty\njoin, and local files of zero bytes give no size, as virtual files\nreport zero bytes although they give data.",
          "timestamp": "2026-12-13T11:20:51+01:00",
          "tree_id": "11dcc7077cbf8230569bf0b0ac76fd97ec22e339",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/61959ba213c0b0a5df00e9acb09807360dbd5b93"
        },
        "date": 1797158785736,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.41915982665167695,
            "unit": "ratio to reference",
            "extra": "Current: 6007.84 ms, 98460e8: 14333.06 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.4186828844784379,
            "unit": "ratio to reference",
            "extra": "Current: 2563.05 ms, 98460e8: 6121.69 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.4363980172970675,
            "unit": "ratio to reference",
            "extra": "Current: 17922.66 ms, 98460e8: 41069.53 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4207080851557101,
            "unit": "ratio to reference",
            "extra": "Current: 5527.98 ms, 98460e8: 13139.71 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4323578369790308,
            "unit": "ratio to reference",
            "extra": "Current: 6589.64 ms, 98460e8: 15241.17 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.4683372100147288,
            "unit": "ratio to reference",
            "extra": "Current: 9486.69 ms, 98460e8: 20256.1 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.4332765671331429,
            "unit": "ratio to reference",
            "extra": "Current: 13274.77 ms, 98460e8: 30638.11 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 6,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q12 has no duration on 98460e8\nGTFS-Madrid-Bench - q13 has no duration on 98460e8\nGTFS-Madrid-Bench - q18 has no duration on 98460e8\nGTFS-Madrid-Bench - q3 has no duration on 98460e8\nGTFS-Madrid-Bench - q4 has no duration on 98460e8\nGTFS-Madrid-Bench - q1 failed on the current commit"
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
          "id": "8ba3cd035830f5e76ae8ccea19206c69dd1202c5",
          "message": "Track the optimized and physical query plans of the GTFS-Madrid-Bench queries (#40)\n\n* Track the physical query plans of the GTFS-Madrid-Bench queries\n\nA committed file holds the plan of each query that CI measures, which CI\nchecks is up to date, so that a diff shows how a change affects them.\n\n* Simplify the query plans\n\nFormat the sections only, with the timeout on each plan, share the layout of\nthe generated directory, stop queries after 10 s rather than the endpoint's\n60 s, and check the plans after the history is converted.\n\n* Check the query plans on pull requests only, and stop failed queries\n\nThe main branch only gets plans that a pull request checked, so it always\nstores its history, and the operations of a failed query are stopped too.\n\n* Write the optimized and physical plan of each query to its own file\n\nThe optimized plan, as SPARQL with SOURCE operations, shows what each\noperation evaluates, which the physical plan does not. The SPARQL generator\nof the static tests moves into the RML algebra package to be reused, and\nyarn run update-query-plans updates the plans.\n\n* Explain the query plans from the generated data in CI\n\nCI already has the data of the benchmarks, so it only explains the plans.\n\n* Only allow patch updates of Traqula in the RML algebra package",
          "timestamp": "2026-12-14T14:46:31+01:00",
          "tree_id": "232bb05e06fa8796c3d2a35b2b02db0bc5bfbe67",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/8ba3cd035830f5e76ae8ccea19206c69dd1202c5"
        },
        "date": 1797257517989,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.4268342750976668,
            "unit": "ratio to reference",
            "extra": "Current: 5767.04 ms, 98460e8: 13511.19 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.4095845740009063,
            "unit": "ratio to reference",
            "extra": "Current: 2381.44 ms, 98460e8: 5814.29 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.45144699679064415,
            "unit": "ratio to reference",
            "extra": "Current: 17119.8 ms, 98460e8: 37922.06 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4259202584935727,
            "unit": "ratio to reference",
            "extra": "Current: 5262.3 ms, 98460e8: 12355.12 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4353454912745958,
            "unit": "ratio to reference",
            "extra": "Current: 6520.73 ms, 98460e8: 14978.29 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.45752163200035956,
            "unit": "ratio to reference",
            "extra": "Current: 9631.03 ms, 98460e8: 21050.43 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.40238927241993566,
            "unit": "ratio to reference",
            "extra": "Current: 13351.71 ms, 98460e8: 33181.08 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 6,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q12 has no duration on 98460e8\nGTFS-Madrid-Bench - q13 has no duration on 98460e8\nGTFS-Madrid-Bench - q18 has no duration on 98460e8\nGTFS-Madrid-Bench - q3 has no duration on 98460e8\nGTFS-Madrid-Bench - q4 has no duration on 98460e8\nGTFS-Madrid-Bench - q1 failed on the current commit"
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
          "id": "f18464845351f7ee3a5ce3b486f1ce269fb33e19",
          "message": "Measure GTFS-Madrid-Bench q10 and q14, and give each instance its own reference in the history (#41)\n\n* Measure GTFS-Madrid-Bench q10 and q14 in CI\n\nBoth join a class with properties of its triples map over STOP_TIMES.csv,\nwhich no measured query did: q10 under COUNT(DISTINCT), and q14 under\nORDER BY.\n\n* Count GTFS-Madrid-Bench timeouts as durations of the timeout in the history\n\nThe endpoint ends a timed-out response with a marker that the SPARQL benchmark\nrunner fails to parse as it does any other error, so the history could not tell\na timeout from a failure, and omitted every GTFS-Madrid-Bench query that timed\nout. As the reference commit times out on all of them, none had a series.\n\nThe runner now stops a query after 60 s, before the endpoint would after 70 s,\nand records that it timed out. As psbr omits the queries that failed every\ntime, add-timed-out-queries adds those whose executions all timed out from the\nraw results of the runner, with the timeout, which the history counts as a\nduration of the timeout, as for KROWN. The comparison of pull requests reads\ntheir failures from the summary of psbr, so it is unchanged.\n\n* Compare each instance with a reference commit of its own in the history\n\nThe reference commit of the history times out on every GTFS-Madrid-Bench\nquery, so their ratios only bounded the current duration by a constant\nthat does not follow the runner. Moving the single reference to a commit\nthat answers them would have restarted the series of KROWN as well.\n\nperformance/references.json now lists the instances of each reference\ncommit: KROWN keeps 98460e8, and GTFS-Madrid-Bench takes 61959ba, which\nanswers every query but q1. CI builds each reference once, and measures\nits instances with it and with the current commit, so that adding an\ninstance or changing its reference only starts its own series. The\nhistory names each ratio with its reference, and counts the omitted\ninstances per reference. Pull requests are still compared with their\nbase commit, as one group of every instance.\n\n* Add the query plans of GTFS-Madrid-Bench q10 and q14\n\nThe check of the query plans, which the main branch added, requires a plan\nof every measured query.\n\n* Link the performance history from the README, and describe its page\n\nThe history page shows one chart per instance, with a segment per\nreference commit, which github-action-benchmark keeps, as it only writes\na default page when there is none.",
          "timestamp": "2026-12-14T16:55:57+01:00",
          "tree_id": "1c89b81ec196bd1e34bf298025d4fa2ad07763af",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/f18464845351f7ee3a5ce3b486f1ce269fb33e19"
        },
        "date": 1797264655250,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.8826196473551637,
            "unit": "ratio to reference",
            "extra": "Current: 876 ms, 61959ba: 992.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.9862306368330465,
            "unit": "ratio to reference",
            "extra": "Current: 1432.5 ms, 61959ba: 1452.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.9739243807040417,
            "unit": "ratio to reference",
            "extra": "Current: 747 ms, 61959ba: 767 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.8964262078093977,
            "unit": "ratio to reference",
            "extra": "Current: 1354.5 ms, 61959ba: 1511 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.9327731092436975,
            "unit": "ratio to reference",
            "extra": "Current: 610.5 ms, 61959ba: 654.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.9576436954559133,
            "unit": "ratio to reference",
            "extra": "Current: 6364.5 ms, 61959ba: 6646 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 1.047238855622089,
            "unit": "ratio to reference",
            "extra": "Current: 787 ms, 61959ba: 751.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.4362272402018521,
            "unit": "ratio to reference",
            "extra": "Current: 5675.28 ms, 98460e8: 13009.91 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.39895909247150463,
            "unit": "ratio to reference",
            "extra": "Current: 2407.04 ms, 98460e8: 6033.29 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.4667439225618765,
            "unit": "ratio to reference",
            "extra": "Current: 17253.99 ms, 98460e8: 36966.72 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4089110815569806,
            "unit": "ratio to reference",
            "extra": "Current: 5127.29 ms, 98460e8: 12538.88 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.44643336553107094,
            "unit": "ratio to reference",
            "extra": "Current: 6269.94 ms, 98460e8: 14044.53 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.4736268407412941,
            "unit": "ratio to reference",
            "extra": "Current: 8777.24 ms, 98460e8: 18531.98 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.41542005724758924,
            "unit": "ratio to reference",
            "extra": "Current: 12195.84 ms, 98460e8: 29357.85 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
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
          "id": "151ef1d3d8c15ccc1232cbd41ff400c096833074",
          "message": "Eliminate redundant self-joins of DISTINCT operands (#37)\n\n* Eliminate redundant self-joins of DISTINCT operands\n\nAdd an optimize actor that drops each DISTINCT operand of a join that\nanother operand implies. Both operands are flattened into conjunctive\nqueries over quad patterns and SOURCE operations, and a homomorphism that\nkeeps the variables of the operand maps its atoms, binds and conditions\ninto the other one. After view unfolding, a class pattern next to a\nproperty of the same triples map then no longer reads its logical source.\n\nThe SOURCE operations of one logical source now share their context, so\nthat they are recognized as reading the same records.\n\n* Simplify the self-join elimination, and unfold BGPs into joins\n\n- Unfolding a pattern of a BGP turns the BGP into a join, as a BGP only\n  holds patterns, so later optimizations see the unfolded operations.\n  The self-join elimination then only handles joins.\n- Compare logical sources with readsSameRecords of utils-mapping, which\n  reuses isSameLogicalSource, and match quad patterns with\n  matchPatternMappings of rdf-terms.\n- Flatten filters and binds through conjoin, and only export the actor.\n\n* Keep graph variables off the default graph, and bound the containment search\n\n- A variable in the graph of a pattern only matches named graphs, so a\n  homomorphism no longer maps a variable onto the default graph.\n- Match quad patterns with a Map again, as matchPatternMappings keeps its\n  mappings in a plain object, which ?constructor or ?toString break.\n- Give up after 1000 extensions, as the search is exponential in the atoms.\n\n* Compare the contexts of SOURCE operations by their values\n\n- readsSameRecords compares the entries of two contexts, rather than the\n  contexts themselves, so the RML identify actor no longer has to share\n  one context per logical source.\n- Explain why SERVICE, GRAPH and paths are no atoms, and what an empty\n  range of a variable in scope means for a condition or bind.\n\n* style\n\n* Explain why GRAPH is no atom without relying on Comunica\n\nComunica may keep GRAPH as an operation of its own, so the reason not to\nflatten it is what it does to the patterns within.\n\n* Keep the budget of the containment search generic\n\nThe type parameter of withinBudget went missing, so the package did not\ncompile, and two lines did not pass lint.\n\n* style\n\n* Compare the entries of the other context in readsSameRecords\n\nInlining the comparison of contexts left it reading the entries of the\nother SOURCE operation instead of its context, which does not compile.",
          "timestamp": "2026-12-14T20:05:29+01:00",
          "tree_id": "5a3fb90b2fea43eb87b07172e30a798f6f895ab5",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/151ef1d3d8c15ccc1232cbd41ff400c096833074"
        },
        "date": 1797275934815,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.8338960162052668,
            "unit": "ratio to reference",
            "extra": "Current: 617.5 ms, 61959ba: 740.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.9926888708367181,
            "unit": "ratio to reference",
            "extra": "Current: 1222 ms, 61959ba: 1231 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.9709257842387146,
            "unit": "ratio to reference",
            "extra": "Current: 634.5 ms, 61959ba: 653.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.9221987315010571,
            "unit": "ratio to reference",
            "extra": "Current: 1090.5 ms, 61959ba: 1182.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.9666080843585237,
            "unit": "ratio to reference",
            "extra": "Current: 550 ms, 61959ba: 569 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 1.0175905676523724,
            "unit": "ratio to reference",
            "extra": "Current: 5351 ms, 61959ba: 5258.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.9337979094076655,
            "unit": "ratio to reference",
            "extra": "Current: 670 ms, 61959ba: 717.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.4261185563171731,
            "unit": "ratio to reference",
            "extra": "Current: 5177.36 ms, 98460e8: 12150.05 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.44673737435634553,
            "unit": "ratio to reference",
            "extra": "Current: 2093.24 ms, 98460e8: 4685.61 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.45044256563166957,
            "unit": "ratio to reference",
            "extra": "Current: 14868.04 ms, 98460e8: 33007.62 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4360690992151257,
            "unit": "ratio to reference",
            "extra": "Current: 4556.18 ms, 98460e8: 10448.29 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4450487343039958,
            "unit": "ratio to reference",
            "extra": "Current: 5268.24 ms, 98460e8: 11837.44 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.4810968730391249,
            "unit": "ratio to reference",
            "extra": "Current: 7835.24 ms, 98460e8: 16286.19 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.41941888995309,
            "unit": "ratio to reference",
            "extra": "Current: 11069.59 ms, 98460e8: 26392.69 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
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
          "id": "fff72b4536b8b3339c9e1db47849483b54f6b4b4",
          "message": "Fold true conjuncts and true conditions away (#42)\n\n* Fold true conjuncts and true conditions away\n\nThe fold-static-expressions actor dropped a false conjunct's siblings, but\nkept `true && X`. The view unfolding leaves many of those, as constant\npositions of a pattern make their validity conditions true, and filter\npushdown then merges the FILTER(true) operations into nested conjunctions.\n\n- Drop a true conjunct or false disjunct beside an operand that gives a\n  boolean, which isBooleanValued of utils-mapping decides.\n- Drop a FILTER or OPTIONAL condition that folds to true.\n\n* Simplify the boolean folding of fold-static-expressions\n\n- Fold `&&` and `||` with constant operands before evaluating, so only\n  static expressions that are left reach the evaluator, synchronously\n  otherwise.\n- Name the absorbing and identity values, and let booleanConstantOf take\n  an absent condition, which drops the guards of OPTIONAL conditions.\n- Keep an OPTIONAL whose condition is dropped, rather than rebuilding it.\n- Build the operator ranges from booleanOperators directly.\n\n* Test the boolean folding of fold-static-expressions more closely\n\n- Test isBooleanValued and booleanConstantOf of an absent condition.\n- Test the identity rule of `||`, and the whole OPTIONAL that keeps its\n  operands once its condition is dropped.\n- Say in the class doc that a true conjunct is only dropped beside a\n  boolean.\n\n* Drop boolean casts where only the truth value is read\n\nA `true && b` or `false || b` with a b that is not boolean casts b to its\neffective boolean value. An operand of `&&` or `||`, and a FILTER or\nOPTIONAL condition, is read by that value anyway, so withoutBooleanCast of\nutils-mapping drops the cast there: `(true && STR(?o)) || STR(?s)` becomes\n`STR(?o) || STR(?s)`.",
          "timestamp": "2026-12-14T21:12:55+01:00",
          "tree_id": "f200027128d54b12c49bf82fda8c3f7203eff88e",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/fff72b4536b8b3339c9e1db47849483b54f6b4b4"
        },
        "date": 1797280041367,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.8477157360406091,
            "unit": "ratio to reference",
            "extra": "Current: 751.5 ms, 61959ba: 886.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.8030779993004548,
            "unit": "ratio to reference",
            "extra": "Current: 1148 ms, 61959ba: 1429.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.8211221122112211,
            "unit": "ratio to reference",
            "extra": "Current: 622 ms, 61959ba: 757.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.7976104272266473,
            "unit": "ratio to reference",
            "extra": "Current: 1101.5 ms, 61959ba: 1381 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.735174654752234,
            "unit": "ratio to reference",
            "extra": "Current: 452.5 ms, 61959ba: 615.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.9548298489241569,
            "unit": "ratio to reference",
            "extra": "Current: 6257 ms, 61959ba: 6553 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.7643797643797644,
            "unit": "ratio to reference",
            "extra": "Current: 551.5 ms, 61959ba: 721.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.41651299371633366,
            "unit": "ratio to reference",
            "extra": "Current: 5528.77 ms, 98460e8: 13273.93 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.34849079095849583,
            "unit": "ratio to reference",
            "extra": "Current: 2127.49 ms, 98460e8: 6104.88 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.42348543132653016,
            "unit": "ratio to reference",
            "extra": "Current: 16566.52 ms, 98460e8: 39119.46 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4138623693090959,
            "unit": "ratio to reference",
            "extra": "Current: 5067.47 ms, 98460e8: 12244.34 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.42083308339214676,
            "unit": "ratio to reference",
            "extra": "Current: 5990.03 ms, 98460e8: 14233.75 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.4330311081284534,
            "unit": "ratio to reference",
            "extra": "Current: 8462.22 ms, 98460e8: 19541.83 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.41430453702926945,
            "unit": "ratio to reference",
            "extra": "Current: 12285.31 ms, 98460e8: 29652.85 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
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
          "id": "4f64490fe2ac6628ab04647d0b4cf7386ec09145",
          "message": "Track the optimized constructs of the KROWN instances (#43)\n\n* Track the optimized constructs of the KROWN instances\n\nA committed file holds the optimized CONSTRUCT queries that materialize each\nKROWN instance, next to its mapping, which CI checks is up to date, so that a\ndiff shows how a change affects them. RmlEngineBase.explainConstructs returns\nthem, and an empty union, which the optimizers prune operations into, is\nwritten as VALUES without variables and rows. The KROWN instances move into the\nrepository, so that yarn run explain-query-plans finds them.\n\n* Add the query plans of the KROWN instances\n\n* Share the distinct union of constructs and its rendering\n\ncreateDistinctQuads and getOutermostConstructs move into utils-mapping, so the\nparse actor, the RML source and the engine share them, and the constructs of a\nmapping are written as SPARQL queries by one function. The KROWN instances are\nnot regenerated by yarn run update-query-plans, as that takes long, and CI\nnames their directory directly.\n\n* Replace the query plans only once all are explained\n\nA failing explanation no longer leaves the plans deleted, yarn run\nupdate-query-plans generates the KROWN instances if they are missing, and\ngetOutermostConstructs documents the construct without quads that\ncreateDistinctQuads creates for no constructs.\n\n* Canonicalize the generated KROWN mappings\n\nThe KROWN generator orders blank nodes at random, so each generation ordered\nthe predicate-object maps and join conditions of a mapping differently, and so\nthe constructs of its plan. Canonicalizing the blank nodes of a mapping makes\neach generation, and its plans, the same.\n\n* Update the KROWN query plans to fold true conditions away",
          "timestamp": "2026-12-14T22:10:01+01:00",
          "tree_id": "60e5e1e72e4d93f7ff201f8b7c3c0b339d2cd15c",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/4f64490fe2ac6628ab04647d0b4cf7386ec09145"
        },
        "date": 1797284249060,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.7988380537400145,
            "unit": "ratio to reference",
            "extra": "Current: 550 ms, 61959ba: 688.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.7628524046434494,
            "unit": "ratio to reference",
            "extra": "Current: 920 ms, 61959ba: 1206 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.8106603023070803,
            "unit": "ratio to reference",
            "extra": "Current: 509.5 ms, 61959ba: 628.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.7640739149119037,
            "unit": "ratio to reference",
            "extra": "Current: 889 ms, 61959ba: 1163.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.708411214953271,
            "unit": "ratio to reference",
            "extra": "Current: 379 ms, 61959ba: 535 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.9001518602885346,
            "unit": "ratio to reference",
            "extra": "Current: 4742 ms, 61959ba: 5268 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.6923076923076923,
            "unit": "ratio to reference",
            "extra": "Current: 436.5 ms, 61959ba: 630.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.4095525162149963,
            "unit": "ratio to reference",
            "extra": "Current: 4600.62 ms, 98460e8: 11233.29 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.39073009859910984,
            "unit": "ratio to reference",
            "extra": "Current: 1731.92 ms, 98460e8: 4432.52 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.4459686979372628,
            "unit": "ratio to reference",
            "extra": "Current: 13780.16 ms, 98460e8: 30899.39 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4246302529614876,
            "unit": "ratio to reference",
            "extra": "Current: 4262.64 ms, 98460e8: 10038.48 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4326021715476566,
            "unit": "ratio to reference",
            "extra": "Current: 4957.48 ms, 98460e8: 11459.67 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.4460925580853041,
            "unit": "ratio to reference",
            "extra": "Current: 7044.26 ms, 98460e8: 15791.02 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.4055025002290976,
            "unit": "ratio to reference",
            "extra": "Current: 9909.51 ms, 98460e8: 24437.61 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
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
          "id": "18c42ad3cd58e24b33c61c2cf814c73fdb9719c7",
          "message": "Drop the constructs of an empty pattern from a union (#47)\n\nA union of the constructs of a mapping kept those of an empty pattern, such as\nthat of the named graphs of a triples map without graph maps. It now drops\nthem, but keeps one if it has nothing else, as Comunica gives bindings for a\nunion without operands.",
          "timestamp": "2026-12-15T10:02:50+01:00",
          "tree_id": "1c471366cec3274557c71ae243e573b2c1f8f981",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/18c42ad3cd58e24b33c61c2cf814c73fdb9719c7"
        },
        "date": 1797326220868,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.7456499488229273,
            "unit": "ratio to reference",
            "extra": "Current: 728.5 ms, 61959ba: 977 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.7817669834565294,
            "unit": "ratio to reference",
            "extra": "Current: 1110.5 ms, 61959ba: 1420.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.7968337730870713,
            "unit": "ratio to reference",
            "extra": "Current: 604 ms, 61959ba: 758 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.7635327635327636,
            "unit": "ratio to reference",
            "extra": "Current: 1072 ms, 61959ba: 1404 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.7062600321027287,
            "unit": "ratio to reference",
            "extra": "Current: 440 ms, 61959ba: 623 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.9338298037390428,
            "unit": "ratio to reference",
            "extra": "Current: 6019 ms, 61959ba: 6445.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.6899798251513114,
            "unit": "ratio to reference",
            "extra": "Current: 513 ms, 61959ba: 743.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.45950236587875476,
            "unit": "ratio to reference",
            "extra": "Current: 5957.89 ms, 98460e8: 12965.96 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.3174427313140218,
            "unit": "ratio to reference",
            "extra": "Current: 1862.7 ms, 98460e8: 5867.84 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.4362051767964896,
            "unit": "ratio to reference",
            "extra": "Current: 16075.86 ms, 98460e8: 36853.9 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.3992271675508819,
            "unit": "ratio to reference",
            "extra": "Current: 4869.4 ms, 98460e8: 12197.07 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4026741228314043,
            "unit": "ratio to reference",
            "extra": "Current: 5714.64 ms, 98460e8: 14191.72 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.40386080401161695,
            "unit": "ratio to reference",
            "extra": "Current: 7762.41 ms, 98460e8: 19220.52 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.4139368173292966,
            "unit": "ratio to reference",
            "extra": "Current: 11518.38 ms, 98460e8: 27826.42 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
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
          "id": "d578410afb607d00499516488d3174a5eb700c83",
          "message": "Write constant binds into the template of a CONSTRUCT (#48)\n\n* Write constant binds into the template of a CONSTRUCT\n\nThe pull-up of extends now treats a CONSTRUCT as a drop site: it deletes a\nbind its template does not read, and writes a ground term without blank nodes\ninto the template in place of the variable it binds. A rebuilt operation gets\nevery bind that leaves, dropped or risen, to write into what it reads.\n\n* Share the substitution of departed binds, and only write admitted terms\n\nA CONSTRUCT now only writes a term into its template where every position\nthat reads the variable admits it, as SPARQL cannot write a literal predicate,\nwhich patternsAdmitTermSubstitution checks next to admitsTermSubstitution.\nOne generic fold writes departed binds into expressions and template patterns,\nsubstituteTermInPattern keeps a pattern without the variable, and GROUP and\nCONSTRUCT drop their stable binds through one helper.\n\n* Stop the solution-modifier chain at the query form\n\nsolutionModifierChainOf walked on below the query form, so it sealed a\nsub-SELECT directly under it, which its documentation calls part of the\npattern. A CONSTRUCT now takes the constants that such a sub-SELECT projects.\n\n* Update the KROWN query plans\n\n* cleanup",
          "timestamp": "2026-12-15T12:58:16+01:00",
          "tree_id": "aa27a93be3932310efa745cbe0a489ca41d2d193",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/d578410afb607d00499516488d3174a5eb700c83"
        },
        "date": 1797336518838,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.9675870348139256,
            "unit": "ratio to reference",
            "extra": "Current: 403 ms, 61959ba: 416.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.9712023038156947,
            "unit": "ratio to reference",
            "extra": "Current: 674.5 ms, 61959ba: 694.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.9469026548672567,
            "unit": "ratio to reference",
            "extra": "Current: 374.5 ms, 61959ba: 395.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.9463487332339792,
            "unit": "ratio to reference",
            "extra": "Current: 635 ms, 61959ba: 671 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.7741935483870968,
            "unit": "ratio to reference",
            "extra": "Current: 288 ms, 61959ba: 372 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 1.145229566916314,
            "unit": "ratio to reference",
            "extra": "Current: 3517 ms, 61959ba: 3071 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.8810511756569848,
            "unit": "ratio to reference",
            "extra": "Current: 318.5 ms, 61959ba: 361.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.39497264052686476,
            "unit": "ratio to reference",
            "extra": "Current: 2977.8 ms, 98460e8: 7539.26 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.2935300519106255,
            "unit": "ratio to reference",
            "extra": "Current: 917.13 ms, 98460e8: 3124.47 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.37174951142178986,
            "unit": "ratio to reference",
            "extra": "Current: 7956.4 ms, 98460e8: 21402.59 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.378420259377497,
            "unit": "ratio to reference",
            "extra": "Current: 2671.42 ms, 98460e8: 7059.4 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3727331153422219,
            "unit": "ratio to reference",
            "extra": "Current: 3004.19 ms, 98460e8: 8059.91 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.37187848051960876,
            "unit": "ratio to reference",
            "extra": "Current: 3963.09 ms, 98460e8: 10656.94 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.38987885663963634,
            "unit": "ratio to reference",
            "extra": "Current: 6423.14 ms, 98460e8: 16474.7 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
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
          "id": "209bab769dd037f3d331c901ed19445b1fd1d9e4",
          "message": "Evaluate EXTEND chains in groups of independent binds (#49)\n\n* Evaluate EXTEND chains in groups of independent binds\n\nReplace Comunica's extend actor by one that evaluates the whole EXTEND chain\non top of an operation, piping one stream per group of binds that do not read\neach other's variables.\n\n* Compute the variables of an EXTEND chain once, and keep its grouping internal\n\n* Document the replaced extend actor in the engine configs",
          "timestamp": "2026-12-15T14:33:07+01:00",
          "tree_id": "88fe05b2b0db609b51abd8966e50e395a1a64e5a",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/209bab769dd037f3d331c901ed19445b1fd1d9e4"
        },
        "date": 1797343680203,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.7672,
            "unit": "ratio to reference",
            "extra": "Current: 479.5 ms, 61959ba: 625 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.7430221366698749,
            "unit": "ratio to reference",
            "extra": "Current: 772 ms, 61959ba: 1039 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.783287419651056,
            "unit": "ratio to reference",
            "extra": "Current: 426.5 ms, 61959ba: 544.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.7341834232466895,
            "unit": "ratio to reference",
            "extra": "Current: 748.5 ms, 61959ba: 1019.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.6716417910447762,
            "unit": "ratio to reference",
            "extra": "Current: 315 ms, 61959ba: 469 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.8205675272029016,
            "unit": "ratio to reference",
            "extra": "Current: 3846 ms, 61959ba: 4687 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.6651785714285714,
            "unit": "ratio to reference",
            "extra": "Current: 372.5 ms, 61959ba: 560 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.36094968534833094,
            "unit": "ratio to reference",
            "extra": "Current: 3539.03 ms, 98460e8: 9804.77 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.26272040082797754,
            "unit": "ratio to reference",
            "extra": "Current: 1096.03 ms, 98460e8: 4171.85 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.38267861356262045,
            "unit": "ratio to reference",
            "extra": "Current: 10606.21 ms, 98460e8: 27715.71 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4185943173274311,
            "unit": "ratio to reference",
            "extra": "Current: 3843.95 ms, 98460e8: 9183 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.42492774806586076,
            "unit": "ratio to reference",
            "extra": "Current: 4394.82 ms, 98460e8: 10342.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.392382902302884,
            "unit": "ratio to reference",
            "extra": "Current: 5519.74 ms, 98460e8: 14067.22 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.32266385462148794,
            "unit": "ratio to reference",
            "extra": "Current: 7400.43 ms, 98460e8: 22935.43 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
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
          "id": "5a22c235a3a1cb19924cbcee5ced3dbfe83f1eca",
          "message": "Drop the binds nothing above reads with a projection pushdown (#50)\n\n* Drop the binds nothing above reads with a projection pushdown\n\nAdd an optimize actor that walks the plan top-down with the variables each\noperation's solutions are read on, drops every BIND whose variable is not\nread, and narrows every projection to the variables read above it. Below a\nDISTINCT or REDUCED every variable is read up to the next projection, and\nEXISTS and SERVICE patterns are left alone.\n\nAfter unfolding, the constants of a view sit in a union of its definitions,\nwhich pull-up-extends cannot float them out of. Once pruning leaves one\nbranch they stand right under the projection, so the query engine now runs\nthe pushdown after prune-empty-operations.\n\n* Float the constants of view definitions into their heads\n\nA lowered mapping binds the constants of its term maps in the body, so every\nview definition had a head of variables. A pattern then unfolded into a union\nover all view definitions, whose constant binds pull-up-extends could not\nfloat out of that union, and that stayed in the plan once pruning left one\nbranch.\n\ncreateViewDefinitions now runs pullUpExtends on each construct first, as the\nmaterialization engine does, so the constants are in the heads and a pattern\nonly unfolds into the view definitions whose constants match it. Unfolding\n?trip a gtfs:Trip shrinks from a union of every view definition to its one\nmatch, without binds.\n\nThis makes the projection pushdown redundant: with it, the GTFS-Madrid-Bench\nplans are the same, so it is removed again.\n\n* Test the unfolding of constants that a view body binds\n\n- Add differential cases for a constant predicate and graph that the body\n  binds, which the head now takes, and a literal subject that it does not.\n- Bind the head variable named like a pattern variable from the data, as a\n  constant is now written into the head and leaves nothing to rename.\n\n* Optimize the naive unfolding with the projection pushdown again\n\nWriting the constants of view definitions into their heads made the RML\nquery source reach into the pull-up actor, which breaks the composability\nof the actors. The unfolding stays naive instead, and the projection\npushdown drops the binds it leaves behind.\n\n- Each join operand is now only read on the variables that several operands\n  may bind, rather than on all those of the other operands.\n- utils-mapping gains variablesReadByGroup, which the pull-up and the\n  pushdown share.\n- A read set is only copied when an operation adds a variable to it.\n\n* Push projections down with a traqula transformer\n\n- Each operation tells its inputs what is read of them in a pre-visitor,\n  and BINDs and projections are rewritten on the way back up. An operation\n  of another type reads every variable of its inputs, and one that several\n  operations hold is read on what any of them reads.\n- A projection of which nothing is read keeps a variable its input never\n  binds, or gets a coined one, instead of its first variable, whose BIND\n  then had to stay.\n- A union no longer reads the variables that several branches bind.\n\n* Revert \"Push projections down with a traqula transformer\"\n\nThis reverts commit 7839449af003aac57697419b9d525150f3187118.\n\n* Test a join on an unprojected key and a DISTINCT under ASK\n\n- Both operands of a join bind its key, which nothing projects, so both\n  binds stay.\n- A projection below a DISTINCT under ASK keeps every variable, and the\n  bind of one, as the DISTINCT tells solutions apart by all of them.\n\n* docs\n\n* Test that a DESCRIBE keeps every variable in scope\n\nA DESCRIBE is left as it is, so its pattern keeps the binds of the\nvariables it does not describe. This replaces the DISTINCT under ASK,\nwhich the existing DISTINCT test already covers.\n\n* Say that a projection is narrowed, not dropped",
          "timestamp": "2026-12-15T16:34:12+01:00",
          "tree_id": "dfdc74e2ee627e2fdb7dc439956d48e6845c3fb9",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/5a22c235a3a1cb19924cbcee5ced3dbfe83f1eca"
        },
        "date": 1797349496261,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.7098646034816247,
            "unit": "ratio to reference",
            "extra": "Current: 367 ms, 61959ba: 517 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.678671918964547,
            "unit": "ratio to reference",
            "extra": "Current: 603 ms, 61959ba: 888.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.7184035476718403,
            "unit": "ratio to reference",
            "extra": "Current: 324 ms, 61959ba: 451 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.6850763807285546,
            "unit": "ratio to reference",
            "extra": "Current: 583 ms, 61959ba: 851 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.6125,
            "unit": "ratio to reference",
            "extra": "Current: 245 ms, 61959ba: 400 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.7154614139233675,
            "unit": "ratio to reference",
            "extra": "Current: 2651.5 ms, 61959ba: 3706 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.6828012358393409,
            "unit": "ratio to reference",
            "extra": "Current: 331.5 ms, 61959ba: 485.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.34958844964722297,
            "unit": "ratio to reference",
            "extra": "Current: 2837.59 ms, 98460e8: 8116.95 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.27146997754665353,
            "unit": "ratio to reference",
            "extra": "Current: 853.39 ms, 98460e8: 3143.6 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3855184006636592,
            "unit": "ratio to reference",
            "extra": "Current: 8400.21 ms, 98460e8: 21789.4 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4294450100684401,
            "unit": "ratio to reference",
            "extra": "Current: 3060.49 ms, 98460e8: 7126.63 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4278184986976049,
            "unit": "ratio to reference",
            "extra": "Current: 3496.21 ms, 98460e8: 8172.17 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.39445918726405316,
            "unit": "ratio to reference",
            "extra": "Current: 4375.19 ms, 98460e8: 11091.61 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.3465293570097272,
            "unit": "ratio to reference",
            "extra": "Current: 5878.61 ms, 98460e8: 16964.26 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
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
          "id": "ce429861823e18c0de881928dfe1ec7ef58720cb",
          "message": "Drop the term type tests that mapping functions guarantee with an assertion pushdown (#51)\n\n* Copy the assertion pushdown of sparql-view-unfold verbatim\n\nTaken from jitsedesmet/sparql-view-unfold@a3c7d60, so that the adaptation to\nComunica in the next commits can be diffed against it.\n\n* Know that a mapping function gives a term wherever its arguments do\n\nEach mapping function gives a term, raises an expression error only on a\nmissing argument, or fails the query. A BIND of one over certainly bound\narguments thus certainly binds its variable.\n\n* Push down assertions after unfolding views\n\nAdds the push-down-assertions optimize actor, the assertion pushdown of\nsparql-view-unfold, after unfold-view-sources in the query engine. It drops the\nterm type test the unfolding puts on a head variable whose mapping function\nalready gives such a term.\n\nAdapted to Comunica:\n- It traverses with Comunica's transformer, and keeps the conjunction of an\n  assertion filter in a WeakMap for the pass instead of in its metadata.\n- A pattern or path it writes a term into keeps its metadata, such as its source.\n- A part that to-iri encodes stays a variable, as a term would be inserted as is.\n- The conjunction, cluster sets and partial evaluation join cpVars of\n  utils-mapping, without the parts only the ClusterSolver of the unfolding used.\n- The tests are ported to Jest; the evaluation tests compare against a Comunica\n  engine without the optimizations of this repository.\n\n* Update the GTFS-Madrid-Bench query plans\n\nEvery ISIRI, ISBLANK and BOUND filter is gone. q3, q4, q10, q12, q13, q14 and\nq18 give the same results as before; q1 still times out.\n\n* Reuse the shared helpers in the assertion pushdown\n\n- Fold TRIPLE() of ground terms through constructedTermOf.\n- Read an access off a term with one componentAlong, also in substitution.ts.\n- Build a written-out shape with tripleTerm.\n- Create the empty operation with createFilterFalse directly.\n- Test the cluster set with the meet of the assertion conjunction, and check\n  idempotence with expectIdempotent.\n\n* Simplify the ported assertion pushdown\n\n- Stop the fixpoint of collectAssertions when the substitution no longer\n  changes, keeping the round cap as the only guard.\n- Drop what no caller of this port reaches: TermClusterSet.mergeGroups and\n  rangeOf (now abstract), ClusterSet.hasGroup, the fallbacks for groups that\n  do not exist, and the private invariant checks only casts reached.\n- Rebuild the solution-preserving operations by copying them, keeping their\n  metadata, and bind a selected graph name through bindAssertedTerms.\n- Coin variable names lazily, as only a pattern leaf takes a shape.\n- Keep TransformationContext where the filter cache is not used, and trim\n  docs that carried the history of sparql-view-unfold.\n- Merge the quad-mode test helpers, and test cluster sets with an\n  AssertionClusterSet.\n\n* Fix the issues the review of the assertion pushdown found\n\n- A BGP that holds a union of a pattern per source, as assigning several\n  sources leaves it, is a join of its entries, and a pattern takes\n  assertions on its own; the pass crashed on it.\n- A mapping function certainly evaluates only for arguments in its domain,\n  as it reads the string value of an IRI or literal and gives no term for a\n  blank node. MAPPING_FUNCTION_SIGNATURES replaces MAPPING_FUNCTION_RANGES,\n  and a SOURCE binds its variables to literals.\n- true && b and false || b fold to b only where b is boolean-valued, through\n  one foldLogicalOperator shared with fold-static-expressions; in a BIND\n  they gave b itself.\n- A to-iri part keeps whether it is a variable, which decides its encoding;\n  renaming one is allowed.\n- An operation a filter adds nothing to is handed back to the traversal,\n  which copies it and meets a filter in it; it was mutated in place.\n\n* Restore the test that pruning drops an emptied union branch\n\nIt ran the FILTER(FALSE) normalisation of sparql-view-unfold, which is the\nprune-empty-operations actor here. The actor drops @rdfjs/types and\n@traqula/core, which only its internal types import.\n\n* cleanup",
          "timestamp": "2026-12-15T20:02:31+01:00",
          "tree_id": "49692a5d9396d6a1080da5756d2f17b9c66b4818",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/ce429861823e18c0de881928dfe1ec7ef58720cb"
        },
        "date": 1797362203724,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.6543408360128617,
            "unit": "ratio to reference",
            "extra": "Current: 610.5 ms, 61959ba: 933 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.6586157173756308,
            "unit": "ratio to reference",
            "extra": "Current: 913.5 ms, 61959ba: 1387 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.6820307281229125,
            "unit": "ratio to reference",
            "extra": "Current: 510.5 ms, 61959ba: 748.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.696415770609319,
            "unit": "ratio to reference",
            "extra": "Current: 971.5 ms, 61959ba: 1395 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.680161943319838,
            "unit": "ratio to reference",
            "extra": "Current: 420 ms, 61959ba: 617.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.6192018964836034,
            "unit": "ratio to reference",
            "extra": "Current: 3918 ms, 61959ba: 6327.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.497539975399754,
            "unit": "ratio to reference",
            "extra": "Current: 404.5 ms, 61959ba: 813 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.36636610837399525,
            "unit": "ratio to reference",
            "extra": "Current: 4760.89 ms, 98460e8: 12994.89 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.24555071244003904,
            "unit": "ratio to reference",
            "extra": "Current: 1464.98 ms, 98460e8: 5966.11 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3700640078990589,
            "unit": "ratio to reference",
            "extra": "Current: 14129.83 ms, 98460e8: 38182.13 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4091383749167548,
            "unit": "ratio to reference",
            "extra": "Current: 5123.98 ms, 98460e8: 12523.83 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4082822582752879,
            "unit": "ratio to reference",
            "extra": "Current: 5975.1 ms, 98460e8: 14634.74 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.38008936688750716,
            "unit": "ratio to reference",
            "extra": "Current: 7449.82 ms, 98460e8: 19600.18 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.3281335689790089,
            "unit": "ratio to reference",
            "extra": "Current: 9823.94 ms, 98460e8: 29938.85 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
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
          "id": "6a7b2e550c25db5bc09d0a24b710c59639fd10e9",
          "message": "Drop redundant projections, and push down assertions when materializing (#53)\n\n* Drop a projection that the projection right above it makes redundant\n\nThe unfolding wraps each view definition, a projection, in a projection onto\nthe pattern variables, and the projection pushdown narrows the inner one to the\nvariables of the outer one once it drops the binds between them. Projecting\ntwice is projecting once, and a projection distributes over a union, so the\npushdown now drops a projection right below another, possibly through unions,\nthat keeps all its variables.\n\n* Update the GTFS-Madrid-Bench query plans\n\nThe projections of view definitions right below the projection of their\nunfolding are gone.\n\n* Simplify the drop of redundant projections\n\n- Return the input of a dropped projection, which already dropped the\n  projections below it, rather than walking it again.\n- Rename withoutProjectionsKeeping to withoutRedundantProjections, and\n  document it on pushDownProjections too.\n- Merge the tests of binds between projections and of unions, and keep a\n  projection that the single variable kept when none is read does not cover.\n\n* Drop the projections that a CONSTRUCT or ASK makes redundant\n\nA CONSTRUCT only keeps the variables of its template, and an ASK none, so the\nprojection pushdown also drops a projection right below them, possibly through\nunions, that keeps all of these. The materialization engine now runs the\npushdown after prune-empty-operations, so the projection of each lowered\nmapping goes from its construct.\n\nA dropped projection walks its input again, as under an ASK it keeps one\nvariable where nothing is read.\n\n* Update the KROWN query plans\n\nEvery construct loses the projection of its lowered mapping.\n\n* Push down assertions in the materialization engine\n\nA lowered mapping tests that the join keys of a referencing object map are\nbound, which a SOURCE and the mapping functions over it already guarantee.\nThe materialization engine now runs the assertion pushdown before\npull-up-extends, as the query engine does, which drops these tests.\n\n* Update the KROWN query plans\n\nEvery BOUND filter on the join keys of a lowered mapping is gone.",
          "timestamp": "2026-12-16T12:56:56+01:00",
          "tree_id": "57c4a4d60490b4402a04cc8d4d82d81399acd8e7",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/6a7b2e550c25db5bc09d0a24b710c59639fd10e9"
        },
        "date": 1797422878546,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.6493374108053007,
            "unit": "ratio to reference",
            "extra": "Current: 318.5 ms, 61959ba: 490.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.7055449330783938,
            "unit": "ratio to reference",
            "extra": "Current: 553.5 ms, 61959ba: 784.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.7270560190703218,
            "unit": "ratio to reference",
            "extra": "Current: 305 ms, 61959ba: 419.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.7421875,
            "unit": "ratio to reference",
            "extra": "Current: 570 ms, 61959ba: 768 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.6671309192200557,
            "unit": "ratio to reference",
            "extra": "Current: 239.5 ms, 61959ba: 359 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.5967385295743505,
            "unit": "ratio to reference",
            "extra": "Current: 2159 ms, 61959ba: 3618 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.7057416267942583,
            "unit": "ratio to reference",
            "extra": "Current: 295 ms, 61959ba: 418 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.36783115742886446,
            "unit": "ratio to reference",
            "extra": "Current: 2550.59 ms, 98460e8: 6934.14 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.25451081326695296,
            "unit": "ratio to reference",
            "extra": "Current: 749.44 ms, 98460e8: 2944.63 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.356371238472543,
            "unit": "ratio to reference",
            "extra": "Current: 7483.46 ms, 98460e8: 20999.07 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4378976015080926,
            "unit": "ratio to reference",
            "extra": "Current: 3017.04 ms, 98460e8: 6889.82 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4222689658057566,
            "unit": "ratio to reference",
            "extra": "Current: 3465.13 ms, 98460e8: 8205.99 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.4091529676594676,
            "unit": "ratio to reference",
            "extra": "Current: 4183.41 ms, 98460e8: 10224.56 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.3544584652404109,
            "unit": "ratio to reference",
            "extra": "Current: 5739.52 ms, 98460e8: 16192.36 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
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
          "id": "7c3e4605226a7b8cd3c378f5521c15f86a844b8a",
          "message": "Measure GTFS-Madrid-Bench q7 in CI (#54)\n\n* Measure GTFS-Madrid-Bench q7 in CI\n\nq7 selects a route by its IRI in a FILTER. Trips and stops share properties\nwith routes, so the unfolded plan keeps branches over TRIPS.csv and STOPS.csv\nwhose IRI templates can never give that IRI.\n\nAs q7 has a parameter, the queries are now taken as the benchmark instantiates\nthem for its original data, which its data at scale 1 is. The plans of the\nother queries do not change.\n\n* Tighten the docs of the GTFS-Madrid-Bench query selection\n\n* Take only the queries with parameters from the original instances\n\nThe other queries keep their files, so their plans keep their comments and\nspacing. q7 takes the head of main as its reference.",
          "timestamp": "2026-12-16T13:18:49+01:00",
          "tree_id": "8c943c9dd571a3ac79e3e4b7bed593dff872e4a1",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/7c3e4605226a7b8cd3c378f5521c15f86a844b8a"
        },
        "date": 1797424407297,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.6798029556650246,
            "unit": "ratio to reference",
            "extra": "Current: 483 ms, 61959ba: 710.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.6725,
            "unit": "ratio to reference",
            "extra": "Current: 807 ms, 61959ba: 1200 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.8069187449718423,
            "unit": "ratio to reference",
            "extra": "Current: 501.5 ms, 61959ba: 621.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.6778846153846154,
            "unit": "ratio to reference",
            "extra": "Current: 775.5 ms, 61959ba: 1144 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.6660482374768089,
            "unit": "ratio to reference",
            "extra": "Current: 359 ms, 61959ba: 539 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.619235963727571,
            "unit": "ratio to reference",
            "extra": "Current: 3209.5 ms, 61959ba: 5183 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.6556603773584906,
            "unit": "ratio to reference",
            "extra": "Current: 417 ms, 61959ba: 636 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.9820848863772995,
            "unit": "ratio to reference",
            "extra": "Current: 4084 ms, 6a7b2e5: 4158.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.3451347633642066,
            "unit": "ratio to reference",
            "extra": "Current: 4091.73 ms, 98460e8: 11855.45 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.25739511040269814,
            "unit": "ratio to reference",
            "extra": "Current: 1184.09 ms, 98460e8: 4600.28 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.36693141494343456,
            "unit": "ratio to reference",
            "extra": "Current: 11817.37 ms, 98460e8: 32205.95 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.43743539974886314,
            "unit": "ratio to reference",
            "extra": "Current: 4447.34 ms, 98460e8: 10166.86 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.44047395997212463,
            "unit": "ratio to reference",
            "extra": "Current: 5058.14 ms, 98460e8: 11483.41 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.3856128560732315,
            "unit": "ratio to reference",
            "extra": "Current: 6159.36 ms, 98460e8: 15972.9 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.35567387864497907,
            "unit": "ratio to reference",
            "extra": "Current: 8940.36 ms, 98460e8: 25136.4 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "e07a331bd331c4ff080488f7ee2fc6a259930415",
          "message": "Skip the view definitions whose body binds another constant than the pattern (#52)\n\n* Copy the assertion pushdown of sparql-view-unfold verbatim\n\nTaken from jitsedesmet/sparql-view-unfold@a3c7d60, so that the adaptation to\nComunica in the next commits can be diffed against it.\n\n* Know that a mapping function gives a term wherever its arguments do\n\nEach mapping function gives a term, raises an expression error only on a\nmissing argument, or fails the query. A BIND of one over certainly bound\narguments thus certainly binds its variable.\n\n* Push down assertions after unfolding views\n\nAdds the push-down-assertions optimize actor, the assertion pushdown of\nsparql-view-unfold, after unfold-view-sources in the query engine. It drops the\nterm type test the unfolding puts on a head variable whose mapping function\nalready gives such a term.\n\nAdapted to Comunica:\n- It traverses with Comunica's transformer, and keeps the conjunction of an\n  assertion filter in a WeakMap for the pass instead of in its metadata.\n- A pattern or path it writes a term into keeps its metadata, such as its source.\n- A part that to-iri encodes stays a variable, as a term would be inserted as is.\n- The conjunction, cluster sets and partial evaluation join cpVars of\n  utils-mapping, without the parts only the ClusterSolver of the unfolding used.\n- The tests are ported to Jest; the evaluation tests compare against a Comunica\n  engine without the optimizations of this repository.\n\n* Update the GTFS-Madrid-Bench query plans\n\nEvery ISIRI, ISBLANK and BOUND filter is gone. q3, q4, q10, q12, q13, q14 and\nq18 give the same results as before; q1 still times out.\n\n* Reuse the shared helpers in the assertion pushdown\n\n- Fold TRIPLE() of ground terms through constructedTermOf.\n- Read an access off a term with one componentAlong, also in substitution.ts.\n- Build a written-out shape with tripleTerm.\n- Create the empty operation with createFilterFalse directly.\n- Test the cluster set with the meet of the assertion conjunction, and check\n  idempotence with expectIdempotent.\n\n* Simplify the ported assertion pushdown\n\n- Stop the fixpoint of collectAssertions when the substitution no longer\n  changes, keeping the round cap as the only guard.\n- Drop what no caller of this port reaches: TermClusterSet.mergeGroups and\n  rangeOf (now abstract), ClusterSet.hasGroup, the fallbacks for groups that\n  do not exist, and the private invariant checks only casts reached.\n- Rebuild the solution-preserving operations by copying them, keeping their\n  metadata, and bind a selected graph name through bindAssertedTerms.\n- Coin variable names lazily, as only a pattern leaf takes a shape.\n- Keep TransformationContext where the filter cache is not used, and trim\n  docs that carried the history of sparql-view-unfold.\n- Merge the quad-mode test helpers, and test cluster sets with an\n  AssertionClusterSet.\n\n* Skip the view definitions whose body binds another constant\n\nA lowered mapping binds the constant of a term map with a BIND, so every head\nis variables, and a pattern such as ?trip a gtfs:Trip unfolded into every view\ndefinition of its graph. Only the optimizations after the unfolding found that\nall but one match nothing, and building and pruning that union was most of the\ntime of a short query.\n\nThe RML query source now leaves out a view definition whose body binds a head\nvariable to another constant than the pattern has at its position, before\nnaming any of its variables. getBodyConstants finds those constants with a\nnaive walk over filters, projections, joins and BINDs, without depending on an\noptimize actor. What it misses is still unfolded, and left to the pushdown of\nassertions and the other optimizations, as before.\n\n* Update the GTFS-Madrid-Bench query plans\n\nThe plans are the same up to the names of the fresh variables, except q3: with\nfewer branches to float over, the BIND of ?location now goes above the DISTINCT\nand the OPTIONALs. q3, q4, q10, q12, q13, q14 and q18 give the same results as\nbefore; q1 still times out.\n\n* Get the constant bindings of an operation from utils-mapping\n\ngetBodyConstants moves to utils-mapping as getConstantBindings, next to\nmapOperationVariables, as it knows nothing of the unfolding. It replaces\ndirectExtensions, which only read the chain of BINDs at the top of an operation\nand which nothing used. A term is ground by termIsStaticTerm of utils-mapping\nrather than by a copy of it.\n\nBreaking: utils-mapping no longer exports directExtensions.\n\n* Skip the view definitions whose IRI template can not give the pattern's IRI\n\nutils-mapping gains word equations: a Word is a string with variables, such as\nthe IRIs that a template gives, and wordsMayBeEqual solves the equation of two\nwords, with each variable standing for any string. getIriWords gives the words\nof an IRI or a call of to-iri, which gives its value, or its base IRI followed\nby its value. getIriWordBindings finds the words of the IRIs that an operation\nbinds variables to, with the walk of getConstantBindings, which is now shared.\n\nThe unfolding now also leaves out a view definition whose body binds a head\nvariable to IRIs of words that the term of the pattern is not, such as\nhttp://example.org/stops/{stop_id} for http://example.org/routes/1, or to\nIRIs where the pattern has a literal. Only the unfolding uses them for now.\n\nOn GTFS-Madrid-Bench at scale 1, SELECT * WHERE { <a stop> ?p ?o } now reads\nSTOPS.csv only, rather than every CSV file, and gives the same 11 solutions.\nThe plans of the queries in CI do not change, as none of them has an IRI where\na template gives one.\n\n* Say that a repeated variable is taken as two in the word equations\n\nA Word has no names for its variables, so getIriWords makes a reference that\na template uses twice two variables, and wordsMayBeEqual solves the equation\nwithout the repetition. That only adds solutions: false still holds for the\nequation with the repeated variable, while true may not. The documentation\nclaimed that no variable occurs twice; it now says what is solved instead, and\na test shows a template that references a value twice.\n\n* Mark the assumptions of the word equations in the code\n\nComments marked ASSUMPTION say where getIriWords drops the names of the variables and the encoding, where wordsMayBeEqual takes every variable as free and occurring once, and why the unfolding only acts on an answer that the words are never equal.\n\n* Test that a floating term reads no bind below it that leaves\n\nOn main, only an engine test reached the check of pull-up-extends that the term\nof a bind leaving past a reader reads no bind below it that leaves too, through\nthe union that the naive unfolding builds. The unfolding no longer builds that\nunion, so the check is tested in the pull-up itself: the term is written in past\nsuch a bind, and kept below the reader if it reads one. A second pass then\nwrites it in, as the first wrote the bind below into it.\n\n* Find what never matches in the unification, also for a repeated variable\n\nThe check that a body binds a head variable to no term that the pattern has\nthere ran before the unification, and only compared a term of the pattern with\nthe head term at its position. It missed a pattern variable that occurs twice:\n?x ?p ?x never matches a head whose subject is ex:a and whose object is a\ntemplate that never gives ex:a, but each position by itself may match.\n\nThe unification now knows what the body binds the head variables to, as a\nKnownBinding per view definition: a constant, or the IRIs of words. requireSame\nfinds two values that are never the same term, and each value of a pattern\nvariable is compared with every other value of it, not only with the first. A\ntriple term of the pattern never matches a variable bound to an IRI or to\nanother constant. The separate check before the unification is gone, so the\nhead of a view definition that does not match is named before it is left out,\nwhich only takes fresh variable names.\n\n* Update the GTFS-Madrid-Bench query plans\n\nOnly the names of the fresh variables change, as the head of a view definition that does not match is now named before the unification leaves it out. The queries give the same results.\n\n* Simplify the unification of known bindings, and solve words faster\n\n- HeadUnification keeps one group of values per pattern variable, the first\n  being its value, rather than a map of values next to a map of groups.\n- A value is the same as itself without solving a word equation. Every body\n  variable that a pattern variable is named after was compared with itself,\n  which took most of the time of building a plan: q7 now takes 30 ms to plan\n  rather than 207 ms.\n- wordsMayBeEqual compares the characters before the first variable and after\n  the last one before it fills its table, which decides templates with another\n  path at their first differing character, and marks a variable with null so\n  that undefined no longer also means the end of a word.\n- A constant IRI is its one word (getIriWordsOfTerm), so a KnownBinding of a\n  term is only a constant that is no IRI, and the copy of the words of an IRI\n  in HeadUnification is gone.\n- VariableRenaming keys the bindings by their new names, which also covers the\n  variables of a triple term of the head.\n- The tests of utils-mapping share their helpers, and test constants that are\n  literals or triple terms, and constants within a triple term of the head.",
          "timestamp": "2026-12-16T15:31:17+01:00",
          "tree_id": "90ea0436a81fa911ed12dcdcc7313cbf427f50ec",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/e07a331bd331c4ff080488f7ee2fc6a259930415"
        },
        "date": 1797432251364,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.4238517324738114,
            "unit": "ratio to reference",
            "extra": "Current: 263 ms, 61959ba: 620.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.37903603182030887,
            "unit": "ratio to reference",
            "extra": "Current: 405 ms, 61959ba: 1068.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.4010938924339107,
            "unit": "ratio to reference",
            "extra": "Current: 220 ms, 61959ba: 548.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.4506292352371733,
            "unit": "ratio to reference",
            "extra": "Current: 465.5 ms, 61959ba: 1033 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.16149732620320856,
            "unit": "ratio to reference",
            "extra": "Current: 75.5 ms, 61959ba: 467.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.589573669096532,
            "unit": "ratio to reference",
            "extra": "Current: 2669 ms, 61959ba: 4527 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.21141837644959857,
            "unit": "ratio to reference",
            "extra": "Current: 118.5 ms, 61959ba: 560.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.8269127155172413,
            "unit": "ratio to reference",
            "extra": "Current: 3069.5 ms, 6a7b2e5: 3712 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.3567668864864817,
            "unit": "ratio to reference",
            "extra": "Current: 3511.3 ms, 98460e8: 9842.01 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.2686774669795984,
            "unit": "ratio to reference",
            "extra": "Current: 1040.2 ms, 98460e8: 3871.57 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.39372593134111367,
            "unit": "ratio to reference",
            "extra": "Current: 10580.82 ms, 98460e8: 26873.56 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.44407853624117244,
            "unit": "ratio to reference",
            "extra": "Current: 3978.21 ms, 98460e8: 8958.34 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.44107006045892805,
            "unit": "ratio to reference",
            "extra": "Current: 4572.09 ms, 98460e8: 10365.91 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.39335478400984336,
            "unit": "ratio to reference",
            "extra": "Current: 5455.71 ms, 98460e8: 13869.7 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.3780109878209594,
            "unit": "ratio to reference",
            "extra": "Current: 7771.05 ms, 98460e8: 20557.73 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "941de2d76c8510671ce885cd4f09a6677b1ab0ca",
          "message": "Empty a filter with a sameTerm whose operands are never the same term (#56)\n\n* Share the known bindings of the unfolding in utils-mapping\n\nKnownBinding, toKnownBinding, and the check of HeadUnification that two known\nbindings may be the same term, as knownBindingsMayBeEqual, move to\nutils-mapping, so that the assertion pushdown can use them as well.\n\n* Empty a filter with a sameTerm whose operands are never the same term\n\nThe assertion pushdown moves sameTerm(?x, <iri>) through BIND(e AS ?x) as the\ncondition sameTerm(e, <iri>), which it kept when e is a call of to-iri. A\nFILTER(?route = gtfsroute:4__1___) thus left a branch over TRIPS.csv and one\nover STOPS.csv in GTFS-Madrid-Bench q7, whose templates never give a route.\n\ncollectAssertions now finds a conjunct contradictory if it is a sameTerm of two\nvalues whose known bindings are never the same term, by the word equations of\ntheir IRIs (isUnsatisfiableSameTerm), and the filter is then empty. Such a\nconjunct is false or an error, which a condition reads as false, so the fold\nneeds no proof that to-iri gives a term. getKnownBinding gives what an\nexpression is known to give: a term without variables, or the IRIs of to-iri.\n\n* Update the GTFS-Madrid-Bench query plans\n\nq7 no longer reads TRIPS.csv for gtfs:shortName and STOPS.csv for\ndct:description of the route: 28 rather than 30 SOURCE operations, with the\nsame 2 solutions. The plans of the other queries do not change.\n\n* Simplify the shared known bindings\n\n- getKnownBindingOfTerm replaces toKnownBinding, and knows nothing of a term\n  with variables, so that the unfolding no longer checks that itself.\n- knownBindingsMayBeEqual takes an unknown binding, which may be any term.\n- getKnownBindings moves from the unfolding to utils-mapping, next to what it\n  builds.\n- The check of a sameTerm that never holds is private to collectAssertions,\n  as it is only sound where an error is false, and only runs on a conjunct\n  that is no assertion.",
          "timestamp": "2026-12-16T16:32:55+01:00",
          "tree_id": "3cce4065ba126508f8ea217488ac6cc890451e33",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/941de2d76c8510671ce885cd4f09a6677b1ab0ca"
        },
        "date": 1797435832490,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.42672919109026963,
            "unit": "ratio to reference",
            "extra": "Current: 182 ms, 61959ba: 426.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.37192282102461743,
            "unit": "ratio to reference",
            "extra": "Current: 279.5 ms, 61959ba: 751.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.3771289537712895,
            "unit": "ratio to reference",
            "extra": "Current: 155 ms, 61959ba: 411 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.44229390681003583,
            "unit": "ratio to reference",
            "extra": "Current: 308.5 ms, 61959ba: 697.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.17795275590551182,
            "unit": "ratio to reference",
            "extra": "Current: 56.5 ms, 61959ba: 317.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.5798111162718688,
            "unit": "ratio to reference",
            "extra": "Current: 1872.5 ms, 61959ba: 3229.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.17421602787456447,
            "unit": "ratio to reference",
            "extra": "Current: 75 ms, 61959ba: 430.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.8766233766233766,
            "unit": "ratio to reference",
            "extra": "Current: 2295 ms, 6a7b2e5: 2618 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.3683337817795107,
            "unit": "ratio to reference",
            "extra": "Current: 2817.07 ms, 98460e8: 7648.16 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.24829784877847597,
            "unit": "ratio to reference",
            "extra": "Current: 778.44 ms, 98460e8: 3135.11 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3667217810200834,
            "unit": "ratio to reference",
            "extra": "Current: 7655.82 ms, 98460e8: 20876.37 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4383738942769138,
            "unit": "ratio to reference",
            "extra": "Current: 2912.06 ms, 98460e8: 6642.86 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.41835381314057196,
            "unit": "ratio to reference",
            "extra": "Current: 3219.64 ms, 98460e8: 7695.97 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.38728813369698856,
            "unit": "ratio to reference",
            "extra": "Current: 4024.76 ms, 98460e8: 10392.15 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.3582667828056886,
            "unit": "ratio to reference",
            "extra": "Current: 5583.4 ms, 98460e8: 15584.47 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "fd374d78b2df13598709b393837619f4b59075f7",
          "message": "Optimize the view definitions of a mapping once, before unfolding (#55)\n\n* Optimize the view definitions of a mapping once, before unfolding\n\nThe RML query source unfolded each pattern over the view definitions as the\nlowering gives them, so the optimizers derived the same facts about a view\ndefinition again for every pattern, in every query: its constant binds, its\nempty branches, and the term types its mapping functions guarantee.\n\nThe source now splits the parsed constructs into a construct per quad, and\nruns them once through the optimize-query-operation mediator, as the\nmaterialization engine does. Pull-up-extends writes their constant binds into\nthe heads, so the unification rejects a view definition with another constant\nthan the pattern before anything is built, and prune-empty-operations drops\nthe constructs that generate nothing. The context leaves out the query sources,\nas identifying them is what identifies the mapping. Identified sources are\ncached, so this happens once per mapping.\n\nA view definition now only tests the term types of its head where its body\ndoes not certainly bind a term its positions admit, by cpMetaOf, and generates\nnothing where the body never does. This keeps a view definition sound whatever\nthe optimizers do with a filter that a CONSTRUCT makes redundant.\n\nutils-mapping now exports RangeSet and its ranges.\n\n* Let the optimizers drop the term type tests of the view definitions\n\nThe term type tests of a view definition are now added to its construct\nbefore it is optimized, so that push-down-assertions drops the ones the body\nguarantees and prune-empty-operations the constructs that generate nothing.\nThis replaces the analysis with cpMetaOf in quadValidity, which repeated what\nthose optimizers do, and with it the RangeSet export of utils-mapping and the\ncast to the operations of Traqula.\n\ncreateViewDefinitionConstructs splits the constructs per quad and filters them\nbefore optimizing, and createViewDefinitions only splits them per quad after.\nThe fresh-term check reuses unstableOperators of utils-mapping. The GTFS plans\ndo not change.\n\n* Drop getConstantBindings, as the optimizers write the constants into the heads\n\nOnce its view definitions are optimized, a body binds no constants for\ngetConstantBindings to find: on GTFS-Madrid-Bench it found none of them, and\nthe plans do not change without it. The view definitions now only know the IRI\nwords of their bodies, so the unification no longer compares a constant of the\nbody with another constant, and the walk of utils-mapping keeps its tests\nthrough getIriWordBindings.\n\nBreaking: utils-mapping no longer exports getConstantBindings.\n\n* Know only the IRI words of a body, and pass view definitions to the source\n\nA view definition now only carries the words of the IRIs that its body binds,\nas iriWordBindings, since the optimizers write its constants into the head.\nKnownBinding and toKnownBinding go: the unification reads the words of a value\ndirectly, of which a constant that is no IRI has none. getIriWordBindings walks\nfor words itself, without the generic walk that getConstantBindings shared.\n\nQuerySourceRml takes the view definitions, which the identify actor builds from\nthe optimized constructs, so that the type carries their guarantee, and it is\nno component of its own. The fresh-term check reuses unstableFunctionCalledBy.\n\n* Drop the type-only dependency on the algebra of Traqula\n\ndepcheck does not count a type-only import as a use, so the cast of the\nfresh-term check takes its type from unstableFunctionCalledBy itself.",
          "timestamp": "2026-12-16T17:06:00+01:00",
          "tree_id": "31bb72d0443c6c95684d37f5151f554416b1666a",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/fd374d78b2df13598709b393837619f4b59075f7"
        },
        "date": 1797437898082,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.40304182509505704,
            "unit": "ratio to reference",
            "extra": "Current: 212 ms, 61959ba: 526 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.32597266035751843,
            "unit": "ratio to reference",
            "extra": "Current: 310 ms, 61959ba: 951 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.355601233299075,
            "unit": "ratio to reference",
            "extra": "Current: 173 ms, 61959ba: 486.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.43226531759415404,
            "unit": "ratio to reference",
            "extra": "Current: 384.5 ms, 61959ba: 889.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.1457345971563981,
            "unit": "ratio to reference",
            "extra": "Current: 61.5 ms, 61959ba: 422 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.5580969807868252,
            "unit": "ratio to reference",
            "extra": "Current: 2135 ms, 61959ba: 3825.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.1606425702811245,
            "unit": "ratio to reference",
            "extra": "Current: 80 ms, 61959ba: 498 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.8310177705977383,
            "unit": "ratio to reference",
            "extra": "Current: 2572 ms, 6a7b2e5: 3095 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.35214394024615575,
            "unit": "ratio to reference",
            "extra": "Current: 2893.27 ms, 98460e8: 8216.14 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.2634689628553698,
            "unit": "ratio to reference",
            "extra": "Current: 835.91 ms, 98460e8: 3172.7 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3818936436656945,
            "unit": "ratio to reference",
            "extra": "Current: 8254.34 ms, 98460e8: 21614.24 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.441248663316197,
            "unit": "ratio to reference",
            "extra": "Current: 3165.77 ms, 98460e8: 7174.58 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4436580769951124,
            "unit": "ratio to reference",
            "extra": "Current: 3647.74 ms, 98460e8: 8221.96 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.3916908540051671,
            "unit": "ratio to reference",
            "extra": "Current: 4370.09 ms, 98460e8: 11156.98 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.3674578820099007,
            "unit": "ratio to reference",
            "extra": "Current: 6408.44 ms, 98460e8: 17439.93 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "270c400729083d6c36c53f715fc086ea68907435",
          "message": "Write the variable a bind renames into a CONSTRUCT template (#57)\n\n* Write the variable a bind renames into a CONSTRUCT template\n\nA bind of a variable, `?o := ?a`, binds ?o to the term of ?a, or leaves it\nunbound with ?a, so a template instantiates the same with ?a in place of ?o.\nThe pull-up now drops such a bind at a CONSTRUCT and writes ?a into the\ntemplate, in any position.\n\nThe template is a reader of the binds below it, like the expressions of other\noperations, so settling the dispositions keeps the binds whose term it does not\nadmit. The term of a bind may no longer read another bind of its chain that\nleaves: one above it is bound where the template reads it, unbound where the\nbind is evaluated.\n\n* Pull up extends again after the projection pushdown when materializing\n\nA lowered mapping projects onto the variables of its template, which keeps the\nbinds that rename a variable below the projection, until the projection\npushdown drops it as the CONSTRUCT makes it redundant. The materialization\nengine now runs pull-up-extends after it too, which writes the renamed\nvariables into the template.\n\n* Simplify the readers of pull-up-extends\n\n- Check the departed binds a term reads before the kind of reader, with early\n  returns.\n- Inline departedBelow, which has one caller left.\n- Keep the predicate of dropStableBinds required.\n- Document that a CONSTRUCT template is a reader of settleDispositions.\n\n* Leave out the projection that ends a relation when lowering its dataset\n\nThe template of a construct only reads the quad attributes, so the projection\nonto them that ends a triples map is redundant. It kept the binds that rename\nan attribute below it, which the projection pushdown only drops when no\ngraph filter stands between it and the construct, so pull-up-extends ran a\nsecond time for them. The lowering now leaves the projection out, and one run\nwrites the renamed variables into the template, also for a graph map that is\nnot constant.\n\n* Update the KROWN query plans\n\nThe binds that rename the object of a construct are gone: the template reads\nthe source variable.\n\n* Test the lowering of a projection, and leaving out the one ending a relation\n\nA triples map no longer reaches the lowering of a projection, which kept the\ncoverage below its threshold.\n\n* cleaner\n\n* Keep the lowering one to one, and pull up extends again instead\n\nAll optimizations happen on the SPARQL algebra, so the lowering keeps the\nprojection that ends a triples map. The materialization engine runs\npull-up-extends again after the projection pushdown drops it.\n\n* Write a chain of renamings into a CONSTRUCT template in one pass\n\nA bind that renames the variable of a stable construction below it now reads\nthat construction, if it only reads variables bound below the chain, so its\nterm is the same wherever in the chain. `BIND(?q AS ?p) BIND(?p AS ?o)` then\nwrites ?q for both into the template in one pass.\n\n* Write the query of the chain of renamings as one template literal\n\n* Drop the one-pass resolution of chains of renamings\n\nNo query plan of the benchmarks has a chain of renamings, so the pull-up keeps\none rule for every bind. A chain leaves one link per pass, which the tests now\nshow.",
          "timestamp": "2026-12-16T17:23:43+01:00",
          "tree_id": "d61588cf1a7f3a5b4f0338aee1ea3220adc1c9d1",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/270c400729083d6c36c53f715fc086ea68907435"
        },
        "date": 1797439063528,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.4148740012292563,
            "unit": "ratio to reference",
            "extra": "Current: 337.5 ms, 61959ba: 813.5 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.35440263061746435,
            "unit": "ratio to reference",
            "extra": "Current: 485 ms, 61959ba: 1368.5 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.37579169598874035,
            "unit": "ratio to reference",
            "extra": "Current: 267 ms, 61959ba: 710.5 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.4393645873692367,
            "unit": "ratio to reference",
            "extra": "Current: 567 ms, 61959ba: 1290.5 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.12439807383627609,
            "unit": "ratio to reference",
            "extra": "Current: 77.5 ms, 61959ba: 623 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.5879773433217613,
            "unit": "ratio to reference",
            "extra": "Current: 3218 ms, 61959ba: 5473 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.13765918738629473,
            "unit": "ratio to reference",
            "extra": "Current: 113.5 ms, 61959ba: 824.5 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.8460861917326298,
            "unit": "ratio to reference",
            "extra": "Current: 3848 ms, 6a7b2e5: 4548 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.31955448295096767,
            "unit": "ratio to reference",
            "extra": "Current: 4061.65 ms, 98460e8: 12710.36 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.23641330852791168,
            "unit": "ratio to reference",
            "extra": "Current: 1152.78 ms, 98460e8: 4876.13 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3546339232252097,
            "unit": "ratio to reference",
            "extra": "Current: 12029.85 ms, 98460e8: 33921.89 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.45690842527626907,
            "unit": "ratio to reference",
            "extra": "Current: 4827.89 ms, 98460e8: 10566.43 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.44652516031027867,
            "unit": "ratio to reference",
            "extra": "Current: 5403.92 ms, 98460e8: 12102.16 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.3928565387442894,
            "unit": "ratio to reference",
            "extra": "Current: 6479.6 ms, 98460e8: 16493.55 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.37445451983363864,
            "unit": "ratio to reference",
            "extra": "Current: 9317.48 ms, 98460e8: 24882.8 ms\nMachine: Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "52da2ddf79b14926554e6c119541e8eef021ed4c",
          "message": "Drop a redundant projection through every operation but a join (#60)\n\n* Drop a projection below a filter that only reads what it keeps\n\nA projection right below a CONSTRUCT, ASK or projection was only dropped\nthrough unions, so the graph FILTER of a non-constant graph map kept it, and\nthe renamings below it. A filter binds no variable, so the projection is now\ndropped through it when it keeps the variables the filter reads too.\n\n* Drop redundant projections in the top-down pass\n\nThe pass already knows, at a projection, every variable read above it up to\nthe next projection, CONSTRUCT, ASK or GROUP, so it drops the projection there\ninstead of in a second walk through unions and filters. Every operation with\none input now passes through, as the variables it reads or binds are among\nthose read above; only a join stops it, as it could join on a hidden variable.",
          "timestamp": "2026-12-17T10:20:12+01:00",
          "tree_id": "08fadca61efeb152d98a22e2a298b6804e552eb4",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/52da2ddf79b14926554e6c119541e8eef021ed4c"
        },
        "date": 1797499900140,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.40488301119023395,
            "unit": "ratio to reference",
            "extra": "Current: 199 ms, 61959ba: 491.5 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.31808396124865446,
            "unit": "ratio to reference",
            "extra": "Current: 295.5 ms, 61959ba: 929 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.3830034924330617,
            "unit": "ratio to reference",
            "extra": "Current: 164.5 ms, 61959ba: 429.5 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.4241504854368932,
            "unit": "ratio to reference",
            "extra": "Current: 349.5 ms, 61959ba: 824 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.1303780964797914,
            "unit": "ratio to reference",
            "extra": "Current: 50 ms, 61959ba: 383.5 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.5665140796226938,
            "unit": "ratio to reference",
            "extra": "Current: 2042 ms, 61959ba: 3604.5 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.16276477146042365,
            "unit": "ratio to reference",
            "extra": "Current: 73 ms, 61959ba: 448.5 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.8363184961872673,
            "unit": "ratio to reference",
            "extra": "Current: 2358 ms, 6a7b2e5: 2819.5 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.3288558149958989,
            "unit": "ratio to reference",
            "extra": "Current: 2603.63 ms, 98460e8: 7917.25 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.24440500220631453,
            "unit": "ratio to reference",
            "extra": "Current: 740.23 ms, 98460e8: 3028.71 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3475136833780428,
            "unit": "ratio to reference",
            "extra": "Current: 7391.86 ms, 98460e8: 21270.71 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.46613852078638796,
            "unit": "ratio to reference",
            "extra": "Current: 3172.5 ms, 98460e8: 6805.92 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4407464304183183,
            "unit": "ratio to reference",
            "extra": "Current: 3506.88 ms, 98460e8: 7956.69 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.4044607064142871,
            "unit": "ratio to reference",
            "extra": "Current: 4385.61 ms, 98460e8: 10843.1 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.3593831573106536,
            "unit": "ratio to reference",
            "extra": "Current: 6109.57 ms, 98460e8: 17000.16 ms\nMachine: Intel(R) Xeon(R) 6973P-C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "fe2eb993d76e38f28c7c38c1b491c3566223b67f",
          "message": "Prune the union branches and join operands that never join, in the assertion pushdown (#58)\n\n* Prune the union branches and join operands that never join\n\nAdd an optimize actor that walks the plan top-down with the join partners\nof each operation: the other operands of a join, and the left operand of an\nOPTIONAL or MINUS for its right operand. A union branch or join operand that\ncertainly binds a variable that every branch of a partner certainly binds to\na term of another term type, or of a template whose words never equal its\nown, becomes FILTER(false), which prune-empty-operations removes. The\noperands of a join are pruned until none changes.\n\nThe query engine runs it after push-down-assertions and before\npull-up-extends. On GTFS-Madrid-Bench, every query in CI reads fewer\nlogical sources, with the same solutions.\n\n* Simplify the pruning of branches that never join\n\n- Read the bindings of each branch once per pass, and run the join fixpoint\n  as a recursion on a changed join.\n- Share one step that unwraps projections, filters, solution modifiers and\n  the left operand of OPTIONAL and MINUS between both walks.\n- Compare term types with RangeSet.meet, whose type utils-mapping now\n  exports, and move getInputs and withInputs to utils-mapping.\n\n* Prune the branches that never join in the assertion pushdown\n\nThe pruning of the union branches and join operands that never join moves\nfrom its own actor into push-down-assertions, which runs it after pushing\nits filters, so that the branches see the assertions pushed into them. Its\nactor now also runs on a plan with a JOIN, OPTIONAL or MINUS and no filter.\n\nThis is the first step towards sharing the assertions of one join operand\nwith the others, which the pushdown will place, so the separate actor would\nonly be removed again. The plans do not change.\n\n* Prune the branches that never join in every EXISTS scope\n\n- Run the pruning in the scope pass of the pushdown, so that it also\n  prunes the joins within the pattern of an EXISTS.\n- Skip reading the bindings of a branch that has no join partners.\n- Test that a branch is read with the assertions pushed into it, and\n  build the expected empty branch with createFilterFalse.\n- Name the pruning in the READMEs and the overview of the pushdown.\n\n* Read no bind of a variable of the solution of an EXISTS\n\nWithin the pattern of an EXISTS, a variable of the solution it is evaluated\nfor keeps that value, whatever a BIND in the pattern says, so the pruning\nno longer takes what such a BIND gives as what the variable is bound to.\nIts term types already include the value of the solution.\n\n* Declare the RDF types that the assertion pushdown now imports\n\n* cleanup\n\n* Add the trailing comma that the linter requires",
          "timestamp": "2026-12-17T12:44:22+01:00",
          "tree_id": "e11b3814b3a01bd78c0e27363723dd317838837e",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/fe2eb993d76e38f28c7c38c1b491c3566223b67f"
        },
        "date": 1797508567429,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3720508166969147,
            "unit": "ratio to reference",
            "extra": "Current: 205 ms, 61959ba: 551 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.2933723196881092,
            "unit": "ratio to reference",
            "extra": "Current: 301 ms, 61959ba: 1026 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.3682692307692308,
            "unit": "ratio to reference",
            "extra": "Current: 191.5 ms, 61959ba: 520 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.4310438074634938,
            "unit": "ratio to reference",
            "extra": "Current: 398.5 ms, 61959ba: 924.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.1145475372279496,
            "unit": "ratio to reference",
            "extra": "Current: 50 ms, 61959ba: 436.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.04693359138744405,
            "unit": "ratio to reference",
            "extra": "Current: 194 ms, 61959ba: 4133.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04077849860982391,
            "unit": "ratio to reference",
            "extra": "Current: 22 ms, 61959ba: 539.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.19302989334535076,
            "unit": "ratio to reference",
            "extra": "Current: 642.5 ms, 6a7b2e5: 3328.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.33724525246979126,
            "unit": "ratio to reference",
            "extra": "Current: 3075.06 ms, 98460e8: 9118.16 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.24390574090400796,
            "unit": "ratio to reference",
            "extra": "Current: 892.02 ms, 98460e8: 3657.25 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3596115360441395,
            "unit": "ratio to reference",
            "extra": "Current: 8924.68 ms, 98460e8: 24817.56 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4425073411384122,
            "unit": "ratio to reference",
            "extra": "Current: 3599.57 ms, 98460e8: 8134.48 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4411084034246418,
            "unit": "ratio to reference",
            "extra": "Current: 4125.9 ms, 98460e8: 9353.49 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.39867371627600723,
            "unit": "ratio to reference",
            "extra": "Current: 5048.24 ms, 98460e8: 12662.59 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.37373670411904675,
            "unit": "ratio to reference",
            "extra": "Current: 7182.48 ms, 98460e8: 19218.03 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "79e9154b60c3409577016764aec02f9314436b81",
          "message": "Run the RML-Core test cases on query-sparql-rml (#62)\n\n* Run the RML-Core test cases on query-sparql-rml\n\nThe runner of the RML-Core test cases moves to the repository root and runs\nthem on an engine module, as rdf-test-suite does, so both engines share it.\nThe query engine selects the quads of a mapping from the default graph and\nevery named graph, as a CONSTRUCT only yields triples and would miss the\nquads of the 7 test cases with graph maps. All 82 test cases pass on both.\n\n* Simplify the RML test case runner\n\n- Pin the RML-Core test cases once, as the default of the runner, and key\n  the CI cache on it.\n- Pass the engines the URL of the mapping instead of its path.\n- Drop the DISTINCT of the query engine, whose unfolding yields no\n  duplicates, and the doc comments that repeat each other.",
          "timestamp": "2026-12-17T13:34:48+01:00",
          "tree_id": "3a9969884356027f2864e20b271ada4bd07e0555",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/79e9154b60c3409577016764aec02f9314436b81"
        },
        "date": 1797511551418,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3974208675263775,
            "unit": "ratio to reference",
            "extra": "Current: 169.5 ms, 61959ba: 426.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.3312841530054645,
            "unit": "ratio to reference",
            "extra": "Current: 242.5 ms, 61959ba: 732 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.4097938144329897,
            "unit": "ratio to reference",
            "extra": "Current: 159 ms, 61959ba: 388 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.43661971830985913,
            "unit": "ratio to reference",
            "extra": "Current: 310 ms, 61959ba: 710 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.12797619047619047,
            "unit": "ratio to reference",
            "extra": "Current: 43 ms, 61959ba: 336 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.05008944543828265,
            "unit": "ratio to reference",
            "extra": "Current: 168 ms, 61959ba: 3354 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.05170239596469105,
            "unit": "ratio to reference",
            "extra": "Current: 20.5 ms, 61959ba: 396.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.169508359543122,
            "unit": "ratio to reference",
            "extra": "Current: 512 ms, 6a7b2e5: 3020.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.3626555273528589,
            "unit": "ratio to reference",
            "extra": "Current: 2858.29 ms, 98460e8: 7881.54 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.24101352940871917,
            "unit": "ratio to reference",
            "extra": "Current: 737.19 ms, 98460e8: 3058.7 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3482507974194636,
            "unit": "ratio to reference",
            "extra": "Current: 7601.48 ms, 98460e8: 21827.59 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4376478729541509,
            "unit": "ratio to reference",
            "extra": "Current: 3011.6 ms, 98460e8: 6881.32 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4404999090848945,
            "unit": "ratio to reference",
            "extra": "Current: 3340.21 ms, 98460e8: 7582.77 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.3866338517063001,
            "unit": "ratio to reference",
            "extra": "Current: 4018.33 ms, 98460e8: 10393.12 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.3411590002910825,
            "unit": "ratio to reference",
            "extra": "Current: 5737.07 ms, 98460e8: 16816.41 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "6b96bb10d6ebedf5dcf699e7856ba71147cb1aa8",
          "message": "Rewrite sameTerm of a term generator into the string values of its parts (#61)\n\n* Rewrite sameTerm of a term generator into the string values of its parts\n\nsameTerm(f(...), t) for a call f of to-iri, to-literal or to-langstr\nbecomes sameTerm(STR(?v), \"s\") per variable part, false where no values\ngenerate t, and stays where several do.\n\n- utils-mapping: getTermGenerator reads such a call as fixed text and\n  variable parts, and getStringValuesGeneratingTerm solves the parts,\n  confirming each candidate by generating t as the function does.\n- Move toAbsoluteIri and isWellTyped into utils-mapping, so that the\n  functions and the inversion share them.\n- substituteInExpression folds sameTerm of a generator and a ground term,\n  and STR of a ground IRI or literal.\n- push-down-assertions folds the sameTerm it leaves below a BIND.\n\n* Read a template asserted to a term per conjunct, and share its rules\n\n- Rewrite sameTerm(generator, term) in collectAssertions, per conjunct,\n  where an error of an unbound reference reads as false; under !, || or\n  BIND it is left as it is. pushIntoExtend collects its condition, so a\n  contradiction empties the branch, and substitutes the STR conditions.\n- A TermGenerator is a data record. generateTerm and the to-iri,\n  to-literal and to-langstr functions share getIriValueEncoding,\n  checkLiteralDatatype, checkLiteralLexicalForm and toLanguageTag.\n- solveStringValuesGeneratingTerm gives up to two solutions. It treats a\n  solved variable as fixed text, bounds parts by the fixed text after\n  them and by characters the encoding never inserts, and remembers the\n  states that solve nothing, so that adjacent references stay polynomial.\n- Update the GTFS-Madrid-Bench plans.\n\n* Write a term into a part to-iri encodes as the text it inserts\n\nA term in place of a variable part of to-iri was refused, as the call\nonly encodes a variable. It is now written as the encoded string value\nthat the call would insert, both by substituteInExpression and by\nsubstituteTermInExpression of pull-up-extends. A term generator of\nfixed text only folds to its term, unless the function fails on it, so\nthat BIND(to-iri(..., ?v) AS ?x) under sameTerm(?v, \"a b\") becomes\nBIND(<ex://s/a%20b> AS ?x).\n\n* Read the string value of a term as Comunica's str() does\n\nComunica serializes the typed value of a date, time or duration again,\nso STR(\"2020-01-01T00:00:00.000Z\"^^xsd:dateTime) is \"2020-01-01T00:00:00Z\".\nThe folds of STR, of a term written into a to-iri part, and of a term\ngenerator of fixed text read the lexical form instead, and so changed the\nresults. getStringValue gives the lexical form only of an IRI, or of a\nliteral of a datatype whose lexical form Comunica reads, and the folds\ndecline any other term.\n\n* Parse the typed value of a literal that to-literal generates\n\nto-literal gave a literal whose typed value was its lexical form, so\nthat operators read it as a string: to-literal(xsd:integer, \"1\") = 1 was\nfalse, YEAR of a generated xsd:dateTime failed, and both changed once\nthe call was folded into a constant. It now parses the literal as STRDT\ndoes, keeping its lexical form.\n\nDocument in the query engine that a mapping that fails the query on a\nrecord may not fail a query whose optimized plan never generates that\nterm.\n\n* Read the lexical form of any literal as its string value\n\nSTR returns the lexical form of a literal, which comunica/comunica#2141\nmakes Comunica return for dates, times and durations too, so\ngetStringValue no longer declines those.\n\n* cleanup",
          "timestamp": "2026-12-17T16:31:15+01:00",
          "tree_id": "ce43574e8ea03056993cc2997930fa7ef1f0a7ce",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/6b96bb10d6ebedf5dcf699e7856ba71147cb1aa8"
        },
        "date": 1797522084778,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3409350057012543,
            "unit": "ratio to reference",
            "extra": "Current: 149.5 ms, 61959ba: 438.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.3009641873278237,
            "unit": "ratio to reference",
            "extra": "Current: 218.5 ms, 61959ba: 726 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.37595907928388744,
            "unit": "ratio to reference",
            "extra": "Current: 147 ms, 61959ba: 391 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.39507042253521124,
            "unit": "ratio to reference",
            "extra": "Current: 280.5 ms, 61959ba: 710 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.12143928035982009,
            "unit": "ratio to reference",
            "extra": "Current: 40.5 ms, 61959ba: 333.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.047706422018348627,
            "unit": "ratio to reference",
            "extra": "Current: 156 ms, 61959ba: 3270 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04792746113989637,
            "unit": "ratio to reference",
            "extra": "Current: 18.5 ms, 61959ba: 386 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.18772206869324912,
            "unit": "ratio to reference",
            "extra": "Current: 475.5 ms, 6a7b2e5: 2533 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.3587420213544456,
            "unit": "ratio to reference",
            "extra": "Current: 2412.18 ms, 98460e8: 6724.01 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.24557082407675634,
            "unit": "ratio to reference",
            "extra": "Current: 705.34 ms, 98460e8: 2872.23 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.35186876146154294,
            "unit": "ratio to reference",
            "extra": "Current: 6657.74 ms, 98460e8: 18921.08 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.44684863482255055,
            "unit": "ratio to reference",
            "extra": "Current: 2705.48 ms, 98460e8: 6054.57 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4424449755021075,
            "unit": "ratio to reference",
            "extra": "Current: 3095.08 ms, 98460e8: 6995.4 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.4096867313571634,
            "unit": "ratio to reference",
            "extra": "Current: 3851.96 ms, 98460e8: 9402.2 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.366780244756633,
            "unit": "ratio to reference",
            "extra": "Current: 5377.33 ms, 98460e8: 14660.89 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "0842743a2421c1041e9c75799a7d2fd6dfb7efc0",
          "message": "Measure GTFS-Madrid-Bench queries on typed JSON files (#64)\n\n* Measure GTFS-Madrid-Bench queries on typed JSON files\n\nThe benchmark only measured the mapping of CSV files, so no JSONPath source was measured.\ngenerate-gtfs-madrid-bench now also converts the dump into JSON files, whose values are typed\nby an explicit type per column rather than guessed as the benchmark's csvjson does, so that\nnumbers and booleans give literals of their natural datatypes, and identifiers such as \"012\"\nstay strings. toRmlCore turns the fields that the JSON mapping references, in its iterators,\nreferences, join conditions and templates, into RFC 9535 JSONPath.\n\nThe JBR experiment gets a format factor, and CI measures q3, q7, q14 and q18 on the JSON files\nin the suite GTFS-Madrid-Bench JSON, with the base commit as their reference. q18 has solutions\non the JSON files, as they give \"true\" rather than \"1\" as the boolean of Sunday.\nThe query plans of each format are in a directory of their own.\n\n* Simplify the GTFS-Madrid-Bench formats\n\n- CI reads the formats and suites from gtfsMadridBench.ts, and looks up each combination by\n  its factor values instead of its position; a test ties the format factor to the formats.\n- The generator fetches each harness file once, in parallel.\n- The JSON column types are one map keyed by column, and toJson serializes typed values with\n  JSON.stringify.\n- An empty string counts as NULL when the dump is parsed, rather than when it is serialized.",
          "timestamp": "2026-12-17T22:12:46+01:00",
          "tree_id": "bed550001e6cdafe12f68945ff48be5230a2f14f",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/0842743a2421c1041e9c75799a7d2fd6dfb7efc0"
        },
        "date": 1797542738958,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3751274209989806,
            "unit": "ratio to reference",
            "extra": "Current: 184 ms, 61959ba: 490.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.2958612975391499,
            "unit": "ratio to reference",
            "extra": "Current: 264.5 ms, 61959ba: 894 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.37915742793791574,
            "unit": "ratio to reference",
            "extra": "Current: 171 ms, 61959ba: 451 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.4163265306122449,
            "unit": "ratio to reference",
            "extra": "Current: 357 ms, 61959ba: 857.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.11707317073170732,
            "unit": "ratio to reference",
            "extra": "Current: 48 ms, 61959ba: 410 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.04843304843304843,
            "unit": "ratio to reference",
            "extra": "Current: 187 ms, 61959ba: 3861 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04083665338645418,
            "unit": "ratio to reference",
            "extra": "Current: 20.5 ms, 61959ba: 502 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.18723542819928363,
            "unit": "ratio to reference",
            "extra": "Current: 575 ms, 6a7b2e5: 3071 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 1.0054017555705603,
            "unit": "ratio to reference",
            "extra": "Current: 744.5 ms, 6b96bb1: 740.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.0341880341880343,
            "unit": "ratio to reference",
            "extra": "Current: 60.5 ms, 6b96bb1: 58.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.9892665474060823,
            "unit": "ratio to reference",
            "extra": "Current: 276.5 ms, 6b96bb1: 279.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 1.0165803108808291,
            "unit": "ratio to reference",
            "extra": "Current: 490.5 ms, 6b96bb1: 482.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.33064751709329276,
            "unit": "ratio to reference",
            "extra": "Current: 2726.21 ms, 98460e8: 8245.06 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.2408029213976232,
            "unit": "ratio to reference",
            "extra": "Current: 766.24 ms, 98460e8: 3182.04 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.36389071355072505,
            "unit": "ratio to reference",
            "extra": "Current: 7873.33 ms, 98460e8: 21636.53 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.44073741394597044,
            "unit": "ratio to reference",
            "extra": "Current: 3162.7 ms, 98460e8: 7175.92 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4409662831256139,
            "unit": "ratio to reference",
            "extra": "Current: 3642.79 ms, 98460e8: 8260.94 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.39953740897663137,
            "unit": "ratio to reference",
            "extra": "Current: 4510.18 ms, 98460e8: 11288.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.37768592474745477,
            "unit": "ratio to reference",
            "extra": "Current: 6540.3 ms, 98460e8: 17316.76 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "167c23a2b7249fd15f0022f50b9e26f4848605ca",
          "message": "Decide word equations from the strings around their variables (#65)\n\n* Compare the known bindings of two branches once per pruning pass\n\nThe pruning of the branches that never join compares what two branches are\nknown to bind a variable to with word equations, which convert the words of\nboth templates to symbols on every call, while the same bindings are compared\nagain for each partner, each pass of a join and each nested operation. The\npass now remembers the answer per pair of bindings, which the bindings of each\nbranch, read once per pass, keep the same objects for.\n\nOn GTFS-Madrid-Bench, this makes the pass of q7 and q8 take about 2.4 ms\nrather than 3.2 to 4.3 ms, with the same plans.\n\n* Decide word equations from the strings around their variables\n\nwordsMayBeEqual split both words into characters and filled a table on every\ncall, which was half of the time of the pruning of the branches that never\njoin. As every variable is free and occurs once, it now compares the strings\nbefore, between and after the variables: two words with variables may be\nequal if one first string starts the other and one last string ends the\nother, and a word gives a string if the string holds its strings in order.\nThis replaces the cache of the comparisons in the pruning, and also serves the\nunfolding and the assertion pushdown.\n\nIt gives the same answers as the table on 2,000,000 random pairs of words.\nOn GTFS-Madrid-Bench, no plan changes, and the pruning pass of q7 and q15\ntakes about 2 and 1.6 ms rather than 3 to 4.8 ms.",
          "timestamp": "2026-12-18T11:36:55+01:00",
          "tree_id": "bf540e4779099939047c50cff3d1538d78054cbe",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/167c23a2b7249fd15f0022f50b9e26f4848605ca"
        },
        "date": 1797591223473,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3559962228517469,
            "unit": "ratio to reference",
            "extra": "Current: 377 ms, 61959ba: 1059 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.323252688172043,
            "unit": "ratio to reference",
            "extra": "Current: 481 ms, 61959ba: 1488 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.40388349514563104,
            "unit": "ratio to reference",
            "extra": "Current: 312 ms, 61959ba: 772.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.40712816997943796,
            "unit": "ratio to reference",
            "extra": "Current: 594 ms, 61959ba: 1459 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.10711665443873808,
            "unit": "ratio to reference",
            "extra": "Current: 73 ms, 61959ba: 681.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.049390107011898526,
            "unit": "ratio to reference",
            "extra": "Current: 330 ms, 61959ba: 6681.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04249667994687915,
            "unit": "ratio to reference",
            "extra": "Current: 32 ms, 61959ba: 753 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.18418089697879528,
            "unit": "ratio to reference",
            "extra": "Current: 981.5 ms, 6a7b2e5: 5329 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.9953153153153154,
            "unit": "ratio to reference",
            "extra": "Current: 1381 ms, 6b96bb1: 1387.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.9601990049751243,
            "unit": "ratio to reference",
            "extra": "Current: 96.5 ms, 6b96bb1: 100.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 1.031700288184438,
            "unit": "ratio to reference",
            "extra": "Current: 537 ms, 6b96bb1: 520.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.9932960893854749,
            "unit": "ratio to reference",
            "extra": "Current: 889 ms, 6b96bb1: 895 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.3409835223820431,
            "unit": "ratio to reference",
            "extra": "Current: 4523.35 ms, 98460e8: 13265.6 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.2203285752532781,
            "unit": "ratio to reference",
            "extra": "Current: 1369.2 ms, 98460e8: 6214.35 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.34885511993803986,
            "unit": "ratio to reference",
            "extra": "Current: 13218.37 ms, 98460e8: 37890.71 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.43502790699040467,
            "unit": "ratio to reference",
            "extra": "Current: 5543.83 ms, 98460e8: 12743.61 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4490461979839701,
            "unit": "ratio to reference",
            "extra": "Current: 6477.13 ms, 98460e8: 14424.2 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.38548178494285484,
            "unit": "ratio to reference",
            "extra": "Current: 7601.32 ms, 98460e8: 19719 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.3535040415602811,
            "unit": "ratio to reference",
            "extra": "Current: 10899.13 ms, 98460e8: 30831.7 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "7cc78c192502abeaea2a3988a461ea4fcceac6c0",
          "message": "Share the term a join operand binds a key to, and prune empty operations before pull-up-extends (#63)\n\n* Share the term that a join operand binds a key to with the other operands\n\nEvery join, OPTIONAL and MINUS that the assertion pushdown descends into\nfirst asserts, in the weak form, the term that one operand binds a key to\nin every solution on the operands it is joined with, which the traversal\nthen pushes into them: the term is written into their patterns, and a\nbranch that binds the key to another term is emptied. The right operand of\nan OPTIONAL or MINUS only takes what its left operand binds.\n\nThe bindings of the branches move from the pruning into a module of their\nown, which the sharing reads too, through one cache for the pass. An empty\noperation is a join partner without branches, whatever its input binds.\ngetTermOfKnownBinding in utils-mapping gives the term of a known binding.\n\n* Prune the empty operations before pull-up-extends too\n\nBoth engines now also run prune-empty-operations between\npush-down-assertions and pull-up-extends, so that the pull-up sees the\nunions without the branches that the pushdown emptied, and floats a bind\nthat the remaining branches share out of them.\n\n* Simplify the sharing of join keys\n\n- Share the keys of a join in a wrapper of the traversal callbacks rather\n  than in keep, which no longer takes the context.\n- Read the partners of the operands of a join with one helper,\n  getPartnersOfOperands, in both the sharing and the pruning, and read the\n  constants of the right operand of an OPTIONAL or MINUS, and of an operand\n  itself, only when its partners bind a key to a term.\n- Let getTermOfKnownBinding take an unknown binding, inline the wrapper of\n  the pruning, and stop comparing the terms of the branches at the first\n  that differs.\n\n* Read the terms a filter asserts, and the branches per existence scope\n\n- A filter is read as the terms its condition asserts bound in every branch,\n  besides what its input binds, and as no branches if its condition is\n  contradictory. A join thus shares the term of a filter in an operand on\n  the first run of the pass, rather than only once that filter became a BIND,\n  which kept the pass from being idempotent.\n- Each existence scope reads the bindings of its branches anew, as they\n  depend on the solution of the EXISTS.\n\n* Update the plan of q7, whose OPTIONALs now bind the constant route above their projection\n\n* Test the term a join shares on an operand that binds the key with a template\n\n* Simplify the reading of join partners and filters\n\n- Give the inputs of a join, OPTIONAL or MINUS their join partners with one\n  helper, getPartnersOfInputs, so that sharing takes no switch.\n- Read the terms a filter asserts off rebuildingSubstitution, cache them\n  with the branches of the filter, which is a join partner itself, and keep\n  the branches of a filter that asserts nothing as they are.\n- Drop the scope test of a known binding into one helper, merge\n  getConstantBindings with its helper, and leave a FILTER instruction as it\n  is when its operation shares nothing.\n- Remove isFilterFalse and isExpressionFalse, which nothing uses any more.\n\n* Read the bindings below a BIND, and the terms an operand of a join fixes\n\nA BIND is read as the branches of its input with its own binding, so that\na filter below it is read before it is pushed. A join within a branch takes\nthe term that one of its operands binds a variable to in every solution,\nwhich the words of its IRIs drop once another operand may bind it too.\nBoth kept the pass from sharing such a key until a second run.\n\n* Read the terms of the rows of a VALUES as known bindings\n\nA VALUES binds each of its variables to one of the terms its rows hold: the\nterm every row holds, which a join now shares with its other operands, or\nelse the words of their IRIs, by which the pruning drops the branches whose\ntemplate never gives one of them. getKnownBindingOfTerms in utils-mapping\ngives what a value is known to be that is one of some terms.\n\nThe plan of q7 on the JSON files changes as on the CSV files.\n\n* Read what a join binds from its join partners\n\nA join within a branch now takes what one of its operands binds a variable\nto from the bindings of their branches, which are read and cached anyway,\npreferring one term, rather than from a second walk of its subtree that\nreads no VALUES, filter or union. unionKnownBindings in utils-mapping gives\nwhat a value is known to be that is one of some values, which also reads\nthe rows of a VALUES and the branches of a join partner, and takes the\nplace of getKnownBindingOfTerms. The push-down no longer uses\ngetKnownBindings.\n\n- A FILTER and a BIND add their bindings to those of their input with one\n  helper, and readBranchBindings is one switch.\n\n* Read no row of a VALUES for a variable of the solution of an EXISTS\n\nWithin an EXISTS, a VALUES also certainly binds the variables of the solution\nit is evaluated for, which its rows do not hold, so reading them took a term\nof no row and failed.\n\n* Bind the constant columns of a VALUES, and share only where a branch binds the key\n\n- pull-up-extends writes a column of a VALUES that holds the same term in\n  every row as a bind of that term, which floats as any other. A VALUES whose\n  term a join shares thus goes away with the identical bind written into the\n  other operand, as the query engine test pins.\n- A join only asserts a term on an operand of which a branch certainly binds\n  the key, where a pattern, VALUES or BIND takes it. On an operand that binds\n  the key only in an OPTIONAL, the assertion stayed a filter that only\n  repeated the join.\n- The test of a filter that fixes no term of a key runs the whole pass,\n  where the term the join shares is written into its operand.\n\n* Keep a VALUES without columns under the binds of its constant columns\n\nA VALUES of one row whose columns all leave as binds now becomes a VALUES\nwithout columns rather than an empty BGP, which the materialization engine\ncannot evaluate, as RMLTC0032d showed. A join drops such an operand once a\nbind leaves it, as it is the one empty solution.\n\n* reinstate test",
          "timestamp": "2026-12-18T12:04:18+01:00",
          "tree_id": "cb35c04c6e86cdaaef293a02ce25fdaced4596d8",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/7cc78c192502abeaea2a3988a461ea4fcceac6c0"
        },
        "date": 1797592822971,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.42198778456413105,
            "unit": "ratio to reference",
            "extra": "Current: 380 ms, 61959ba: 900.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.3205574912891986,
            "unit": "ratio to reference",
            "extra": "Current: 460 ms, 61959ba: 1435 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.4049039098740888,
            "unit": "ratio to reference",
            "extra": "Current: 305.5 ms, 61959ba: 754.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.39792503346720215,
            "unit": "ratio to reference",
            "extra": "Current: 594.5 ms, 61959ba: 1494 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.11880409126671912,
            "unit": "ratio to reference",
            "extra": "Current: 75.5 ms, 61959ba: 635.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.048346444665088216,
            "unit": "ratio to reference",
            "extra": "Current: 316.5 ms, 61959ba: 6546.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04288631722260041,
            "unit": "ratio to reference",
            "extra": "Current: 31.5 ms, 61959ba: 734.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.19573093116616078,
            "unit": "ratio to reference",
            "extra": "Current: 999.5 ms, 6a7b2e5: 5106.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 1,
            "unit": "ratio to reference",
            "extra": "Current: 1347 ms, 6b96bb1: 1347 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.0247524752475248,
            "unit": "ratio to reference",
            "extra": "Current: 103.5 ms, 6b96bb1: 101 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 1.0009803921568627,
            "unit": "ratio to reference",
            "extra": "Current: 510.5 ms, 6b96bb1: 510 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 1.0141259564449676,
            "unit": "ratio to reference",
            "extra": "Current: 861.5 ms, 6b96bb1: 849.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.3452535627120172,
            "unit": "ratio to reference",
            "extra": "Current: 4478.42 ms, 98460e8: 12971.39 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.2197708912693328,
            "unit": "ratio to reference",
            "extra": "Current: 1337.86 ms, 98460e8: 6087.51 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.34703104485560593,
            "unit": "ratio to reference",
            "extra": "Current: 12819.6 ms, 98460e8: 36940.8 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4407281467391406,
            "unit": "ratio to reference",
            "extra": "Current: 5387.66 ms, 98460e8: 12224.44 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.43879598106576806,
            "unit": "ratio to reference",
            "extra": "Current: 6157.75 ms, 98460e8: 14033.29 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.38635127265507335,
            "unit": "ratio to reference",
            "extra": "Current: 7434.26 ms, 98460e8: 19242.24 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.3642457167051643,
            "unit": "ratio to reference",
            "extra": "Current: 10413.06 ms, 98460e8: 28588 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "be58b472e3ba46d6eba6f12de55a879f06b87f36",
          "message": "Know the words of generated literals as of IRIs, to prune literal templates that never join (#68)\n\n* Know the words of generated literals as of IRIs, so that literal templates that never join are pruned\n\nKnownBinding's { iriWords } becomes { termKind, words }: IRIs and literals of some words, with a\nterm of empty value for the term type, datatype, language and direction they share. getKnownBinding\nreads to-literal and to-langstr with a constant datatype or language tag like to-iri, and\ngetKnownBindings, which replaces getIriWordBindings, keeps every known binding of a BIND.\n\n* Read term generator calls once, for known bindings as for term generators\n\nreadTermGenerator reads a call of to-iri, to-literal or to-langstr with any parts, which\ngetTermGenerator narrows to constants and variables and getKnownBinding takes as words.\ngetGeneratedTermKind gives the kind of term it generates. The tests share mappingCall.",
          "timestamp": "2026-12-18T14:14:59+01:00",
          "tree_id": "2bae03d1ad665dc8b713ebe75a1ac3e45cf9b33b",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/be58b472e3ba46d6eba6f12de55a879f06b87f36"
        },
        "date": 1797600399655,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3288100208768267,
            "unit": "ratio to reference",
            "extra": "Current: 157.5 ms, 61959ba: 479 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.2936197916666667,
            "unit": "ratio to reference",
            "extra": "Current: 225.5 ms, 61959ba: 768 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.3446601941747573,
            "unit": "ratio to reference",
            "extra": "Current: 142 ms, 61959ba: 412 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.3857801184990125,
            "unit": "ratio to reference",
            "extra": "Current: 293 ms, 61959ba: 759.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.10975609756097561,
            "unit": "ratio to reference",
            "extra": "Current: 40.5 ms, 61959ba: 369 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.042300248824993086,
            "unit": "ratio to reference",
            "extra": "Current: 153 ms, 61959ba: 3617 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.043132803632236094,
            "unit": "ratio to reference",
            "extra": "Current: 19 ms, 61959ba: 440.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.2031569173630455,
            "unit": "ratio to reference",
            "extra": "Current: 547 ms, 6a7b2e5: 2692.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 1.0278637770897834,
            "unit": "ratio to reference",
            "extra": "Current: 664 ms, 6b96bb1: 646 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.0679611650485437,
            "unit": "ratio to reference",
            "extra": "Current: 55 ms, 6b96bb1: 51.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 1.1177777777777778,
            "unit": "ratio to reference",
            "extra": "Current: 251.5 ms, 6b96bb1: 225 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 1.1070998796630565,
            "unit": "ratio to reference",
            "extra": "Current: 460 ms, 6b96bb1: 415.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.349795564868091,
            "unit": "ratio to reference",
            "extra": "Current: 2440.94 ms, 98460e8: 6978.19 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.2521892610727903,
            "unit": "ratio to reference",
            "extra": "Current: 741.59 ms, 98460e8: 2940.61 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3603987724718527,
            "unit": "ratio to reference",
            "extra": "Current: 7107.33 ms, 98460e8: 19720.74 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4528925585891945,
            "unit": "ratio to reference",
            "extra": "Current: 2930.79 ms, 98460e8: 6471.27 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.4402846584222228,
            "unit": "ratio to reference",
            "extra": "Current: 3326.08 ms, 98460e8: 7554.39 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.4049424901950117,
            "unit": "ratio to reference",
            "extra": "Current: 4101.11 ms, 98460e8: 10127.64 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.36304090535581074,
            "unit": "ratio to reference",
            "extra": "Current: 5563.32 ms, 98460e8: 15324.24 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "961e7de897921db2f74d8078b6b1e45fb109fa0a",
          "message": "Share a join key's term only where the pushdown writes it (#67)\n\n* Share a join key's term only where the pushdown writes it\n\nA join asserted the term a partner binds a key to on every operand of\nwhich a branch certainly binds the key. Where that binding lies below a\nSLICE, SERVICE or aggregate, or is an end of a path that can match zero\nsteps, the assertion stayed a filter that only repeats the join.\n\nwritesAssertedTerm now decides it, crossing what swapWith crosses down\nto a pattern, VALUES or BIND. getZeroLengthEnds gives both the path rule\nand this check the ends of a path that take no term.\n\n* Simplify the check of where a shared term is written\n\n- Read a BIND's transfer source as pushIntoExtend does, with\n  asTransferSource, so an accessor or triple construction is followed too.\n- Recurse into the inputs of a union, join, filter and solution modifier\n  with getInputs, and read the metadata of an operation once.\n- Let getZeroLengthEnds always give a set, and keep the rationale of the\n  rule there rather than in swapWith too.\n- Check the operand's own term before walking it.\n- Share the pattern helper of the tests, and drop a sub-SELECT that took\n  the same path as another.\n\n* Follow where an OPTIONAL and MINUS put a shared term\n\nThe right side of an OPTIONAL or MINUS whose left side certainly binds\nthe key takes the term too, as main wrote it there. An OPTIONAL whose left\nside may leave the key unbound keeps the weak form above it where its\nright side may bind the key, so nothing is shared there.\n\n* Document that a share a rewrite uncovers waits for a next pass\n\nThe terms of a join are read before its inputs are rewritten, so a term\nthat a rewrite uncovers, such as the last row of a pruned VALUES, is only\nshared by a next pass. A fixpoint would cost more than the few plans it\nimproves, so the pass is documented as not idempotent, and a test pins it.\n\n* Push assertions into a SERVICE\n\nA SERVICE was a barrier, as SILENT turns endpoint failure into the empty\nsolution. Only the forms that need a variable bound are ruled out by that,\nso the pushdown now moves every assertion into a SERVICE but those about\nthe variable naming it, and a SILENT one also keeps those forms above it.\npushIntoNamedInput does this for a GRAPH and a SERVICE alike.\n\nA join key's term is therefore shared into a SERVICE too, and the pruning\nnow also empties the union branches within one.\n\n* Select the endpoint of a SERVICE, and keep only bound above a SILENT one\n\npushIntoGraph becomes pushIntoNamedOperation, for a GRAPH and a SERVICE\nalike: an assertion fixing the name of a SERVICE now selects that endpoint\nand binds the name back, as it does the graph of a GRAPH.\n\nAbove a SILENT SERVICE, the assertions it takes were restated. They hold\nof every solution but the one its failure gives, which binds nothing, so\nbound(?x) of one variable they need bound now rules that out instead.",
          "timestamp": "2026-12-18T15:32:03+01:00",
          "tree_id": "635a56f333319a1e057c2916d66a66279a32b19d",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/961e7de897921db2f74d8078b6b1e45fb109fa0a"
        },
        "date": 1797605361381,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3702989392478303,
            "unit": "ratio to reference",
            "extra": "Current: 384 ms, 61959ba: 1037 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.3155993431855501,
            "unit": "ratio to reference",
            "extra": "Current: 480.5 ms, 61959ba: 1522.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.4040660736975858,
            "unit": "ratio to reference",
            "extra": "Current: 318 ms, 61959ba: 787 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.4164989939637827,
            "unit": "ratio to reference",
            "extra": "Current: 621 ms, 61959ba: 1491 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.11482558139534883,
            "unit": "ratio to reference",
            "extra": "Current: 79 ms, 61959ba: 688 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.04980842911877394,
            "unit": "ratio to reference",
            "extra": "Current: 338 ms, 61959ba: 6786 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.044707429322813935,
            "unit": "ratio to reference",
            "extra": "Current: 34 ms, 61959ba: 760.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.1945459657014338,
            "unit": "ratio to reference",
            "extra": "Current: 1038 ms, 6a7b2e5: 5335.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 1.0177087097940007,
            "unit": "ratio to reference",
            "extra": "Current: 1408 ms, 6b96bb1: 1383.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.0098522167487685,
            "unit": "ratio to reference",
            "extra": "Current: 102.5 ms, 6b96bb1: 101.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 1.000952380952381,
            "unit": "ratio to reference",
            "extra": "Current: 525.5 ms, 6b96bb1: 525 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 1.048498845265589,
            "unit": "ratio to reference",
            "extra": "Current: 908 ms, 6b96bb1: 866 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.3367739127364573,
            "unit": "ratio to reference",
            "extra": "Current: 4551.89 ms, 98460e8: 13516.17 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.21845473054187983,
            "unit": "ratio to reference",
            "extra": "Current: 1327.06 ms, 98460e8: 6074.76 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.33177868081013545,
            "unit": "ratio to reference",
            "extra": "Current: 13097.61 ms, 98460e8: 39476.95 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.45023763145457735,
            "unit": "ratio to reference",
            "extra": "Current: 5580.7 ms, 98460e8: 12395.01 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.43764490169874676,
            "unit": "ratio to reference",
            "extra": "Current: 6199.52 ms, 98460e8: 14165.64 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.39572275502223997,
            "unit": "ratio to reference",
            "extra": "Current: 7464.53 ms, 98460e8: 18863.03 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.3534309752873101,
            "unit": "ratio to reference",
            "extra": "Current: 10835.99 ms, 98460e8: 30659.44 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "d9f52b169d25f755347b28681a227baa93714e46",
          "message": "Compare GTFS-Madrid-Bench queries on their virtual source with a materialized store (#69)\n\n* Compare GTFS-Madrid-Bench queries on their virtual source with a materialized store\n\nOn pull requests, CI also answers every GTFS-Madrid-Bench query of the current commit on an ordered store\nof rdf-stores that materialize-rml loads in bulk, and adds a table to the comparison with two ratios per query:\nthe virtual duration to the materialized one, without and with the materialization.\n\n- run-benchmarks measures the materialization of each format into the store, as instances that\n  generate-gtfs-madrid-bench lists. forkMeasurement passes the instance to its child as JSON.\n- sparql-endpoint serves a source materialized-rml@<mapping> as such a store, through a handler of the command line\n  in its workers, and the JBR experiment gets a sourceType factor for it.\n- A format whose materialization fails or times out is not queried on a store.\n- The duration helpers of the history move to instanceDurations.ts, which the table shares.\n\n* Version the performance history page in the repository\n\nIt is the page of the gh-pages branch as is, so that the next commit shows how it changes.\n\n* Store the ratios to the materialized stores in the history of the main branch\n\nThe main branch now also runs the materialized comparison, and stores per GTFS-Madrid-Bench query its two ratios,\n`<query> vs materialized` and `<query> vs materialization and materialized`, with a count of the missing ones, in a set\nof the history of its own, \"Comunica RML vs materialized\", without alerts.\n\n- benchmark-history writes both sets. toRatioEntry and toOmissionsEntry serve both, and divideInstanceDurations gives\n  the bounded ratio to the history and the table alike.\n- The page charts the new set per ratio, with a line per query on a logarithmic axis and gaps where a ratio is missing.\n  Bounds are hollow triangles in both sets, pointing up for at least and down for at most.\n- The history job publishes the page from the commit, as github-action-benchmark only writes its default page when\n  there is none.\n- Only the CSV files are compared, as JSONPath declares no facts of its references, so the self-join of the shapes keeps\n  the materialization of the JSON files over the timeout.\n- The materialized queries are stopped after 10 minutes, as the runner waits forever for an endpoint whose\n  materialization fails.",
          "timestamp": "2026-12-18T17:34:23+01:00",
          "tree_id": "a88d7b12fbe71bab25e6c6c7053543145c53962a",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/d9f52b169d25f755347b28681a227baa93714e46"
        },
        "date": 1797612679295,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3516405135520685,
            "unit": "ratio to reference",
            "extra": "Current: 246.5 ms, 61959ba: 701 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.3025814642403724,
            "unit": "ratio to reference",
            "extra": "Current: 357.5 ms, 61959ba: 1181.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.3851239669421488,
            "unit": "ratio to reference",
            "extra": "Current: 233 ms, 61959ba: 605 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.3871912934282126,
            "unit": "ratio to reference",
            "extra": "Current: 462.5 ms, 61959ba: 1194.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.11281070745697896,
            "unit": "ratio to reference",
            "extra": "Current: 59 ms, 61959ba: 523 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.04806111594623344,
            "unit": "ratio to reference",
            "extra": "Current: 248.5 ms, 61959ba: 5170.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04396482813749001,
            "unit": "ratio to reference",
            "extra": "Current: 27.5 ms, 61959ba: 625.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.1873331715603009,
            "unit": "ratio to reference",
            "extra": "Current: 772 ms, 6a7b2e5: 4121 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.972960372960373,
            "unit": "ratio to reference",
            "extra": "Current: 1043.5 ms, 6b96bb1: 1072.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.9939393939393939,
            "unit": "ratio to reference",
            "extra": "Current: 82 ms, 6b96bb1: 82.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.9146634615384616,
            "unit": "ratio to reference",
            "extra": "Current: 380.5 ms, 6b96bb1: 416 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 1.0571216617210681,
            "unit": "ratio to reference",
            "extra": "Current: 712.5 ms, 6b96bb1: 674 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.3289853555203805,
            "unit": "ratio to reference",
            "extra": "Current: 3747.01 ms, 98460e8: 11389.59 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.23144941862740345,
            "unit": "ratio to reference",
            "extra": "Current: 1048.81 ms, 98460e8: 4531.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3537489724140752,
            "unit": "ratio to reference",
            "extra": "Current: 10881.08 ms, 98460e8: 30759.33 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4305379721916148,
            "unit": "ratio to reference",
            "extra": "Current: 4292.04 ms, 98460e8: 9969.02 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.44545652220678483,
            "unit": "ratio to reference",
            "extra": "Current: 4979.22 ms, 98460e8: 11177.8 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.3888874031329018,
            "unit": "ratio to reference",
            "extra": "Current: 6032.95 ms, 98460e8: 15513.35 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.36339546280848606,
            "unit": "ratio to reference",
            "extra": "Current: 8891.74 ms, 98460e8: 24468.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "95b2e26a2381923a795058a9344d5474dbbdcff7",
          "message": "Eliminate self-joins whose other variables the shared ones determine (#44)\n\n* Eliminate self-joins whose other variables the shared ones determine\n\n- Drop a join operand that another one implies also when its other\n  variables are determined by the shared ones, binding them to their\n  images, and also when it is no DISTINCT but the join is within a\n  DISTINCT or REDUCED.\n- Give each column of a CSV SOURCE one variable, and drop the string\n  conversion of a CSV value, so a referencing object map over the same\n  CSV file joins on one variable.\n- Add the actor to the materialization engine.\n\n* Check each operand once, and reuse the helpers for BOUND, variables and subsets\n\n* Compute the binds that the other operand has no equal of, and keep joins within fresh terms\n\n- A bind of a dropped operand that the other operand has no equal of\n  is computed over the images of its variables, so either side of a\n  referencing object map within one logical source can be dropped.\n- Only variables shared with other operands need to be bound in every\n  solution of the dropped operand.\n- The search goes on past a homomorphism whose images the other\n  operand may leave unbound.\n- A join is not within a set under an operation that mints a fresh\n  term per solution, such as BNODE() or RAND(), or a construct\n  template with blank nodes.\n\n* Explain the GTFS-Madrid-Bench queries with the timeout of the benchmark\n\nq1 now finishes in about 9 s, close to the cap of 10 s, so whether its\nphysical plan was cut off depended on the runner.\n\n* Determine a dropped side up to the string values that its readers read\n\nThe soundness of dropping one side of a join on a key does not need the\nvalue of a column to be an xsd:string: it needs the key to determine\nwhat the dropped side outputs.\n\n- Mark the mapping functions that read their arguments only through\n  their string values, and those whose result keeps the string value of\n  its only part, next to MAPPING_FUNCTION_RANGES.\n- Determine variables up to their terms, or up to their string values\n  through such a function of a join key.\n- Bind a variable of which only the string value is determined to its\n  image if the join only matters as a set and nothing within the\n  operand or above the join reads more than its string value.\n- Map a bind through the copies of either operand.\n\nThe CSV concat rewrite is no longer needed to drop the self-joins of\nGTFS-Madrid-Bench q1 and q18. It is kept for speed alone: the KROWN\njoin instances take 0.77-0.90 of the time with it.\n\n* Revert \"Determine a dropped side up to the string values that its readers read\"\n\nThis reverts commit a3219e1d2c268a93e786d3908b302c9c5f89aba9.\n\nNo tracked query plan changed with it, as the CSV concat rewrite already\nturns the join keys into copies. It is recorded as future work in #3,\nfor reference formulations whose values are not all xsd:string literals.\n\n* Give each reference formulation a resolver that declares what its references give\n\nThe resolve-mapping-source bus becomes a factory: an actor gives the\nresolver of its reference formulation, which evaluates references on\ndata, and declares what holds for every value of a reference, without\ndata.\n\n- CSV declares that a column has at most one value per record, which is\n  an xsd:string literal.\n- JSONPath declares nothing: a query can select several values, of\n  several datatypes.\n- The logical source holds a resolver instead of an actor, so it no\n  longer mediates with an empty stream to find that actor.\n\nThe facts are in the object that creates the values, so they can not\ndrift from them, and a fact only depends on the reference formulation\nand the reference of a SOURCE operation, so it needs no identified\nsource.\n\n* Simplify lowered mappings by declared facts, one fact per step\n\nThe RML parse actor no longer knows of CSV, or of what to-literal gives.\nIt asks their owners, and rewrites by one fact per step:\n\n  Join( SOURCE(?a0 <- id, ?a1 <- city)   BIND(to-literal(xsd:string, ?a1) AS ?key),\n        SOURCE(?a2 <- city, ?a3 <- city) BIND(to-literal(xsd:string, ?a3) AS ?key) )\n  1. shareSingleValuedReferenceVariables: the resolver of CSV declares\n     one value per column and record, so ?a3 is ?a2\n       SOURCE(?a2 <- city) BIND(to-literal(xsd:string, ?a2) AS ?key)\n  2. simplifyFunctionCalls: to-literal declares its xsd:string of one\n     part to be the STR of that part\n       BIND(STR(?a1) AS ?key) and BIND(STR(?a2) AS ?key)\n  3. dropStringConversionsOfStrings: the resolver of CSV declares its\n     values to be xsd:string literals, so sameTerm(?x, STR(?x))\n       BIND(?a1 AS ?key) and BIND(?a2 AS ?key)\n\nThe join keys are then copies, so the eliminate-redundant-self-joins\nactor drops the second operand, as before.\n\n- A function declares simpler expressions for calls of itself as an\n  ISimplifiableExpressionFunction of utils-mapping, which the parse\n  actor reads through the function factory mediator.\n- to-literal only declares the STR for one part: with several parts,\n  equal results do not have equal parts.\n- A fact that is not declared only costs a simplification. JSONPath\n  declares neither fact of a reference, so its join keys become STR(?x)\n  and stay that.\n\nThis replaces shareCsvColumnVariables and the rewrite of a concat of one\nCSV value, which did the three steps at once for rml:CSV by name. The\ntranslated static mappings are the same.\n\n* Let mapping functions declare the shape of their terms, and solve equations between shapes\n\nA shape is a term type, a datatype or language, and a text of fixed text and holes.\nsolveTermShapeEquation answers the word equation between two shapes where the answer is plain:\nnever the same term, or the same term exactly if the holes are pairwise equal.\nThe binding analysis keeps the shapes in its ranges, so that a variable that is certainly bound\nto terms of shapes that are never the same term has an empty range.\n\n* Prune joins and conditions on terms of shapes that are never the same term\n\nThe prune actor asks the functions that an operation calls for the shapes they declare.\nA join of IRIs of the templates stop/{id} and route/{id}, or a sameTerm of one with a constant\nthat it does not fit, is a word equation without solutions, so no source is read for it.\n\n* Equate the holes of join keys that templates construct, so their self-joins are dropped\n\nTwo join keys of the template 'city {city}' are equal exactly if their holes are.\nequateHolesOfJoinKeys writes that solution of the word equation into the plan, as a bind of the\nhole next to the key in both operands, by the shapes that the functions declare.\nThe self-join actor now maps a bind that copies a variable onto the image of that variable,\nso that it drops the second operand of such a join over one logical source.\n\n* Drop what main now covers: function facts, BOUND conditions and its own features' tests\n\n- The rewrite of to-literal(xsd:string, ?x) into STR(?x) follows from the term generator of\n  main, so the parse actor no longer asks functions for it through the function factory:\n  ISimplifiableExpressionFunction, resolveCalledFunctions and the mediator go, and\n  simplifyFunctionCalls becomes simplifyStringsOfOnePart.\n- The assertion pushdown of main drops a BOUND test of a variable that is bound in every\n  solution before the self-join elimination, so the conjunctive queries no longer do; no plan\n  changes.\n- The system tests of pruning by subject templates test main, so they go.\n\n* Simplify the self-join elimination, the join-key step and the resolvers\n\n- The self-join elimination plans how an operand binds its other variables once, before it\n  tries the other operands, and checks the cheap conditions before it flattens an operand.\n  A computed bind takes a term as substituteTermInExpression writes it, so to-iri gets the\n  encoded text of a term in place of a part it encodes, and the operand is kept where an\n  expression admits no term. Its substitutes are binds.\n- sameTermsHaveSameParts checks in one walk over the parts what pairPartsOfSameTerms paired,\n  and equatePartsOfJoinKeys takes the texts of each generator's own parts, with withInputs.\n- A reference fact is optional, so declaring nothing is {}; the base class of the bus gives\n  the resolver of an actor; the logical source no longer keeps the reference formulation.\n- The tests of the parse actor share their expression builders.\n\n* Only take an image that the other operand binds as available\n\nA dropped operand took an image as available if its name was one of the variables that the\ndropped operand computes. The other operand names its hidden variables like ?hidden0 in its\nconjunctive query, so a dropped operand that computes a variable ?hidden0 could be replaced\nby binds that read a variable that is never bound. An image now has to be a term that the\nother operand binds in every solution, and only a variable that the homomorphism does not map\nmay be an earlier substitute.\n\n* Read a sameTerm of a term generator as conditions on its opaque parts too\n\nThe solver walked every text of an opaque part, such as a nested call, but dropped it, so a\ngenerator with an opaque part was left as it was. A solution now gives the text of each\nopaque part as well, and the rewrite adds sameTerm(STR(e), \"text\") for it, as the generator\ninserts the string value of such a part as is:\n\n  sameTerm(to-iri(\"ex://\", \"iri\", \"ex://stops/\", ?v, \"/\", UCASE(?w)), <ex://stops/1/a>)\n  → sameTerm(STR(?v), \"1\") && sameTerm(STR(UCASE(?w)), \"a\")\n\n* Map binds and conditions up to the copies of the operand that implies another\n\nA copy only mapped on the operand that is dropped, onto the image of the variable it copies,\nwhich is where the lowering of a referencing object map puts it. A copy chain on the operand\nthat stays was missed:\n\n  { ?s :city ?c BIND(STR(?c) AS ?k0) BIND(?k0 AS ?key) }\n  { SELECT ?key WHERE { ?t :city ?city BIND(STR(?city) AS ?key) } }\n\nThe homomorphism search now compares binds and conditions up to the copies of the operand it\nmaps into: a variable that binds copy from another one is the first of that chain, and a bind\nthat is such a variable has the expression of the bind of that variable. Both give the same\nvalue in every solution, so the second operand above is dropped.\n\n* Read copies as the variable they copy, on either operand of a self-join\n\nThe search for a homomorphism handled copies by three rules: the copies of the target were\nresolved before comparing, a copy of the dropped operand mapped onto the image of what it\ncopies, and other binds were compared as written. Whether a self-join was dropped still\ndepended on which operand held a copy:\n\n  { ?s :city ?c BIND(?c AS ?key) } { SELECT ?key WHERE { ?t :city ?key } }\n\nwas kept, while its mirror was dropped. Now toConjunctiveQuery lets each copy read the first\nvariable of its chain, and every other bind and condition read that variable. A kept variable\nmaps from what it copies onto what it copies in the target, the search maps the other binds,\nand each copy then takes the image of what it copies. Both operands above are now dropped,\nand so is an operand that reaches a variable through a copy of one that a projection hides.\n\nAlso from /simplify:\n- The binds of a dropped operand are written by substituteInExpression and replantExtends of\n  utils-mapping, which fold what becomes constant, such as to-iri of fixed text only.\n- The solver of term generators takes an opaque part as a variable without encoding, and\n  getPartEncoding says once that to-iri inserts an opaque part as is.\n\n* Keep the self-join elimination here, and move the rest to two stacked PRs\n\nThis PR now holds the generalized self-join elimination only: a dropped operand's other\nvariables bound to their images or computed by its binds, set semantics within a DISTINCT or\nREDUCED, a copy read as the variable it copies on either operand, and the actor in the\nmaterializer. On its own, it changes no tracked plan.\n\nThe facts of reference formulations and the parse-time steps follow on the branch\nclaude/rml-reference-facts, and the term generators with opaque parts and the parts of join\nkeys on claude/term-generator-parts, each stacked on the one before.\n\n* Name the self-join concepts as main does\n\nEach bind and condition reads the representative of the group of variables\nthat copies make equal, and a bind of a constant fixes its variable to a term\nrather than giving it a representative. The homomorphism keeps its\ndistinguished variables, the binds that replace a dropped operand are no\nsubstitution, and the joins whose duplicates are ignored are found through\nduplicate-insensitive operations, which REDUCED allows as dropping an\noperand never raises a multiplicity.",
          "timestamp": "2026-12-20T19:58:53+01:00",
          "tree_id": "462045d2bc5f98a15d6dd46df8ebac77f5861182",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/95b2e26a2381923a795058a9344d5474dbbdcff7"
        },
        "date": 1797794229936,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3774176685833769,
            "unit": "ratio to reference",
            "extra": "Current: 361 ms, 61959ba: 956.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.3091163115612993,
            "unit": "ratio to reference",
            "extra": "Current: 442.5 ms, 61959ba: 1431.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.37433862433862436,
            "unit": "ratio to reference",
            "extra": "Current: 283 ms, 61959ba: 756 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.39832285115303984,
            "unit": "ratio to reference",
            "extra": "Current: 570 ms, 61959ba: 1431 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.10867924528301887,
            "unit": "ratio to reference",
            "extra": "Current: 72 ms, 61959ba: 662.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.04696731732854686,
            "unit": "ratio to reference",
            "extra": "Current: 314 ms, 61959ba: 6685.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04679972470750172,
            "unit": "ratio to reference",
            "extra": "Current: 34 ms, 61959ba: 726.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.19102104140405313,
            "unit": "ratio to reference",
            "extra": "Current: 985 ms, 6a7b2e5: 5156.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 1.0162782093969662,
            "unit": "ratio to reference",
            "extra": "Current: 1373.5 ms, 6b96bb1: 1351.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.0402010050251256,
            "unit": "ratio to reference",
            "extra": "Current: 103.5 ms, 6b96bb1: 99.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.9960707269155207,
            "unit": "ratio to reference",
            "extra": "Current: 507 ms, 6b96bb1: 509 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.9934289127837514,
            "unit": "ratio to reference",
            "extra": "Current: 831.5 ms, 6b96bb1: 837 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.34540085228959116,
            "unit": "ratio to reference",
            "extra": "Current: 4434.77 ms, 98460e8: 12839.48 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.22413537803788502,
            "unit": "ratio to reference",
            "extra": "Current: 1310.09 ms, 98460e8: 5845.07 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3428276936515954,
            "unit": "ratio to reference",
            "extra": "Current: 12533.04 ms, 98460e8: 36557.84 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4380879289822343,
            "unit": "ratio to reference",
            "extra": "Current: 5268.56 ms, 98460e8: 12026.26 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.43739944900253114,
            "unit": "ratio to reference",
            "extra": "Current: 6062.73 ms, 98460e8: 13860.85 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.38691655179416495,
            "unit": "ratio to reference",
            "extra": "Current: 7311.02 ms, 98460e8: 18895.6 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.36425467258918537,
            "unit": "ratio to reference",
            "extra": "Current: 10061.71 ms, 98460e8: 27622.73 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "cd893070cdaaa9b25cd6c9fc3c0c52484ee55a1d",
          "message": "Leave deduplicating a materialization to the store it is loaded into (#72)\n\n* Leave deduplicating a materialization to the store it is loaded into\n\nRmlEngineBase.materialize takes allowDuplicates, which evaluates the input of the optimized operation's DISTINCT\ninstead of the DISTINCT. The optimizers still see it, as the self-join elimination relies on it.\n\nmeasureMaterialization allows duplicates when it loads a store, which drops them itself, and counts the quads of\nthe store.\n\n* Count the quads of a materialization only without a store\n\nA store counts them itself, so the stream into it keeps a single listener.\n\n* Load rdf-stores only to create a store, so no measured engine shares packages with the scripts\n\nSince the materialized comparison, the measurement process and the SPARQL endpoint loaded rdf-stores from the\ncheckout of the scripts, which made the engine of the current commit 2 to 4% faster than an identical one of another\ncheckout.",
          "timestamp": "2026-12-21T18:56:46+01:00",
          "tree_id": "c1692d4690671b7c7f3d6525867517d19ebedb1c",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/cd893070cdaaa9b25cd6c9fc3c0c52484ee55a1d"
        },
        "date": 1797876611614,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3562753036437247,
            "unit": "ratio to reference",
            "extra": "Current: 176 ms, 61959ba: 494 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.32767295597484275,
            "unit": "ratio to reference",
            "extra": "Current: 260.5 ms, 61959ba: 795 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.3933102652825836,
            "unit": "ratio to reference",
            "extra": "Current: 170.5 ms, 61959ba: 433.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.41442006269592474,
            "unit": "ratio to reference",
            "extra": "Current: 330.5 ms, 61959ba: 797.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.12727272727272726,
            "unit": "ratio to reference",
            "extra": "Current: 45.5 ms, 61959ba: 357.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.050638066793374965,
            "unit": "ratio to reference",
            "extra": "Current: 186.5 ms, 61959ba: 3683 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.054567022538552785,
            "unit": "ratio to reference",
            "extra": "Current: 23 ms, 61959ba: 421.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.18833162743091095,
            "unit": "ratio to reference",
            "extra": "Current: 552 ms, 6a7b2e5: 2931 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.9914040114613181,
            "unit": "ratio to reference",
            "extra": "Current: 692 ms, 6b96bb1: 698 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.0267857142857142,
            "unit": "ratio to reference",
            "extra": "Current: 57.5 ms, 6b96bb1: 56 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 1.0211946050096339,
            "unit": "ratio to reference",
            "extra": "Current: 265 ms, 6b96bb1: 259.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 1.046857142857143,
            "unit": "ratio to reference",
            "extra": "Current: 458 ms, 6b96bb1: 437.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.3323432117227022,
            "unit": "ratio to reference",
            "extra": "Current: 2556.36 ms, 98460e8: 7691.92 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.2304502795076951,
            "unit": "ratio to reference",
            "extra": "Current: 717.94 ms, 98460e8: 3115.39 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3526721905846357,
            "unit": "ratio to reference",
            "extra": "Current: 7226.67 ms, 98460e8: 20491.18 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.4423174657500036,
            "unit": "ratio to reference",
            "extra": "Current: 2863.04 ms, 98460e8: 6472.81 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.44587549598760934,
            "unit": "ratio to reference",
            "extra": "Current: 3300.09 ms, 98460e8: 7401.37 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.4006824749069073,
            "unit": "ratio to reference",
            "extra": "Current: 4111.06 ms, 98460e8: 10260.16 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.349481051840783,
            "unit": "ratio to reference",
            "extra": "Current: 5799.9 ms, 98460e8: 16595.75 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 1,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q1 timed out on the current commit and on 61959ba"
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "2cfac351b044b5deca94724e05c2e5cf04afb2fa",
          "message": "Let reference formulations declare facts of their references, and rewrite lowered mappings by them (#70)\n\n* Eliminate self-joins whose other variables the shared ones determine\n\n- Drop a join operand that another one implies also when its other\n  variables are determined by the shared ones, binding them to their\n  images, and also when it is no DISTINCT but the join is within a\n  DISTINCT or REDUCED.\n- Give each column of a CSV SOURCE one variable, and drop the string\n  conversion of a CSV value, so a referencing object map over the same\n  CSV file joins on one variable.\n- Add the actor to the materialization engine.\n\n* Check each operand once, and reuse the helpers for BOUND, variables and subsets\n\n* Compute the binds that the other operand has no equal of, and keep joins within fresh terms\n\n- A bind of a dropped operand that the other operand has no equal of\n  is computed over the images of its variables, so either side of a\n  referencing object map within one logical source can be dropped.\n- Only variables shared with other operands need to be bound in every\n  solution of the dropped operand.\n- The search goes on past a homomorphism whose images the other\n  operand may leave unbound.\n- A join is not within a set under an operation that mints a fresh\n  term per solution, such as BNODE() or RAND(), or a construct\n  template with blank nodes.\n\n* Explain the GTFS-Madrid-Bench queries with the timeout of the benchmark\n\nq1 now finishes in about 9 s, close to the cap of 10 s, so whether its\nphysical plan was cut off depended on the runner.\n\n* Determine a dropped side up to the string values that its readers read\n\nThe soundness of dropping one side of a join on a key does not need the\nvalue of a column to be an xsd:string: it needs the key to determine\nwhat the dropped side outputs.\n\n- Mark the mapping functions that read their arguments only through\n  their string values, and those whose result keeps the string value of\n  its only part, next to MAPPING_FUNCTION_RANGES.\n- Determine variables up to their terms, or up to their string values\n  through such a function of a join key.\n- Bind a variable of which only the string value is determined to its\n  image if the join only matters as a set and nothing within the\n  operand or above the join reads more than its string value.\n- Map a bind through the copies of either operand.\n\nThe CSV concat rewrite is no longer needed to drop the self-joins of\nGTFS-Madrid-Bench q1 and q18. It is kept for speed alone: the KROWN\njoin instances take 0.77-0.90 of the time with it.\n\n* Revert \"Determine a dropped side up to the string values that its readers read\"\n\nThis reverts commit a3219e1d2c268a93e786d3908b302c9c5f89aba9.\n\nNo tracked query plan changed with it, as the CSV concat rewrite already\nturns the join keys into copies. It is recorded as future work in #3,\nfor reference formulations whose values are not all xsd:string literals.\n\n* Give each reference formulation a resolver that declares what its references give\n\nThe resolve-mapping-source bus becomes a factory: an actor gives the\nresolver of its reference formulation, which evaluates references on\ndata, and declares what holds for every value of a reference, without\ndata.\n\n- CSV declares that a column has at most one value per record, which is\n  an xsd:string literal.\n- JSONPath declares nothing: a query can select several values, of\n  several datatypes.\n- The logical source holds a resolver instead of an actor, so it no\n  longer mediates with an empty stream to find that actor.\n\nThe facts are in the object that creates the values, so they can not\ndrift from them, and a fact only depends on the reference formulation\nand the reference of a SOURCE operation, so it needs no identified\nsource.\n\n* Simplify lowered mappings by declared facts, one fact per step\n\nThe RML parse actor no longer knows of CSV, or of what to-literal gives.\nIt asks their owners, and rewrites by one fact per step:\n\n  Join( SOURCE(?a0 <- id, ?a1 <- city)   BIND(to-literal(xsd:string, ?a1) AS ?key),\n        SOURCE(?a2 <- city, ?a3 <- city) BIND(to-literal(xsd:string, ?a3) AS ?key) )\n  1. shareSingleValuedReferenceVariables: the resolver of CSV declares\n     one value per column and record, so ?a3 is ?a2\n       SOURCE(?a2 <- city) BIND(to-literal(xsd:string, ?a2) AS ?key)\n  2. simplifyFunctionCalls: to-literal declares its xsd:string of one\n     part to be the STR of that part\n       BIND(STR(?a1) AS ?key) and BIND(STR(?a2) AS ?key)\n  3. dropStringConversionsOfStrings: the resolver of CSV declares its\n     values to be xsd:string literals, so sameTerm(?x, STR(?x))\n       BIND(?a1 AS ?key) and BIND(?a2 AS ?key)\n\nThe join keys are then copies, so the eliminate-redundant-self-joins\nactor drops the second operand, as before.\n\n- A function declares simpler expressions for calls of itself as an\n  ISimplifiableExpressionFunction of utils-mapping, which the parse\n  actor reads through the function factory mediator.\n- to-literal only declares the STR for one part: with several parts,\n  equal results do not have equal parts.\n- A fact that is not declared only costs a simplification. JSONPath\n  declares neither fact of a reference, so its join keys become STR(?x)\n  and stay that.\n\nThis replaces shareCsvColumnVariables and the rewrite of a concat of one\nCSV value, which did the three steps at once for rml:CSV by name. The\ntranslated static mappings are the same.\n\n* Let mapping functions declare the shape of their terms, and solve equations between shapes\n\nA shape is a term type, a datatype or language, and a text of fixed text and holes.\nsolveTermShapeEquation answers the word equation between two shapes where the answer is plain:\nnever the same term, or the same term exactly if the holes are pairwise equal.\nThe binding analysis keeps the shapes in its ranges, so that a variable that is certainly bound\nto terms of shapes that are never the same term has an empty range.\n\n* Prune joins and conditions on terms of shapes that are never the same term\n\nThe prune actor asks the functions that an operation calls for the shapes they declare.\nA join of IRIs of the templates stop/{id} and route/{id}, or a sameTerm of one with a constant\nthat it does not fit, is a word equation without solutions, so no source is read for it.\n\n* Equate the holes of join keys that templates construct, so their self-joins are dropped\n\nTwo join keys of the template 'city {city}' are equal exactly if their holes are.\nequateHolesOfJoinKeys writes that solution of the word equation into the plan, as a bind of the\nhole next to the key in both operands, by the shapes that the functions declare.\nThe self-join actor now maps a bind that copies a variable onto the image of that variable,\nso that it drops the second operand of such a join over one logical source.\n\n* Drop what main now covers: function facts, BOUND conditions and its own features' tests\n\n- The rewrite of to-literal(xsd:string, ?x) into STR(?x) follows from the term generator of\n  main, so the parse actor no longer asks functions for it through the function factory:\n  ISimplifiableExpressionFunction, resolveCalledFunctions and the mediator go, and\n  simplifyFunctionCalls becomes simplifyStringsOfOnePart.\n- The assertion pushdown of main drops a BOUND test of a variable that is bound in every\n  solution before the self-join elimination, so the conjunctive queries no longer do; no plan\n  changes.\n- The system tests of pruning by subject templates test main, so they go.\n\n* Simplify the self-join elimination, the join-key step and the resolvers\n\n- The self-join elimination plans how an operand binds its other variables once, before it\n  tries the other operands, and checks the cheap conditions before it flattens an operand.\n  A computed bind takes a term as substituteTermInExpression writes it, so to-iri gets the\n  encoded text of a term in place of a part it encodes, and the operand is kept where an\n  expression admits no term. Its substitutes are binds.\n- sameTermsHaveSameParts checks in one walk over the parts what pairPartsOfSameTerms paired,\n  and equatePartsOfJoinKeys takes the texts of each generator's own parts, with withInputs.\n- A reference fact is optional, so declaring nothing is {}; the base class of the bus gives\n  the resolver of an actor; the logical source no longer keeps the reference formulation.\n- The tests of the parse actor share their expression builders.\n\n* Only take an image that the other operand binds as available\n\nA dropped operand took an image as available if its name was one of the variables that the\ndropped operand computes. The other operand names its hidden variables like ?hidden0 in its\nconjunctive query, so a dropped operand that computes a variable ?hidden0 could be replaced\nby binds that read a variable that is never bound. An image now has to be a term that the\nother operand binds in every solution, and only a variable that the homomorphism does not map\nmay be an earlier substitute.\n\n* Read a sameTerm of a term generator as conditions on its opaque parts too\n\nThe solver walked every text of an opaque part, such as a nested call, but dropped it, so a\ngenerator with an opaque part was left as it was. A solution now gives the text of each\nopaque part as well, and the rewrite adds sameTerm(STR(e), \"text\") for it, as the generator\ninserts the string value of such a part as is:\n\n  sameTerm(to-iri(\"ex://\", \"iri\", \"ex://stops/\", ?v, \"/\", UCASE(?w)), <ex://stops/1/a>)\n  → sameTerm(STR(?v), \"1\") && sameTerm(STR(UCASE(?w)), \"a\")\n\n* Map binds and conditions up to the copies of the operand that implies another\n\nA copy only mapped on the operand that is dropped, onto the image of the variable it copies,\nwhich is where the lowering of a referencing object map puts it. A copy chain on the operand\nthat stays was missed:\n\n  { ?s :city ?c BIND(STR(?c) AS ?k0) BIND(?k0 AS ?key) }\n  { SELECT ?key WHERE { ?t :city ?city BIND(STR(?city) AS ?key) } }\n\nThe homomorphism search now compares binds and conditions up to the copies of the operand it\nmaps into: a variable that binds copy from another one is the first of that chain, and a bind\nthat is such a variable has the expression of the bind of that variable. Both give the same\nvalue in every solution, so the second operand above is dropped.\n\n* Read copies as the variable they copy, on either operand of a self-join\n\nThe search for a homomorphism handled copies by three rules: the copies of the target were\nresolved before comparing, a copy of the dropped operand mapped onto the image of what it\ncopies, and other binds were compared as written. Whether a self-join was dropped still\ndepended on which operand held a copy:\n\n  { ?s :city ?c BIND(?c AS ?key) } { SELECT ?key WHERE { ?t :city ?key } }\n\nwas kept, while its mirror was dropped. Now toConjunctiveQuery lets each copy read the first\nvariable of its chain, and every other bind and condition read that variable. A kept variable\nmaps from what it copies onto what it copies in the target, the search maps the other binds,\nand each copy then takes the image of what it copies. Both operands above are now dropped,\nand so is an operand that reaches a variable through a copy of one that a projection hides.\n\nAlso from /simplify:\n- The binds of a dropped operand are written by substituteInExpression and replantExtends of\n  utils-mapping, which fold what becomes constant, such as to-iri of fixed text only.\n- The solver of term generators takes an opaque part as a variable without encoding, and\n  getPartEncoding says once that to-iri inserts an opaque part as is.\n\n* Keep the self-join elimination here, and move the rest to two stacked PRs\n\nThis PR now holds the generalized self-join elimination only: a dropped operand's other\nvariables bound to their images or computed by its binds, set semantics within a DISTINCT or\nREDUCED, a copy read as the variable it copies on either operand, and the actor in the\nmaterializer. On its own, it changes no tracked plan.\n\nThe facts of reference formulations and the parse-time steps follow on the branch\nclaude/rml-reference-facts, and the term generators with opaque parts and the parts of join\nkeys on claude/term-generator-parts, each stacked on the one before.\n\n* Let reference formulations declare facts of their references, and rewrite by them\n\nA resolver of the resolve-mapping-source bus describes a reference without data: whether a\nrecord has at most one value for it, and the datatype of every value. CSV declares both;\nJSONPath declares neither. The RML parse actor rewrites the lowered mapping by them, one\nfact per step: one variable per single-valued reference, to-literal(xsd:string, ?x) as STR(?x),\nand STR(?x) as ?x for a reference of xsd:string values. A join key over CSV is then a copy,\nso the self-join elimination drops the side of a referencing object map that reads the same\nfile: q1 and q18 of GTFS-Madrid-Bench read fewer sources, and the KROWN joins convert no keys.\n\n* Name the self-join concepts as main does\n\nEach bind and condition reads the representative of the group of variables\nthat copies make equal, and a bind of a constant fixes its variable to a term\nrather than giving it a representative. The homomorphism keeps its\ndistinguished variables, the binds that replace a dropped operand are no\nsubstitution, and the joins whose duplicates are ignored are found through\nduplicate-insensitive operations, which REDUCED allows as dropping an\noperand never raises a multiplicity.\n\n* Name the reference facts and their simplifications as main does\n\nA reference formulation declares the natural datatype of its values, as RML\nand the lowering name it, and the parse actor gets those facts rather than\ndescribing a reference. The steps merge the variables of a single-valued\nreference into their representative, replace a term generator of an\nxsd:string literal of one variable by STR, and drop the STR of a string\nliteral, and all prose calls them simplifications.\n\n* State the fact of the second step: a to-literal of xsd:string is STR\n\n* Apply the reference facts in an optimize actor rather than in the parse actor\n\nThe parse actor only parses and lowers again. A new optimize actor asks the\nresolvers for what they declare and simplifies by it, after the unfolding\nof views and before the other optimizers. Each step holds wherever the\noperation is: a SOURCE operation reads a single-valued reference once and\nbinds its other variables of it to copies, and the STR of a variable is\ndropped where getKnownBindings, which now follows SOURCE operations and\ncopies, knows it to be an xsd:string literal.\n\n* Carry the reference facts on the SOURCE operations, for every analysis\n\nThe actor attaches what each resolver declares to the metadata of the SOURCE\noperations, which transformations keep, and getKnownBindings reads it there,\nso the view definitions and any other caller still know a copy of a CSV value\nfor an xsd:string literal, as they knew its to-literal. A STR is known to\ngive an xsd:string literal of the words of its argument. The steps read the\nfacts from the SOURCE operations, the resolvers are asked in parallel, and\nknown bindings are only read where a STR is.\n\n* Leave the STR within an EXISTS to the BIND or FILTER that reads it there\n\nThe pattern of an EXISTS can bind a variable otherwise than the input of the\nBIND or FILTER that holds the EXISTS, so only the BINDs and FILTERs within it\nread their own inputs.\n\n* Apply the reference facts in two traversals, and know STR to give a term\n\nThe actor attaches the facts and reads each single-valued reference once in\none traversal of the SOURCE operations, and simplifies the string values in\none traversal of the BINDs and FILTERs. STR, like a mapping function, gives\na term for every IRI or literal, so a join key over JSONPath is certainly\nbound and its plan gains no FILTER(BOUND). A reference formulation declares\nthe natural datatypes of a reference as a list, as JSONPath now does, and a\nresolver gives new facts for each call.",
          "timestamp": "2026-12-21T20:28:03+01:00",
          "tree_id": "a28fe48f53c91496f3c17697758f1fd197160984",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/2cfac351b044b5deca94724e05c2e5cf04afb2fa"
        },
        "date": 1797881945119,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 61959ba",
            "value": 0.0726,
            "range": "at most, as 61959ba timed out",
            "unit": "ratio to reference",
            "extra": "Current: 4356 ms, 61959ba: timed out after 60000 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3787575150300601,
            "unit": "ratio to reference",
            "extra": "Current: 189 ms, 61959ba: 499 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.26013513513513514,
            "unit": "ratio to reference",
            "extra": "Current: 231 ms, 61959ba: 888 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.3745743473325766,
            "unit": "ratio to reference",
            "extra": "Current: 165 ms, 61959ba: 440.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.34839476813317477,
            "unit": "ratio to reference",
            "extra": "Current: 293 ms, 61959ba: 841 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.09637046307884856,
            "unit": "ratio to reference",
            "extra": "Current: 38.5 ms, 61959ba: 399.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.046097856854023456,
            "unit": "ratio to reference",
            "extra": "Current: 171 ms, 61959ba: 3709.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.034574468085106384,
            "unit": "ratio to reference",
            "extra": "Current: 19.5 ms, 61959ba: 564 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.18583770963916652,
            "unit": "ratio to reference",
            "extra": "Current: 548.5 ms, 6a7b2e5: 2951.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 1.0718309859154929,
            "unit": "ratio to reference",
            "extra": "Current: 761 ms, 6b96bb1: 710 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.0614035087719298,
            "unit": "ratio to reference",
            "extra": "Current: 60.5 ms, 6b96bb1: 57 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 1.0482625482625483,
            "unit": "ratio to reference",
            "extra": "Current: 271.5 ms, 6b96bb1: 259 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.9798301486199575,
            "unit": "ratio to reference",
            "extra": "Current: 461.5 ms, 6b96bb1: 471 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.33089910768289055,
            "unit": "ratio to reference",
            "extra": "Current: 2728.63 ms, 98460e8: 8246.1 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.23610056101531954,
            "unit": "ratio to reference",
            "extra": "Current: 762.73 ms, 98460e8: 3230.51 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3618005200168121,
            "unit": "ratio to reference",
            "extra": "Current: 7748.29 ms, 98460e8: 21415.91 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.33255601340583635,
            "unit": "ratio to reference",
            "extra": "Current: 2375.67 ms, 98460e8: 7143.68 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3398845739650576,
            "unit": "ratio to reference",
            "extra": "Current: 2780.34 ms, 98460e8: 8180.25 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.33558017042658855,
            "unit": "ratio to reference",
            "extra": "Current: 3779.78 ms, 98460e8: 11263.43 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.22669879324716988,
            "unit": "ratio to reference",
            "extra": "Current: 3913.24 ms, 98460e8: 17261.84 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "832262a01d4119f61fb6120931ccbabffe1b04f2",
          "message": "Compare GTFS-Madrid-Bench q1 with the first commit that answers it (#75)\n\n* Compare GTFS-Madrid-Bench q1 with the first commit that answers it\n\nq1 timed out on its reference 61959ba, so its ratio only bounded the duration.\nSince #70 it finishes, so its reference is now that merge commit.\n\n* Say why the JSON suite leaves out q1, now that q1 finishes on CSV",
          "timestamp": "2026-12-21T20:59:15+01:00",
          "tree_id": "ed918dc470a45b1bc3b211a1ed9f5e3866605373",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/832262a01d4119f61fb6120931ccbabffe1b04f2"
        },
        "date": 1797884061034,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 1.0387252412392076,
            "unit": "ratio to reference",
            "extra": "Current: 8181 ms, 2cfac35: 7876 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.5524132730015083,
            "unit": "ratio to reference",
            "extra": "Current: 732.5 ms, 61959ba: 1326 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.26685133887349954,
            "unit": "ratio to reference",
            "extra": "Current: 433.5 ms, 61959ba: 1624.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.41869158878504675,
            "unit": "ratio to reference",
            "extra": "Current: 336 ms, 61959ba: 802.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.4495677233429395,
            "unit": "ratio to reference",
            "extra": "Current: 624 ms, 61959ba: 1388 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.1453534551231136,
            "unit": "ratio to reference",
            "extra": "Current: 91.5 ms, 61959ba: 629.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.055797326701896174,
            "unit": "ratio to reference",
            "extra": "Current: 359 ms, 61959ba: 6434 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.039898670044331855,
            "unit": "ratio to reference",
            "extra": "Current: 31.5 ms, 61959ba: 789.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.1873711087105961,
            "unit": "ratio to reference",
            "extra": "Current: 954 ms, 6a7b2e5: 5091.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 1.0443854324734445,
            "unit": "ratio to reference",
            "extra": "Current: 1376.5 ms, 6b96bb1: 1318 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.0402010050251256,
            "unit": "ratio to reference",
            "extra": "Current: 103.5 ms, 6b96bb1: 99.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 1.0147783251231528,
            "unit": "ratio to reference",
            "extra": "Current: 515 ms, 6b96bb1: 507.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.9934052757793765,
            "unit": "ratio to reference",
            "extra": "Current: 828.5 ms, 6b96bb1: 834 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.34109891264287356,
            "unit": "ratio to reference",
            "extra": "Current: 4424.35 ms, 98460e8: 12970.87 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.22439623397827727,
            "unit": "ratio to reference",
            "extra": "Current: 1331.22 ms, 98460e8: 5932.46 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3404241586529131,
            "unit": "ratio to reference",
            "extra": "Current: 12503.76 ms, 98460e8: 36729.94 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.3252914225396264,
            "unit": "ratio to reference",
            "extra": "Current: 3885.19 ms, 98460e8: 11943.74 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.32562037020610285,
            "unit": "ratio to reference",
            "extra": "Current: 4528.45 ms, 98460e8: 13907.14 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.3213250514427583,
            "unit": "ratio to reference",
            "extra": "Current: 6082.5 ms, 98460e8: 18929.44 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.2201265523977758,
            "unit": "ratio to reference",
            "extra": "Current: 6146.04 ms, 98460e8: 27920.47 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "jitse@reedonk8.be",
            "name": "Jitse De Smet",
            "username": "jitsedesmet"
          },
          "committer": {
            "email": "jitse@reedonk8.be",
            "name": "Jitse De Smet",
            "username": "jitsedesmet"
          },
          "distinct": true,
          "id": "54520be9e88bc163c5770edf76f71974f065b4fe",
          "message": "Amend #70 with cleanup",
          "timestamp": "2026-12-21T21:22:49+01:00",
          "tree_id": "02a8a9b89d327a8f6c633cf55843552c955842ce",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/54520be9e88bc163c5770edf76f71974f065b4fe"
        },
        "date": 1797885434198,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.993928936605317,
            "unit": "ratio to reference",
            "extra": "Current: 7776.5 ms, 2cfac35: 7824 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.5778384705423332,
            "unit": "ratio to reference",
            "extra": "Current: 740.5 ms, 61959ba: 1281.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.27432517263025735,
            "unit": "ratio to reference",
            "extra": "Current: 437 ms, 61959ba: 1593 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.4174937965260546,
            "unit": "ratio to reference",
            "extra": "Current: 336.5 ms, 61959ba: 806 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.4260989961924541,
            "unit": "ratio to reference",
            "extra": "Current: 615.5 ms, 61959ba: 1444.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.1549636803874092,
            "unit": "ratio to reference",
            "extra": "Current: 96 ms, 61959ba: 619.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.04933907162619121,
            "unit": "ratio to reference",
            "extra": "Current: 321 ms, 61959ba: 6506 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04280936454849498,
            "unit": "ratio to reference",
            "extra": "Current: 32 ms, 61959ba: 747.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.19035069937157917,
            "unit": "ratio to reference",
            "extra": "Current: 939 ms, 6a7b2e5: 4933 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 1.0245022970903521,
            "unit": "ratio to reference",
            "extra": "Current: 1338 ms, 6b96bb1: 1306 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.0952380952380953,
            "unit": "ratio to reference",
            "extra": "Current: 103.5 ms, 6b96bb1: 94.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 1.0146750524109014,
            "unit": "ratio to reference",
            "extra": "Current: 484 ms, 6b96bb1: 477 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.9667692307692307,
            "unit": "ratio to reference",
            "extra": "Current: 785.5 ms, 6b96bb1: 812.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.34428882630991325,
            "unit": "ratio to reference",
            "extra": "Current: 4302.8 ms, 98460e8: 12497.65 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.22329571473416882,
            "unit": "ratio to reference",
            "extra": "Current: 1302.2 ms, 98460e8: 5831.73 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.3493749090751058,
            "unit": "ratio to reference",
            "extra": "Current: 12469.15 ms, 98460e8: 35689.9 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.3207058801270656,
            "unit": "ratio to reference",
            "extra": "Current: 3823.36 ms, 98460e8: 11921.71 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3224235319298262,
            "unit": "ratio to reference",
            "extra": "Current: 4502.26 ms, 98460e8: 13963.8 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.31251136551709086,
            "unit": "ratio to reference",
            "extra": "Current: 5884.69 ms, 98460e8: 18830.32 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.21881843606533974,
            "unit": "ratio to reference",
            "extra": "Current: 6033.53 ms, 98460e8: 27573.25 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "3e9d1a9e44e082d18fb68a5e8cc330f2ae3a1951",
          "message": "Read term generators with opaque parts, and equate the parts of join keys (#71)\n\n* Eliminate self-joins whose other variables the shared ones determine\n\n- Drop a join operand that another one implies also when its other\n  variables are determined by the shared ones, binding them to their\n  images, and also when it is no DISTINCT but the join is within a\n  DISTINCT or REDUCED.\n- Give each column of a CSV SOURCE one variable, and drop the string\n  conversion of a CSV value, so a referencing object map over the same\n  CSV file joins on one variable.\n- Add the actor to the materialization engine.\n\n* Check each operand once, and reuse the helpers for BOUND, variables and subsets\n\n* Compute the binds that the other operand has no equal of, and keep joins within fresh terms\n\n- A bind of a dropped operand that the other operand has no equal of\n  is computed over the images of its variables, so either side of a\n  referencing object map within one logical source can be dropped.\n- Only variables shared with other operands need to be bound in every\n  solution of the dropped operand.\n- The search goes on past a homomorphism whose images the other\n  operand may leave unbound.\n- A join is not within a set under an operation that mints a fresh\n  term per solution, such as BNODE() or RAND(), or a construct\n  template with blank nodes.\n\n* Explain the GTFS-Madrid-Bench queries with the timeout of the benchmark\n\nq1 now finishes in about 9 s, close to the cap of 10 s, so whether its\nphysical plan was cut off depended on the runner.\n\n* Determine a dropped side up to the string values that its readers read\n\nThe soundness of dropping one side of a join on a key does not need the\nvalue of a column to be an xsd:string: it needs the key to determine\nwhat the dropped side outputs.\n\n- Mark the mapping functions that read their arguments only through\n  their string values, and those whose result keeps the string value of\n  its only part, next to MAPPING_FUNCTION_RANGES.\n- Determine variables up to their terms, or up to their string values\n  through such a function of a join key.\n- Bind a variable of which only the string value is determined to its\n  image if the join only matters as a set and nothing within the\n  operand or above the join reads more than its string value.\n- Map a bind through the copies of either operand.\n\nThe CSV concat rewrite is no longer needed to drop the self-joins of\nGTFS-Madrid-Bench q1 and q18. It is kept for speed alone: the KROWN\njoin instances take 0.77-0.90 of the time with it.\n\n* Revert \"Determine a dropped side up to the string values that its readers read\"\n\nThis reverts commit a3219e1d2c268a93e786d3908b302c9c5f89aba9.\n\nNo tracked query plan changed with it, as the CSV concat rewrite already\nturns the join keys into copies. It is recorded as future work in #3,\nfor reference formulations whose values are not all xsd:string literals.\n\n* Give each reference formulation a resolver that declares what its references give\n\nThe resolve-mapping-source bus becomes a factory: an actor gives the\nresolver of its reference formulation, which evaluates references on\ndata, and declares what holds for every value of a reference, without\ndata.\n\n- CSV declares that a column has at most one value per record, which is\n  an xsd:string literal.\n- JSONPath declares nothing: a query can select several values, of\n  several datatypes.\n- The logical source holds a resolver instead of an actor, so it no\n  longer mediates with an empty stream to find that actor.\n\nThe facts are in the object that creates the values, so they can not\ndrift from them, and a fact only depends on the reference formulation\nand the reference of a SOURCE operation, so it needs no identified\nsource.\n\n* Simplify lowered mappings by declared facts, one fact per step\n\nThe RML parse actor no longer knows of CSV, or of what to-literal gives.\nIt asks their owners, and rewrites by one fact per step:\n\n  Join( SOURCE(?a0 <- id, ?a1 <- city)   BIND(to-literal(xsd:string, ?a1) AS ?key),\n        SOURCE(?a2 <- city, ?a3 <- city) BIND(to-literal(xsd:string, ?a3) AS ?key) )\n  1. shareSingleValuedReferenceVariables: the resolver of CSV declares\n     one value per column and record, so ?a3 is ?a2\n       SOURCE(?a2 <- city) BIND(to-literal(xsd:string, ?a2) AS ?key)\n  2. simplifyFunctionCalls: to-literal declares its xsd:string of one\n     part to be the STR of that part\n       BIND(STR(?a1) AS ?key) and BIND(STR(?a2) AS ?key)\n  3. dropStringConversionsOfStrings: the resolver of CSV declares its\n     values to be xsd:string literals, so sameTerm(?x, STR(?x))\n       BIND(?a1 AS ?key) and BIND(?a2 AS ?key)\n\nThe join keys are then copies, so the eliminate-redundant-self-joins\nactor drops the second operand, as before.\n\n- A function declares simpler expressions for calls of itself as an\n  ISimplifiableExpressionFunction of utils-mapping, which the parse\n  actor reads through the function factory mediator.\n- to-literal only declares the STR for one part: with several parts,\n  equal results do not have equal parts.\n- A fact that is not declared only costs a simplification. JSONPath\n  declares neither fact of a reference, so its join keys become STR(?x)\n  and stay that.\n\nThis replaces shareCsvColumnVariables and the rewrite of a concat of one\nCSV value, which did the three steps at once for rml:CSV by name. The\ntranslated static mappings are the same.\n\n* Let mapping functions declare the shape of their terms, and solve equations between shapes\n\nA shape is a term type, a datatype or language, and a text of fixed text and holes.\nsolveTermShapeEquation answers the word equation between two shapes where the answer is plain:\nnever the same term, or the same term exactly if the holes are pairwise equal.\nThe binding analysis keeps the shapes in its ranges, so that a variable that is certainly bound\nto terms of shapes that are never the same term has an empty range.\n\n* Prune joins and conditions on terms of shapes that are never the same term\n\nThe prune actor asks the functions that an operation calls for the shapes they declare.\nA join of IRIs of the templates stop/{id} and route/{id}, or a sameTerm of one with a constant\nthat it does not fit, is a word equation without solutions, so no source is read for it.\n\n* Equate the holes of join keys that templates construct, so their self-joins are dropped\n\nTwo join keys of the template 'city {city}' are equal exactly if their holes are.\nequateHolesOfJoinKeys writes that solution of the word equation into the plan, as a bind of the\nhole next to the key in both operands, by the shapes that the functions declare.\nThe self-join actor now maps a bind that copies a variable onto the image of that variable,\nso that it drops the second operand of such a join over one logical source.\n\n* Drop what main now covers: function facts, BOUND conditions and its own features' tests\n\n- The rewrite of to-literal(xsd:string, ?x) into STR(?x) follows from the term generator of\n  main, so the parse actor no longer asks functions for it through the function factory:\n  ISimplifiableExpressionFunction, resolveCalledFunctions and the mediator go, and\n  simplifyFunctionCalls becomes simplifyStringsOfOnePart.\n- The assertion pushdown of main drops a BOUND test of a variable that is bound in every\n  solution before the self-join elimination, so the conjunctive queries no longer do; no plan\n  changes.\n- The system tests of pruning by subject templates test main, so they go.\n\n* Simplify the self-join elimination, the join-key step and the resolvers\n\n- The self-join elimination plans how an operand binds its other variables once, before it\n  tries the other operands, and checks the cheap conditions before it flattens an operand.\n  A computed bind takes a term as substituteTermInExpression writes it, so to-iri gets the\n  encoded text of a term in place of a part it encodes, and the operand is kept where an\n  expression admits no term. Its substitutes are binds.\n- sameTermsHaveSameParts checks in one walk over the parts what pairPartsOfSameTerms paired,\n  and equatePartsOfJoinKeys takes the texts of each generator's own parts, with withInputs.\n- A reference fact is optional, so declaring nothing is {}; the base class of the bus gives\n  the resolver of an actor; the logical source no longer keeps the reference formulation.\n- The tests of the parse actor share their expression builders.\n\n* Only take an image that the other operand binds as available\n\nA dropped operand took an image as available if its name was one of the variables that the\ndropped operand computes. The other operand names its hidden variables like ?hidden0 in its\nconjunctive query, so a dropped operand that computes a variable ?hidden0 could be replaced\nby binds that read a variable that is never bound. An image now has to be a term that the\nother operand binds in every solution, and only a variable that the homomorphism does not map\nmay be an earlier substitute.\n\n* Read a sameTerm of a term generator as conditions on its opaque parts too\n\nThe solver walked every text of an opaque part, such as a nested call, but dropped it, so a\ngenerator with an opaque part was left as it was. A solution now gives the text of each\nopaque part as well, and the rewrite adds sameTerm(STR(e), \"text\") for it, as the generator\ninserts the string value of such a part as is:\n\n  sameTerm(to-iri(\"ex://\", \"iri\", \"ex://stops/\", ?v, \"/\", UCASE(?w)), <ex://stops/1/a>)\n  → sameTerm(STR(?v), \"1\") && sameTerm(STR(UCASE(?w)), \"a\")\n\n* Map binds and conditions up to the copies of the operand that implies another\n\nA copy only mapped on the operand that is dropped, onto the image of the variable it copies,\nwhich is where the lowering of a referencing object map puts it. A copy chain on the operand\nthat stays was missed:\n\n  { ?s :city ?c BIND(STR(?c) AS ?k0) BIND(?k0 AS ?key) }\n  { SELECT ?key WHERE { ?t :city ?city BIND(STR(?city) AS ?key) } }\n\nThe homomorphism search now compares binds and conditions up to the copies of the operand it\nmaps into: a variable that binds copy from another one is the first of that chain, and a bind\nthat is such a variable has the expression of the bind of that variable. Both give the same\nvalue in every solution, so the second operand above is dropped.\n\n* Read copies as the variable they copy, on either operand of a self-join\n\nThe search for a homomorphism handled copies by three rules: the copies of the target were\nresolved before comparing, a copy of the dropped operand mapped onto the image of what it\ncopies, and other binds were compared as written. Whether a self-join was dropped still\ndepended on which operand held a copy:\n\n  { ?s :city ?c BIND(?c AS ?key) } { SELECT ?key WHERE { ?t :city ?key } }\n\nwas kept, while its mirror was dropped. Now toConjunctiveQuery lets each copy read the first\nvariable of its chain, and every other bind and condition read that variable. A kept variable\nmaps from what it copies onto what it copies in the target, the search maps the other binds,\nand each copy then takes the image of what it copies. Both operands above are now dropped,\nand so is an operand that reaches a variable through a copy of one that a projection hides.\n\nAlso from /simplify:\n- The binds of a dropped operand are written by substituteInExpression and replantExtends of\n  utils-mapping, which fold what becomes constant, such as to-iri of fixed text only.\n- The solver of term generators takes an opaque part as a variable without encoding, and\n  getPartEncoding says once that to-iri inserts an opaque part as is.\n\n* Keep the self-join elimination here, and move the rest to two stacked PRs\n\nThis PR now holds the generalized self-join elimination only: a dropped operand's other\nvariables bound to their images or computed by its binds, set semantics within a DISTINCT or\nREDUCED, a copy read as the variable it copies on either operand, and the actor in the\nmaterializer. On its own, it changes no tracked plan.\n\nThe facts of reference formulations and the parse-time steps follow on the branch\nclaude/rml-reference-facts, and the term generators with opaque parts and the parts of join\nkeys on claude/term-generator-parts, each stacked on the one before.\n\n* Let reference formulations declare facts of their references, and rewrite by them\n\nA resolver of the resolve-mapping-source bus describes a reference without data: whether a\nrecord has at most one value for it, and the datatype of every value. CSV declares both;\nJSONPath declares neither. The RML parse actor rewrites the lowered mapping by them, one\nfact per step: one variable per single-valued reference, to-literal(xsd:string, ?x) as STR(?x),\nand STR(?x) as ?x for a reference of xsd:string values. A join key over CSV is then a copy,\nso the self-join elimination drops the side of a referencing object map that reads the same\nfile: q1 and q18 of GTFS-Madrid-Bench read fewer sources, and the KROWN joins convert no keys.\n\n* Read term generators with opaque parts, and equate the parts of join keys\n\nA term generator reads an argument that is no constant or variable, such as a nested call, as\nan opaque part, so that one reader serves the known bindings too. The rewrite of a sameTerm of\na generator into string values also gives a condition on each opaque part. Two join keys of\nterm generators with the same fixed text, whose value splits in one way, are the same term\nexactly if their parts have the same texts, so equatePartsOfJoinKeys binds those texts next to\nthe key: a self-join on the template `city {city}` is dropped too. No tracked plan changes.\n\n* Name the self-join concepts as main does\n\nEach bind and condition reads the representative of the group of variables\nthat copies make equal, and a bind of a constant fixes its variable to a term\nrather than giving it a representative. The homomorphism keeps its\ndistinguished variables, the binds that replace a dropped operand are no\nsubstitution, and the joins whose duplicates are ignored are found through\nduplicate-insensitive operations, which REDUCED allows as dropping an\noperand never raises a multiplicity.\n\n* Name the reference facts and their simplifications as main does\n\nA reference formulation declares the natural datatype of its values, as RML\nand the lowering name it, and the parse actor gets those facts rather than\ndescribing a reference. The steps merge the variables of a single-valued\nreference into their representative, replace a term generator of an\nxsd:string literal of one variable by STR, and drop the STR of a string\nliteral, and all prose calls them simplifications.\n\n* State the fact of the second step: a to-literal of xsd:string is STR\n\n* Let a key of a template determine its parts in the self-join elimination\n\nRather than an optimize actor that binds the texts of the parts of join keys,\nwhich only the self-join elimination reads and only once they are copies,\nthe elimination knows that a determined key of a template whose value splits\nin one way determines the string values of its parts, which are the parts\nthemselves for xsd:string literals. sameTermsHaveSamePartTexts and\ntermDecidesValue say what they check, a varying part is named one way, and\nisKnownStringLiteral and isOpaqueValuePart are shared.",
          "timestamp": "2026-12-21T21:38:06+01:00",
          "tree_id": "db81906d8e45739e2a11169eeb8a50f5bde20622",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/3e9d1a9e44e082d18fb68a5e8cc330f2ae3a1951"
        },
        "date": 1797886362928,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 1.0162196679438058,
            "unit": "ratio to reference",
            "extra": "Current: 7957 ms, 2cfac35: 7830 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.5709315809818323,
            "unit": "ratio to reference",
            "extra": "Current: 738.5 ms, 61959ba: 1293.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.2714196372732958,
            "unit": "ratio to reference",
            "extra": "Current: 434 ms, 61959ba: 1599 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.4378585086042065,
            "unit": "ratio to reference",
            "extra": "Current: 343.5 ms, 61959ba: 784.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.4081771720613288,
            "unit": "ratio to reference",
            "extra": "Current: 599 ms, 61959ba: 1467.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.12063492063492064,
            "unit": "ratio to reference",
            "extra": "Current: 76 ms, 61959ba: 630 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.05392305362011512,
            "unit": "ratio to reference",
            "extra": "Current: 356 ms, 61959ba: 6602 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.042028018679119414,
            "unit": "ratio to reference",
            "extra": "Current: 31.5 ms, 61959ba: 749.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.19505467441631366,
            "unit": "ratio to reference",
            "extra": "Current: 990 ms, 6a7b2e5: 5075.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 1.0291620524178664,
            "unit": "ratio to reference",
            "extra": "Current: 1394 ms, 6b96bb1: 1354.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.9805825242718447,
            "unit": "ratio to reference",
            "extra": "Current: 101 ms, 6b96bb1: 103 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 1.031968031968032,
            "unit": "ratio to reference",
            "extra": "Current: 516.5 ms, 6b96bb1: 500.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.9805045871559633,
            "unit": "ratio to reference",
            "extra": "Current: 855 ms, 6b96bb1: 872 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.3364001791638318,
            "unit": "ratio to reference",
            "extra": "Current: 4470.02 ms, 98460e8: 13287.8 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.22004026435332263,
            "unit": "ratio to reference",
            "extra": "Current: 1327.71 ms, 98460e8: 6033.93 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.33915051647383065,
            "unit": "ratio to reference",
            "extra": "Current: 12693.03 ms, 98460e8: 37425.96 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.3279063736137223,
            "unit": "ratio to reference",
            "extra": "Current: 3913.73 ms, 98460e8: 11935.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.33311713033599283,
            "unit": "ratio to reference",
            "extra": "Current: 4668.25 ms, 98460e8: 14013.83 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.32635629678621575,
            "unit": "ratio to reference",
            "extra": "Current: 6227.86 ms, 98460e8: 19083.02 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.2158853139173049,
            "unit": "ratio to reference",
            "extra": "Current: 6189.97 ms, 98460e8: 28672.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "59533f8cc9e5564b0698396f2268287b2ee961fd",
          "message": "Answer each GTFS-Madrid-Bench query once before measuring (#76)\n\n* Answer each GTFS-Madrid-Bench query once before measuring\n\nSince #75, q10 is the first query of its run, so its first execution was\nmeasured on a cold endpoint, which raised its ratio from 0.37 to 0.55.\n\n* Generate the GTFS-Madrid-Bench combinations rather than tracking them\n\n* Allow the materialized GTFS-Madrid-Bench runs the time of their warmup round",
          "timestamp": "2026-12-21T22:12:44+01:00",
          "tree_id": "b1c17d0bf700d5bd1644520293b9627153e8c1b4",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/59533f8cc9e5564b0698396f2268287b2ee961fd"
        },
        "date": 1797888464865,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.9869576615545943,
            "unit": "ratio to reference",
            "extra": "Current: 7529.5 ms, 2cfac35: 7629 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.4282147315855181,
            "unit": "ratio to reference",
            "extra": "Current: 343 ms, 61959ba: 801 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.3067104303428155,
            "unit": "ratio to reference",
            "extra": "Current: 420.5 ms, 61959ba: 1371 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.3707015130674003,
            "unit": "ratio to reference",
            "extra": "Current: 269.5 ms, 61959ba: 727 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.3795830337886413,
            "unit": "ratio to reference",
            "extra": "Current: 528 ms, 61959ba: 1391 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.10305028854080792,
            "unit": "ratio to reference",
            "extra": "Current: 62.5 ms, 61959ba: 606.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.04635003054367746,
            "unit": "ratio to reference",
            "extra": "Current: 303.5 ms, 61959ba: 6548 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.03729903536977492,
            "unit": "ratio to reference",
            "extra": "Current: 29 ms, 61959ba: 777.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.12393393069200043,
            "unit": "ratio to reference",
            "extra": "Current: 574 ms, 6a7b2e5: 4631.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.9885120350109409,
            "unit": "ratio to reference",
            "extra": "Current: 903.5 ms, 6b96bb1: 914 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.036144578313253,
            "unit": "ratio to reference",
            "extra": "Current: 86 ms, 6b96bb1: 83 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 1.0421686746987953,
            "unit": "ratio to reference",
            "extra": "Current: 432.5 ms, 6b96bb1: 415 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 1.0083160083160083,
            "unit": "ratio to reference",
            "extra": "Current: 727.5 ms, 6b96bb1: 721.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.34504826099859237,
            "unit": "ratio to reference",
            "extra": "Current: 4395.98 ms, 98460e8: 12740.19 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.2207870879647709,
            "unit": "ratio to reference",
            "extra": "Current: 1354.74 ms, 98460e8: 6135.94 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.34680300650630813,
            "unit": "ratio to reference",
            "extra": "Current: 12844.36 ms, 98460e8: 37036.46 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.32030858483057,
            "unit": "ratio to reference",
            "extra": "Current: 3924.35 ms, 98460e8: 12251.79 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.322509288847875,
            "unit": "ratio to reference",
            "extra": "Current: 4566.8 ms, 98460e8: 14160.23 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.3216024229521584,
            "unit": "ratio to reference",
            "extra": "Current: 6146.24 ms, 98460e8: 19111.29 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.21680987443887179,
            "unit": "ratio to reference",
            "extra": "Current: 6239.56 ms, 98460e8: 28778.95 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "c36481a27ce8b7ab93f340fb40615b85a9fd30c4",
          "message": "Bump Comunica to 5.6.1 and Traqula to 1.6.0 (#77)",
          "timestamp": "2026-12-21T22:13:54+01:00",
          "tree_id": "7f4b6d5a01c5306632385a923b45e8c83b29c9d3",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/c36481a27ce8b7ab93f340fb40615b85a9fd30c4"
        },
        "date": 1797888479296,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.8722266469450449,
            "unit": "ratio to reference",
            "extra": "Current: 3833 ms, 2cfac35: 4394.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.33583690987124465,
            "unit": "ratio to reference",
            "extra": "Current: 156.5 ms, 61959ba: 466 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.2762336925694838,
            "unit": "ratio to reference",
            "extra": "Current: 243.5 ms, 61959ba: 881.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.33076074972436603,
            "unit": "ratio to reference",
            "extra": "Current: 150 ms, 61959ba: 453.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.3702843876958793,
            "unit": "ratio to reference",
            "extra": "Current: 319 ms, 61959ba: 861.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.09914320685434516,
            "unit": "ratio to reference",
            "extra": "Current: 40.5 ms, 61959ba: 408.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.04501736574939888,
            "unit": "ratio to reference",
            "extra": "Current: 168.5 ms, 61959ba: 3743 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.030249110320284697,
            "unit": "ratio to reference",
            "extra": "Current: 17 ms, 61959ba: 562 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.1126461211477152,
            "unit": "ratio to reference",
            "extra": "Current: 318 ms, 6a7b2e5: 2823 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.9968017057569296,
            "unit": "ratio to reference",
            "extra": "Current: 467.5 ms, 6b96bb1: 469 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.8515625,
            "unit": "ratio to reference",
            "extra": "Current: 54.5 ms, 6b96bb1: 64 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.9846491228070176,
            "unit": "ratio to reference",
            "extra": "Current: 224.5 ms, 6b96bb1: 228 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.905152224824356,
            "unit": "ratio to reference",
            "extra": "Current: 386.5 ms, 6b96bb1: 427 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.2946332821250133,
            "unit": "ratio to reference",
            "extra": "Current: 2480.29 ms, 98460e8: 8418.24 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.19685270680021152,
            "unit": "ratio to reference",
            "extra": "Current: 655.63 ms, 98460e8: 3330.56 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.32317726051153833,
            "unit": "ratio to reference",
            "extra": "Current: 7311.61 ms, 98460e8: 22624.15 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.3126854172429184,
            "unit": "ratio to reference",
            "extra": "Current: 2266.46 ms, 98460e8: 7248.38 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3097744429495747,
            "unit": "ratio to reference",
            "extra": "Current: 2608.13 ms, 98460e8: 8419.44 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.29509180956834596,
            "unit": "ratio to reference",
            "extra": "Current: 3448.55 ms, 98460e8: 11686.38 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.2183357962625523,
            "unit": "ratio to reference",
            "extra": "Current: 3887.22 ms, 98460e8: 17803.85 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "3eb3e7765997080be11faeaae98719119b0a614b",
          "message": "Read a logical source once per query (#79)\n\n* Prototype: read a logical source once per query\n\nEvery SOURCE operation over the same records joins one scan of the query execution, instead of fetching and parsing the data on its own. The scan is found when an operation is evaluated, so that patterns that are only unfolded at run time, such as those of property paths, share it too.\n\n- A query is answered over one version of its data.\n- No reader waits for another one, as a hash join reads one side in full before the other.\n- An error of the data reaches every reader, and one of a reference only the operation that has it.\n- The last reader that leaves closes the data.\n\nKnown limits: all records stay in memory until the query ends, and an EXISTS still reads the data for each solution.\n\n* Share reads through the planned query instead of the resolvers\n\nThe optimized query names all references of a read up front, so the resolvers of the reference formulations stay as they were. A record is freed once every planned operation has read it, so that a union still streams.\n\n* Keep a shared read for the operations that are still to come\n\nAn EXISTS stops at its first solution, which closed the read, so that every solution read the data again. The rest is now read for the later ones. Only the records that an EXISTS reads are kept, and no longer those of the whole query.\n\n* Limit how far a union branch runs ahead, and close a read early again\n\n- A branch with few values kept nearly the whole source in memory for the others. In a union, it now waits for them.\n- A query that stops early closes its sources again, instead of reading the rest for operations that may never come.\n- An operation that is not planned no longer keeps its records.\n- A query is no longer evaluated on records that were read while optimizing it, which lacked the references of its plan.",
          "timestamp": "2026-12-22T11:42:11+01:00",
          "tree_id": "2e507346a60ec86f9833620dda804fc561f41fce",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/3eb3e7765997080be11faeaae98719119b0a614b"
        },
        "date": 1797936846837,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.6721638746636577,
            "unit": "ratio to reference",
            "extra": "Current: 3872 ms, 2cfac35: 5760.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.28669527896995706,
            "unit": "ratio to reference",
            "extra": "Current: 167 ms, 61959ba: 582.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.20537897310513448,
            "unit": "ratio to reference",
            "extra": "Current: 210 ms, 61959ba: 1022.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.2395264116575592,
            "unit": "ratio to reference",
            "extra": "Current: 131.5 ms, 61959ba: 549 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.3504474799811587,
            "unit": "ratio to reference",
            "extra": "Current: 372 ms, 61959ba: 1061.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.10363247863247864,
            "unit": "ratio to reference",
            "extra": "Current: 48.5 ms, 61959ba: 468 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.03811369509043928,
            "unit": "ratio to reference",
            "extra": "Current: 177 ms, 61959ba: 4644 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.03539094650205761,
            "unit": "ratio to reference",
            "extra": "Current: 21.5 ms, 61959ba: 607.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.08373661827247397,
            "unit": "ratio to reference",
            "extra": "Current: 285.5 ms, 6a7b2e5: 3409.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.6368542791056284,
            "unit": "ratio to reference",
            "extra": "Current: 413 ms, 6b96bb1: 648.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.6335403726708074,
            "unit": "ratio to reference",
            "extra": "Current: 51 ms, 6b96bb1: 80.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.8370967741935483,
            "unit": "ratio to reference",
            "extra": "Current: 259.5 ms, 6b96bb1: 310 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.6477695167286245,
            "unit": "ratio to reference",
            "extra": "Current: 348.5 ms, 6b96bb1: 538 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.14782253902989514,
            "unit": "ratio to reference",
            "extra": "Current: 1431.29 ms, 98460e8: 9682.46 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.18560830458585462,
            "unit": "ratio to reference",
            "extra": "Current: 820.92 ms, 98460e8: 4422.85 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.13910508296544796,
            "unit": "ratio to reference",
            "extra": "Current: 3922.65 ms, 98460e8: 28199.2 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.3031690054174125,
            "unit": "ratio to reference",
            "extra": "Current: 2805.86 ms, 98460e8: 9255.1 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3127239578469609,
            "unit": "ratio to reference",
            "extra": "Current: 3298 ms, 98460e8: 10546.03 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.2981231733550934,
            "unit": "ratio to reference",
            "extra": "Current: 4171.63 ms, 98460e8: 13992.97 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.20525471066270973,
            "unit": "ratio to reference",
            "extra": "Current: 4905.3 ms, 98460e8: 23898.61 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "9dc67a9e8412b87f7c334632fae731c0031255d1",
          "message": "Bump asynciterator to 3.12.1 (#84)\n\nIts wrapped iterators missed a readable event that followed one without items, so the materialization of a source with\nmissing values could stop without giving its quads or an error.",
          "timestamp": "2026-12-22T14:28:07+01:00",
          "tree_id": "da6b630a109bea86fda7deacb8959f75289c18e9",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/9dc67a9e8412b87f7c334632fae731c0031255d1"
        },
        "date": 1797948666513,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.6993399041504657,
            "unit": "ratio to reference",
            "extra": "Current: 3867 ms, 2cfac35: 5529.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.2981691368788143,
            "unit": "ratio to reference",
            "extra": "Current: 171 ms, 61959ba: 573.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.2220708446866485,
            "unit": "ratio to reference",
            "extra": "Current: 244.5 ms, 61959ba: 1101 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.24062772449869224,
            "unit": "ratio to reference",
            "extra": "Current: 138 ms, 61959ba: 573.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.3345811885821245,
            "unit": "ratio to reference",
            "extra": "Current: 357.5 ms, 61959ba: 1068.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.0853413654618474,
            "unit": "ratio to reference",
            "extra": "Current: 42.5 ms, 61959ba: 498 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.03577252344068488,
            "unit": "ratio to reference",
            "extra": "Current: 175.5 ms, 61959ba: 4906 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.031075697211155377,
            "unit": "ratio to reference",
            "extra": "Current: 19.5 ms, 61959ba: 627.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.08701638441415394,
            "unit": "ratio to reference",
            "extra": "Current: 316 ms, 6a7b2e5: 3631.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.6917534027221778,
            "unit": "ratio to reference",
            "extra": "Current: 432 ms, 6b96bb1: 624.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.75,
            "unit": "ratio to reference",
            "extra": "Current: 55.5 ms, 6b96bb1: 74 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.9073426573426573,
            "unit": "ratio to reference",
            "extra": "Current: 259.5 ms, 6b96bb1: 286 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.7268195413758723,
            "unit": "ratio to reference",
            "extra": "Current: 364.5 ms, 6b96bb1: 501.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.1393523467257015,
            "unit": "ratio to reference",
            "extra": "Current: 1487.46 ms, 98460e8: 10674.07 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.1895918961359628,
            "unit": "ratio to reference",
            "extra": "Current: 828.36 ms, 98460e8: 4369.19 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.13766644352254873,
            "unit": "ratio to reference",
            "extra": "Current: 3988.37 ms, 98460e8: 28971.29 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.31050997187375257,
            "unit": "ratio to reference",
            "extra": "Current: 2864.02 ms, 98460e8: 9223.59 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3042871994109557,
            "unit": "ratio to reference",
            "extra": "Current: 3344.07 ms, 98460e8: 10989.85 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.2879608135959477,
            "unit": "ratio to reference",
            "extra": "Current: 4163.16 ms, 98460e8: 14457.37 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.2030061299585035,
            "unit": "ratio to reference",
            "extra": "Current: 4845.2 ms, 98460e8: 23867.26 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "747b49aade296cfb9675fc8ca75c3d7d089d8aeb",
          "message": "Measure GTFS-Madrid-Bench q11 in CI (#87)\n\nq11 is the only query of the benchmark with a NOT EXISTS, a feature that no\nmeasured query has yet. As q7, it has a parameter, so it is taken from the\ninstances for the original data.",
          "timestamp": "2026-12-22T17:04:19+01:00",
          "tree_id": "a14573cc09a52238a5dc0b8f58e1cdcdb6dec6dd",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/747b49aade296cfb9675fc8ca75c3d7d089d8aeb"
        },
        "date": 1797957730594,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.6872273388269511,
            "unit": "ratio to reference",
            "extra": "Current: 2835.5 ms, 2cfac35: 4126 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3091557669441142,
            "unit": "ratio to reference",
            "extra": "Current: 130 ms, 61959ba: 420.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.20866141732283464,
            "unit": "ratio to reference",
            "extra": "Current: 159 ms, 61959ba: 762 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.2727272727272727,
            "unit": "ratio to reference",
            "extra": "Current: 112.5 ms, 61959ba: 412.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.3817097415506958,
            "unit": "ratio to reference",
            "extra": "Current: 288 ms, 61959ba: 754.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.11468531468531469,
            "unit": "ratio to reference",
            "extra": "Current: 41 ms, 61959ba: 357.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.039307031591206874,
            "unit": "ratio to reference",
            "extra": "Current: 135 ms, 61959ba: 3434.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04028436018957346,
            "unit": "ratio to reference",
            "extra": "Current: 17 ms, 61959ba: 422 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.08437558334888931,
            "unit": "ratio to reference",
            "extra": "Current: 226 ms, 6a7b2e5: 2678.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs 9dc67a9",
            "value": 1.0202634245187436,
            "unit": "ratio to reference",
            "extra": "Current: 503.5 ms, 9dc67a9: 493.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.7147727272727272,
            "unit": "ratio to reference",
            "extra": "Current: 314.5 ms, 6b96bb1: 440 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.6929133858267716,
            "unit": "ratio to reference",
            "extra": "Current: 44 ms, 6b96bb1: 63.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.9237668161434978,
            "unit": "ratio to reference",
            "extra": "Current: 206 ms, 6b96bb1: 223 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.7380352644836272,
            "unit": "ratio to reference",
            "extra": "Current: 293 ms, 6b96bb1: 397 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q11 vs 9dc67a9",
            "value": 1.0243692660550459,
            "unit": "ratio to reference",
            "extra": "Current: 1786.5 ms, 9dc67a9: 1744 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.13730668713151917,
            "unit": "ratio to reference",
            "extra": "Current: 1013.84 ms, 98460e8: 7383.76 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.19625145349356177,
            "unit": "ratio to reference",
            "extra": "Current: 612.42 ms, 98460e8: 3120.6 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.1381237876597751,
            "unit": "ratio to reference",
            "extra": "Current: 3080.65 ms, 98460e8: 22303.51 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.31136782859316603,
            "unit": "ratio to reference",
            "extra": "Current: 2095.09 ms, 98460e8: 6728.67 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3332822658331912,
            "unit": "ratio to reference",
            "extra": "Current: 2586.05 ms, 98460e8: 7759.33 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.3156486032098035,
            "unit": "ratio to reference",
            "extra": "Current: 3221 ms, 98460e8: 10204.4 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.19748577034462184,
            "unit": "ratio to reference",
            "extra": "Current: 3626.46 ms, 98460e8: 18363.12 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 9dc67a9",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "cb8167ae6ea969326a5a9d962c3f3d165402782e",
          "message": "Keep projected variables that are never bound in scope (#86)\n\n* Keep projected variables that are never bound in scope\n\nA sub-SELECT has every variable it lists in scope, but the binding analysis\ndropped those its pattern does not have in scope. pull-up-extends and\neliminate-redundant-self-joins could therefore place a BIND above such a\nsub-SELECT, which failed with \"Illegal binding to variable\".\n\nA conjunctive query now only reads variables that its input can bind, as\nbeing in scope no longer implies that a joined operand cannot bind them.\n\n* Only join and determine variables that an operand can bind\n\n- A sub-SELECT that lists a variable without binding it no longer keeps an\n  unread bind of another operand, nor a redundant self-join.\n- The reader check of a conjunctive query is the one of #80, so that both merge.\n- The scope of a projection and a grouping share one helper.\n\n* Bind the name of a SERVICE as that of a GRAPH\n\nA SERVICE narrowed the range of its variable name by that of its pattern,\nwhich is empty where a sub-SELECT lists the variable without binding it. Both\nare now the join of the pattern with the binding of the name.\n\n* Share every variable in scope between the operands of a join again\n\nA SERVICE reads the variable of its name from the other operands, also where\nit never binds it, so narrowing those to what an operand can bind is unsound.\n\n* Join the asserted name of a GRAPH or SERVICE wherever its pattern lists it\n\npush-down-assertions bound the name with a BIND above a pattern that has it in\nscope but never binds it, which also is an illegal binding.\n\n* Select the endpoint of a SERVICE that is joined with what binds its name\n\npush-down-assertions left the weak form of an equality on the name above the\nSERVICE, which kept the bind join from binding it, so that the query failed\nwith \"RDF joining failed\". A SERVICE is only evaluated for solutions that bind\nits name, so the weak form now selects the endpoint as the strong one does.\n\n* Leave a SERVICE with a variable name to the join that binds it\n\nSelecting the endpoint from the weak form let an operand choose it where\nvariable targets are not allowed, and queried endpoints that no solution asks\nfor. An operand that reads the variable as the name of a SERVICE now gets no\nweak assertion on it, so the bind join still binds the name.",
          "timestamp": "2026-12-23T11:47:06+01:00",
          "tree_id": "5d31e0a7de98bf78efc30050419b895d236e2495",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/cb8167ae6ea969326a5a9d962c3f3d165402782e"
        },
        "date": 1798023490177,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.6687671860678277,
            "unit": "ratio to reference",
            "extra": "Current: 2918.5 ms, 2cfac35: 4364 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.2913978494623656,
            "unit": "ratio to reference",
            "extra": "Current: 135.5 ms, 61959ba: 465 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.18524681087077094,
            "unit": "ratio to reference",
            "extra": "Current: 167 ms, 61959ba: 901.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.21739130434782608,
            "unit": "ratio to reference",
            "extra": "Current: 100 ms, 61959ba: 460 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.32783153101878204,
            "unit": "ratio to reference",
            "extra": "Current: 288 ms, 61959ba: 878.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.09212121212121212,
            "unit": "ratio to reference",
            "extra": "Current: 38 ms, 61959ba: 412.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.03613842421146725,
            "unit": "ratio to reference",
            "extra": "Current: 141.5 ms, 61959ba: 3915.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.031093279839518557,
            "unit": "ratio to reference",
            "extra": "Current: 15.5 ms, 61959ba: 498.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.0824814945364822,
            "unit": "ratio to reference",
            "extra": "Current: 234 ms, 6a7b2e5: 2837 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs 9dc67a9",
            "value": 1.0076117982873454,
            "unit": "ratio to reference",
            "extra": "Current: 529.5 ms, 9dc67a9: 525.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.6602687140115163,
            "unit": "ratio to reference",
            "extra": "Current: 344 ms, 6b96bb1: 521 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.8214285714285714,
            "unit": "ratio to reference",
            "extra": "Current: 46 ms, 6b96bb1: 56 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.8801742919389978,
            "unit": "ratio to reference",
            "extra": "Current: 202 ms, 6b96bb1: 229.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.6424452133794695,
            "unit": "ratio to reference",
            "extra": "Current: 278.5 ms, 6b96bb1: 433.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q11 vs 9dc67a9",
            "value": 1.0101553166069295,
            "unit": "ratio to reference",
            "extra": "Current: 1691 ms, 9dc67a9: 1674 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.1344525301613143,
            "unit": "ratio to reference",
            "extra": "Current: 1168.19 ms, 98460e8: 8688.53 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.19429772247472865,
            "unit": "ratio to reference",
            "extra": "Current: 642.39 ms, 98460e8: 3306.21 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.1448690326405438,
            "unit": "ratio to reference",
            "extra": "Current: 3260.76 ms, 98460e8: 22508.32 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.3135749688794058,
            "unit": "ratio to reference",
            "extra": "Current: 2329.26 ms, 98460e8: 7428.08 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3237604549299223,
            "unit": "ratio to reference",
            "extra": "Current: 2736.13 ms, 98460e8: 8451.09 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.29959895182408836,
            "unit": "ratio to reference",
            "extra": "Current: 3445.6 ms, 98460e8: 11500.71 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.22838985268884268,
            "unit": "ratio to reference",
            "extra": "Current: 4046.66 ms, 98460e8: 17718.22 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 9dc67a9",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "7b6081dfc9a9aa606983b6bc8bac6cf93d3b1fc4",
          "message": "Share a congruence closure between the assertion pushdown and the self-join elimination (#78)\n\n* Share a congruence closure between the assertion pushdown and the self-join elimination\n\n- Add BindingClusterSet, which groups the variables that an operation\n  binds to the same term: calls on equal arguments are equal, and equal\n  triple terms or templates that split in one way have equal parts.\n- Let TermClusterSet hold term generators as shapes, next to triple\n  terms, and ClusterSet the representative of a group.\n- Read the branches of a join, and the conjunctive queries of the\n  self-join elimination, through it.\n- Assert the value of a template on the reference itself where that is\n  known to be an xsd:string literal, rather than on its STR.\n\n* Make the congruence closure the only store of what a branch binds\n\n- The closure of a branch holds its term types too, so that BranchBindings goes.\n- Rules queue what they entail onto the work list instead of returning it.\n- The equations of a filter are read once, rather than per branch.\n- Operations without solutions are emptied where they are joined with others.\n- sameTermOperands, isOuterVariable, isFilterFalse and createStringValueExpression replace repeated code.\n\n* Assert the literal of the only natural datatype that admits a string value\n\nA filter that requires STR(?v) to be a constant asserts the only term with\nthat string value that ?v may be, and is false if there is none.\nWhat a variable is known to be bound to therefore has words per term kind,\nand is read through every operation that only passes solutions on.\n\nThe JSONPath resolver writes an infinite number as INF, so that every value\nis well-typed.\n\n* Read what an EXISTS pattern binds in the scope of its solution\n\nA BIND of a variable of the solution that an EXISTS is evaluated for does\nnot change its value, so nothing is known of it nor of its copies.\nReading a VALUES in an EXISTS no longer fails for a variable that is bound\nto no term type.\n\nThe self-join elimination maps shared variables by the binds of an operand\nagain, not by its conditions, which its patterns do not read.\n\n* Declare a singular JSONPath query single-valued\n\nA query that only selects by names and indexes, such as `$.name`, selects at\nmost one value of a record, so it is read once, and a constant that it has to\nbe reaches the other operand of a join on it.\n\n* Read what the input of a filter binds in one way\n\n- `=` of two strings is read as sameTerm where the input binds a variable to\n  strings, and a sameTerm that never holds is false, so a condition on a CSV\n  column reaches its source as one on a JSON value does.\n- A constant of a join operand is asserted on the SOURCE of another one too.\n- A union branch without solutions is emptied without join partners as well.\n- What an operation is known to bind is cached per operation, and a branch\n  only gets the term types that a filter or BIND narrows.\n\n* Know nothing of the variables of the solution of an EXISTS\n\nA union branch or OPTIONAL in the pattern that does not bind such a variable\nleaves it its value, whatever another one binds it to, as a BIND of one does.\n\n* Shape the terms of a cluster set by any construction\n\nA TermClusterSet knew the shapes of triple terms and term generators by kind.\nA TermConstruction now says how to construct a term, how to read its parts,\nand when another construction decides the same ones, so that a new kind of\nshape needs no change to the set.\n\n* Update the query plans of GTFS-Madrid-Bench q11\n\n* Give constants unambiguous keys in the binding closure\n\ntermToString writes the IRI \"a\" and the literal \"a\" alike, so the closure took\nthem for one value. The key now has the type and length of each term.\n\n* Key constants with termToUniqueKey of rdf-string\n\nIt is unique for every term, also for the invalid IRIs that an unsafe template\nmay give, unlike termsToCompactString of Comunica.",
          "timestamp": "2026-12-23T16:27:41+01:00",
          "tree_id": "4c918741d6f8c900ffb73781f68cf95aaede00da",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/7b6081dfc9a9aa606983b6bc8bac6cf93d3b1fc4"
        },
        "date": 1798040674017,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.6752682509380554,
            "unit": "ratio to reference",
            "extra": "Current: 5129 ms, 2cfac35: 7595.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.34164133738601826,
            "unit": "ratio to reference",
            "extra": "Current: 281 ms, 61959ba: 822.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.21247706422018348,
            "unit": "ratio to reference",
            "extra": "Current: 289.5 ms, 61959ba: 1362.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.25571725571725573,
            "unit": "ratio to reference",
            "extra": "Current: 184.5 ms, 61959ba: 721.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.3307557117750439,
            "unit": "ratio to reference",
            "extra": "Current: 470.5 ms, 61959ba: 1422.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.10339256865912763,
            "unit": "ratio to reference",
            "extra": "Current: 64 ms, 61959ba: 619 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.03669092301800077,
            "unit": "ratio to reference",
            "extra": "Current: 239.5 ms, 61959ba: 6527.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.03838383838383838,
            "unit": "ratio to reference",
            "extra": "Current: 28.5 ms, 61959ba: 742.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.0928809191452808,
            "unit": "ratio to reference",
            "extra": "Current: 432.5 ms, 6a7b2e5: 4656.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs 9dc67a9",
            "value": 1.0031328320802004,
            "unit": "ratio to reference",
            "extra": "Current: 800.5 ms, 9dc67a9: 798 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.6714841578654808,
            "unit": "ratio to reference",
            "extra": "Current: 604 ms, 6b96bb1: 899.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.7951219512195122,
            "unit": "ratio to reference",
            "extra": "Current: 81.5 ms, 6b96bb1: 102.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.867948717948718,
            "unit": "ratio to reference",
            "extra": "Current: 338.5 ms, 6b96bb1: 390 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.6445783132530121,
            "unit": "ratio to reference",
            "extra": "Current: 481.5 ms, 6b96bb1: 747 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q11 vs 9dc67a9",
            "value": 0.9856326813224857,
            "unit": "ratio to reference",
            "extra": "Current: 2847 ms, 9dc67a9: 2888.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.14102448058870787,
            "unit": "ratio to reference",
            "extra": "Current: 1887.68 ms, 98460e8: 13385.46 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.17469556510896087,
            "unit": "ratio to reference",
            "extra": "Current: 1052.1 ms, 98460e8: 6022.47 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.13130914028726798,
            "unit": "ratio to reference",
            "extra": "Current: 4929.01 ms, 98460e8: 37537.43 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.2967769022080286,
            "unit": "ratio to reference",
            "extra": "Current: 3695.14 ms, 98460e8: 12450.9 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.2913353782904325,
            "unit": "ratio to reference",
            "extra": "Current: 4191.01 ms, 98460e8: 14385.52 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.2668972683307096,
            "unit": "ratio to reference",
            "extra": "Current: 5174.99 ms, 98460e8: 19389.44 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.20714968701466877,
            "unit": "ratio to reference",
            "extra": "Current: 6204.27 ms, 98460e8: 29950.68 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 9dc67a9",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "1e10e4583e0e63d752d8498cdb17e58b8d600068",
          "message": "Bump asynciterator to 3.12.3 (#89)\n\nIts union and buffered iterators could emit all their items without ending, so\nthat some queries over a store never finished.",
          "timestamp": "2026-12-23T20:23:04+01:00",
          "tree_id": "ac119bf1ece997ed4f2d866f45509ea133634119",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/1e10e4583e0e63d752d8498cdb17e58b8d600068"
        },
        "date": 1798056227203,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.6632566625399101,
            "unit": "ratio to reference",
            "extra": "Current: 5089.5 ms, 2cfac35: 7673.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3420398009950249,
            "unit": "ratio to reference",
            "extra": "Current: 275 ms, 61959ba: 804 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.2064864864864865,
            "unit": "ratio to reference",
            "extra": "Current: 286.5 ms, 61959ba: 1387.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.2454849498327759,
            "unit": "ratio to reference",
            "extra": "Current: 183.5 ms, 61959ba: 747.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.34009087731562393,
            "unit": "ratio to reference",
            "extra": "Current: 486.5 ms, 61959ba: 1430.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.1054287962234461,
            "unit": "ratio to reference",
            "extra": "Current: 67 ms, 61959ba: 635.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.03600447260529258,
            "unit": "ratio to reference",
            "extra": "Current: 241.5 ms, 61959ba: 6707.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04169468728984533,
            "unit": "ratio to reference",
            "extra": "Current: 31 ms, 61959ba: 743.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.08910787294265646,
            "unit": "ratio to reference",
            "extra": "Current: 425 ms, 6a7b2e5: 4769.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs 9dc67a9",
            "value": 0.9470868014268727,
            "unit": "ratio to reference",
            "extra": "Current: 796.5 ms, 9dc67a9: 841 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.6020997375328084,
            "unit": "ratio to reference",
            "extra": "Current: 573.5 ms, 6b96bb1: 952.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.069767441860465,
            "unit": "ratio to reference",
            "extra": "Current: 92 ms, 6b96bb1: 86 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.7884160756501182,
            "unit": "ratio to reference",
            "extra": "Current: 333.5 ms, 6b96bb1: 423 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.6236138290932811,
            "unit": "ratio to reference",
            "extra": "Current: 478 ms, 6b96bb1: 766.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q11 vs 9dc67a9",
            "value": 1.0211292613636365,
            "unit": "ratio to reference",
            "extra": "Current: 2875.5 ms, 9dc67a9: 2816 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.1410241035674937,
            "unit": "ratio to reference",
            "extra": "Current: 1874.85 ms, 98460e8: 13294.55 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.16955377584881307,
            "unit": "ratio to reference",
            "extra": "Current: 1064.36 ms, 98460e8: 6277.42 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.13572629960376972,
            "unit": "ratio to reference",
            "extra": "Current: 5013.76 ms, 98460e8: 36940.22 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.2912917273130435,
            "unit": "ratio to reference",
            "extra": "Current: 3604.61 ms, 98460e8: 12374.57 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.2872953560956243,
            "unit": "ratio to reference",
            "extra": "Current: 4143.55 ms, 98460e8: 14422.62 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.27153989415903024,
            "unit": "ratio to reference",
            "extra": "Current: 5260.11 ms, 98460e8: 19371.41 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.21387954297320155,
            "unit": "ratio to reference",
            "extra": "Current: 6203.09 ms, 98460e8: 29002.74 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 9dc67a9",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "cc456457bfc83031eb45f2b1ec7dab9b1434bf22",
          "message": "Bump Comunica to 5.6.2 and Traqula to 1.8.0 (#90)\n\n* Bump Comunica to 5.6.2 and Traqula to 1.8.0\n\n* Drop the workarounds that Traqula 1.8 resolves\n\nTraqula writes a union without operands, and keeps the graphs of a template apart by their term type.\nThe generator and transformers are imported from its packages without a parser.\n\n* Prune the pattern of a SERVICE\n\nIt was kept because SPARQL had no empty union, but Traqula writes one as VALUES without rows. A branch that the\nassertion pushdown emptied was left as a FILTER(FALSE), which made a SERVICE with a variable name fail to join.",
          "timestamp": "2026-12-29T11:13:16+01:00",
          "tree_id": "10c7488f80b796d04da0240170f95359d6a31510",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/cc456457bfc83031eb45f2b1ec7dab9b1434bf22"
        },
        "date": 1798540029677,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.6842152466367712,
            "unit": "ratio to reference",
            "extra": "Current: 3814.5 ms, 2cfac35: 5575 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.2979842243645925,
            "unit": "ratio to reference",
            "extra": "Current: 170 ms, 61959ba: 570.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.20038628681796233,
            "unit": "ratio to reference",
            "extra": "Current: 207.5 ms, 61959ba: 1035.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.29916897506925205,
            "unit": "ratio to reference",
            "extra": "Current: 162 ms, 61959ba: 541.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.313039309683605,
            "unit": "ratio to reference",
            "extra": "Current: 326.5 ms, 61959ba: 1043 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.09847715736040609,
            "unit": "ratio to reference",
            "extra": "Current: 48.5 ms, 61959ba: 492.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.037707711972731144,
            "unit": "ratio to reference",
            "extra": "Current: 177 ms, 61959ba: 4694 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.03633217993079585,
            "unit": "ratio to reference",
            "extra": "Current: 21 ms, 61959ba: 578 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.08968676122931442,
            "unit": "ratio to reference",
            "extra": "Current: 303.5 ms, 6a7b2e5: 3384 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs 9dc67a9",
            "value": 0.9699749791492911,
            "unit": "ratio to reference",
            "extra": "Current: 581.5 ms, 9dc67a9: 599.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.6814516129032258,
            "unit": "ratio to reference",
            "extra": "Current: 422.5 ms, 6b96bb1: 620 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.2203389830508475,
            "unit": "ratio to reference",
            "extra": "Current: 72 ms, 6b96bb1: 59 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.7738693467336684,
            "unit": "ratio to reference",
            "extra": "Current: 231 ms, 6b96bb1: 298.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.6666666666666666,
            "unit": "ratio to reference",
            "extra": "Current: 332 ms, 6b96bb1: 498 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q11 vs 9dc67a9",
            "value": 0.946627299568476,
            "unit": "ratio to reference",
            "extra": "Current: 2084 ms, 9dc67a9: 2201.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.15161150367091114,
            "unit": "ratio to reference",
            "extra": "Current: 1489.33 ms, 98460e8: 9823.36 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.1946295594117492,
            "unit": "ratio to reference",
            "extra": "Current: 834.87 ms, 98460e8: 4289.55 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.1376797208987778,
            "unit": "ratio to reference",
            "extra": "Current: 3826.02 ms, 98460e8: 27789.28 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.3059521256890638,
            "unit": "ratio to reference",
            "extra": "Current: 2806.69 ms, 98460e8: 9173.63 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3066751427171368,
            "unit": "ratio to reference",
            "extra": "Current: 3224.08 ms, 98460e8: 10513.03 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.29298206441657315,
            "unit": "ratio to reference",
            "extra": "Current: 4129.87 ms, 98460e8: 14095.98 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.20779167236377422,
            "unit": "ratio to reference",
            "extra": "Current: 4846.93 ms, 98460e8: 23325.9 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 9dc67a9",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "a8600cc36f2281d5e78e51e4aaba34045f79fdc9",
          "message": "Map homomorphisms onto the groups of the binding closure (#80)\n\n* Share a congruence closure between the assertion pushdown and the self-join elimination\n\n- Add BindingClusterSet, which groups the variables that an operation\n  binds to the same term: calls on equal arguments are equal, and equal\n  triple terms or templates that split in one way have equal parts.\n- Let TermClusterSet hold term generators as shapes, next to triple\n  terms, and ClusterSet the representative of a group.\n- Read the branches of a join, and the conjunctive queries of the\n  self-join elimination, through it.\n- Assert the value of a template on the reference itself where that is\n  known to be an xsd:string literal, rather than on its STR.\n\n* Make the congruence closure the only store of what a branch binds\n\n- The closure of a branch holds its term types too, so that BranchBindings goes.\n- Rules queue what they entail onto the work list instead of returning it.\n- The equations of a filter are read once, rather than per branch.\n- Operations without solutions are emptied where they are joined with others.\n- sameTermOperands, isOuterVariable, isFilterFalse and createStringValueExpression replace repeated code.\n\n* Assert the literal of the only natural datatype that admits a string value\n\nA filter that requires STR(?v) to be a constant asserts the only term with\nthat string value that ?v may be, and is false if there is none.\nWhat a variable is known to be bound to therefore has words per term kind,\nand is read through every operation that only passes solutions on.\n\nThe JSONPath resolver writes an infinite number as INF, so that every value\nis well-typed.\n\n* Read what an EXISTS pattern binds in the scope of its solution\n\nA BIND of a variable of the solution that an EXISTS is evaluated for does\nnot change its value, so nothing is known of it nor of its copies.\nReading a VALUES in an EXISTS no longer fails for a variable that is bound\nto no term type.\n\nThe self-join elimination maps shared variables by the binds of an operand\nagain, not by its conditions, which its patterns do not read.\n\n* Map homomorphisms onto the groups of the binding closure\n\nThe self-join elimination maps each variable of an operand onto a group of\nthe other operand, instead of onto a term. It no longer needs copies,\nrepresentatives or fixed terms of its own, as the closure tells which\nvalues are equal, by the conditions of the other operand too.\n\nOne thing that a value is known to be is only more precise than another if\nthat is no single term yet, so that the closure of nested constant triple\nterms ends.\n\n* Do not fold the equality of a NaN with itself to true\n\nA NaN equals nothing, so `=` of two identical terms is only true for terms\nwithout one, and of a variable with itself only if it is bound to none.\n\n* Replace a dropped operand by the terms of the groups it maps onto\n\nAn image is a group, which the join reads as the constant it is or as its\nrepresentative among the bound variables. A variable that a replacement\nbind binds can be read as well, but is not certainly bound.\n\n* Declare a singular JSONPath query single-valued\n\nA query that only selects by names and indexes, such as `$.name`, selects at\nmost one value of a record, so it is read once, and a constant that it has to\nbe reaches the other operand of a join on it.\n\n* Read what the input of a filter binds in one way\n\n- `=` of two strings is read as sameTerm where the input binds a variable to\n  strings, and a sameTerm that never holds is false, so a condition on a CSV\n  column reaches its source as one on a JSON value does.\n- A constant of a join operand is asserted on the SOURCE of another one too.\n- A union branch without solutions is emptied without join partners as well.\n- What an operation is known to bind is cached per operation, and a branch\n  only gets the term types that a filter or BIND narrows.\n\n* Know nothing of the variables of the solution of an EXISTS\n\nA union branch or OPTIONAL in the pattern that does not bind such a variable\nleaves it its value, whatever another one binds it to, as a BIND of one does.\n\n* Shape the terms of a cluster set by any construction\n\nA TermClusterSet knew the shapes of triple terms and term generators by kind.\nA TermConstruction now says how to construct a term, how to read its parts,\nand when another construction decides the same ones, so that a new kind of\nshape needs no change to the set.\n\n* Update the query plans of GTFS-Madrid-Bench q11\n\n* Give constants unambiguous keys in the binding closure\n\ntermToString writes the IRI \"a\" and the literal \"a\" alike, so the closure took\nthem for one value. The key now has the type and length of each term.\n\n* Key constants with termToUniqueKey of rdf-string\n\nIt is unique for every term, also for the invalid IRIs that an unsafe template\nmay give, unlike termsToCompactString of Comunica.\n\n* Read the term of a group by one name, and drop needless resolving\n\n- BindingClusterSet overrides termOf, instead of having a knownTermOf next to it\n- creating a group never merges those that exist, so a homomorphism compares\n  them as they are\n- the README lists what a homomorphism maps and when an operand is dropped\n\n* Simplify the homomorphism search, and bound the work of each mapping\n\n- a bind is only mapped once a condition or an accepted mapping reads it, and a\n  new group no longer scans all calls: 0.45 s instead of 3.3 s in a worst case\n- a shape keeps the term that it is known to be, so that termOf is one method\n- the target entails its conditions and what is always true, as one set of\n  groups, and mapping elements onto targets is one function\n\n* Only fold = of terms that equal themselves, and read = of IRIs as sameTerm\n\n- = of an ill-typed literal with itself is an error, so a filter on it dropped\n  an operand that has no solutions\n- where an operand of = is no literal or triple term, it compares terms, so that\n  ?s = ?s2 of two subjects is an assertion now\n\n* Only take a term to equal itself where that is known\n\nIt was the other way around: any term type and any datatype outside XSD that the\ncheck did not name was taken to equal itself.",
          "timestamp": "2026-12-29T23:32:44+01:00",
          "tree_id": "40796b3d53ea496b2e45dd41ac57f42ede2cacc3",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/a8600cc36f2281d5e78e51e4aaba34045f79fdc9"
        },
        "date": 1798584426074,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.687900776240297,
            "unit": "ratio to reference",
            "extra": "Current: 4076.5 ms, 2cfac35: 5926 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3037872683319903,
            "unit": "ratio to reference",
            "extra": "Current: 188.5 ms, 61959ba: 620.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.19210754553339116,
            "unit": "ratio to reference",
            "extra": "Current: 221.5 ms, 61959ba: 1153 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.27129859387923905,
            "unit": "ratio to reference",
            "extra": "Current: 164 ms, 61959ba: 604.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.32438380281690143,
            "unit": "ratio to reference",
            "extra": "Current: 368.5 ms, 61959ba: 1136 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.1061865189289012,
            "unit": "ratio to reference",
            "extra": "Current: 57.5 ms, 61959ba: 541.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.03358561967833491,
            "unit": "ratio to reference",
            "extra": "Current: 177.5 ms, 61959ba: 5285 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.0381619937694704,
            "unit": "ratio to reference",
            "extra": "Current: 24.5 ms, 61959ba: 642 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.09232839838492597,
            "unit": "ratio to reference",
            "extra": "Current: 343 ms, 6a7b2e5: 3715 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs 9dc67a9",
            "value": 0.9801505817932923,
            "unit": "ratio to reference",
            "extra": "Current: 716 ms, 9dc67a9: 730.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.6651069518716578,
            "unit": "ratio to reference",
            "extra": "Current: 497.5 ms, 6b96bb1: 748 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.1044776119402986,
            "unit": "ratio to reference",
            "extra": "Current: 74 ms, 6b96bb1: 67 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.7782312925170068,
            "unit": "ratio to reference",
            "extra": "Current: 286 ms, 6b96bb1: 367.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.640397857689365,
            "unit": "ratio to reference",
            "extra": "Current: 418.5 ms, 6b96bb1: 653.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q11 vs 9dc67a9",
            "value": 0.9611853088480802,
            "unit": "ratio to reference",
            "extra": "Current: 2303 ms, 9dc67a9: 2396 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.14427081448660153,
            "unit": "ratio to reference",
            "extra": "Current: 1643.67 ms, 98460e8: 11392.92 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.19865998983996186,
            "unit": "ratio to reference",
            "extra": "Current: 916.01 ms, 98460e8: 4610.93 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.14101671026657428,
            "unit": "ratio to reference",
            "extra": "Current: 4466.38 ms, 98460e8: 31672.71 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.31257524010240223,
            "unit": "ratio to reference",
            "extra": "Current: 3153.91 ms, 98460e8: 10090.09 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3153947126991449,
            "unit": "ratio to reference",
            "extra": "Current: 3653.93 ms, 98460e8: 11585.25 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.2912110804787605,
            "unit": "ratio to reference",
            "extra": "Current: 4668.48 ms, 98460e8: 16031.25 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.2180763381611322,
            "unit": "ratio to reference",
            "extra": "Current: 5505.56 ms, 98460e8: 25246.02 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 9dc67a9",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "a957732b1a665033b2ca4094e87957585864d59b",
          "message": "Load the quads that a query reads repeatedly from a mapping into a store (#82)\n\n* Bump asynciterator to 3.12.1, as patterns unfolded at run time could hang\n\nA promised iterator of 3.12.0 can miss that its source became readable, after which its reader waits forever. A negated property set over a mapping hung at random, and the shared reads of logical sources wrap a promise too.\n\n* Load the quads that a query reads repeatedly from a mapping into a store\n\nThe steps of a recursive path, the nodes of a graph and the patterns of an EXISTS were unfolded and evaluated anew every time. Their quads are now loaded once into an ordered store while optimizing, which other operations with the same predicates read too. An EXISTS over a mapping also gave wrong answers, as a pattern that is unfolded binds the variables of the outer solution again.\n\n* Load the patterns that a query reads repeatedly, instead of all quads with their predicates\n\n- An EXISTS over `?s a ex:Class` loaded the types of the whole mapping, and a path in one graph the quads of all graphs.\n- The order of the store is hidden from every operation, as a UNION with a merge join over it never ends in Comunica 5.6.1.\n- A path in a named graph keeps its alternatives, which Comunica 5.6.1 prunes if they have no quads in the default graph.\n- The shared reads no longer consider an EXISTS, as its patterns are never unfolded into SOURCE operations anymore.\n- A load that fails stops reading its sources.\n\n* Load all graphs for a dataset clause, and keep the context of a mapping for its store\n\n- A path below a FROM lost its solutions, as Comunica only applies the clause while evaluating.\n- A union default graph in the context of a mapping was ignored for its store.\n- A graph variable no longer matches the default graph if that is the union of all graphs, as for unfolded patterns.\n- Mappings are loaded one after another, so that none keeps loading after another one has failed.\n\n* Update the query plans of GTFS-Madrid-Bench q11\n\n* Load less for a zero-length path in an EXISTS, and drop the workarounds\n\n* A zero-length path in an EXISTS that starts from a node that each solution\n  binds no longer loads all quads.\n* Named graphs are loaded once if the default graph is their union, and a\n  dataset clause applies regardless of the context of the source.\n* The unfolding leaves the patterns of an EXISTS on the view, as Comunica\n  substitutes a solution into them, so it no longer relies on the store.\n* The workarounds for bugs of Comunica are gone. The tests that need their\n  fixes are skipped until these are released.\n\n* Keep credentials on their origin, and survive several failing loads\n\n* The context of the source of a mapping, such as its credentials, no longer\n  reaches logical sources on another origin when a pattern is unfolded while\n  the query is evaluated, or loaded into a store.\n* A stream that is closed after an error no longer emits the errors that come\n  after it, which ended the process.\n* A dataset clause only loads the graphs that it names.\n* Loading stops if the query is aborted.\n* All quads are loaded for a zero-length path in an EXISTS with a filter that\n  Comunica substitutes no solution below.\n* asynciterator 3.12.2 ends unions that read merge joins.\n\n* Declare the RDF/JS types that the materialize actor exports\n\n* Apply dataset clauses before loading and unfolding the patterns of a view\n\n* Each dataset clause now only applies to its own operations, such as in a\n  sequence of updates, and also to the patterns that are unfolded.\n* A pattern is unfolded in the context of its source, so a source can have the\n  union of all graphs as its default graph.\n* Only filters within an EXISTS make its zero-length paths load all quads.\n* A failing bind ends its solutions, instead of failing for each of them.\n\n* Keep the dataset clause of a query while its patterns are unfolded\n\nComunica's optimizers rely on the clause. Without it, queries over several\nsources failed, and paths of alternatives lost solutions. It is now applied to\neach pattern where that is unfolded or loaded.\n\n* The context of a mapping, such as its credentials, does not follow a redirect\n  to another origin.\n* An abort with a reason that is no error no longer hangs the query.\n* A failing bind no longer keeps the streams that read it from ending.\n\n* Give the variables of a pattern that matches no view definition\n\nWithout them, a MINUS or projection over a path of such a predicate gave wrong\nsolutions.\n\n* Load the quads of a view once they are read, and only of the default graph\n\nThe quads were loaded while a query was optimized, also if it was only\nexplained or never read them. The store is now a query source that loads them\nwhen it is read for the first time.\n\nHow Comunica handles graphs is still being settled in its pull request 2119.\nUntil then, named graphs, dataset clauses and a union default graph are only\nunfolded, as before.\n\n* Reject an update of which the data can not be read\n\nComunica reads the bindings of an update while it plans it, and only listens\nfor their errors right after. Bindings that could not be prepared failed in\nbetween, which ended the process.\n\n* Never load the quads of a view while a query is optimized\n\nComunica asked the store if it is empty for the alternatives of a path, and\nwith several sources. It does not do so for a source that is marked as still\nincomplete.\n\nAlso remove the checks for dataset clauses and a union default graph. The\nlatter does not need one, and the former waits for the pull request 2119 of\nComunica.\n\n* Test which quads of a mapping are loaded into a store\n\n* style",
          "timestamp": "2026-12-29T23:35:18+01:00",
          "tree_id": "8dddabef2c9ed0ca18a302c6f3d460f20092f25f",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/a957732b1a665033b2ca4094e87957585864d59b"
        },
        "date": 1798584565771,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.6545272302038089,
            "unit": "ratio to reference",
            "extra": "Current: 3918 ms, 2cfac35: 5986 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.2971698113207547,
            "unit": "ratio to reference",
            "extra": "Current: 189 ms, 61959ba: 636 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.19597774925117672,
            "unit": "ratio to reference",
            "extra": "Current: 229 ms, 61959ba: 1168.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.26683087027914615,
            "unit": "ratio to reference",
            "extra": "Current: 162.5 ms, 61959ba: 609 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.330592816962354,
            "unit": "ratio to reference",
            "extra": "Current: 382 ms, 61959ba: 1155.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.11053089643167972,
            "unit": "ratio to reference",
            "extra": "Current: 63.5 ms, 61959ba: 574.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.03443914777702111,
            "unit": "ratio to reference",
            "extra": "Current: 177 ms, 61959ba: 5139.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04192546583850932,
            "unit": "ratio to reference",
            "extra": "Current: 27 ms, 61959ba: 644 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.08900106269925612,
            "unit": "ratio to reference",
            "extra": "Current: 335 ms, 6a7b2e5: 3764 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs 9dc67a9",
            "value": 0.2427253371185238,
            "unit": "ratio to reference",
            "extra": "Current: 171 ms, 9dc67a9: 704.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.6615705350938151,
            "unit": "ratio to reference",
            "extra": "Current: 476 ms, 6b96bb1: 719.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.8121546961325967,
            "unit": "ratio to reference",
            "extra": "Current: 73.5 ms, 6b96bb1: 90.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.8437047756874095,
            "unit": "ratio to reference",
            "extra": "Current: 291.5 ms, 6b96bb1: 345.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.6600496277915633,
            "unit": "ratio to reference",
            "extra": "Current: 399 ms, 6b96bb1: 604.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q11 vs 9dc67a9",
            "value": 0.08307307932542161,
            "unit": "ratio to reference",
            "extra": "Current: 199.5 ms, 9dc67a9: 2401.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.14314300467192384,
            "unit": "ratio to reference",
            "extra": "Current: 1662.61 ms, 98460e8: 11615.05 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.18524160524954938,
            "unit": "ratio to reference",
            "extra": "Current: 930.43 ms, 98460e8: 5022.82 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.144497119359021,
            "unit": "ratio to reference",
            "extra": "Current: 4545.12 ms, 98460e8: 31454.74 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.30642474317638485,
            "unit": "ratio to reference",
            "extra": "Current: 3204.41 ms, 98460e8: 10457.43 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3086160852547682,
            "unit": "ratio to reference",
            "extra": "Current: 3706.44 ms, 98460e8: 12009.86 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.2852640095071706,
            "unit": "ratio to reference",
            "extra": "Current: 4696.72 ms, 98460e8: 16464.48 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.22742103740678157,
            "unit": "ratio to reference",
            "extra": "Current: 5744.93 ms, 98460e8: 25261.21 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 9dc67a9",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "c508d10b0863ca433d0d2c9aa77be29026b7da3a",
          "message": "Bump rdf-isomorphic to 2.1.0 (#91)\n\nIt could consider different graphs isomorphic, as it wrote terms and quads to ambiguous keys. The specification tests\nand the matchers of jest-rdf compare graphs with it.",
          "timestamp": "2026-12-29T23:40:15+01:00",
          "tree_id": "ae4a0c95165ea7f65c75bf913085774e167a4e88",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/c508d10b0863ca433d0d2c9aa77be29026b7da3a"
        },
        "date": 1798584978241,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.7064338450720731,
            "unit": "ratio to reference",
            "extra": "Current: 3014 ms, 2cfac35: 4266.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.31721698113207547,
            "unit": "ratio to reference",
            "extra": "Current: 134.5 ms, 61959ba: 424 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.21609632446134347,
            "unit": "ratio to reference",
            "extra": "Current: 170.5 ms, 61959ba: 789 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.29460093896713613,
            "unit": "ratio to reference",
            "extra": "Current: 125.5 ms, 61959ba: 426 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.33672819859961806,
            "unit": "ratio to reference",
            "extra": "Current: 264.5 ms, 61959ba: 785.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.11267605633802817,
            "unit": "ratio to reference",
            "extra": "Current: 40 ms, 61959ba: 355 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.03334240609689711,
            "unit": "ratio to reference",
            "extra": "Current: 122.5 ms, 61959ba: 3674 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04410011918951132,
            "unit": "ratio to reference",
            "extra": "Current: 18.5 ms, 61959ba: 419.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.08942632170978627,
            "unit": "ratio to reference",
            "extra": "Current: 238.5 ms, 6a7b2e5: 2667 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs 9dc67a9",
            "value": 0.22807017543859648,
            "unit": "ratio to reference",
            "extra": "Current: 117 ms, 9dc67a9: 513 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.5751697381183317,
            "unit": "ratio to reference",
            "extra": "Current: 296.5 ms, 6b96bb1: 515.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.1523809523809523,
            "unit": "ratio to reference",
            "extra": "Current: 60.5 ms, 6b96bb1: 52.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.76,
            "unit": "ratio to reference",
            "extra": "Current: 171 ms, 6b96bb1: 225 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.7037974683544304,
            "unit": "ratio to reference",
            "extra": "Current: 278 ms, 6b96bb1: 395 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q11 vs 9dc67a9",
            "value": 0.08523489932885905,
            "unit": "ratio to reference",
            "extra": "Current: 127 ms, 9dc67a9: 1490 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.14992235690364383,
            "unit": "ratio to reference",
            "extra": "Current: 1037.77 ms, 98460e8: 6922.04 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.20649815544707237,
            "unit": "ratio to reference",
            "extra": "Current: 599.29 ms, 98460e8: 2902.18 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.1453318619311409,
            "unit": "ratio to reference",
            "extra": "Current: 2778.25 ms, 98460e8: 19116.61 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.3132620532331518,
            "unit": "ratio to reference",
            "extra": "Current: 1976.62 ms, 98460e8: 6309.79 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3241431800854616,
            "unit": "ratio to reference",
            "extra": "Current: 2317.82 ms, 98460e8: 7150.6 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.30089262713723447,
            "unit": "ratio to reference",
            "extra": "Current: 2980.09 ms, 98460e8: 9904.16 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.2208850416064645,
            "unit": "ratio to reference",
            "extra": "Current: 3526.28 ms, 98460e8: 15964.31 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 9dc67a9",
            "value": 0,
            "unit": "instances",
            "extra": ""
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "29139614+renovate[bot]@users.noreply.github.com",
            "name": "renovate[bot]",
            "username": "renovate[bot]"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": false,
          "id": "d551282576173b3ddb717d9b277c228ff812fe96",
          "message": "Update actions/setup-python action to v7",
          "timestamp": "2026-12-30T01:01:48Z",
          "tree_id": "1dfd0d0075a642a1cce6882fa0dd84da976631ff",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/d551282576173b3ddb717d9b277c228ff812fe96"
        },
        "date": 1798611838461,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.6546330517423442,
            "unit": "ratio to reference",
            "extra": "Current: 4959.5 ms, 2cfac35: 7576 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.33849969001859886,
            "unit": "ratio to reference",
            "extra": "Current: 273 ms, 61959ba: 806.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.19739696312364424,
            "unit": "ratio to reference",
            "extra": "Current: 273 ms, 61959ba: 1383 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.24236252545824846,
            "unit": "ratio to reference",
            "extra": "Current: 178.5 ms, 61959ba: 736.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.32535211267605635,
            "unit": "ratio to reference",
            "extra": "Current: 462 ms, 61959ba: 1420 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.10121457489878542,
            "unit": "ratio to reference",
            "extra": "Current: 62.5 ms, 61959ba: 617.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.0372855508959207,
            "unit": "ratio to reference",
            "extra": "Current: 244.5 ms, 61959ba: 6557.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.03786468032278088,
            "unit": "ratio to reference",
            "extra": "Current: 30.5 ms, 61959ba: 805.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.09099038676503465,
            "unit": "ratio to reference",
            "extra": "Current: 407 ms, 6a7b2e5: 4473 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs 9dc67a9",
            "value": 0.24195544554455445,
            "unit": "ratio to reference",
            "extra": "Current: 195.5 ms, 9dc67a9: 808 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.6062567421790723,
            "unit": "ratio to reference",
            "extra": "Current: 562 ms, 6b96bb1: 927 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 1.1560693641618498,
            "unit": "ratio to reference",
            "extra": "Current: 100 ms, 6b96bb1: 86.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.734375,
            "unit": "ratio to reference",
            "extra": "Current: 305.5 ms, 6b96bb1: 416 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.6306122448979592,
            "unit": "ratio to reference",
            "extra": "Current: 463.5 ms, 6b96bb1: 735 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q11 vs 9dc67a9",
            "value": 0.07988587731811697,
            "unit": "ratio to reference",
            "extra": "Current: 224 ms, 9dc67a9: 2804 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.14462839116873974,
            "unit": "ratio to reference",
            "extra": "Current: 1911.88 ms, 98460e8: 13219.27 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.1843329932880996,
            "unit": "ratio to reference",
            "extra": "Current: 1095.24 ms, 98460e8: 5941.61 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.13275841336687252,
            "unit": "ratio to reference",
            "extra": "Current: 4850.2 ms, 98460e8: 36534.01 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.2956900515729951,
            "unit": "ratio to reference",
            "extra": "Current: 3566.34 ms, 98460e8: 12061.06 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.298556906753076,
            "unit": "ratio to reference",
            "extra": "Current: 4126.38 ms, 98460e8: 13821.08 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.2752474698085569,
            "unit": "ratio to reference",
            "extra": "Current: 5219.93 ms, 98460e8: 18964.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.21158901472771088,
            "unit": "ratio to reference",
            "extra": "Current: 6050.99 ms, 98460e8: 28597.86 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 9dc67a9",
            "value": 0,
            "unit": "instances",
            "extra": ""
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "29139614+renovate[bot]@users.noreply.github.com",
            "name": "renovate[bot]",
            "username": "renovate[bot]"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": false,
          "id": "65137599c3b66f4d5cba446df6d30ea087d3d42a",
          "message": "Update dependency @types/node to v26",
          "timestamp": "2026-12-30T06:08:53Z",
          "tree_id": "b5ec298c73391a65612c6f073e49b2b1c369fd60",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/65137599c3b66f4d5cba446df6d30ea087d3d42a"
        },
        "date": 1798613189652,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.6700733437537574,
            "unit": "ratio to reference",
            "extra": "Current: 2786.5 ms, 2cfac35: 4158.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.30562060889929743,
            "unit": "ratio to reference",
            "extra": "Current: 130.5 ms, 61959ba: 427 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.19267139479905437,
            "unit": "ratio to reference",
            "extra": "Current: 163 ms, 61959ba: 846 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.2304093567251462,
            "unit": "ratio to reference",
            "extra": "Current: 98.5 ms, 61959ba: 427.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.35279805352798055,
            "unit": "ratio to reference",
            "extra": "Current: 290 ms, 61959ba: 822 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.10588235294117647,
            "unit": "ratio to reference",
            "extra": "Current: 40.5 ms, 61959ba: 382.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.033864275197430065,
            "unit": "ratio to reference",
            "extra": "Current: 126.5 ms, 61959ba: 3735.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.03513513513513514,
            "unit": "ratio to reference",
            "extra": "Current: 19.5 ms, 61959ba: 555 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.08967082860385925,
            "unit": "ratio to reference",
            "extra": "Current: 237 ms, 6a7b2e5: 2643 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs 9dc67a9",
            "value": 0.2526829268292683,
            "unit": "ratio to reference",
            "extra": "Current: 129.5 ms, 9dc67a9: 512.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.6769078295341923,
            "unit": "ratio to reference",
            "extra": "Current: 341.5 ms, 6b96bb1: 504.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.9433962264150944,
            "unit": "ratio to reference",
            "extra": "Current: 50 ms, 6b96bb1: 53 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.8813953488372093,
            "unit": "ratio to reference",
            "extra": "Current: 189.5 ms, 6b96bb1: 215 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.7418576598311218,
            "unit": "ratio to reference",
            "extra": "Current: 307.5 ms, 6b96bb1: 414.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q11 vs 9dc67a9",
            "value": 0.08716136631330977,
            "unit": "ratio to reference",
            "extra": "Current: 148 ms, 9dc67a9: 1698 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.13944440742236636,
            "unit": "ratio to reference",
            "extra": "Current: 1147.99 ms, 98460e8: 8232.58 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.2003116232419413,
            "unit": "ratio to reference",
            "extra": "Current: 654.17 ms, 98460e8: 3265.75 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.14009659685853446,
            "unit": "ratio to reference",
            "extra": "Current: 3048.31 ms, 98460e8: 21758.61 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.31823798580697327,
            "unit": "ratio to reference",
            "extra": "Current: 2261.53 ms, 98460e8: 7106.41 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.31578855601618244,
            "unit": "ratio to reference",
            "extra": "Current: 2597.3 ms, 98460e8: 8224.8 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.29549551810371455,
            "unit": "ratio to reference",
            "extra": "Current: 3345.59 ms, 98460e8: 11321.96 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.22713806693193872,
            "unit": "ratio to reference",
            "extra": "Current: 3967.07 ms, 98460e8: 17465.44 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 9dc67a9",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "da098e1abe84aa76a1d97ffff762aeef37b1b2b1",
          "message": "Keep a VALUES in an EXISTS of a variable that the outer solution binds (#93)\n\n* Keep a VALUES in an EXISTS of a variable that the outer solution binds\n\nA column with one term was rewritten into a BIND, which SPARQL does not define\nfor a variable that already has a value. Comunica then dropped the condition.\n\n* Clarify when a column of a VALUES is a bind",
          "timestamp": "2026-12-30T21:11:24+01:00",
          "tree_id": "9b1269bcd6c065edc0fdf2032347299b58d89075",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/da098e1abe84aa76a1d97ffff762aeef37b1b2b1"
        },
        "date": 1798662089862,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.6670280689073605,
            "unit": "ratio to reference",
            "extra": "Current: 2768.5 ms, 2cfac35: 4150.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.3070388349514563,
            "unit": "ratio to reference",
            "extra": "Current: 126.5 ms, 61959ba: 412 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.21686746987951808,
            "unit": "ratio to reference",
            "extra": "Current: 162 ms, 61959ba: 747 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.29,
            "unit": "ratio to reference",
            "extra": "Current: 116 ms, 61959ba: 400 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.3371794871794872,
            "unit": "ratio to reference",
            "extra": "Current: 263 ms, 61959ba: 780 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.11566617862371889,
            "unit": "ratio to reference",
            "extra": "Current: 39.5 ms, 61959ba: 341.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.03535427319211103,
            "unit": "ratio to reference",
            "extra": "Current: 121 ms, 61959ba: 3422.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.04290822407628129,
            "unit": "ratio to reference",
            "extra": "Current: 18 ms, 61959ba: 419.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.09385999217833399,
            "unit": "ratio to reference",
            "extra": "Current: 240 ms, 6a7b2e5: 2557 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs 9dc67a9",
            "value": 0.23283582089552238,
            "unit": "ratio to reference",
            "extra": "Current: 117 ms, 9dc67a9: 502.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.6313465783664459,
            "unit": "ratio to reference",
            "extra": "Current: 286 ms, 6b96bb1: 453 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.9484536082474226,
            "unit": "ratio to reference",
            "extra": "Current: 46 ms, 6b96bb1: 48.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.9733656174334141,
            "unit": "ratio to reference",
            "extra": "Current: 201 ms, 6b96bb1: 206.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.641318124207858,
            "unit": "ratio to reference",
            "extra": "Current: 253 ms, 6b96bb1: 394.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q11 vs 9dc67a9",
            "value": 0.08122328181519237,
            "unit": "ratio to reference",
            "extra": "Current: 123.5 ms, 9dc67a9: 1520.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.14327479942298388,
            "unit": "ratio to reference",
            "extra": "Current: 1043.81 ms, 98460e8: 7285.4 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.20204044103531651,
            "unit": "ratio to reference",
            "extra": "Current: 611.61 ms, 98460e8: 3027.17 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.1429529938562176,
            "unit": "ratio to reference",
            "extra": "Current: 2856.55 ms, 98460e8: 19982.44 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.31307016074318805,
            "unit": "ratio to reference",
            "extra": "Current: 2008.58 ms, 98460e8: 6415.76 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.30847723110977354,
            "unit": "ratio to reference",
            "extra": "Current: 2320.87 ms, 98460e8: 7523.64 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.3020843292473507,
            "unit": "ratio to reference",
            "extra": "Current: 3049.33 ms, 98460e8: 10094.3 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.21812594302347818,
            "unit": "ratio to reference",
            "extra": "Current: 3587.27 ms, 98460e8: 16445.88 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 9dc67a9",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "167132fa5e4a689e990cdcca6dbdb463265b39f8",
          "message": "Know the terms of the rows of a VALUES (#81)\n\n* Share a congruence closure between the assertion pushdown and the self-join elimination\n\n- Add BindingClusterSet, which groups the variables that an operation\n  binds to the same term: calls on equal arguments are equal, and equal\n  triple terms or templates that split in one way have equal parts.\n- Let TermClusterSet hold term generators as shapes, next to triple\n  terms, and ClusterSet the representative of a group.\n- Read the branches of a join, and the conjunctive queries of the\n  self-join elimination, through it.\n- Assert the value of a template on the reference itself where that is\n  known to be an xsd:string literal, rather than on its STR.\n\n* Make the congruence closure the only store of what a branch binds\n\n- The closure of a branch holds its term types too, so that BranchBindings goes.\n- Rules queue what they entail onto the work list instead of returning it.\n- The equations of a filter are read once, rather than per branch.\n- Operations without solutions are emptied where they are joined with others.\n- sameTermOperands, isOuterVariable, isFilterFalse and createStringValueExpression replace repeated code.\n\n* Assert the literal of the only natural datatype that admits a string value\n\nA filter that requires STR(?v) to be a constant asserts the only term with\nthat string value that ?v may be, and is false if there is none.\nWhat a variable is known to be bound to therefore has words per term kind,\nand is read through every operation that only passes solutions on.\n\nThe JSONPath resolver writes an infinite number as INF, so that every value\nis well-typed.\n\n* Read what an EXISTS pattern binds in the scope of its solution\n\nA BIND of a variable of the solution that an EXISTS is evaluated for does\nnot change its value, so nothing is known of it nor of its copies.\nReading a VALUES in an EXISTS no longer fails for a variable that is bound\nto no term type.\n\nThe self-join elimination maps shared variables by the binds of an operand\nagain, not by its conditions, which its patterns do not read.\n\n* Map homomorphisms onto the groups of the binding closure\n\nThe self-join elimination maps each variable of an operand onto a group of\nthe other operand, instead of onto a term. It no longer needs copies,\nrepresentatives or fixed terms of its own, as the closure tells which\nvalues are equal, by the conditions of the other operand too.\n\nOne thing that a value is known to be is only more precise than another if\nthat is no single term yet, so that the closure of nested constant triple\nterms ends.\n\n* Do not fold the equality of a NaN with itself to true\n\nA NaN equals nothing, so `=` of two identical terms is only true for terms\nwithout one, and of a variable with itself only if it is bound to none.\n\n* Replace a dropped operand by the terms of the groups it maps onto\n\nAn image is a group, which the join reads as the constant it is or as its\nrepresentative among the bound variables. A variable that a replacement\nbind binds can be read as well, but is not certainly bound.\n\n* Know the terms of the rows of a VALUES\n\nThe walk of getKnownBindings reads a VALUES, which only the branches of the\npushdown did, so that a condition over one is decided as well.\n\n* Declare a singular JSONPath query single-valued\n\nA query that only selects by names and indexes, such as `$.name`, selects at\nmost one value of a record, so it is read once, and a constant that it has to\nbe reaches the other operand of a join on it.\n\n* Read what the input of a filter binds in one way\n\n- `=` of two strings is read as sameTerm where the input binds a variable to\n  strings, and a sameTerm that never holds is false, so a condition on a CSV\n  column reaches its source as one on a JSON value does.\n- A constant of a join operand is asserted on the SOURCE of another one too.\n- A union branch without solutions is emptied without join partners as well.\n- What an operation is known to bind is cached per operation, and a branch\n  only gets the term types that a filter or BIND narrows.\n\n* Know nothing of the variables of the solution of an EXISTS\n\nA union branch or OPTIONAL in the pattern that does not bind such a variable\nleaves it its value, whatever another one binds it to, as a BIND of one does.\n\n* Read what a join partner binds as a map\n\nA leaf asserts what each join partner, or the walk of getKnownBindings, says\nof its variables, without a function per partner.\n\n* Shape the terms of a cluster set by any construction\n\nA TermClusterSet knew the shapes of triple terms and term generators by kind.\nA TermConstruction now says how to construct a term, how to read its parts,\nand when another construction decides the same ones, so that a new kind of\nshape needs no change to the set.\n\n* Update the query plans of GTFS-Madrid-Bench q11\n\n* Give constants unambiguous keys in the binding closure\n\ntermToString writes the IRI \"a\" and the literal \"a\" alike, so the closure took\nthem for one value. The key now has the type and length of each term.\n\n* Key constants with termToUniqueKey of rdf-string\n\nIt is unique for every term, also for the invalid IRIs that an unsafe template\nmay give, unlike termsToCompactString of Comunica.\n\n* Read the term of a group by one name, and drop needless resolving\n\n- BindingClusterSet overrides termOf, instead of having a knownTermOf next to it\n- creating a group never merges those that exist, so a homomorphism compares\n  them as they are\n- the README lists what a homomorphism maps and when an operand is dropped\n\n* Simplify the homomorphism search, and bound the work of each mapping\n\n- a bind is only mapped once a condition or an accepted mapping reads it, and a\n  new group no longer scans all calls: 0.45 s instead of 3.3 s in a worst case\n- a shape keeps the term that it is known to be, so that termOf is one method\n- the target entails its conditions and what is always true, as one set of\n  groups, and mapping elements onto targets is one function\n\n* Only fold = of terms that equal themselves, and read = of IRIs as sameTerm\n\n- = of an ill-typed literal with itself is an error, so a filter on it dropped\n  an operand that has no solutions\n- where an operand of = is no literal or triple term, it compares terms, so that\n  ?s = ?s2 of two subjects is an assertion now\n\n* Only take a term to equal itself where that is known\n\nIt was the other way around: any term type and any datatype outside XSD that the\ncheck did not name was taken to equal itself.\n\n* Compare the constants of two known bindings by looking them up\n\n- two VALUES of 5,000 rows were compared pair by pair for any sameTerm of their\n  variables, which took over a second of planning\n- uniting the words of a very large VALUES no longer exceeds the call stack\n- a variable of which nothing is known is left out in one place\n\n* Read the rows of a VALUES as the certainly bound variables do\n\nFor a variable with the name of an inherited property, such as ?constructor, the\ntwo disagreed on which rows bind it, so that a term of some rows was asserted.",
          "timestamp": "2027-01-02T15:40:27+01:00",
          "tree_id": "ea61fc1090835c51b51835f9b02c4ccc76a94fca",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/167132fa5e4a689e990cdcca6dbdb463265b39f8"
        },
        "date": 1798901486404,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs 2cfac35",
            "value": 0.6629490490725523,
            "unit": "ratio to reference",
            "extra": "Current: 2823.5 ms, 2cfac35: 4259 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs 61959ba",
            "value": 0.30393198724760895,
            "unit": "ratio to reference",
            "extra": "Current: 143 ms, 61959ba: 470.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs 61959ba",
            "value": 0.19276427360090448,
            "unit": "ratio to reference",
            "extra": "Current: 170.5 ms, 61959ba: 884.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs 61959ba",
            "value": 0.2861771058315335,
            "unit": "ratio to reference",
            "extra": "Current: 132.5 ms, 61959ba: 463 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs 61959ba",
            "value": 0.3170447934845841,
            "unit": "ratio to reference",
            "extra": "Current: 272.5 ms, 61959ba: 859.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs 61959ba",
            "value": 0.10784313725490197,
            "unit": "ratio to reference",
            "extra": "Current: 44 ms, 61959ba: 408 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs 61959ba",
            "value": 0.034519243486311336,
            "unit": "ratio to reference",
            "extra": "Current: 130.5 ms, 61959ba: 3780.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs 61959ba",
            "value": 0.03718199608610567,
            "unit": "ratio to reference",
            "extra": "Current: 19 ms, 61959ba: 511 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs 6a7b2e5",
            "value": 0.09027394741680456,
            "unit": "ratio to reference",
            "extra": "Current: 245.5 ms, 6a7b2e5: 2719.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs 9dc67a9",
            "value": 0.25523809523809526,
            "unit": "ratio to reference",
            "extra": "Current: 134 ms, 9dc67a9: 525 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q14 vs 6b96bb1",
            "value": 0.6791907514450867,
            "unit": "ratio to reference",
            "extra": "Current: 352.5 ms, 6b96bb1: 519 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q18 vs 6b96bb1",
            "value": 0.9724770642201835,
            "unit": "ratio to reference",
            "extra": "Current: 53 ms, 6b96bb1: 54.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q3 vs 6b96bb1",
            "value": 0.8979591836734694,
            "unit": "ratio to reference",
            "extra": "Current: 220 ms, 6b96bb1: 245 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q7 vs 6b96bb1",
            "value": 0.7009456264775413,
            "unit": "ratio to reference",
            "extra": "Current: 296.5 ms, 6b96bb1: 423 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench JSON - q11 vs 9dc67a9",
            "value": 0.08350246448245868,
            "unit": "ratio to reference",
            "extra": "Current: 144 ms, 9dc67a9: 1724.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-members#10K vs 98460e8",
            "value": 0.13823749862528542,
            "unit": "ratio to reference",
            "extra": "Current: 1134.21 ms, 98460e8: 8204.81 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - number-of-properties#1 vs 98460e8",
            "value": 0.19986143557056815,
            "unit": "ratio to reference",
            "extra": "Current: 648.33 ms, 98460e8: 3243.88 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - mappings#1TM5POM vs 98460e8",
            "value": 0.14083776521333674,
            "unit": "ratio to reference",
            "extra": "Current: 3098.36 ms, 98460e8: 21999.49 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/percentage/1-1#50 vs 98460e8",
            "value": 0.31177833896168416,
            "unit": "ratio to reference",
            "extra": "Current: 2240.99 ms, 98460e8: 7187.77 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/duplicate/1-1#50 vs 98460e8",
            "value": 0.3102331889648147,
            "unit": "ratio to reference",
            "extra": "Current: 2573.48 ms, 98460e8: 8295.32 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/relation/5-3#50 vs 98460e8",
            "value": 0.2986845986816268,
            "unit": "ratio to reference",
            "extra": "Current: 3368.07 ms, 98460e8: 11276.34 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "KROWN - joins/multiple/1-1#5JC vs 98460e8",
            "value": 0.226492881801791,
            "unit": "ratio to reference",
            "extra": "Current: 3958.72 ms, 98460e8: 17478.33 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs 98460e8",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 61959ba",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6a7b2e5",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 6b96bb1",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 2cfac35",
            "value": 0,
            "unit": "instances",
            "extra": ""
          },
          {
            "name": "Omitted instances vs 9dc67a9",
            "value": 0,
            "unit": "instances",
            "extra": ""
          }
        ]
      }
    ],
    "Comunica RML vs materialized": [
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
          "id": "d9f52b169d25f755347b28681a227baa93714e46",
          "message": "Compare GTFS-Madrid-Bench queries on their virtual source with a materialized store (#69)\n\n* Compare GTFS-Madrid-Bench queries on their virtual source with a materialized store\n\nOn pull requests, CI also answers every GTFS-Madrid-Bench query of the current commit on an ordered store\nof rdf-stores that materialize-rml loads in bulk, and adds a table to the comparison with two ratios per query:\nthe virtual duration to the materialized one, without and with the materialization.\n\n- run-benchmarks measures the materialization of each format into the store, as instances that\n  generate-gtfs-madrid-bench lists. forkMeasurement passes the instance to its child as JSON.\n- sparql-endpoint serves a source materialized-rml@<mapping> as such a store, through a handler of the command line\n  in its workers, and the JBR experiment gets a sourceType factor for it.\n- A format whose materialization fails or times out is not queried on a store.\n- The duration helpers of the history move to instanceDurations.ts, which the table shares.\n\n* Version the performance history page in the repository\n\nIt is the page of the gh-pages branch as is, so that the next commit shows how it changes.\n\n* Store the ratios to the materialized stores in the history of the main branch\n\nThe main branch now also runs the materialized comparison, and stores per GTFS-Madrid-Bench query its two ratios,\n`<query> vs materialized` and `<query> vs materialization and materialized`, with a count of the missing ones, in a set\nof the history of its own, \"Comunica RML vs materialized\", without alerts.\n\n- benchmark-history writes both sets. toRatioEntry and toOmissionsEntry serve both, and divideInstanceDurations gives\n  the bounded ratio to the history and the table alike.\n- The page charts the new set per ratio, with a line per query on a logarithmic axis and gaps where a ratio is missing.\n  Bounds are hollow triangles in both sets, pointing up for at least and down for at most.\n- The history job publishes the page from the commit, as github-action-benchmark only writes its default page when\n  there is none.\n- Only the CSV files are compared, as JSONPath declares no facts of its references, so the self-join of the shapes keeps\n  the materialization of the JSON files over the timeout.\n- The materialized queries are stopped after 10 minutes, as the runner waits forever for an endpoint whose\n  materialization fails.",
          "timestamp": "2026-12-18T17:34:23+01:00",
          "tree_id": "a88d7b12fbe71bab25e6c6c7053543145c53962a",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/d9f52b169d25f755347b28681a227baa93714e46"
        },
        "date": 1797612681720,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "Omitted instances vs materialized",
            "value": 18,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q10 has no duration on materialized\nGTFS-Madrid-Bench - q10 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q12 has no duration on materialized\nGTFS-Madrid-Bench - q12 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q13 has no duration on materialized\nGTFS-Madrid-Bench - q13 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q14 has no duration on materialized\nGTFS-Madrid-Bench - q14 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q18 has no duration on materialized\nGTFS-Madrid-Bench - q18 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q3 has no duration on materialized\nGTFS-Madrid-Bench - q3 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q4 has no duration on materialized\nGTFS-Madrid-Bench - q4 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q1 has no duration on materialized\nGTFS-Madrid-Bench - q1 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q7 has no duration on materialized\nGTFS-Madrid-Bench - q7 has no duration on materialization and materialized"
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
          "id": "95b2e26a2381923a795058a9344d5474dbbdcff7",
          "message": "Eliminate self-joins whose other variables the shared ones determine (#44)\n\n* Eliminate self-joins whose other variables the shared ones determine\n\n- Drop a join operand that another one implies also when its other\n  variables are determined by the shared ones, binding them to their\n  images, and also when it is no DISTINCT but the join is within a\n  DISTINCT or REDUCED.\n- Give each column of a CSV SOURCE one variable, and drop the string\n  conversion of a CSV value, so a referencing object map over the same\n  CSV file joins on one variable.\n- Add the actor to the materialization engine.\n\n* Check each operand once, and reuse the helpers for BOUND, variables and subsets\n\n* Compute the binds that the other operand has no equal of, and keep joins within fresh terms\n\n- A bind of a dropped operand that the other operand has no equal of\n  is computed over the images of its variables, so either side of a\n  referencing object map within one logical source can be dropped.\n- Only variables shared with other operands need to be bound in every\n  solution of the dropped operand.\n- The search goes on past a homomorphism whose images the other\n  operand may leave unbound.\n- A join is not within a set under an operation that mints a fresh\n  term per solution, such as BNODE() or RAND(), or a construct\n  template with blank nodes.\n\n* Explain the GTFS-Madrid-Bench queries with the timeout of the benchmark\n\nq1 now finishes in about 9 s, close to the cap of 10 s, so whether its\nphysical plan was cut off depended on the runner.\n\n* Determine a dropped side up to the string values that its readers read\n\nThe soundness of dropping one side of a join on a key does not need the\nvalue of a column to be an xsd:string: it needs the key to determine\nwhat the dropped side outputs.\n\n- Mark the mapping functions that read their arguments only through\n  their string values, and those whose result keeps the string value of\n  its only part, next to MAPPING_FUNCTION_RANGES.\n- Determine variables up to their terms, or up to their string values\n  through such a function of a join key.\n- Bind a variable of which only the string value is determined to its\n  image if the join only matters as a set and nothing within the\n  operand or above the join reads more than its string value.\n- Map a bind through the copies of either operand.\n\nThe CSV concat rewrite is no longer needed to drop the self-joins of\nGTFS-Madrid-Bench q1 and q18. It is kept for speed alone: the KROWN\njoin instances take 0.77-0.90 of the time with it.\n\n* Revert \"Determine a dropped side up to the string values that its readers read\"\n\nThis reverts commit a3219e1d2c268a93e786d3908b302c9c5f89aba9.\n\nNo tracked query plan changed with it, as the CSV concat rewrite already\nturns the join keys into copies. It is recorded as future work in #3,\nfor reference formulations whose values are not all xsd:string literals.\n\n* Give each reference formulation a resolver that declares what its references give\n\nThe resolve-mapping-source bus becomes a factory: an actor gives the\nresolver of its reference formulation, which evaluates references on\ndata, and declares what holds for every value of a reference, without\ndata.\n\n- CSV declares that a column has at most one value per record, which is\n  an xsd:string literal.\n- JSONPath declares nothing: a query can select several values, of\n  several datatypes.\n- The logical source holds a resolver instead of an actor, so it no\n  longer mediates with an empty stream to find that actor.\n\nThe facts are in the object that creates the values, so they can not\ndrift from them, and a fact only depends on the reference formulation\nand the reference of a SOURCE operation, so it needs no identified\nsource.\n\n* Simplify lowered mappings by declared facts, one fact per step\n\nThe RML parse actor no longer knows of CSV, or of what to-literal gives.\nIt asks their owners, and rewrites by one fact per step:\n\n  Join( SOURCE(?a0 <- id, ?a1 <- city)   BIND(to-literal(xsd:string, ?a1) AS ?key),\n        SOURCE(?a2 <- city, ?a3 <- city) BIND(to-literal(xsd:string, ?a3) AS ?key) )\n  1. shareSingleValuedReferenceVariables: the resolver of CSV declares\n     one value per column and record, so ?a3 is ?a2\n       SOURCE(?a2 <- city) BIND(to-literal(xsd:string, ?a2) AS ?key)\n  2. simplifyFunctionCalls: to-literal declares its xsd:string of one\n     part to be the STR of that part\n       BIND(STR(?a1) AS ?key) and BIND(STR(?a2) AS ?key)\n  3. dropStringConversionsOfStrings: the resolver of CSV declares its\n     values to be xsd:string literals, so sameTerm(?x, STR(?x))\n       BIND(?a1 AS ?key) and BIND(?a2 AS ?key)\n\nThe join keys are then copies, so the eliminate-redundant-self-joins\nactor drops the second operand, as before.\n\n- A function declares simpler expressions for calls of itself as an\n  ISimplifiableExpressionFunction of utils-mapping, which the parse\n  actor reads through the function factory mediator.\n- to-literal only declares the STR for one part: with several parts,\n  equal results do not have equal parts.\n- A fact that is not declared only costs a simplification. JSONPath\n  declares neither fact of a reference, so its join keys become STR(?x)\n  and stay that.\n\nThis replaces shareCsvColumnVariables and the rewrite of a concat of one\nCSV value, which did the three steps at once for rml:CSV by name. The\ntranslated static mappings are the same.\n\n* Let mapping functions declare the shape of their terms, and solve equations between shapes\n\nA shape is a term type, a datatype or language, and a text of fixed text and holes.\nsolveTermShapeEquation answers the word equation between two shapes where the answer is plain:\nnever the same term, or the same term exactly if the holes are pairwise equal.\nThe binding analysis keeps the shapes in its ranges, so that a variable that is certainly bound\nto terms of shapes that are never the same term has an empty range.\n\n* Prune joins and conditions on terms of shapes that are never the same term\n\nThe prune actor asks the functions that an operation calls for the shapes they declare.\nA join of IRIs of the templates stop/{id} and route/{id}, or a sameTerm of one with a constant\nthat it does not fit, is a word equation without solutions, so no source is read for it.\n\n* Equate the holes of join keys that templates construct, so their self-joins are dropped\n\nTwo join keys of the template 'city {city}' are equal exactly if their holes are.\nequateHolesOfJoinKeys writes that solution of the word equation into the plan, as a bind of the\nhole next to the key in both operands, by the shapes that the functions declare.\nThe self-join actor now maps a bind that copies a variable onto the image of that variable,\nso that it drops the second operand of such a join over one logical source.\n\n* Drop what main now covers: function facts, BOUND conditions and its own features' tests\n\n- The rewrite of to-literal(xsd:string, ?x) into STR(?x) follows from the term generator of\n  main, so the parse actor no longer asks functions for it through the function factory:\n  ISimplifiableExpressionFunction, resolveCalledFunctions and the mediator go, and\n  simplifyFunctionCalls becomes simplifyStringsOfOnePart.\n- The assertion pushdown of main drops a BOUND test of a variable that is bound in every\n  solution before the self-join elimination, so the conjunctive queries no longer do; no plan\n  changes.\n- The system tests of pruning by subject templates test main, so they go.\n\n* Simplify the self-join elimination, the join-key step and the resolvers\n\n- The self-join elimination plans how an operand binds its other variables once, before it\n  tries the other operands, and checks the cheap conditions before it flattens an operand.\n  A computed bind takes a term as substituteTermInExpression writes it, so to-iri gets the\n  encoded text of a term in place of a part it encodes, and the operand is kept where an\n  expression admits no term. Its substitutes are binds.\n- sameTermsHaveSameParts checks in one walk over the parts what pairPartsOfSameTerms paired,\n  and equatePartsOfJoinKeys takes the texts of each generator's own parts, with withInputs.\n- A reference fact is optional, so declaring nothing is {}; the base class of the bus gives\n  the resolver of an actor; the logical source no longer keeps the reference formulation.\n- The tests of the parse actor share their expression builders.\n\n* Only take an image that the other operand binds as available\n\nA dropped operand took an image as available if its name was one of the variables that the\ndropped operand computes. The other operand names its hidden variables like ?hidden0 in its\nconjunctive query, so a dropped operand that computes a variable ?hidden0 could be replaced\nby binds that read a variable that is never bound. An image now has to be a term that the\nother operand binds in every solution, and only a variable that the homomorphism does not map\nmay be an earlier substitute.\n\n* Read a sameTerm of a term generator as conditions on its opaque parts too\n\nThe solver walked every text of an opaque part, such as a nested call, but dropped it, so a\ngenerator with an opaque part was left as it was. A solution now gives the text of each\nopaque part as well, and the rewrite adds sameTerm(STR(e), \"text\") for it, as the generator\ninserts the string value of such a part as is:\n\n  sameTerm(to-iri(\"ex://\", \"iri\", \"ex://stops/\", ?v, \"/\", UCASE(?w)), <ex://stops/1/a>)\n  → sameTerm(STR(?v), \"1\") && sameTerm(STR(UCASE(?w)), \"a\")\n\n* Map binds and conditions up to the copies of the operand that implies another\n\nA copy only mapped on the operand that is dropped, onto the image of the variable it copies,\nwhich is where the lowering of a referencing object map puts it. A copy chain on the operand\nthat stays was missed:\n\n  { ?s :city ?c BIND(STR(?c) AS ?k0) BIND(?k0 AS ?key) }\n  { SELECT ?key WHERE { ?t :city ?city BIND(STR(?city) AS ?key) } }\n\nThe homomorphism search now compares binds and conditions up to the copies of the operand it\nmaps into: a variable that binds copy from another one is the first of that chain, and a bind\nthat is such a variable has the expression of the bind of that variable. Both give the same\nvalue in every solution, so the second operand above is dropped.\n\n* Read copies as the variable they copy, on either operand of a self-join\n\nThe search for a homomorphism handled copies by three rules: the copies of the target were\nresolved before comparing, a copy of the dropped operand mapped onto the image of what it\ncopies, and other binds were compared as written. Whether a self-join was dropped still\ndepended on which operand held a copy:\n\n  { ?s :city ?c BIND(?c AS ?key) } { SELECT ?key WHERE { ?t :city ?key } }\n\nwas kept, while its mirror was dropped. Now toConjunctiveQuery lets each copy read the first\nvariable of its chain, and every other bind and condition read that variable. A kept variable\nmaps from what it copies onto what it copies in the target, the search maps the other binds,\nand each copy then takes the image of what it copies. Both operands above are now dropped,\nand so is an operand that reaches a variable through a copy of one that a projection hides.\n\nAlso from /simplify:\n- The binds of a dropped operand are written by substituteInExpression and replantExtends of\n  utils-mapping, which fold what becomes constant, such as to-iri of fixed text only.\n- The solver of term generators takes an opaque part as a variable without encoding, and\n  getPartEncoding says once that to-iri inserts an opaque part as is.\n\n* Keep the self-join elimination here, and move the rest to two stacked PRs\n\nThis PR now holds the generalized self-join elimination only: a dropped operand's other\nvariables bound to their images or computed by its binds, set semantics within a DISTINCT or\nREDUCED, a copy read as the variable it copies on either operand, and the actor in the\nmaterializer. On its own, it changes no tracked plan.\n\nThe facts of reference formulations and the parse-time steps follow on the branch\nclaude/rml-reference-facts, and the term generators with opaque parts and the parts of join\nkeys on claude/term-generator-parts, each stacked on the one before.\n\n* Name the self-join concepts as main does\n\nEach bind and condition reads the representative of the group of variables\nthat copies make equal, and a bind of a constant fixes its variable to a term\nrather than giving it a representative. The homomorphism keeps its\ndistinguished variables, the binds that replace a dropped operand are no\nsubstitution, and the joins whose duplicates are ignored are found through\nduplicate-insensitive operations, which REDUCED allows as dropping an\noperand never raises a multiplicity.",
          "timestamp": "2026-12-20T19:58:53+01:00",
          "tree_id": "462045d2bc5f98a15d6dd46df8ebac77f5861182",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/95b2e26a2381923a795058a9344d5474dbbdcff7"
        },
        "date": 1797794232198,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "Omitted instances vs materialized",
            "value": 18,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q10 has no duration on materialized\nGTFS-Madrid-Bench - q10 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q12 has no duration on materialized\nGTFS-Madrid-Bench - q12 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q13 has no duration on materialized\nGTFS-Madrid-Bench - q13 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q14 has no duration on materialized\nGTFS-Madrid-Bench - q14 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q18 has no duration on materialized\nGTFS-Madrid-Bench - q18 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q3 has no duration on materialized\nGTFS-Madrid-Bench - q3 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q4 has no duration on materialized\nGTFS-Madrid-Bench - q4 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q1 has no duration on materialized\nGTFS-Madrid-Bench - q1 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q7 has no duration on materialized\nGTFS-Madrid-Bench - q7 has no duration on materialization and materialized"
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
          "id": "cd893070cdaaa9b25cd6c9fc3c0c52484ee55a1d",
          "message": "Leave deduplicating a materialization to the store it is loaded into (#72)\n\n* Leave deduplicating a materialization to the store it is loaded into\n\nRmlEngineBase.materialize takes allowDuplicates, which evaluates the input of the optimized operation's DISTINCT\ninstead of the DISTINCT. The optimizers still see it, as the self-join elimination relies on it.\n\nmeasureMaterialization allows duplicates when it loads a store, which drops them itself, and counts the quads of\nthe store.\n\n* Count the quads of a materialization only without a store\n\nA store counts them itself, so the stream into it keeps a single listener.\n\n* Load rdf-stores only to create a store, so no measured engine shares packages with the scripts\n\nSince the materialized comparison, the measurement process and the SPARQL endpoint loaded rdf-stores from the\ncheckout of the scripts, which made the engine of the current commit 2 to 4% faster than an identical one of another\ncheckout.",
          "timestamp": "2026-12-21T18:56:46+01:00",
          "tree_id": "c1692d4690671b7c7f3d6525867517d19ebedb1c",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/cd893070cdaaa9b25cd6c9fc3c0c52484ee55a1d"
        },
        "date": 1797876613873,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "Omitted instances vs materialized",
            "value": 18,
            "unit": "instances",
            "extra": "GTFS-Madrid-Bench - q10 has no duration on materialized\nGTFS-Madrid-Bench - q10 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q12 has no duration on materialized\nGTFS-Madrid-Bench - q12 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q13 has no duration on materialized\nGTFS-Madrid-Bench - q13 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q14 has no duration on materialized\nGTFS-Madrid-Bench - q14 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q18 has no duration on materialized\nGTFS-Madrid-Bench - q18 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q3 has no duration on materialized\nGTFS-Madrid-Bench - q3 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q4 has no duration on materialized\nGTFS-Madrid-Bench - q4 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q1 has no duration on materialized\nGTFS-Madrid-Bench - q1 has no duration on materialization and materialized\nGTFS-Madrid-Bench - q7 has no duration on materialized\nGTFS-Madrid-Bench - q7 has no duration on materialization and materialized"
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
          "id": "2cfac351b044b5deca94724e05c2e5cf04afb2fa",
          "message": "Let reference formulations declare facts of their references, and rewrite lowered mappings by them (#70)\n\n* Eliminate self-joins whose other variables the shared ones determine\n\n- Drop a join operand that another one implies also when its other\n  variables are determined by the shared ones, binding them to their\n  images, and also when it is no DISTINCT but the join is within a\n  DISTINCT or REDUCED.\n- Give each column of a CSV SOURCE one variable, and drop the string\n  conversion of a CSV value, so a referencing object map over the same\n  CSV file joins on one variable.\n- Add the actor to the materialization engine.\n\n* Check each operand once, and reuse the helpers for BOUND, variables and subsets\n\n* Compute the binds that the other operand has no equal of, and keep joins within fresh terms\n\n- A bind of a dropped operand that the other operand has no equal of\n  is computed over the images of its variables, so either side of a\n  referencing object map within one logical source can be dropped.\n- Only variables shared with other operands need to be bound in every\n  solution of the dropped operand.\n- The search goes on past a homomorphism whose images the other\n  operand may leave unbound.\n- A join is not within a set under an operation that mints a fresh\n  term per solution, such as BNODE() or RAND(), or a construct\n  template with blank nodes.\n\n* Explain the GTFS-Madrid-Bench queries with the timeout of the benchmark\n\nq1 now finishes in about 9 s, close to the cap of 10 s, so whether its\nphysical plan was cut off depended on the runner.\n\n* Determine a dropped side up to the string values that its readers read\n\nThe soundness of dropping one side of a join on a key does not need the\nvalue of a column to be an xsd:string: it needs the key to determine\nwhat the dropped side outputs.\n\n- Mark the mapping functions that read their arguments only through\n  their string values, and those whose result keeps the string value of\n  its only part, next to MAPPING_FUNCTION_RANGES.\n- Determine variables up to their terms, or up to their string values\n  through such a function of a join key.\n- Bind a variable of which only the string value is determined to its\n  image if the join only matters as a set and nothing within the\n  operand or above the join reads more than its string value.\n- Map a bind through the copies of either operand.\n\nThe CSV concat rewrite is no longer needed to drop the self-joins of\nGTFS-Madrid-Bench q1 and q18. It is kept for speed alone: the KROWN\njoin instances take 0.77-0.90 of the time with it.\n\n* Revert \"Determine a dropped side up to the string values that its readers read\"\n\nThis reverts commit a3219e1d2c268a93e786d3908b302c9c5f89aba9.\n\nNo tracked query plan changed with it, as the CSV concat rewrite already\nturns the join keys into copies. It is recorded as future work in #3,\nfor reference formulations whose values are not all xsd:string literals.\n\n* Give each reference formulation a resolver that declares what its references give\n\nThe resolve-mapping-source bus becomes a factory: an actor gives the\nresolver of its reference formulation, which evaluates references on\ndata, and declares what holds for every value of a reference, without\ndata.\n\n- CSV declares that a column has at most one value per record, which is\n  an xsd:string literal.\n- JSONPath declares nothing: a query can select several values, of\n  several datatypes.\n- The logical source holds a resolver instead of an actor, so it no\n  longer mediates with an empty stream to find that actor.\n\nThe facts are in the object that creates the values, so they can not\ndrift from them, and a fact only depends on the reference formulation\nand the reference of a SOURCE operation, so it needs no identified\nsource.\n\n* Simplify lowered mappings by declared facts, one fact per step\n\nThe RML parse actor no longer knows of CSV, or of what to-literal gives.\nIt asks their owners, and rewrites by one fact per step:\n\n  Join( SOURCE(?a0 <- id, ?a1 <- city)   BIND(to-literal(xsd:string, ?a1) AS ?key),\n        SOURCE(?a2 <- city, ?a3 <- city) BIND(to-literal(xsd:string, ?a3) AS ?key) )\n  1. shareSingleValuedReferenceVariables: the resolver of CSV declares\n     one value per column and record, so ?a3 is ?a2\n       SOURCE(?a2 <- city) BIND(to-literal(xsd:string, ?a2) AS ?key)\n  2. simplifyFunctionCalls: to-literal declares its xsd:string of one\n     part to be the STR of that part\n       BIND(STR(?a1) AS ?key) and BIND(STR(?a2) AS ?key)\n  3. dropStringConversionsOfStrings: the resolver of CSV declares its\n     values to be xsd:string literals, so sameTerm(?x, STR(?x))\n       BIND(?a1 AS ?key) and BIND(?a2 AS ?key)\n\nThe join keys are then copies, so the eliminate-redundant-self-joins\nactor drops the second operand, as before.\n\n- A function declares simpler expressions for calls of itself as an\n  ISimplifiableExpressionFunction of utils-mapping, which the parse\n  actor reads through the function factory mediator.\n- to-literal only declares the STR for one part: with several parts,\n  equal results do not have equal parts.\n- A fact that is not declared only costs a simplification. JSONPath\n  declares neither fact of a reference, so its join keys become STR(?x)\n  and stay that.\n\nThis replaces shareCsvColumnVariables and the rewrite of a concat of one\nCSV value, which did the three steps at once for rml:CSV by name. The\ntranslated static mappings are the same.\n\n* Let mapping functions declare the shape of their terms, and solve equations between shapes\n\nA shape is a term type, a datatype or language, and a text of fixed text and holes.\nsolveTermShapeEquation answers the word equation between two shapes where the answer is plain:\nnever the same term, or the same term exactly if the holes are pairwise equal.\nThe binding analysis keeps the shapes in its ranges, so that a variable that is certainly bound\nto terms of shapes that are never the same term has an empty range.\n\n* Prune joins and conditions on terms of shapes that are never the same term\n\nThe prune actor asks the functions that an operation calls for the shapes they declare.\nA join of IRIs of the templates stop/{id} and route/{id}, or a sameTerm of one with a constant\nthat it does not fit, is a word equation without solutions, so no source is read for it.\n\n* Equate the holes of join keys that templates construct, so their self-joins are dropped\n\nTwo join keys of the template 'city {city}' are equal exactly if their holes are.\nequateHolesOfJoinKeys writes that solution of the word equation into the plan, as a bind of the\nhole next to the key in both operands, by the shapes that the functions declare.\nThe self-join actor now maps a bind that copies a variable onto the image of that variable,\nso that it drops the second operand of such a join over one logical source.\n\n* Drop what main now covers: function facts, BOUND conditions and its own features' tests\n\n- The rewrite of to-literal(xsd:string, ?x) into STR(?x) follows from the term generator of\n  main, so the parse actor no longer asks functions for it through the function factory:\n  ISimplifiableExpressionFunction, resolveCalledFunctions and the mediator go, and\n  simplifyFunctionCalls becomes simplifyStringsOfOnePart.\n- The assertion pushdown of main drops a BOUND test of a variable that is bound in every\n  solution before the self-join elimination, so the conjunctive queries no longer do; no plan\n  changes.\n- The system tests of pruning by subject templates test main, so they go.\n\n* Simplify the self-join elimination, the join-key step and the resolvers\n\n- The self-join elimination plans how an operand binds its other variables once, before it\n  tries the other operands, and checks the cheap conditions before it flattens an operand.\n  A computed bind takes a term as substituteTermInExpression writes it, so to-iri gets the\n  encoded text of a term in place of a part it encodes, and the operand is kept where an\n  expression admits no term. Its substitutes are binds.\n- sameTermsHaveSameParts checks in one walk over the parts what pairPartsOfSameTerms paired,\n  and equatePartsOfJoinKeys takes the texts of each generator's own parts, with withInputs.\n- A reference fact is optional, so declaring nothing is {}; the base class of the bus gives\n  the resolver of an actor; the logical source no longer keeps the reference formulation.\n- The tests of the parse actor share their expression builders.\n\n* Only take an image that the other operand binds as available\n\nA dropped operand took an image as available if its name was one of the variables that the\ndropped operand computes. The other operand names its hidden variables like ?hidden0 in its\nconjunctive query, so a dropped operand that computes a variable ?hidden0 could be replaced\nby binds that read a variable that is never bound. An image now has to be a term that the\nother operand binds in every solution, and only a variable that the homomorphism does not map\nmay be an earlier substitute.\n\n* Read a sameTerm of a term generator as conditions on its opaque parts too\n\nThe solver walked every text of an opaque part, such as a nested call, but dropped it, so a\ngenerator with an opaque part was left as it was. A solution now gives the text of each\nopaque part as well, and the rewrite adds sameTerm(STR(e), \"text\") for it, as the generator\ninserts the string value of such a part as is:\n\n  sameTerm(to-iri(\"ex://\", \"iri\", \"ex://stops/\", ?v, \"/\", UCASE(?w)), <ex://stops/1/a>)\n  → sameTerm(STR(?v), \"1\") && sameTerm(STR(UCASE(?w)), \"a\")\n\n* Map binds and conditions up to the copies of the operand that implies another\n\nA copy only mapped on the operand that is dropped, onto the image of the variable it copies,\nwhich is where the lowering of a referencing object map puts it. A copy chain on the operand\nthat stays was missed:\n\n  { ?s :city ?c BIND(STR(?c) AS ?k0) BIND(?k0 AS ?key) }\n  { SELECT ?key WHERE { ?t :city ?city BIND(STR(?city) AS ?key) } }\n\nThe homomorphism search now compares binds and conditions up to the copies of the operand it\nmaps into: a variable that binds copy from another one is the first of that chain, and a bind\nthat is such a variable has the expression of the bind of that variable. Both give the same\nvalue in every solution, so the second operand above is dropped.\n\n* Read copies as the variable they copy, on either operand of a self-join\n\nThe search for a homomorphism handled copies by three rules: the copies of the target were\nresolved before comparing, a copy of the dropped operand mapped onto the image of what it\ncopies, and other binds were compared as written. Whether a self-join was dropped still\ndepended on which operand held a copy:\n\n  { ?s :city ?c BIND(?c AS ?key) } { SELECT ?key WHERE { ?t :city ?key } }\n\nwas kept, while its mirror was dropped. Now toConjunctiveQuery lets each copy read the first\nvariable of its chain, and every other bind and condition read that variable. A kept variable\nmaps from what it copies onto what it copies in the target, the search maps the other binds,\nand each copy then takes the image of what it copies. Both operands above are now dropped,\nand so is an operand that reaches a variable through a copy of one that a projection hides.\n\nAlso from /simplify:\n- The binds of a dropped operand are written by substituteInExpression and replantExtends of\n  utils-mapping, which fold what becomes constant, such as to-iri of fixed text only.\n- The solver of term generators takes an opaque part as a variable without encoding, and\n  getPartEncoding says once that to-iri inserts an opaque part as is.\n\n* Keep the self-join elimination here, and move the rest to two stacked PRs\n\nThis PR now holds the generalized self-join elimination only: a dropped operand's other\nvariables bound to their images or computed by its binds, set semantics within a DISTINCT or\nREDUCED, a copy read as the variable it copies on either operand, and the actor in the\nmaterializer. On its own, it changes no tracked plan.\n\nThe facts of reference formulations and the parse-time steps follow on the branch\nclaude/rml-reference-facts, and the term generators with opaque parts and the parts of join\nkeys on claude/term-generator-parts, each stacked on the one before.\n\n* Let reference formulations declare facts of their references, and rewrite by them\n\nA resolver of the resolve-mapping-source bus describes a reference without data: whether a\nrecord has at most one value for it, and the datatype of every value. CSV declares both;\nJSONPath declares neither. The RML parse actor rewrites the lowered mapping by them, one\nfact per step: one variable per single-valued reference, to-literal(xsd:string, ?x) as STR(?x),\nand STR(?x) as ?x for a reference of xsd:string values. A join key over CSV is then a copy,\nso the self-join elimination drops the side of a referencing object map that reads the same\nfile: q1 and q18 of GTFS-Madrid-Bench read fewer sources, and the KROWN joins convert no keys.\n\n* Name the self-join concepts as main does\n\nEach bind and condition reads the representative of the group of variables\nthat copies make equal, and a bind of a constant fixes its variable to a term\nrather than giving it a representative. The homomorphism keeps its\ndistinguished variables, the binds that replace a dropped operand are no\nsubstitution, and the joins whose duplicates are ignored are found through\nduplicate-insensitive operations, which REDUCED allows as dropping an\noperand never raises a multiplicity.\n\n* Name the reference facts and their simplifications as main does\n\nA reference formulation declares the natural datatype of its values, as RML\nand the lowering name it, and the parse actor gets those facts rather than\ndescribing a reference. The steps merge the variables of a single-valued\nreference into their representative, replace a term generator of an\nxsd:string literal of one variable by STR, and drop the STR of a string\nliteral, and all prose calls them simplifications.\n\n* State the fact of the second step: a to-literal of xsd:string is STR\n\n* Apply the reference facts in an optimize actor rather than in the parse actor\n\nThe parse actor only parses and lowers again. A new optimize actor asks the\nresolvers for what they declare and simplifies by it, after the unfolding\nof views and before the other optimizers. Each step holds wherever the\noperation is: a SOURCE operation reads a single-valued reference once and\nbinds its other variables of it to copies, and the STR of a variable is\ndropped where getKnownBindings, which now follows SOURCE operations and\ncopies, knows it to be an xsd:string literal.\n\n* Carry the reference facts on the SOURCE operations, for every analysis\n\nThe actor attaches what each resolver declares to the metadata of the SOURCE\noperations, which transformations keep, and getKnownBindings reads it there,\nso the view definitions and any other caller still know a copy of a CSV value\nfor an xsd:string literal, as they knew its to-literal. A STR is known to\ngive an xsd:string literal of the words of its argument. The steps read the\nfacts from the SOURCE operations, the resolvers are asked in parallel, and\nknown bindings are only read where a STR is.\n\n* Leave the STR within an EXISTS to the BIND or FILTER that reads it there\n\nThe pattern of an EXISTS can bind a variable otherwise than the input of the\nBIND or FILTER that holds the EXISTS, so only the BINDs and FILTERs within it\nread their own inputs.\n\n* Apply the reference facts in two traversals, and know STR to give a term\n\nThe actor attaches the facts and reads each single-valued reference once in\none traversal of the SOURCE operations, and simplifies the string values in\none traversal of the BINDs and FILTERs. STR, like a mapping function, gives\na term for every IRI or literal, so a join key over JSONPath is certainly\nbound and its plan gains no FILTER(BOUND). A reference formulation declares\nthe natural datatypes of a reference as a list, as JSONPath now does, and a\nresolver gives new facts for each call.",
          "timestamp": "2026-12-21T20:28:03+01:00",
          "tree_id": "a28fe48f53c91496f3c17697758f1fd197160984",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/2cfac351b044b5deca94724e05c2e5cf04afb2fa"
        },
        "date": 1797881946917,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 5.796407185628743,
            "unit": "ratio to reference",
            "extra": "Current: 4356 ms, materialized: 751.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.4868918505968489,
            "unit": "ratio to reference",
            "extra": "Current: 4356 ms, materialization and materialized: 8946.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 2.759124087591241,
            "unit": "ratio to reference",
            "extra": "Current: 189 ms, materialized: 68.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.022871539154706674,
            "unit": "ratio to reference",
            "extra": "Current: 189 ms, materialization and materialized: 8263.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 7,
            "unit": "ratio to reference",
            "extra": "Current: 231 ms, materialized: 33 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.028074711725229132,
            "unit": "ratio to reference",
            "extra": "Current: 231 ms, materialization and materialized: 8228.05 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 7.173913043478261,
            "unit": "ratio to reference",
            "extra": "Current: 165 ms, materialized: 23 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.02007776714246284,
            "unit": "ratio to reference",
            "extra": "Current: 165 ms, materialization and materialized: 8218.05 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.0842105263157893,
            "unit": "ratio to reference",
            "extra": "Current: 293 ms, materialized: 95 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.035343594542635616,
            "unit": "ratio to reference",
            "extra": "Current: 293 ms, materialization and materialized: 8290.05 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 5.5,
            "unit": "ratio to reference",
            "extra": "Current: 38.5 ms, materialized: 7 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.0046939511510050115,
            "unit": "ratio to reference",
            "extra": "Current: 38.5 ms, materialization and materialized: 8202.05 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.6229508196721312,
            "unit": "ratio to reference",
            "extra": "Current: 171 ms, materialized: 274.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.020189985866071236,
            "unit": "ratio to reference",
            "extra": "Current: 171 ms, materialization and materialized: 8469.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 2.2941176470588234,
            "unit": "ratio to reference",
            "extra": "Current: 19.5 ms, materialized: 8.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0023770210652844076,
            "unit": "ratio to reference",
            "extra": "Current: 19.5 ms, materialization and materialized: 8203.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 9.066115702479339,
            "unit": "ratio to reference",
            "extra": "Current: 548.5 ms, materialized: 60.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.0664401901674259,
            "unit": "ratio to reference",
            "extra": "Current: 548.5 ms, materialization and materialized: 8255.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "832262a01d4119f61fb6120931ccbabffe1b04f2",
          "message": "Compare GTFS-Madrid-Bench q1 with the first commit that answers it (#75)\n\n* Compare GTFS-Madrid-Bench q1 with the first commit that answers it\n\nq1 timed out on its reference 61959ba, so its ratio only bounded the duration.\nSince #70 it finishes, so its reference is now that merge commit.\n\n* Say why the JSON suite leaves out q1, now that q1 finishes on CSV",
          "timestamp": "2026-12-21T20:59:15+01:00",
          "tree_id": "ed918dc470a45b1bc3b211a1ed9f5e3866605373",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/832262a01d4119f61fb6120931ccbabffe1b04f2"
        },
        "date": 1797884063426,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 8.060098522167488,
            "unit": "ratio to reference",
            "extra": "Current: 8181 ms, materialized: 1015 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5605327688168193,
            "unit": "ratio to reference",
            "extra": "Current: 8181 ms, materialization and materialized: 14595.04 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 5.549242424242424,
            "unit": "ratio to reference",
            "extra": "Current: 732.5 ms, materialized: 132 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.05342019325777297,
            "unit": "ratio to reference",
            "extra": "Current: 732.5 ms, materialization and materialized: 13712.04 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 8.67,
            "unit": "ratio to reference",
            "extra": "Current: 433.5 ms, materialized: 50 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.031804741354920736,
            "unit": "ratio to reference",
            "extra": "Current: 433.5 ms, materialization and materialized: 13630.04 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 8.96,
            "unit": "ratio to reference",
            "extra": "Current: 336 ms, materialized: 37.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.024674054196429183,
            "unit": "ratio to reference",
            "extra": "Current: 336 ms, materialization and materialized: 13617.54 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 4.1879194630872485,
            "unit": "ratio to reference",
            "extra": "Current: 624 ms, materialized: 149 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.04545109145301568,
            "unit": "ratio to reference",
            "extra": "Current: 624 ms, materialization and materialized: 13729.04 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 9.631578947368421,
            "unit": "ratio to reference",
            "extra": "Current: 91.5 ms, materialized: 9.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.006733118130893165,
            "unit": "ratio to reference",
            "extra": "Current: 91.5 ms, materialization and materialized: 13589.54 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.8378063010501751,
            "unit": "ratio to reference",
            "extra": "Current: 359 ms, materialized: 428.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.025627218603147085,
            "unit": "ratio to reference",
            "extra": "Current: 359 ms, materialization and materialized: 14008.54 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.15,
            "unit": "ratio to reference",
            "extra": "Current: 31.5 ms, materialized: 10 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0023178734192935784,
            "unit": "ratio to reference",
            "extra": "Current: 31.5 ms, materialization and materialized: 13590.04 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 10.258064516129032,
            "unit": "ratio to reference",
            "extra": "Current: 954 ms, materialized: 93 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.06977232376474829,
            "unit": "ratio to reference",
            "extra": "Current: 954 ms, materialization and materialized: 13673.04 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "jitse@reedonk8.be",
            "name": "Jitse De Smet",
            "username": "jitsedesmet"
          },
          "committer": {
            "email": "jitse@reedonk8.be",
            "name": "Jitse De Smet",
            "username": "jitsedesmet"
          },
          "distinct": true,
          "id": "54520be9e88bc163c5770edf76f71974f065b4fe",
          "message": "Amend #70 with cleanup",
          "timestamp": "2026-12-21T21:22:49+01:00",
          "tree_id": "02a8a9b89d327a8f6c633cf55843552c955842ce",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/54520be9e88bc163c5770edf76f71974f065b4fe"
        },
        "date": 1797885436351,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 7.473810667948102,
            "unit": "ratio to reference",
            "extra": "Current: 7776.5 ms, materialized: 1040.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5497599329052774,
            "unit": "ratio to reference",
            "extra": "Current: 7776.5 ms, materialization and materialized: 14145.27 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 5.947791164658635,
            "unit": "ratio to reference",
            "extra": "Current: 740.5 ms, materialized: 124.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.05597438660567461,
            "unit": "ratio to reference",
            "extra": "Current: 740.5 ms, materialization and materialized: 13229.27 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 9.397849462365592,
            "unit": "ratio to reference",
            "extra": "Current: 437 ms, materialized: 46.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.03322874234622475,
            "unit": "ratio to reference",
            "extra": "Current: 437 ms, materialization and materialized: 13151.27 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 9.47887323943662,
            "unit": "ratio to reference",
            "extra": "Current: 336.5 ms, materialized: 35.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.025608311330148403,
            "unit": "ratio to reference",
            "extra": "Current: 336.5 ms, materialization and materialized: 13140.27 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 4.319298245614035,
            "unit": "ratio to reference",
            "extra": "Current: 615.5 ms, materialized: 142.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.04646242033380355,
            "unit": "ratio to reference",
            "extra": "Current: 615.5 ms, materialization and materialized: 13247.27 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 10.105263157894736,
            "unit": "ratio to reference",
            "extra": "Current: 96 ms, materialized: 9.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.007320272936797365,
            "unit": "ratio to reference",
            "extra": "Current: 96 ms, materialization and materialized: 13114.27 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.8262548262548263,
            "unit": "ratio to reference",
            "extra": "Current: 321 ms, materialized: 388.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.023789645966930936,
            "unit": "ratio to reference",
            "extra": "Current: 321 ms, materialization and materialized: 13493.27 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.0476190476190474,
            "unit": "ratio to reference",
            "extra": "Current: 32 ms, materialized: 10.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0024399049292447264,
            "unit": "ratio to reference",
            "extra": "Current: 32 ms, materialization and materialized: 13115.27 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 10.731428571428571,
            "unit": "ratio to reference",
            "extra": "Current: 939 ms, materialized: 87.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.0711780722935523,
            "unit": "ratio to reference",
            "extra": "Current: 939 ms, materialization and materialized: 13192.27 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "3e9d1a9e44e082d18fb68a5e8cc330f2ae3a1951",
          "message": "Read term generators with opaque parts, and equate the parts of join keys (#71)\n\n* Eliminate self-joins whose other variables the shared ones determine\n\n- Drop a join operand that another one implies also when its other\n  variables are determined by the shared ones, binding them to their\n  images, and also when it is no DISTINCT but the join is within a\n  DISTINCT or REDUCED.\n- Give each column of a CSV SOURCE one variable, and drop the string\n  conversion of a CSV value, so a referencing object map over the same\n  CSV file joins on one variable.\n- Add the actor to the materialization engine.\n\n* Check each operand once, and reuse the helpers for BOUND, variables and subsets\n\n* Compute the binds that the other operand has no equal of, and keep joins within fresh terms\n\n- A bind of a dropped operand that the other operand has no equal of\n  is computed over the images of its variables, so either side of a\n  referencing object map within one logical source can be dropped.\n- Only variables shared with other operands need to be bound in every\n  solution of the dropped operand.\n- The search goes on past a homomorphism whose images the other\n  operand may leave unbound.\n- A join is not within a set under an operation that mints a fresh\n  term per solution, such as BNODE() or RAND(), or a construct\n  template with blank nodes.\n\n* Explain the GTFS-Madrid-Bench queries with the timeout of the benchmark\n\nq1 now finishes in about 9 s, close to the cap of 10 s, so whether its\nphysical plan was cut off depended on the runner.\n\n* Determine a dropped side up to the string values that its readers read\n\nThe soundness of dropping one side of a join on a key does not need the\nvalue of a column to be an xsd:string: it needs the key to determine\nwhat the dropped side outputs.\n\n- Mark the mapping functions that read their arguments only through\n  their string values, and those whose result keeps the string value of\n  its only part, next to MAPPING_FUNCTION_RANGES.\n- Determine variables up to their terms, or up to their string values\n  through such a function of a join key.\n- Bind a variable of which only the string value is determined to its\n  image if the join only matters as a set and nothing within the\n  operand or above the join reads more than its string value.\n- Map a bind through the copies of either operand.\n\nThe CSV concat rewrite is no longer needed to drop the self-joins of\nGTFS-Madrid-Bench q1 and q18. It is kept for speed alone: the KROWN\njoin instances take 0.77-0.90 of the time with it.\n\n* Revert \"Determine a dropped side up to the string values that its readers read\"\n\nThis reverts commit a3219e1d2c268a93e786d3908b302c9c5f89aba9.\n\nNo tracked query plan changed with it, as the CSV concat rewrite already\nturns the join keys into copies. It is recorded as future work in #3,\nfor reference formulations whose values are not all xsd:string literals.\n\n* Give each reference formulation a resolver that declares what its references give\n\nThe resolve-mapping-source bus becomes a factory: an actor gives the\nresolver of its reference formulation, which evaluates references on\ndata, and declares what holds for every value of a reference, without\ndata.\n\n- CSV declares that a column has at most one value per record, which is\n  an xsd:string literal.\n- JSONPath declares nothing: a query can select several values, of\n  several datatypes.\n- The logical source holds a resolver instead of an actor, so it no\n  longer mediates with an empty stream to find that actor.\n\nThe facts are in the object that creates the values, so they can not\ndrift from them, and a fact only depends on the reference formulation\nand the reference of a SOURCE operation, so it needs no identified\nsource.\n\n* Simplify lowered mappings by declared facts, one fact per step\n\nThe RML parse actor no longer knows of CSV, or of what to-literal gives.\nIt asks their owners, and rewrites by one fact per step:\n\n  Join( SOURCE(?a0 <- id, ?a1 <- city)   BIND(to-literal(xsd:string, ?a1) AS ?key),\n        SOURCE(?a2 <- city, ?a3 <- city) BIND(to-literal(xsd:string, ?a3) AS ?key) )\n  1. shareSingleValuedReferenceVariables: the resolver of CSV declares\n     one value per column and record, so ?a3 is ?a2\n       SOURCE(?a2 <- city) BIND(to-literal(xsd:string, ?a2) AS ?key)\n  2. simplifyFunctionCalls: to-literal declares its xsd:string of one\n     part to be the STR of that part\n       BIND(STR(?a1) AS ?key) and BIND(STR(?a2) AS ?key)\n  3. dropStringConversionsOfStrings: the resolver of CSV declares its\n     values to be xsd:string literals, so sameTerm(?x, STR(?x))\n       BIND(?a1 AS ?key) and BIND(?a2 AS ?key)\n\nThe join keys are then copies, so the eliminate-redundant-self-joins\nactor drops the second operand, as before.\n\n- A function declares simpler expressions for calls of itself as an\n  ISimplifiableExpressionFunction of utils-mapping, which the parse\n  actor reads through the function factory mediator.\n- to-literal only declares the STR for one part: with several parts,\n  equal results do not have equal parts.\n- A fact that is not declared only costs a simplification. JSONPath\n  declares neither fact of a reference, so its join keys become STR(?x)\n  and stay that.\n\nThis replaces shareCsvColumnVariables and the rewrite of a concat of one\nCSV value, which did the three steps at once for rml:CSV by name. The\ntranslated static mappings are the same.\n\n* Let mapping functions declare the shape of their terms, and solve equations between shapes\n\nA shape is a term type, a datatype or language, and a text of fixed text and holes.\nsolveTermShapeEquation answers the word equation between two shapes where the answer is plain:\nnever the same term, or the same term exactly if the holes are pairwise equal.\nThe binding analysis keeps the shapes in its ranges, so that a variable that is certainly bound\nto terms of shapes that are never the same term has an empty range.\n\n* Prune joins and conditions on terms of shapes that are never the same term\n\nThe prune actor asks the functions that an operation calls for the shapes they declare.\nA join of IRIs of the templates stop/{id} and route/{id}, or a sameTerm of one with a constant\nthat it does not fit, is a word equation without solutions, so no source is read for it.\n\n* Equate the holes of join keys that templates construct, so their self-joins are dropped\n\nTwo join keys of the template 'city {city}' are equal exactly if their holes are.\nequateHolesOfJoinKeys writes that solution of the word equation into the plan, as a bind of the\nhole next to the key in both operands, by the shapes that the functions declare.\nThe self-join actor now maps a bind that copies a variable onto the image of that variable,\nso that it drops the second operand of such a join over one logical source.\n\n* Drop what main now covers: function facts, BOUND conditions and its own features' tests\n\n- The rewrite of to-literal(xsd:string, ?x) into STR(?x) follows from the term generator of\n  main, so the parse actor no longer asks functions for it through the function factory:\n  ISimplifiableExpressionFunction, resolveCalledFunctions and the mediator go, and\n  simplifyFunctionCalls becomes simplifyStringsOfOnePart.\n- The assertion pushdown of main drops a BOUND test of a variable that is bound in every\n  solution before the self-join elimination, so the conjunctive queries no longer do; no plan\n  changes.\n- The system tests of pruning by subject templates test main, so they go.\n\n* Simplify the self-join elimination, the join-key step and the resolvers\n\n- The self-join elimination plans how an operand binds its other variables once, before it\n  tries the other operands, and checks the cheap conditions before it flattens an operand.\n  A computed bind takes a term as substituteTermInExpression writes it, so to-iri gets the\n  encoded text of a term in place of a part it encodes, and the operand is kept where an\n  expression admits no term. Its substitutes are binds.\n- sameTermsHaveSameParts checks in one walk over the parts what pairPartsOfSameTerms paired,\n  and equatePartsOfJoinKeys takes the texts of each generator's own parts, with withInputs.\n- A reference fact is optional, so declaring nothing is {}; the base class of the bus gives\n  the resolver of an actor; the logical source no longer keeps the reference formulation.\n- The tests of the parse actor share their expression builders.\n\n* Only take an image that the other operand binds as available\n\nA dropped operand took an image as available if its name was one of the variables that the\ndropped operand computes. The other operand names its hidden variables like ?hidden0 in its\nconjunctive query, so a dropped operand that computes a variable ?hidden0 could be replaced\nby binds that read a variable that is never bound. An image now has to be a term that the\nother operand binds in every solution, and only a variable that the homomorphism does not map\nmay be an earlier substitute.\n\n* Read a sameTerm of a term generator as conditions on its opaque parts too\n\nThe solver walked every text of an opaque part, such as a nested call, but dropped it, so a\ngenerator with an opaque part was left as it was. A solution now gives the text of each\nopaque part as well, and the rewrite adds sameTerm(STR(e), \"text\") for it, as the generator\ninserts the string value of such a part as is:\n\n  sameTerm(to-iri(\"ex://\", \"iri\", \"ex://stops/\", ?v, \"/\", UCASE(?w)), <ex://stops/1/a>)\n  → sameTerm(STR(?v), \"1\") && sameTerm(STR(UCASE(?w)), \"a\")\n\n* Map binds and conditions up to the copies of the operand that implies another\n\nA copy only mapped on the operand that is dropped, onto the image of the variable it copies,\nwhich is where the lowering of a referencing object map puts it. A copy chain on the operand\nthat stays was missed:\n\n  { ?s :city ?c BIND(STR(?c) AS ?k0) BIND(?k0 AS ?key) }\n  { SELECT ?key WHERE { ?t :city ?city BIND(STR(?city) AS ?key) } }\n\nThe homomorphism search now compares binds and conditions up to the copies of the operand it\nmaps into: a variable that binds copy from another one is the first of that chain, and a bind\nthat is such a variable has the expression of the bind of that variable. Both give the same\nvalue in every solution, so the second operand above is dropped.\n\n* Read copies as the variable they copy, on either operand of a self-join\n\nThe search for a homomorphism handled copies by three rules: the copies of the target were\nresolved before comparing, a copy of the dropped operand mapped onto the image of what it\ncopies, and other binds were compared as written. Whether a self-join was dropped still\ndepended on which operand held a copy:\n\n  { ?s :city ?c BIND(?c AS ?key) } { SELECT ?key WHERE { ?t :city ?key } }\n\nwas kept, while its mirror was dropped. Now toConjunctiveQuery lets each copy read the first\nvariable of its chain, and every other bind and condition read that variable. A kept variable\nmaps from what it copies onto what it copies in the target, the search maps the other binds,\nand each copy then takes the image of what it copies. Both operands above are now dropped,\nand so is an operand that reaches a variable through a copy of one that a projection hides.\n\nAlso from /simplify:\n- The binds of a dropped operand are written by substituteInExpression and replantExtends of\n  utils-mapping, which fold what becomes constant, such as to-iri of fixed text only.\n- The solver of term generators takes an opaque part as a variable without encoding, and\n  getPartEncoding says once that to-iri inserts an opaque part as is.\n\n* Keep the self-join elimination here, and move the rest to two stacked PRs\n\nThis PR now holds the generalized self-join elimination only: a dropped operand's other\nvariables bound to their images or computed by its binds, set semantics within a DISTINCT or\nREDUCED, a copy read as the variable it copies on either operand, and the actor in the\nmaterializer. On its own, it changes no tracked plan.\n\nThe facts of reference formulations and the parse-time steps follow on the branch\nclaude/rml-reference-facts, and the term generators with opaque parts and the parts of join\nkeys on claude/term-generator-parts, each stacked on the one before.\n\n* Let reference formulations declare facts of their references, and rewrite by them\n\nA resolver of the resolve-mapping-source bus describes a reference without data: whether a\nrecord has at most one value for it, and the datatype of every value. CSV declares both;\nJSONPath declares neither. The RML parse actor rewrites the lowered mapping by them, one\nfact per step: one variable per single-valued reference, to-literal(xsd:string, ?x) as STR(?x),\nand STR(?x) as ?x for a reference of xsd:string values. A join key over CSV is then a copy,\nso the self-join elimination drops the side of a referencing object map that reads the same\nfile: q1 and q18 of GTFS-Madrid-Bench read fewer sources, and the KROWN joins convert no keys.\n\n* Read term generators with opaque parts, and equate the parts of join keys\n\nA term generator reads an argument that is no constant or variable, such as a nested call, as\nan opaque part, so that one reader serves the known bindings too. The rewrite of a sameTerm of\na generator into string values also gives a condition on each opaque part. Two join keys of\nterm generators with the same fixed text, whose value splits in one way, are the same term\nexactly if their parts have the same texts, so equatePartsOfJoinKeys binds those texts next to\nthe key: a self-join on the template `city {city}` is dropped too. No tracked plan changes.\n\n* Name the self-join concepts as main does\n\nEach bind and condition reads the representative of the group of variables\nthat copies make equal, and a bind of a constant fixes its variable to a term\nrather than giving it a representative. The homomorphism keeps its\ndistinguished variables, the binds that replace a dropped operand are no\nsubstitution, and the joins whose duplicates are ignored are found through\nduplicate-insensitive operations, which REDUCED allows as dropping an\noperand never raises a multiplicity.\n\n* Name the reference facts and their simplifications as main does\n\nA reference formulation declares the natural datatype of its values, as RML\nand the lowering name it, and the parse actor gets those facts rather than\ndescribing a reference. The steps merge the variables of a single-valued\nreference into their representative, replace a term generator of an\nxsd:string literal of one variable by STR, and drop the STR of a string\nliteral, and all prose calls them simplifications.\n\n* State the fact of the second step: a to-literal of xsd:string is STR\n\n* Let a key of a template determine its parts in the self-join elimination\n\nRather than an optimize actor that binds the texts of the parts of join keys,\nwhich only the self-join elimination reads and only once they are copies,\nthe elimination knows that a determined key of a template whose value splits\nin one way determines the string values of its parts, which are the parts\nthemselves for xsd:string literals. sameTermsHaveSamePartTexts and\ntermDecidesValue say what they check, a varying part is named one way, and\nisKnownStringLiteral and isOpaqueValuePart are shared.",
          "timestamp": "2026-12-21T21:38:06+01:00",
          "tree_id": "db81906d8e45739e2a11169eeb8a50f5bde20622",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/3e9d1a9e44e082d18fb68a5e8cc330f2ae3a1951"
        },
        "date": 1797886364566,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 7.691638472692122,
            "unit": "ratio to reference",
            "extra": "Current: 7957 ms, materialized: 1034.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5413714086315354,
            "unit": "ratio to reference",
            "extra": "Current: 7957 ms, materialization and materialized: 14697.86 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 5.531835205992509,
            "unit": "ratio to reference",
            "extra": "Current: 738.5 ms, materialized: 133.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.05352668041027183,
            "unit": "ratio to reference",
            "extra": "Current: 738.5 ms, materialization and materialized: 13796.86 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 7.963302752293578,
            "unit": "ratio to reference",
            "extra": "Current: 434 ms, materialized: 54.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.0316375927801704,
            "unit": "ratio to reference",
            "extra": "Current: 434 ms, materialization and materialized: 13717.86 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 8.922077922077921,
            "unit": "ratio to reference",
            "extra": "Current: 343.5 ms, materialized: 38.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.025069593053473685,
            "unit": "ratio to reference",
            "extra": "Current: 343.5 ms, materialization and materialized: 13701.86 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.9407894736842106,
            "unit": "ratio to reference",
            "extra": "Current: 599 ms, materialized: 152 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.043357545070782454,
            "unit": "ratio to reference",
            "extra": "Current: 599 ms, materialization and materialized: 13815.36 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 8,
            "unit": "ratio to reference",
            "extra": "Current: 76 ms, materialized: 9.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.0055584575600174805,
            "unit": "ratio to reference",
            "extra": "Current: 76 ms, materialization and materialized: 13672.86 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.8704156479217604,
            "unit": "ratio to reference",
            "extra": "Current: 356 ms, materialized: 409 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.02529782174203787,
            "unit": "ratio to reference",
            "extra": "Current: 356 ms, materialization and materialized: 14072.36 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.15,
            "unit": "ratio to reference",
            "extra": "Current: 31.5 ms, materialized: 10 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0023037501380508557,
            "unit": "ratio to reference",
            "extra": "Current: 31.5 ms, materialization and materialized: 13673.36 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 11.186440677966102,
            "unit": "ratio to reference",
            "extra": "Current: 990 ms, materialized: 88.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.07199027301462792,
            "unit": "ratio to reference",
            "extra": "Current: 990 ms, materialization and materialized: 13751.86 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "59533f8cc9e5564b0698396f2268287b2ee961fd",
          "message": "Answer each GTFS-Madrid-Bench query once before measuring (#76)\n\n* Answer each GTFS-Madrid-Bench query once before measuring\n\nSince #75, q10 is the first query of its run, so its first execution was\nmeasured on a cold endpoint, which raised its ratio from 0.37 to 0.55.\n\n* Generate the GTFS-Madrid-Bench combinations rather than tracking them\n\n* Allow the materialized GTFS-Madrid-Bench runs the time of their warmup round",
          "timestamp": "2026-12-21T22:12:44+01:00",
          "tree_id": "b1c17d0bf700d5bd1644520293b9627153e8c1b4",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/59533f8cc9e5564b0698396f2268287b2ee961fd"
        },
        "date": 1797888467363,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 8.087540279269602,
            "unit": "ratio to reference",
            "extra": "Current: 7529.5 ms, materialized: 931 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5110828139183491,
            "unit": "ratio to reference",
            "extra": "Current: 7529.5 ms, materialization and materialized: 14732.45 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 3.8324022346368714,
            "unit": "ratio to reference",
            "extra": "Current: 343 ms, materialized: 89.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.024692342620188396,
            "unit": "ratio to reference",
            "extra": "Current: 343 ms, materialization and materialized: 13890.95 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 12.552238805970148,
            "unit": "ratio to reference",
            "extra": "Current: 420.5 ms, materialized: 33.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.030394046892361855,
            "unit": "ratio to reference",
            "extra": "Current: 420.5 ms, materialization and materialized: 13834.95 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 13.820512820512821,
            "unit": "ratio to reference",
            "extra": "Current: 269.5 ms, materialized: 19.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.01949938870910506,
            "unit": "ratio to reference",
            "extra": "Current: 269.5 ms, materialization and materialized: 13820.95 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 4.045977011494253,
            "unit": "ratio to reference",
            "extra": "Current: 528 ms, materialized: 130.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.03789851014742834,
            "unit": "ratio to reference",
            "extra": "Current: 528 ms, materialization and materialized: 13931.95 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 11.363636363636363,
            "unit": "ratio to reference",
            "extra": "Current: 62.5 ms, materialized: 5.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.0045267070374783325,
            "unit": "ratio to reference",
            "extra": "Current: 62.5 ms, materialization and materialized: 13806.95 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 1.0649122807017544,
            "unit": "ratio to reference",
            "extra": "Current: 303.5 ms, materialized: 285 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.021545533785578042,
            "unit": "ratio to reference",
            "extra": "Current: 303.5 ms, materialization and materialized: 14086.45 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.8666666666666667,
            "unit": "ratio to reference",
            "extra": "Current: 29 ms, materialized: 7.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0021000878579503974,
            "unit": "ratio to reference",
            "extra": "Current: 29 ms, materialization and materialized: 13808.95 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 8.631578947368421,
            "unit": "ratio to reference",
            "extra": "Current: 574 ms, materialized: 66.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04139041185800664,
            "unit": "ratio to reference",
            "extra": "Current: 574 ms, materialization and materialized: 13867.95 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "c36481a27ce8b7ab93f340fb40615b85a9fd30c4",
          "message": "Bump Comunica to 5.6.1 and Traqula to 1.6.0 (#77)",
          "timestamp": "2026-12-21T22:13:54+01:00",
          "tree_id": "7f4b6d5a01c5306632385a923b45e8c83b29c9d3",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/c36481a27ce8b7ab93f340fb40615b85a9fd30c4"
        },
        "date": 1797888481177,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 5.947245927075252,
            "unit": "ratio to reference",
            "extra": "Current: 3833 ms, materialized: 644.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5199074341558313,
            "unit": "ratio to reference",
            "extra": "Current: 3833 ms, materialization and materialized: 7372.47 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 3.0686274509803924,
            "unit": "ratio to reference",
            "extra": "Current: 156.5 ms, materialized: 51 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.02308611589678508,
            "unit": "ratio to reference",
            "extra": "Current: 156.5 ms, materialization and materialized: 6778.97 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 11.068181818181818,
            "unit": "ratio to reference",
            "extra": "Current: 243.5 ms, materialized: 22 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.03607425456292224,
            "unit": "ratio to reference",
            "extra": "Current: 243.5 ms, materialization and materialized: 6749.97 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 10.344827586206897,
            "unit": "ratio to reference",
            "extra": "Current: 150 ms, materialized: 14.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.022247052477190398,
            "unit": "ratio to reference",
            "extra": "Current: 150 ms, materialization and materialized: 6742.47 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.7529411764705882,
            "unit": "ratio to reference",
            "extra": "Current: 319 ms, materialized: 85 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.046822483676635655,
            "unit": "ratio to reference",
            "extra": "Current: 319 ms, materialization and materialized: 6812.97 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 9,
            "unit": "ratio to reference",
            "extra": "Current: 40.5 ms, materialized: 4.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.006015626165573986,
            "unit": "ratio to reference",
            "extra": "Current: 40.5 ms, materialization and materialized: 6732.47 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.8962765957446809,
            "unit": "ratio to reference",
            "extra": "Current: 168.5 ms, materialized: 188 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.024363913073752505,
            "unit": "ratio to reference",
            "extra": "Current: 168.5 ms, materialization and materialized: 6915.97 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 2.8333333333333335,
            "unit": "ratio to reference",
            "extra": "Current: 17 ms, materialized: 6 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0025245151853173207,
            "unit": "ratio to reference",
            "extra": "Current: 17 ms, materialization and materialized: 6733.97 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 7.662650602409639,
            "unit": "ratio to reference",
            "extra": "Current: 318 ms, materialized: 41.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04697563874160153,
            "unit": "ratio to reference",
            "extra": "Current: 318 ms, materialization and materialized: 6769.47 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "3eb3e7765997080be11faeaae98719119b0a614b",
          "message": "Read a logical source once per query (#79)\n\n* Prototype: read a logical source once per query\n\nEvery SOURCE operation over the same records joins one scan of the query execution, instead of fetching and parsing the data on its own. The scan is found when an operation is evaluated, so that patterns that are only unfolded at run time, such as those of property paths, share it too.\n\n- A query is answered over one version of its data.\n- No reader waits for another one, as a hash join reads one side in full before the other.\n- An error of the data reaches every reader, and one of a reference only the operation that has it.\n- The last reader that leaves closes the data.\n\nKnown limits: all records stay in memory until the query ends, and an EXISTS still reads the data for each solution.\n\n* Share reads through the planned query instead of the resolvers\n\nThe optimized query names all references of a read up front, so the resolvers of the reference formulations stay as they were. A record is freed once every planned operation has read it, so that a union still streams.\n\n* Keep a shared read for the operations that are still to come\n\nAn EXISTS stops at its first solution, which closed the read, so that every solution read the data again. The rest is now read for the later ones. Only the records that an EXISTS reads are kept, and no longer those of the whole query.\n\n* Limit how far a union branch runs ahead, and close a read early again\n\n- A branch with few values kept nearly the whole source in memory for the others. In a union, it now waits for them.\n- A query that stops early closes its sources again, instead of reading the rest for operations that may never come.\n- An operation that is not planned no longer keeps its records.\n- A query is no longer evaluated on records that were read while optimizing it, which lacked the references of its plan.",
          "timestamp": "2026-12-22T11:42:11+01:00",
          "tree_id": "2e507346a60ec86f9833620dda804fc561f41fce",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/3eb3e7765997080be11faeaae98719119b0a614b"
        },
        "date": 1797936848644,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 4.926208651399491,
            "unit": "ratio to reference",
            "extra": "Current: 3872 ms, materialized: 786 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5183786142671342,
            "unit": "ratio to reference",
            "extra": "Current: 3872 ms, materialization and materialized: 7469.44 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 2.437956204379562,
            "unit": "ratio to reference",
            "extra": "Current: 167 ms, materialized: 68.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.024733617671377283,
            "unit": "ratio to reference",
            "extra": "Current: 167 ms, materialization and materialized: 6751.94 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 6.774193548387097,
            "unit": "ratio to reference",
            "extra": "Current: 210 ms, materialized: 31 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.031275858703118206,
            "unit": "ratio to reference",
            "extra": "Current: 210 ms, materialization and materialized: 6714.44 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 7.514285714285714,
            "unit": "ratio to reference",
            "extra": "Current: 131.5 ms, materialized: 17.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.01962410089357527,
            "unit": "ratio to reference",
            "extra": "Current: 131.5 ms, materialization and materialized: 6700.94 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.492957746478873,
            "unit": "ratio to reference",
            "extra": "Current: 372 ms, materialized: 106.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.05478690298147384,
            "unit": "ratio to reference",
            "extra": "Current: 372 ms, materialization and materialized: 6789.94 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 8.818181818181818,
            "unit": "ratio to reference",
            "extra": "Current: 48.5 ms, materialized: 5.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.007250770887085423,
            "unit": "ratio to reference",
            "extra": "Current: 48.5 ms, materialization and materialized: 6688.94 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.806378132118451,
            "unit": "ratio to reference",
            "extra": "Current: 177 ms, materialized: 219.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.02564123386879447,
            "unit": "ratio to reference",
            "extra": "Current: 177 ms, materialization and materialized: 6902.94 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.0714285714285716,
            "unit": "ratio to reference",
            "extra": "Current: 21.5 ms, materialized: 7 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.003213538621111729,
            "unit": "ratio to reference",
            "extra": "Current: 21.5 ms, materialization and materialized: 6690.44 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 5.1441441441441444,
            "unit": "ratio to reference",
            "extra": "Current: 285.5 ms, materialized: 55.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04236568851992389,
            "unit": "ratio to reference",
            "extra": "Current: 285.5 ms, materialization and materialized: 6738.94 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "9dc67a9e8412b87f7c334632fae731c0031255d1",
          "message": "Bump asynciterator to 3.12.1 (#84)\n\nIts wrapped iterators missed a readable event that followed one without items, so the materialization of a source with\nmissing values could stop without giving its quads or an error.",
          "timestamp": "2026-12-22T14:28:07+01:00",
          "tree_id": "da6b630a109bea86fda7deacb8959f75289c18e9",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/9dc67a9e8412b87f7c334632fae731c0031255d1"
        },
        "date": 1797948669300,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 5.0648330058939095,
            "unit": "ratio to reference",
            "extra": "Current: 3867 ms, materialized: 763.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5495315823913346,
            "unit": "ratio to reference",
            "extra": "Current: 3867 ms, materialization and materialized: 7036.9 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 3.0265486725663715,
            "unit": "ratio to reference",
            "extra": "Current: 171 ms, materialized: 56.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.027014635400532613,
            "unit": "ratio to reference",
            "extra": "Current: 171 ms, materialization and materialized: 6329.9 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 8.01639344262295,
            "unit": "ratio to reference",
            "extra": "Current: 244.5 ms, materialized: 30.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.03878550020613756,
            "unit": "ratio to reference",
            "extra": "Current: 244.5 ms, materialization and materialized: 6303.9 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 9.2,
            "unit": "ratio to reference",
            "extra": "Current: 138 ms, materialized: 15 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.02194516121184016,
            "unit": "ratio to reference",
            "extra": "Current: 138 ms, materialization and materialized: 6288.4 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.557213930348259,
            "unit": "ratio to reference",
            "extra": "Current: 357.5 ms, materialized: 100.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.056088089979193,
            "unit": "ratio to reference",
            "extra": "Current: 357.5 ms, materialization and materialized: 6373.9 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 9.444444444444445,
            "unit": "ratio to reference",
            "extra": "Current: 42.5 ms, materialized: 4.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.0067697773331893505,
            "unit": "ratio to reference",
            "extra": "Current: 42.5 ms, materialization and materialized: 6277.9 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.8457831325301205,
            "unit": "ratio to reference",
            "extra": "Current: 175.5 ms, materialized: 207.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.027079563097582176,
            "unit": "ratio to reference",
            "extra": "Current: 175.5 ms, materialization and materialized: 6480.9 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.5454545454545454,
            "unit": "ratio to reference",
            "extra": "Current: 19.5 ms, materialized: 5.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0031056384356824792,
            "unit": "ratio to reference",
            "extra": "Current: 19.5 ms, materialization and materialized: 6278.9 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 6.135922330097087,
            "unit": "ratio to reference",
            "extra": "Current: 316 ms, materialized: 51.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04996124684740936,
            "unit": "ratio to reference",
            "extra": "Current: 316 ms, materialization and materialized: 6324.9 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "747b49aade296cfb9675fc8ca75c3d7d089d8aeb",
          "message": "Measure GTFS-Madrid-Bench q11 in CI (#87)\n\nq11 is the only query of the benchmark with a NOT EXISTS, a feature that no\nmeasured query has yet. As q7, it has a parameter, so it is taken from the\ninstances for the original data.",
          "timestamp": "2026-12-22T17:04:19+01:00",
          "tree_id": "a14573cc09a52238a5dc0b8f58e1cdcdb6dec6dd",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/747b49aade296cfb9675fc8ca75c3d7d089d8aeb"
        },
        "date": 1797957733418,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 5.000881834215168,
            "unit": "ratio to reference",
            "extra": "Current: 2835.5 ms, materialized: 567 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.54588040280477,
            "unit": "ratio to reference",
            "extra": "Current: 2835.5 ms, materialization and materialized: 5194.36 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 2.6530612244897958,
            "unit": "ratio to reference",
            "extra": "Current: 130 ms, materialized: 49 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.02779939222697717,
            "unit": "ratio to reference",
            "extra": "Current: 130 ms, materialization and materialized: 4676.36 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 6.489795918367347,
            "unit": "ratio to reference",
            "extra": "Current: 159 ms, materialized: 24.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.03417986740635852,
            "unit": "ratio to reference",
            "extra": "Current: 159 ms, materialization and materialized: 4651.86 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 8.653846153846153,
            "unit": "ratio to reference",
            "extra": "Current: 112.5 ms, materialized: 13 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.02424380224904254,
            "unit": "ratio to reference",
            "extra": "Current: 112.5 ms, materialization and materialized: 4640.36 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.577639751552795,
            "unit": "ratio to reference",
            "extra": "Current: 288 ms, materialized: 80.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.06117427553427998,
            "unit": "ratio to reference",
            "extra": "Current: 288 ms, materialization and materialized: 4707.86 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 9.11111111111111,
            "unit": "ratio to reference",
            "extra": "Current: 41 ms, materialized: 4.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.008851733239178181,
            "unit": "ratio to reference",
            "extra": "Current: 41 ms, materialization and materialized: 4631.86 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.8653846153846154,
            "unit": "ratio to reference",
            "extra": "Current: 135 ms, materialized: 156 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.028222831924450503,
            "unit": "ratio to reference",
            "extra": "Current: 135 ms, materialization and materialized: 4783.36 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 2.8333333333333335,
            "unit": "ratio to reference",
            "extra": "Current: 17 ms, materialized: 6 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.003669042658188997,
            "unit": "ratio to reference",
            "extra": "Current: 17 ms, materialization and materialized: 4633.36 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 5.7215189873417724,
            "unit": "ratio to reference",
            "extra": "Current: 226 ms, materialized: 39.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04842655243220646,
            "unit": "ratio to reference",
            "extra": "Current: 226 ms, materialization and materialized: 4666.86 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialized",
            "value": 12.91025641025641,
            "unit": "ratio to reference",
            "extra": "Current: 503.5 ms, materialized: 39 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialization and materialized",
            "value": 0.10789991929276764,
            "unit": "ratio to reference",
            "extra": "Current: 503.5 ms, materialization and materialized: 4666.36 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "cb8167ae6ea969326a5a9d962c3f3d165402782e",
          "message": "Keep projected variables that are never bound in scope (#86)\n\n* Keep projected variables that are never bound in scope\n\nA sub-SELECT has every variable it lists in scope, but the binding analysis\ndropped those its pattern does not have in scope. pull-up-extends and\neliminate-redundant-self-joins could therefore place a BIND above such a\nsub-SELECT, which failed with \"Illegal binding to variable\".\n\nA conjunctive query now only reads variables that its input can bind, as\nbeing in scope no longer implies that a joined operand cannot bind them.\n\n* Only join and determine variables that an operand can bind\n\n- A sub-SELECT that lists a variable without binding it no longer keeps an\n  unread bind of another operand, nor a redundant self-join.\n- The reader check of a conjunctive query is the one of #80, so that both merge.\n- The scope of a projection and a grouping share one helper.\n\n* Bind the name of a SERVICE as that of a GRAPH\n\nA SERVICE narrowed the range of its variable name by that of its pattern,\nwhich is empty where a sub-SELECT lists the variable without binding it. Both\nare now the join of the pattern with the binding of the name.\n\n* Share every variable in scope between the operands of a join again\n\nA SERVICE reads the variable of its name from the other operands, also where\nit never binds it, so narrowing those to what an operand can bind is unsound.\n\n* Join the asserted name of a GRAPH or SERVICE wherever its pattern lists it\n\npush-down-assertions bound the name with a BIND above a pattern that has it in\nscope but never binds it, which also is an illegal binding.\n\n* Select the endpoint of a SERVICE that is joined with what binds its name\n\npush-down-assertions left the weak form of an equality on the name above the\nSERVICE, which kept the bind join from binding it, so that the query failed\nwith \"RDF joining failed\". A SERVICE is only evaluated for solutions that bind\nits name, so the weak form now selects the endpoint as the strong one does.\n\n* Leave a SERVICE with a variable name to the join that binds it\n\nSelecting the endpoint from the weak form let an operand choose it where\nvariable targets are not allowed, and queried endpoints that no solution asks\nfor. An operand that reads the variable as the name of a SERVICE now gets no\nweak assertion on it, so the bind join still binds the name.",
          "timestamp": "2026-12-23T11:47:06+01:00",
          "tree_id": "5d31e0a7de98bf78efc30050419b895d236e2495",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/cb8167ae6ea969326a5a9d962c3f3d165402782e"
        },
        "date": 1798023492920,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 4.78050778050778,
            "unit": "ratio to reference",
            "extra": "Current: 2918.5 ms, materialized: 610.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.49739216885365795,
            "unit": "ratio to reference",
            "extra": "Current: 2918.5 ms, materialization and materialized: 5867.6 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 2.463636363636364,
            "unit": "ratio to reference",
            "extra": "Current: 135.5 ms, materialized: 55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.025507786431774673,
            "unit": "ratio to reference",
            "extra": "Current: 135.5 ms, materialization and materialized: 5312.1 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 7.1063829787234045,
            "unit": "ratio to reference",
            "extra": "Current: 167 ms, materialized: 23.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.03162517351676958,
            "unit": "ratio to reference",
            "extra": "Current: 167 ms, materialization and materialized: 5280.6 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 7.6923076923076925,
            "unit": "ratio to reference",
            "extra": "Current: 100 ms, materialized: 13 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.018974959633420385,
            "unit": "ratio to reference",
            "extra": "Current: 100 ms, materialization and materialized: 5270.1 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 2.9844559585492227,
            "unit": "ratio to reference",
            "extra": "Current: 288 ms, materialized: 96.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.05379554226145504,
            "unit": "ratio to reference",
            "extra": "Current: 288 ms, materialization and materialized: 5353.6 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 7.6,
            "unit": "ratio to reference",
            "extra": "Current: 38 ms, materialized: 5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.007221446793612041,
            "unit": "ratio to reference",
            "extra": "Current: 38 ms, materialization and materialized: 5262.1 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.7331606217616581,
            "unit": "ratio to reference",
            "extra": "Current: 141.5 ms, materialized: 193 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.025962809992451374,
            "unit": "ratio to reference",
            "extra": "Current: 141.5 ms, materialization and materialized: 5450.1 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 2.5833333333333335,
            "unit": "ratio to reference",
            "extra": "Current: 15.5 ms, materialized: 6 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.002945030471582383,
            "unit": "ratio to reference",
            "extra": "Current: 15.5 ms, materialization and materialized: 5263.1 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 5.63855421686747,
            "unit": "ratio to reference",
            "extra": "Current: 234 ms, materialized: 41.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04416258033613574,
            "unit": "ratio to reference",
            "extra": "Current: 234 ms, materialization and materialized: 5298.6 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialized",
            "value": 10.806122448979592,
            "unit": "ratio to reference",
            "extra": "Current: 529.5 ms, materialized: 49 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialization and materialized",
            "value": 0.0997907421494937,
            "unit": "ratio to reference",
            "extra": "Current: 529.5 ms, materialization and materialized: 5306.1 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "7b6081dfc9a9aa606983b6bc8bac6cf93d3b1fc4",
          "message": "Share a congruence closure between the assertion pushdown and the self-join elimination (#78)\n\n* Share a congruence closure between the assertion pushdown and the self-join elimination\n\n- Add BindingClusterSet, which groups the variables that an operation\n  binds to the same term: calls on equal arguments are equal, and equal\n  triple terms or templates that split in one way have equal parts.\n- Let TermClusterSet hold term generators as shapes, next to triple\n  terms, and ClusterSet the representative of a group.\n- Read the branches of a join, and the conjunctive queries of the\n  self-join elimination, through it.\n- Assert the value of a template on the reference itself where that is\n  known to be an xsd:string literal, rather than on its STR.\n\n* Make the congruence closure the only store of what a branch binds\n\n- The closure of a branch holds its term types too, so that BranchBindings goes.\n- Rules queue what they entail onto the work list instead of returning it.\n- The equations of a filter are read once, rather than per branch.\n- Operations without solutions are emptied where they are joined with others.\n- sameTermOperands, isOuterVariable, isFilterFalse and createStringValueExpression replace repeated code.\n\n* Assert the literal of the only natural datatype that admits a string value\n\nA filter that requires STR(?v) to be a constant asserts the only term with\nthat string value that ?v may be, and is false if there is none.\nWhat a variable is known to be bound to therefore has words per term kind,\nand is read through every operation that only passes solutions on.\n\nThe JSONPath resolver writes an infinite number as INF, so that every value\nis well-typed.\n\n* Read what an EXISTS pattern binds in the scope of its solution\n\nA BIND of a variable of the solution that an EXISTS is evaluated for does\nnot change its value, so nothing is known of it nor of its copies.\nReading a VALUES in an EXISTS no longer fails for a variable that is bound\nto no term type.\n\nThe self-join elimination maps shared variables by the binds of an operand\nagain, not by its conditions, which its patterns do not read.\n\n* Declare a singular JSONPath query single-valued\n\nA query that only selects by names and indexes, such as `$.name`, selects at\nmost one value of a record, so it is read once, and a constant that it has to\nbe reaches the other operand of a join on it.\n\n* Read what the input of a filter binds in one way\n\n- `=` of two strings is read as sameTerm where the input binds a variable to\n  strings, and a sameTerm that never holds is false, so a condition on a CSV\n  column reaches its source as one on a JSON value does.\n- A constant of a join operand is asserted on the SOURCE of another one too.\n- A union branch without solutions is emptied without join partners as well.\n- What an operation is known to bind is cached per operation, and a branch\n  only gets the term types that a filter or BIND narrows.\n\n* Know nothing of the variables of the solution of an EXISTS\n\nA union branch or OPTIONAL in the pattern that does not bind such a variable\nleaves it its value, whatever another one binds it to, as a BIND of one does.\n\n* Shape the terms of a cluster set by any construction\n\nA TermClusterSet knew the shapes of triple terms and term generators by kind.\nA TermConstruction now says how to construct a term, how to read its parts,\nand when another construction decides the same ones, so that a new kind of\nshape needs no change to the set.\n\n* Update the query plans of GTFS-Madrid-Bench q11\n\n* Give constants unambiguous keys in the binding closure\n\ntermToString writes the IRI \"a\" and the literal \"a\" alike, so the closure took\nthem for one value. The key now has the type and length of each term.\n\n* Key constants with termToUniqueKey of rdf-string\n\nIt is unique for every term, also for the invalid IRIs that an unsafe template\nmay give, unlike termsToCompactString of Comunica.",
          "timestamp": "2026-12-23T16:27:41+01:00",
          "tree_id": "4c918741d6f8c900ffb73781f68cf95aaede00da",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/7b6081dfc9a9aa606983b6bc8bac6cf93d3b1fc4"
        },
        "date": 1798040677425,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 5.4160506863780356,
            "unit": "ratio to reference",
            "extra": "Current: 5129 ms, materialized: 947 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5352508261338478,
            "unit": "ratio to reference",
            "extra": "Current: 5129 ms, materialization and materialized: 9582.42 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 2.9270833333333335,
            "unit": "ratio to reference",
            "extra": "Current: 281 ms, materialized: 96 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.03218261096788195,
            "unit": "ratio to reference",
            "extra": "Current: 281 ms, materialization and materialized: 8731.42 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 8.271428571428572,
            "unit": "ratio to reference",
            "extra": "Current: 289.5 ms, materialized: 35 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.033389373184587706,
            "unit": "ratio to reference",
            "extra": "Current: 289.5 ms, materialization and materialized: 8670.42 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 9,
            "unit": "ratio to reference",
            "extra": "Current: 184.5 ms, materialized: 20.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.02131488382178221,
            "unit": "ratio to reference",
            "extra": "Current: 184.5 ms, materialization and materialized: 8655.92 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.5779467680608366,
            "unit": "ratio to reference",
            "extra": "Current: 470.5 ms, materialized: 131.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.05366763032655305,
            "unit": "ratio to reference",
            "extra": "Current: 470.5 ms, materialization and materialized: 8766.92 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 4.923076923076923,
            "unit": "ratio to reference",
            "extra": "Current: 64 ms, materialized: 13 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.007400192799281179,
            "unit": "ratio to reference",
            "extra": "Current: 64 ms, materialization and materialized: 8648.42 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.7543307086614173,
            "unit": "ratio to reference",
            "extra": "Current: 239.5 ms, materialized: 317.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.026751038890808564,
            "unit": "ratio to reference",
            "extra": "Current: 239.5 ms, materialization and materialized: 8952.92 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 2.85,
            "unit": "ratio to reference",
            "extra": "Current: 28.5 ms, materialized: 10 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0032965418736847205,
            "unit": "ratio to reference",
            "extra": "Current: 28.5 ms, materialization and materialized: 8645.42 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 5.210843373493976,
            "unit": "ratio to reference",
            "extra": "Current: 432.5 ms, materialized: 83 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04960759348069569,
            "unit": "ratio to reference",
            "extra": "Current: 432.5 ms, materialization and materialized: 8718.42 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialized",
            "value": 11.517985611510792,
            "unit": "ratio to reference",
            "extra": "Current: 800.5 ms, materialized: 69.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialization and materialized",
            "value": 0.09195945447157847,
            "unit": "ratio to reference",
            "extra": "Current: 800.5 ms, materialization and materialized: 8704.92 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "1e10e4583e0e63d752d8498cdb17e58b8d600068",
          "message": "Bump asynciterator to 3.12.3 (#89)\n\nIts union and buffered iterators could emit all their items without ending, so\nthat some queries over a store never finished.",
          "timestamp": "2026-12-23T20:23:04+01:00",
          "tree_id": "ac119bf1ece997ed4f2d866f45509ea133634119",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/1e10e4583e0e63d752d8498cdb17e58b8d600068"
        },
        "date": 1798056229770,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 5.148710166919575,
            "unit": "ratio to reference",
            "extra": "Current: 5089.5 ms, materialized: 988.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5407190640456875,
            "unit": "ratio to reference",
            "extra": "Current: 5089.5 ms, materialization and materialized: 9412.47 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 3.0054644808743167,
            "unit": "ratio to reference",
            "extra": "Current: 275 ms, materialized: 91.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.032294179602900125,
            "unit": "ratio to reference",
            "extra": "Current: 275 ms, materialization and materialized: 8515.47 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 8.426470588235293,
            "unit": "ratio to reference",
            "extra": "Current: 286.5 ms, materialized: 34 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.033873390817538485,
            "unit": "ratio to reference",
            "extra": "Current: 286.5 ms, materialization and materialized: 8457.97 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 9.91891891891892,
            "unit": "ratio to reference",
            "extra": "Current: 183.5 ms, materialized: 18.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.02173535459864543,
            "unit": "ratio to reference",
            "extra": "Current: 183.5 ms, materialization and materialized: 8442.47 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.815686274509804,
            "unit": "ratio to reference",
            "extra": "Current: 486.5 ms, materialized: 127.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.056890827792122754,
            "unit": "ratio to reference",
            "extra": "Current: 486.5 ms, materialization and materialized: 8551.47 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 11.166666666666666,
            "unit": "ratio to reference",
            "extra": "Current: 67 ms, materialized: 6 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.007947837173569438,
            "unit": "ratio to reference",
            "extra": "Current: 67 ms, materialization and materialized: 8429.97 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.875,
            "unit": "ratio to reference",
            "extra": "Current: 241.5 ms, materialized: 276 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.0277587280265942,
            "unit": "ratio to reference",
            "extra": "Current: 241.5 ms, materialization and materialized: 8699.97 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 4.428571428571429,
            "unit": "ratio to reference",
            "extra": "Current: 31 ms, materialized: 7 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.00367692132550235,
            "unit": "ratio to reference",
            "extra": "Current: 31 ms, materialization and materialized: 8430.97 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 6.115107913669065,
            "unit": "ratio to reference",
            "extra": "Current: 425 ms, materialized: 69.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.05003846274726853,
            "unit": "ratio to reference",
            "extra": "Current: 425 ms, materialization and materialized: 8493.47 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialized",
            "value": 13.057377049180328,
            "unit": "ratio to reference",
            "extra": "Current: 796.5 ms, materialized: 61 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialization and materialized",
            "value": 0.09387191018797061,
            "unit": "ratio to reference",
            "extra": "Current: 796.5 ms, materialization and materialized: 8484.97 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "cc456457bfc83031eb45f2b1ec7dab9b1434bf22",
          "message": "Bump Comunica to 5.6.2 and Traqula to 1.8.0 (#90)\n\n* Bump Comunica to 5.6.2 and Traqula to 1.8.0\n\n* Drop the workarounds that Traqula 1.8 resolves\n\nTraqula writes a union without operands, and keeps the graphs of a template apart by their term type.\nThe generator and transformers are imported from its packages without a parser.\n\n* Prune the pattern of a SERVICE\n\nIt was kept because SPARQL had no empty union, but Traqula writes one as VALUES without rows. A branch that the\nassertion pushdown emptied was left as a FILTER(FALSE), which made a SERVICE with a variable name fail to join.",
          "timestamp": "2026-12-29T11:13:16+01:00",
          "tree_id": "10c7488f80b796d04da0240170f95359d6a31510",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/cc456457bfc83031eb45f2b1ec7dab9b1434bf22"
        },
        "date": 1798540032713,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 4.618038740920097,
            "unit": "ratio to reference",
            "extra": "Current: 3814.5 ms, materialized: 826 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5373054368645763,
            "unit": "ratio to reference",
            "extra": "Current: 3814.5 ms, materialization and materialized: 7099.31 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 2.7868852459016393,
            "unit": "ratio to reference",
            "extra": "Current: 170 ms, materialized: 61 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.026837949699039396,
            "unit": "ratio to reference",
            "extra": "Current: 170 ms, materialization and materialized: 6334.31 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 7.545454545454546,
            "unit": "ratio to reference",
            "extra": "Current: 207.5 ms, materialized: 27.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.03293225297964879,
            "unit": "ratio to reference",
            "extra": "Current: 207.5 ms, materialization and materialized: 6300.81 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 10.451612903225806,
            "unit": "ratio to reference",
            "extra": "Current: 162 ms, materialized: 15.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.025760024145958276,
            "unit": "ratio to reference",
            "extra": "Current: 162 ms, materialization and materialized: 6288.81 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.124401913875598,
            "unit": "ratio to reference",
            "extra": "Current: 326.5 ms, materialized: 104.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.05119308919524287,
            "unit": "ratio to reference",
            "extra": "Current: 326.5 ms, materialization and materialized: 6377.81 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 10.777777777777779,
            "unit": "ratio to reference",
            "extra": "Current: 48.5 ms, materialized: 4.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.007725619164057228,
            "unit": "ratio to reference",
            "extra": "Current: 48.5 ms, materialization and materialized: 6277.81 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.910025706940874,
            "unit": "ratio to reference",
            "extra": "Current: 177 ms, materialized: 194.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.027366278702504323,
            "unit": "ratio to reference",
            "extra": "Current: 177 ms, materialization and materialized: 6467.81 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.5,
            "unit": "ratio to reference",
            "extra": "Current: 21 ms, materialized: 6 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.003344314373121327,
            "unit": "ratio to reference",
            "extra": "Current: 21 ms, materialization and materialized: 6279.31 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 5.836538461538462,
            "unit": "ratio to reference",
            "extra": "Current: 303.5 ms, materialized: 52 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04798180784569024,
            "unit": "ratio to reference",
            "extra": "Current: 303.5 ms, materialization and materialized: 6325.31 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialized",
            "value": 12.505376344086022,
            "unit": "ratio to reference",
            "extra": "Current: 581.5 ms, materialized: 46.5 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialization and materialized",
            "value": 0.09201220190154834,
            "unit": "ratio to reference",
            "extra": "Current: 581.5 ms, materialization and materialized: 6319.81 ms\nMachine: AMD EPYC 9V74 80-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "a8600cc36f2281d5e78e51e4aaba34045f79fdc9",
          "message": "Map homomorphisms onto the groups of the binding closure (#80)\n\n* Share a congruence closure between the assertion pushdown and the self-join elimination\n\n- Add BindingClusterSet, which groups the variables that an operation\n  binds to the same term: calls on equal arguments are equal, and equal\n  triple terms or templates that split in one way have equal parts.\n- Let TermClusterSet hold term generators as shapes, next to triple\n  terms, and ClusterSet the representative of a group.\n- Read the branches of a join, and the conjunctive queries of the\n  self-join elimination, through it.\n- Assert the value of a template on the reference itself where that is\n  known to be an xsd:string literal, rather than on its STR.\n\n* Make the congruence closure the only store of what a branch binds\n\n- The closure of a branch holds its term types too, so that BranchBindings goes.\n- Rules queue what they entail onto the work list instead of returning it.\n- The equations of a filter are read once, rather than per branch.\n- Operations without solutions are emptied where they are joined with others.\n- sameTermOperands, isOuterVariable, isFilterFalse and createStringValueExpression replace repeated code.\n\n* Assert the literal of the only natural datatype that admits a string value\n\nA filter that requires STR(?v) to be a constant asserts the only term with\nthat string value that ?v may be, and is false if there is none.\nWhat a variable is known to be bound to therefore has words per term kind,\nand is read through every operation that only passes solutions on.\n\nThe JSONPath resolver writes an infinite number as INF, so that every value\nis well-typed.\n\n* Read what an EXISTS pattern binds in the scope of its solution\n\nA BIND of a variable of the solution that an EXISTS is evaluated for does\nnot change its value, so nothing is known of it nor of its copies.\nReading a VALUES in an EXISTS no longer fails for a variable that is bound\nto no term type.\n\nThe self-join elimination maps shared variables by the binds of an operand\nagain, not by its conditions, which its patterns do not read.\n\n* Map homomorphisms onto the groups of the binding closure\n\nThe self-join elimination maps each variable of an operand onto a group of\nthe other operand, instead of onto a term. It no longer needs copies,\nrepresentatives or fixed terms of its own, as the closure tells which\nvalues are equal, by the conditions of the other operand too.\n\nOne thing that a value is known to be is only more precise than another if\nthat is no single term yet, so that the closure of nested constant triple\nterms ends.\n\n* Do not fold the equality of a NaN with itself to true\n\nA NaN equals nothing, so `=` of two identical terms is only true for terms\nwithout one, and of a variable with itself only if it is bound to none.\n\n* Replace a dropped operand by the terms of the groups it maps onto\n\nAn image is a group, which the join reads as the constant it is or as its\nrepresentative among the bound variables. A variable that a replacement\nbind binds can be read as well, but is not certainly bound.\n\n* Declare a singular JSONPath query single-valued\n\nA query that only selects by names and indexes, such as `$.name`, selects at\nmost one value of a record, so it is read once, and a constant that it has to\nbe reaches the other operand of a join on it.\n\n* Read what the input of a filter binds in one way\n\n- `=` of two strings is read as sameTerm where the input binds a variable to\n  strings, and a sameTerm that never holds is false, so a condition on a CSV\n  column reaches its source as one on a JSON value does.\n- A constant of a join operand is asserted on the SOURCE of another one too.\n- A union branch without solutions is emptied without join partners as well.\n- What an operation is known to bind is cached per operation, and a branch\n  only gets the term types that a filter or BIND narrows.\n\n* Know nothing of the variables of the solution of an EXISTS\n\nA union branch or OPTIONAL in the pattern that does not bind such a variable\nleaves it its value, whatever another one binds it to, as a BIND of one does.\n\n* Shape the terms of a cluster set by any construction\n\nA TermClusterSet knew the shapes of triple terms and term generators by kind.\nA TermConstruction now says how to construct a term, how to read its parts,\nand when another construction decides the same ones, so that a new kind of\nshape needs no change to the set.\n\n* Update the query plans of GTFS-Madrid-Bench q11\n\n* Give constants unambiguous keys in the binding closure\n\ntermToString writes the IRI \"a\" and the literal \"a\" alike, so the closure took\nthem for one value. The key now has the type and length of each term.\n\n* Key constants with termToUniqueKey of rdf-string\n\nIt is unique for every term, also for the invalid IRIs that an unsafe template\nmay give, unlike termsToCompactString of Comunica.\n\n* Read the term of a group by one name, and drop needless resolving\n\n- BindingClusterSet overrides termOf, instead of having a knownTermOf next to it\n- creating a group never merges those that exist, so a homomorphism compares\n  them as they are\n- the README lists what a homomorphism maps and when an operand is dropped\n\n* Simplify the homomorphism search, and bound the work of each mapping\n\n- a bind is only mapped once a condition or an accepted mapping reads it, and a\n  new group no longer scans all calls: 0.45 s instead of 3.3 s in a worst case\n- a shape keeps the term that it is known to be, so that termOf is one method\n- the target entails its conditions and what is always true, as one set of\n  groups, and mapping elements onto targets is one function\n\n* Only fold = of terms that equal themselves, and read = of IRIs as sameTerm\n\n- = of an ill-typed literal with itself is an error, so a filter on it dropped\n  an operand that has no solutions\n- where an operand of = is no literal or triple term, it compares terms, so that\n  ?s = ?s2 of two subjects is an assertion now\n\n* Only take a term to equal itself where that is known\n\nIt was the other way around: any term type and any datatype outside XSD that the\ncheck did not name was taken to equal itself.",
          "timestamp": "2026-12-29T23:32:44+01:00",
          "tree_id": "40796b3d53ea496b2e45dd41ac57f42ede2cacc3",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/a8600cc36f2281d5e78e51e4aaba34045f79fdc9"
        },
        "date": 1798584427824,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 5.011063306699447,
            "unit": "ratio to reference",
            "extra": "Current: 4076.5 ms, materialized: 813.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5057888415078775,
            "unit": "ratio to reference",
            "extra": "Current: 4076.5 ms, materialization and materialized: 8059.69 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 2.7518248175182483,
            "unit": "ratio to reference",
            "extra": "Current: 188.5 ms, materialized: 68.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.025770068807504144,
            "unit": "ratio to reference",
            "extra": "Current: 188.5 ms, materialization and materialized: 7314.69 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 7.383333333333334,
            "unit": "ratio to reference",
            "extra": "Current: 221.5 ms, materialized: 30 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.03044176640762657,
            "unit": "ratio to reference",
            "extra": "Current: 221.5 ms, materialization and materialized: 7276.19 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 9.647058823529411,
            "unit": "ratio to reference",
            "extra": "Current: 164 ms, materialized: 17 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.02257961813020211,
            "unit": "ratio to reference",
            "extra": "Current: 164 ms, materialization and materialized: 7263.19 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.304932735426009,
            "unit": "ratio to reference",
            "extra": "Current: 368.5 ms, materialized: 111.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.05008367103802461,
            "unit": "ratio to reference",
            "extra": "Current: 368.5 ms, materialization and materialized: 7357.69 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 9.583333333333334,
            "unit": "ratio to reference",
            "extra": "Current: 57.5 ms, materialized: 6 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.007928642227672754,
            "unit": "ratio to reference",
            "extra": "Current: 57.5 ms, materialization and materialized: 7252.19 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.7618025751072961,
            "unit": "ratio to reference",
            "extra": "Current: 177.5 ms, materialized: 233 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.023732524444149538,
            "unit": "ratio to reference",
            "extra": "Current: 177.5 ms, materialization and materialized: 7479.19 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.5,
            "unit": "ratio to reference",
            "extra": "Current: 24.5 ms, materialized: 7 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0033778252697375844,
            "unit": "ratio to reference",
            "extra": "Current: 24.5 ms, materialization and materialized: 7253.19 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 5.444444444444445,
            "unit": "ratio to reference",
            "extra": "Current: 343 ms, materialized: 63 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04692724058980436,
            "unit": "ratio to reference",
            "extra": "Current: 343 ms, materialization and materialized: 7309.19 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialized",
            "value": 13.25925925925926,
            "unit": "ratio to reference",
            "extra": "Current: 716 ms, materialized: 54 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialization and materialized",
            "value": 0.09807967270519527,
            "unit": "ratio to reference",
            "extra": "Current: 716 ms, materialization and materialized: 7300.19 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "a957732b1a665033b2ca4094e87957585864d59b",
          "message": "Load the quads that a query reads repeatedly from a mapping into a store (#82)\n\n* Bump asynciterator to 3.12.1, as patterns unfolded at run time could hang\n\nA promised iterator of 3.12.0 can miss that its source became readable, after which its reader waits forever. A negated property set over a mapping hung at random, and the shared reads of logical sources wrap a promise too.\n\n* Load the quads that a query reads repeatedly from a mapping into a store\n\nThe steps of a recursive path, the nodes of a graph and the patterns of an EXISTS were unfolded and evaluated anew every time. Their quads are now loaded once into an ordered store while optimizing, which other operations with the same predicates read too. An EXISTS over a mapping also gave wrong answers, as a pattern that is unfolded binds the variables of the outer solution again.\n\n* Load the patterns that a query reads repeatedly, instead of all quads with their predicates\n\n- An EXISTS over `?s a ex:Class` loaded the types of the whole mapping, and a path in one graph the quads of all graphs.\n- The order of the store is hidden from every operation, as a UNION with a merge join over it never ends in Comunica 5.6.1.\n- A path in a named graph keeps its alternatives, which Comunica 5.6.1 prunes if they have no quads in the default graph.\n- The shared reads no longer consider an EXISTS, as its patterns are never unfolded into SOURCE operations anymore.\n- A load that fails stops reading its sources.\n\n* Load all graphs for a dataset clause, and keep the context of a mapping for its store\n\n- A path below a FROM lost its solutions, as Comunica only applies the clause while evaluating.\n- A union default graph in the context of a mapping was ignored for its store.\n- A graph variable no longer matches the default graph if that is the union of all graphs, as for unfolded patterns.\n- Mappings are loaded one after another, so that none keeps loading after another one has failed.\n\n* Update the query plans of GTFS-Madrid-Bench q11\n\n* Load less for a zero-length path in an EXISTS, and drop the workarounds\n\n* A zero-length path in an EXISTS that starts from a node that each solution\n  binds no longer loads all quads.\n* Named graphs are loaded once if the default graph is their union, and a\n  dataset clause applies regardless of the context of the source.\n* The unfolding leaves the patterns of an EXISTS on the view, as Comunica\n  substitutes a solution into them, so it no longer relies on the store.\n* The workarounds for bugs of Comunica are gone. The tests that need their\n  fixes are skipped until these are released.\n\n* Keep credentials on their origin, and survive several failing loads\n\n* The context of the source of a mapping, such as its credentials, no longer\n  reaches logical sources on another origin when a pattern is unfolded while\n  the query is evaluated, or loaded into a store.\n* A stream that is closed after an error no longer emits the errors that come\n  after it, which ended the process.\n* A dataset clause only loads the graphs that it names.\n* Loading stops if the query is aborted.\n* All quads are loaded for a zero-length path in an EXISTS with a filter that\n  Comunica substitutes no solution below.\n* asynciterator 3.12.2 ends unions that read merge joins.\n\n* Declare the RDF/JS types that the materialize actor exports\n\n* Apply dataset clauses before loading and unfolding the patterns of a view\n\n* Each dataset clause now only applies to its own operations, such as in a\n  sequence of updates, and also to the patterns that are unfolded.\n* A pattern is unfolded in the context of its source, so a source can have the\n  union of all graphs as its default graph.\n* Only filters within an EXISTS make its zero-length paths load all quads.\n* A failing bind ends its solutions, instead of failing for each of them.\n\n* Keep the dataset clause of a query while its patterns are unfolded\n\nComunica's optimizers rely on the clause. Without it, queries over several\nsources failed, and paths of alternatives lost solutions. It is now applied to\neach pattern where that is unfolded or loaded.\n\n* The context of a mapping, such as its credentials, does not follow a redirect\n  to another origin.\n* An abort with a reason that is no error no longer hangs the query.\n* A failing bind no longer keeps the streams that read it from ending.\n\n* Give the variables of a pattern that matches no view definition\n\nWithout them, a MINUS or projection over a path of such a predicate gave wrong\nsolutions.\n\n* Load the quads of a view once they are read, and only of the default graph\n\nThe quads were loaded while a query was optimized, also if it was only\nexplained or never read them. The store is now a query source that loads them\nwhen it is read for the first time.\n\nHow Comunica handles graphs is still being settled in its pull request 2119.\nUntil then, named graphs, dataset clauses and a union default graph are only\nunfolded, as before.\n\n* Reject an update of which the data can not be read\n\nComunica reads the bindings of an update while it plans it, and only listens\nfor their errors right after. Bindings that could not be prepared failed in\nbetween, which ended the process.\n\n* Never load the quads of a view while a query is optimized\n\nComunica asked the store if it is empty for the alternatives of a path, and\nwith several sources. It does not do so for a source that is marked as still\nincomplete.\n\nAlso remove the checks for dataset clauses and a union default graph. The\nlatter does not need one, and the former waits for the pull request 2119 of\nComunica.\n\n* Test which quads of a mapping are loaded into a store\n\n* style",
          "timestamp": "2026-12-29T23:35:18+01:00",
          "tree_id": "8dddabef2c9ed0ca18a302c6f3d460f20092f25f",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/a957732b1a665033b2ca4094e87957585864d59b"
        },
        "date": 1798584567883,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 4.8044144696505215,
            "unit": "ratio to reference",
            "extra": "Current: 3918 ms, materialized: 815.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.48460603091977894,
            "unit": "ratio to reference",
            "extra": "Current: 3918 ms, materialization and materialized: 8084.92 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 2.8208955223880596,
            "unit": "ratio to reference",
            "extra": "Current: 189 ms, materialized: 67 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.025761891046154537,
            "unit": "ratio to reference",
            "extra": "Current: 189 ms, materialization and materialized: 7336.42 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 7.762711864406779,
            "unit": "ratio to reference",
            "extra": "Current: 229 ms, materialized: 29.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.03137451351600711,
            "unit": "ratio to reference",
            "extra": "Current: 229 ms, materialization and materialized: 7298.92 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 9.285714285714286,
            "unit": "ratio to reference",
            "extra": "Current: 162.5 ms, materialized: 17.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.022300237360405442,
            "unit": "ratio to reference",
            "extra": "Current: 162.5 ms, materialization and materialized: 7286.92 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.6037735849056602,
            "unit": "ratio to reference",
            "extra": "Current: 382 ms, materialized: 106 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.051793674932391495,
            "unit": "ratio to reference",
            "extra": "Current: 382 ms, materialization and materialized: 7375.42 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 10.583333333333334,
            "unit": "ratio to reference",
            "extra": "Current: 63.5 ms, materialized: 6 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.008728020905670156,
            "unit": "ratio to reference",
            "extra": "Current: 63.5 ms, materialization and materialized: 7275.42 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.7122736418511066,
            "unit": "ratio to reference",
            "extra": "Current: 177 ms, materialized: 248.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.023543752549976284,
            "unit": "ratio to reference",
            "extra": "Current: 177 ms, materialization and materialized: 7517.92 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.6,
            "unit": "ratio to reference",
            "extra": "Current: 27 ms, materialized: 7.5 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.003710362020113,
            "unit": "ratio to reference",
            "extra": "Current: 27 ms, materialization and materialized: 7276.92 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 5.583333333333333,
            "unit": "ratio to reference",
            "extra": "Current: 335 ms, materialized: 60 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04570622143565644,
            "unit": "ratio to reference",
            "extra": "Current: 335 ms, materialization and materialized: 7329.42 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialized",
            "value": 3.3529411764705883,
            "unit": "ratio to reference",
            "extra": "Current: 171 ms, materialized: 51 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialization and materialized",
            "value": 0.023359321977860937,
            "unit": "ratio to reference",
            "extra": "Current: 171 ms, materialization and materialized: 7320.42 ms\nMachine: INTEL(R) XEON(R) PLATINUM 8573C"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "c508d10b0863ca433d0d2c9aa77be29026b7da3a",
          "message": "Bump rdf-isomorphic to 2.1.0 (#91)\n\nIt could consider different graphs isomorphic, as it wrote terms and quads to ambiguous keys. The specification tests\nand the matchers of jest-rdf compare graphs with it.",
          "timestamp": "2026-12-29T23:40:15+01:00",
          "tree_id": "ae4a0c95165ea7f65c75bf913085774e167a4e88",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/c508d10b0863ca433d0d2c9aa77be29026b7da3a"
        },
        "date": 1798584980708,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 5.44043321299639,
            "unit": "ratio to reference",
            "extra": "Current: 3014 ms, materialized: 554 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5827271239239276,
            "unit": "ratio to reference",
            "extra": "Current: 3014 ms, materialization and materialized: 5172.23 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 2.956043956043956,
            "unit": "ratio to reference",
            "extra": "Current: 134.5 ms, materialized: 45.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.028839563238987943,
            "unit": "ratio to reference",
            "extra": "Current: 134.5 ms, materialization and materialized: 4663.73 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 8.119047619047619,
            "unit": "ratio to reference",
            "extra": "Current: 170.5 ms, materialized: 21 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.036751771043596886,
            "unit": "ratio to reference",
            "extra": "Current: 170.5 ms, materialization and materialized: 4639.23 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 9.296296296296296,
            "unit": "ratio to reference",
            "extra": "Current: 125.5 ms, materialized: 13.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.027095694291013425,
            "unit": "ratio to reference",
            "extra": "Current: 125.5 ms, materialization and materialized: 4631.73 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.75177304964539,
            "unit": "ratio to reference",
            "extra": "Current: 264.5 ms, materialized: 70.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.05641183760417829,
            "unit": "ratio to reference",
            "extra": "Current: 264.5 ms, materialization and materialized: 4688.73 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 10,
            "unit": "ratio to reference",
            "extra": "Current: 40 ms, materialized: 4 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.008653827454506012,
            "unit": "ratio to reference",
            "extra": "Current: 40 ms, materialization and materialized: 4622.23 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.8506944444444444,
            "unit": "ratio to reference",
            "extra": "Current: 122.5 ms, materialized: 144 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.025723231165159836,
            "unit": "ratio to reference",
            "extra": "Current: 122.5 ms, materialization and materialized: 4762.23 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.7,
            "unit": "ratio to reference",
            "extra": "Current: 18.5 ms, materialized: 5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0040015294840663,
            "unit": "ratio to reference",
            "extra": "Current: 18.5 ms, materialization and materialized: 4623.23 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 6.445945945945946,
            "unit": "ratio to reference",
            "extra": "Current: 238.5 ms, materialized: 37 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.05123267524392731,
            "unit": "ratio to reference",
            "extra": "Current: 238.5 ms, materialization and materialized: 4655.23 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialized",
            "value": 3.65625,
            "unit": "ratio to reference",
            "extra": "Current: 117 ms, materialized: 32 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialization and materialized",
            "value": 0.02516003389000654,
            "unit": "ratio to reference",
            "extra": "Current: 117 ms, materialization and materialized: 4650.23 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "29139614+renovate[bot]@users.noreply.github.com",
            "name": "renovate[bot]",
            "username": "renovate[bot]"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": false,
          "id": "d551282576173b3ddb717d9b277c228ff812fe96",
          "message": "Update actions/setup-python action to v7",
          "timestamp": "2026-12-30T01:01:48Z",
          "tree_id": "1dfd0d0075a642a1cce6882fa0dd84da976631ff",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/d551282576173b3ddb717d9b277c228ff812fe96"
        },
        "date": 1798611840163,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 5.089276552077989,
            "unit": "ratio to reference",
            "extra": "Current: 4959.5 ms, materialized: 974.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.5269889309036901,
            "unit": "ratio to reference",
            "extra": "Current: 4959.5 ms, materialization and materialized: 9411.01 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 2.935483870967742,
            "unit": "ratio to reference",
            "extra": "Current: 273 ms, materialized: 93 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.03200651438599592,
            "unit": "ratio to reference",
            "extra": "Current: 273 ms, materialization and materialized: 8529.51 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 8.272727272727273,
            "unit": "ratio to reference",
            "extra": "Current: 273 ms, materialized: 33 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.03223325596196385,
            "unit": "ratio to reference",
            "extra": "Current: 273 ms, materialization and materialized: 8469.51 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 8.30232558139535,
            "unit": "ratio to reference",
            "extra": "Current: 178.5 ms, materialized: 21.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.021104246017193212,
            "unit": "ratio to reference",
            "extra": "Current: 178.5 ms, materialization and materialized: 8458.01 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.681274900398406,
            "unit": "ratio to reference",
            "extra": "Current: 462 ms, materialized: 125.5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.053959269530747506,
            "unit": "ratio to reference",
            "extra": "Current: 462 ms, materialization and materialized: 8562.01 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 12.5,
            "unit": "ratio to reference",
            "extra": "Current: 62.5 ms, materialized: 5 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.0074038854762691975,
            "unit": "ratio to reference",
            "extra": "Current: 62.5 ms, materialization and materialized: 8441.51 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.9226415094339623,
            "unit": "ratio to reference",
            "extra": "Current: 244.5 ms, materialized: 265 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.02809855974657231,
            "unit": "ratio to reference",
            "extra": "Current: 244.5 ms, materialization and materialized: 8701.51 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 4.357142857142857,
            "unit": "ratio to reference",
            "extra": "Current: 30.5 ms, materialized: 7 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0036122402847911647,
            "unit": "ratio to reference",
            "extra": "Current: 30.5 ms, materialization and materialized: 8443.51 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 5.985294117647059,
            "unit": "ratio to reference",
            "extra": "Current: 407 ms, materialized: 68 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04785694029781367,
            "unit": "ratio to reference",
            "extra": "Current: 407 ms, materialization and materialized: 8504.51 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialized",
            "value": 3.1031746031746033,
            "unit": "ratio to reference",
            "extra": "Current: 195.5 ms, materialized: 63 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialization and materialized",
            "value": 0.023001316194845484,
            "unit": "ratio to reference",
            "extra": "Current: 195.5 ms, materialization and materialized: 8499.51 ms\nMachine: AMD EPYC 7763 64-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "29139614+renovate[bot]@users.noreply.github.com",
            "name": "renovate[bot]",
            "username": "renovate[bot]"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": false,
          "id": "65137599c3b66f4d5cba446df6d30ea087d3d42a",
          "message": "Update dependency @types/node to v26",
          "timestamp": "2026-12-30T06:08:53Z",
          "tree_id": "b5ec298c73391a65612c6f073e49b2b1c369fd60",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/65137599c3b66f4d5cba446df6d30ea087d3d42a"
        },
        "date": 1798613192080,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 4.3812893081761,
            "unit": "ratio to reference",
            "extra": "Current: 2786.5 ms, materialized: 636 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.48233994120450424,
            "unit": "ratio to reference",
            "extra": "Current: 2786.5 ms, materialization and materialized: 5777.05 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 2.533980582524272,
            "unit": "ratio to reference",
            "extra": "Current: 130.5 ms, materialized: 51.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.02513218014008281,
            "unit": "ratio to reference",
            "extra": "Current: 130.5 ms, materialization and materialized: 5192.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 7.761904761904762,
            "unit": "ratio to reference",
            "extra": "Current: 163 ms, materialized: 21 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.03157662714192093,
            "unit": "ratio to reference",
            "extra": "Current: 163 ms, materialization and materialized: 5162.05 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 7.88,
            "unit": "ratio to reference",
            "extra": "Current: 98.5 ms, materialized: 12.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.01911305363502278,
            "unit": "ratio to reference",
            "extra": "Current: 98.5 ms, materialization and materialized: 5153.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.4319526627218937,
            "unit": "ratio to reference",
            "extra": "Current: 290 ms, materialized: 84.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.05549659369926174,
            "unit": "ratio to reference",
            "extra": "Current: 290 ms, materialization and materialized: 5225.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 9,
            "unit": "ratio to reference",
            "extra": "Current: 40.5 ms, materialized: 4.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.007870884927763024,
            "unit": "ratio to reference",
            "extra": "Current: 40.5 ms, materialization and materialized: 5145.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.7643504531722054,
            "unit": "ratio to reference",
            "extra": "Current: 126.5 ms, materialized: 165.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.023838482014973947,
            "unit": "ratio to reference",
            "extra": "Current: 126.5 ms, materialization and materialized: 5306.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.5454545454545454,
            "unit": "ratio to reference",
            "extra": "Current: 19.5 ms, materialized: 5.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0037889489804927494,
            "unit": "ratio to reference",
            "extra": "Current: 19.5 ms, materialization and materialized: 5146.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 5.448275862068965,
            "unit": "ratio to reference",
            "extra": "Current: 237 ms, materialized: 43.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04571277844797618,
            "unit": "ratio to reference",
            "extra": "Current: 237 ms, materialization and materialized: 5184.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialized",
            "value": 3.278481012658228,
            "unit": "ratio to reference",
            "extra": "Current: 129.5 ms, materialized: 39.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialization and materialized",
            "value": 0.024997365422456858,
            "unit": "ratio to reference",
            "extra": "Current: 129.5 ms, materialization and materialized: 5180.55 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "da098e1abe84aa76a1d97ffff762aeef37b1b2b1",
          "message": "Keep a VALUES in an EXISTS of a variable that the outer solution binds (#93)\n\n* Keep a VALUES in an EXISTS of a variable that the outer solution binds\n\nA column with one term was rewritten into a BIND, which SPARQL does not define\nfor a variable that already has a value. Comunica then dropped the condition.\n\n* Clarify when a column of a VALUES is a bind",
          "timestamp": "2026-12-30T21:11:24+01:00",
          "tree_id": "9b1269bcd6c065edc0fdf2032347299b58d89075",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/da098e1abe84aa76a1d97ffff762aeef37b1b2b1"
        },
        "date": 1798662092559,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 5.22851746931067,
            "unit": "ratio to reference",
            "extra": "Current: 2768.5 ms, materialized: 529.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.521108430296278,
            "unit": "ratio to reference",
            "extra": "Current: 2768.5 ms, materialization and materialized: 5312.71 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 1.632258064516129,
            "unit": "ratio to reference",
            "extra": "Current: 126.5 ms, materialized: 77.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.026024983707033236,
            "unit": "ratio to reference",
            "extra": "Current: 126.5 ms, materialization and materialized: 4860.71 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 6,
            "unit": "ratio to reference",
            "extra": "Current: 162 ms, materialized: 27 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.03367833602313541,
            "unit": "ratio to reference",
            "extra": "Current: 162 ms, materialization and materialized: 4810.21 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 7.733333333333333,
            "unit": "ratio to reference",
            "extra": "Current: 116 ms, materialized: 15 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.02417566254150348,
            "unit": "ratio to reference",
            "extra": "Current: 116 ms, materialization and materialized: 4798.21 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.4155844155844157,
            "unit": "ratio to reference",
            "extra": "Current: 263 ms, materialized: 77 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.054112844726489445,
            "unit": "ratio to reference",
            "extra": "Current: 263 ms, materialization and materialized: 4860.21 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 9.875,
            "unit": "ratio to reference",
            "extra": "Current: 39.5 ms, materialized: 4 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.00825114583171274,
            "unit": "ratio to reference",
            "extra": "Current: 39.5 ms, materialization and materialized: 4787.21 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.8461538461538461,
            "unit": "ratio to reference",
            "extra": "Current: 121 ms, materialized: 143 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.024562473840026505,
            "unit": "ratio to reference",
            "extra": "Current: 121 ms, materialization and materialized: 4926.21 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.272727272727273,
            "unit": "ratio to reference",
            "extra": "Current: 18 ms, materialized: 5.5 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0037588380478352813,
            "unit": "ratio to reference",
            "extra": "Current: 18 ms, materialization and materialized: 4788.71 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 6.486486486486487,
            "unit": "ratio to reference",
            "extra": "Current: 240 ms, materialized: 37 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04979032156634805,
            "unit": "ratio to reference",
            "extra": "Current: 240 ms, materialization and materialized: 4820.21 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialized",
            "value": 3.0789473684210527,
            "unit": "ratio to reference",
            "extra": "Current: 117 ms, materialized: 38 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialization and materialized",
            "value": 0.024267747184694606,
            "unit": "ratio to reference",
            "extra": "Current: 117 ms, materialization and materialized: 4821.21 ms\nMachine: AMD EPYC 9V45 96-Core Processor"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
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
          "id": "167132fa5e4a689e990cdcca6dbdb463265b39f8",
          "message": "Know the terms of the rows of a VALUES (#81)\n\n* Share a congruence closure between the assertion pushdown and the self-join elimination\n\n- Add BindingClusterSet, which groups the variables that an operation\n  binds to the same term: calls on equal arguments are equal, and equal\n  triple terms or templates that split in one way have equal parts.\n- Let TermClusterSet hold term generators as shapes, next to triple\n  terms, and ClusterSet the representative of a group.\n- Read the branches of a join, and the conjunctive queries of the\n  self-join elimination, through it.\n- Assert the value of a template on the reference itself where that is\n  known to be an xsd:string literal, rather than on its STR.\n\n* Make the congruence closure the only store of what a branch binds\n\n- The closure of a branch holds its term types too, so that BranchBindings goes.\n- Rules queue what they entail onto the work list instead of returning it.\n- The equations of a filter are read once, rather than per branch.\n- Operations without solutions are emptied where they are joined with others.\n- sameTermOperands, isOuterVariable, isFilterFalse and createStringValueExpression replace repeated code.\n\n* Assert the literal of the only natural datatype that admits a string value\n\nA filter that requires STR(?v) to be a constant asserts the only term with\nthat string value that ?v may be, and is false if there is none.\nWhat a variable is known to be bound to therefore has words per term kind,\nand is read through every operation that only passes solutions on.\n\nThe JSONPath resolver writes an infinite number as INF, so that every value\nis well-typed.\n\n* Read what an EXISTS pattern binds in the scope of its solution\n\nA BIND of a variable of the solution that an EXISTS is evaluated for does\nnot change its value, so nothing is known of it nor of its copies.\nReading a VALUES in an EXISTS no longer fails for a variable that is bound\nto no term type.\n\nThe self-join elimination maps shared variables by the binds of an operand\nagain, not by its conditions, which its patterns do not read.\n\n* Map homomorphisms onto the groups of the binding closure\n\nThe self-join elimination maps each variable of an operand onto a group of\nthe other operand, instead of onto a term. It no longer needs copies,\nrepresentatives or fixed terms of its own, as the closure tells which\nvalues are equal, by the conditions of the other operand too.\n\nOne thing that a value is known to be is only more precise than another if\nthat is no single term yet, so that the closure of nested constant triple\nterms ends.\n\n* Do not fold the equality of a NaN with itself to true\n\nA NaN equals nothing, so `=` of two identical terms is only true for terms\nwithout one, and of a variable with itself only if it is bound to none.\n\n* Replace a dropped operand by the terms of the groups it maps onto\n\nAn image is a group, which the join reads as the constant it is or as its\nrepresentative among the bound variables. A variable that a replacement\nbind binds can be read as well, but is not certainly bound.\n\n* Know the terms of the rows of a VALUES\n\nThe walk of getKnownBindings reads a VALUES, which only the branches of the\npushdown did, so that a condition over one is decided as well.\n\n* Declare a singular JSONPath query single-valued\n\nA query that only selects by names and indexes, such as `$.name`, selects at\nmost one value of a record, so it is read once, and a constant that it has to\nbe reaches the other operand of a join on it.\n\n* Read what the input of a filter binds in one way\n\n- `=` of two strings is read as sameTerm where the input binds a variable to\n  strings, and a sameTerm that never holds is false, so a condition on a CSV\n  column reaches its source as one on a JSON value does.\n- A constant of a join operand is asserted on the SOURCE of another one too.\n- A union branch without solutions is emptied without join partners as well.\n- What an operation is known to bind is cached per operation, and a branch\n  only gets the term types that a filter or BIND narrows.\n\n* Know nothing of the variables of the solution of an EXISTS\n\nA union branch or OPTIONAL in the pattern that does not bind such a variable\nleaves it its value, whatever another one binds it to, as a BIND of one does.\n\n* Read what a join partner binds as a map\n\nA leaf asserts what each join partner, or the walk of getKnownBindings, says\nof its variables, without a function per partner.\n\n* Shape the terms of a cluster set by any construction\n\nA TermClusterSet knew the shapes of triple terms and term generators by kind.\nA TermConstruction now says how to construct a term, how to read its parts,\nand when another construction decides the same ones, so that a new kind of\nshape needs no change to the set.\n\n* Update the query plans of GTFS-Madrid-Bench q11\n\n* Give constants unambiguous keys in the binding closure\n\ntermToString writes the IRI \"a\" and the literal \"a\" alike, so the closure took\nthem for one value. The key now has the type and length of each term.\n\n* Key constants with termToUniqueKey of rdf-string\n\nIt is unique for every term, also for the invalid IRIs that an unsafe template\nmay give, unlike termsToCompactString of Comunica.\n\n* Read the term of a group by one name, and drop needless resolving\n\n- BindingClusterSet overrides termOf, instead of having a knownTermOf next to it\n- creating a group never merges those that exist, so a homomorphism compares\n  them as they are\n- the README lists what a homomorphism maps and when an operand is dropped\n\n* Simplify the homomorphism search, and bound the work of each mapping\n\n- a bind is only mapped once a condition or an accepted mapping reads it, and a\n  new group no longer scans all calls: 0.45 s instead of 3.3 s in a worst case\n- a shape keeps the term that it is known to be, so that termOf is one method\n- the target entails its conditions and what is always true, as one set of\n  groups, and mapping elements onto targets is one function\n\n* Only fold = of terms that equal themselves, and read = of IRIs as sameTerm\n\n- = of an ill-typed literal with itself is an error, so a filter on it dropped\n  an operand that has no solutions\n- where an operand of = is no literal or triple term, it compares terms, so that\n  ?s = ?s2 of two subjects is an assertion now\n\n* Only take a term to equal itself where that is known\n\nIt was the other way around: any term type and any datatype outside XSD that the\ncheck did not name was taken to equal itself.\n\n* Compare the constants of two known bindings by looking them up\n\n- two VALUES of 5,000 rows were compared pair by pair for any sameTerm of their\n  variables, which took over a second of planning\n- uniting the words of a very large VALUES no longer exceeds the call stack\n- a variable of which nothing is known is left out in one place\n\n* Read the rows of a VALUES as the certainly bound variables do\n\nFor a variable with the name of an inherited property, such as ?constructor, the\ntwo disagreed on which rows bind it, so that a term of some rows was asserted.",
          "timestamp": "2027-01-02T15:40:27+01:00",
          "tree_id": "ea61fc1090835c51b51835f9b02c4ccc76a94fca",
          "url": "https://github.com/comunica/comunica-feature-mapping/commit/167132fa5e4a689e990cdcca6dbdb463265b39f8"
        },
        "date": 1798901488540,
        "tool": "customSmallerIsBetter",
        "benches": [
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialized",
            "value": 4.425548589341693,
            "unit": "ratio to reference",
            "extra": "Current: 2823.5 ms, materialized: 638 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q1 vs materialization and materialized",
            "value": 0.4944263200118375,
            "unit": "ratio to reference",
            "extra": "Current: 2823.5 ms, materialization and materialized: 5710.66 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialized",
            "value": 2.623853211009174,
            "unit": "ratio to reference",
            "extra": "Current: 143 ms, materialized: 54.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q10 vs materialization and materialized",
            "value": 0.02789069081780955,
            "unit": "ratio to reference",
            "extra": "Current: 143 ms, materialization and materialized: 5127.16 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialized",
            "value": 7.413043478260869,
            "unit": "ratio to reference",
            "extra": "Current: 170.5 ms, materialized: 23 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q12 vs materialization and materialized",
            "value": 0.03345985430524812,
            "unit": "ratio to reference",
            "extra": "Current: 170.5 ms, materialization and materialized: 5095.66 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialized",
            "value": 9.814814814814815,
            "unit": "ratio to reference",
            "extra": "Current: 132.5 ms, materialized: 13.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q13 vs materialization and materialized",
            "value": 0.026051093962615544,
            "unit": "ratio to reference",
            "extra": "Current: 132.5 ms, materialization and materialized: 5086.16 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialized",
            "value": 3.303030303030303,
            "unit": "ratio to reference",
            "extra": "Current: 272.5 ms, materialized: 82.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q14 vs materialization and materialized",
            "value": 0.052859671682402846,
            "unit": "ratio to reference",
            "extra": "Current: 272.5 ms, materialization and materialized: 5155.16 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialized",
            "value": 8.8,
            "unit": "ratio to reference",
            "extra": "Current: 44 ms, materialized: 5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q18 vs materialization and materialized",
            "value": 0.008665410970234499,
            "unit": "ratio to reference",
            "extra": "Current: 44 ms, materialization and materialized: 5077.66 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialized",
            "value": 0.6709511568123393,
            "unit": "ratio to reference",
            "extra": "Current: 130.5 ms, materialized: 194.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q3 vs materialization and materialized",
            "value": 0.02477616599827238,
            "unit": "ratio to reference",
            "extra": "Current: 130.5 ms, materialization and materialized: 5267.16 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialized",
            "value": 3.1666666666666665,
            "unit": "ratio to reference",
            "extra": "Current: 19 ms, materialized: 6 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q4 vs materialization and materialized",
            "value": 0.0037411452243996984,
            "unit": "ratio to reference",
            "extra": "Current: 19 ms, materialization and materialized: 5078.66 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialized",
            "value": 5.455555555555556,
            "unit": "ratio to reference",
            "extra": "Current: 245.5 ms, materialized: 45 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q7 vs materialization and materialized",
            "value": 0.04797115460044069,
            "unit": "ratio to reference",
            "extra": "Current: 245.5 ms, materialization and materialized: 5117.66 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialized",
            "value": 3.2289156626506026,
            "unit": "ratio to reference",
            "extra": "Current: 134 ms, materialized: 41.5 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "GTFS-Madrid-Bench - q11 vs materialization and materialized",
            "value": 0.026201767690955315,
            "unit": "ratio to reference",
            "extra": "Current: 134 ms, materialization and materialized: 5114.16 ms\nMachine: Intel(R) Xeon(R) 6975P-C"
          },
          {
            "name": "Omitted instances vs materialized",
            "value": 0,
            "unit": "instances",
            "extra": ""
          }
        ]
      }
    ]
  }
}