# GTFS-Madrid-Bench query plans

The physical plans of the GTFS-Madrid-Bench queries that CI measures, without measurements. CI checks that they are up to date, so that a diff shows how a change affects them, see the [README](./README.md).

## q1

Timed out after 60 s, so the plan only holds the operations that started.

```sparql
#Q1: List all shapes. 
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
PREFIX gtfs: <http://vocab.gtfs.org/terms#>
PREFIX geo: <http://www.w3.org/2003/01/geo/wgs84_pos#>
PREFIX dct: <http://purl.org/dc/terms/>
SELECT * WHERE {
	?shape a gtfs:Shape .
	?shape gtfs:shapePoint ?shapePoint .
	?shapePoint geo:lat ?shape_pt_lat .
	?shapePoint geo:long ?shape_pt_lon .
	?shapePoint gtfs:pointSequence ?shape_pt_sequence .
}
```

```text
project (shape,shape_pt_lat,shape_pt_lon,shape_pt_sequence,shapePoint)
  join
    join-inner(multi-smallest)
      join-inner(multi-smallest)
        join-inner(multi-smallest)
          join-inner(hash-undef)
            distinct
              project (shapePoint,shape_pt_lon)
                union
                  extend
                    extend
                      filter
                        project (shapePoint,shape_pt_lon)
                          extend
                            extend
                              mappingsource
                                mappingsource src:0
                  extend
                    extend
                      filter
                        project (shapePoint,shape_pt_lon)
                          extend
                            extend
                              mappingsource
                                mappingsource src:1
            join-inner(hash-undef)
              join-inner(hash-undef)
                distinct
                  project (shapePoint,shape_pt_sequence)
                    extend
                      extend
                        filter
                          project (shapePoint,shape_pt_sequence)
                            extend
                              extend
                                mappingsource
                                  mappingsource src:0
                join-inner(hash-undef)
                  distinct
                    project (shape)
                      extend
                        extend
                          extend
                            filter
                              project (shape)
                                extend
                                  mappingsource
                                    mappingsource src:0
                  distinct
                    project (shape,shapePoint)
                      extend
                        extend
                          filter
                            project (shape,shapePoint)
                              extend
                                join
                                  join-inner(hash-def)
                                    extend
                                      filter
                                        extend
                                          mappingsource
                                            mappingsource src:0
                                    filter
                                      extend
                                        extend
                                          mappingsource
                                            mappingsource src:0
              distinct
                project (shapePoint,shape_pt_lat)
                  union
                    extend
                      extend
                        filter
                          project (shapePoint,shape_pt_lat)
                            extend
                              extend
                                mappingsource
                                  mappingsource src:0
                    extend
                      extend
                        filter
                          project (shapePoint,shape_pt_lat)
                            extend
                              extend
                                mappingsource
                                  mappingsource src:1

sources:
  0: QuerySourceLogicalSource(SHAPES.csv)
  1: QuerySourceLogicalSource(STOPS.csv)
```

## q3

```sparql
#Q3: Find the accessibility information for the stations
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
PREFIX gtfs: <http://vocab.gtfs.org/terms#>
PREFIX geo: <http://www.w3.org/2003/01/geo/wgs84_pos#>
PREFIX dct: <http://purl.org/dc/terms/>
PREFIX gtfsstop: <http://transport.linkeddata.es/madrid/metro/stops/>
SELECT * WHERE {
	?stop a gtfs:Stop . 
    ?stop gtfs:locationType ?location .
	OPTIONAL { ?stop dct:description ?stopDescription . }
	OPTIONAL { 
		?stop geo:lat ?stopLat . 
		?stop geo:long ?stopLong .
	}
	OPTIONAL {?stop gtfs:wheelchairAccessible ?wheelchairAccessible .  }
	FILTER (?location=<http://transport.linkeddata.es/resource/LocationType/2>)
}
```

```text
project (location,stop,stopDescription,stopLat,stopLong,wheelchairAccessible)
  leftjoin
    join-optional(hash-undef-blocking)
      leftjoin
        join-optional(hash-undef-blocking)
          leftjoin
            join-optional(hash-undef-blocking)
              join
                join-inner(hash-undef)
                  filter
                    distinct
                      project (stop,location)
                        extend
                          extend
                            filter
                              project (stop,location)
                                extend
                                  extend
                                    mappingsource
                                      mappingsource src:0
                  distinct
                    project (stop)
                      extend
                        extend
                          extend
                            filter
                              project (stop)
                                extend
                                  mappingsource
                                    mappingsource src:0
              distinct
                project (stop,stopDescription)
                  union
                    extend
                      extend
                        filter
                          project (stop,stopDescription)
                            extend
                              extend
                                mappingsource
                                  mappingsource src:1
                    extend
                      extend
                        filter
                          project (stop,stopDescription)
                            extend
                              extend
                                mappingsource
                                  mappingsource src:0
          join
            join-inner(hash-undef)
              distinct
                project (stop,stopLat)
                  union
                    extend
                      extend
                        filter
                          project (stop,stopLat)
                            extend
                              extend
                                mappingsource
                                  mappingsource src:2
                    extend
                      extend
                        filter
                          project (stop,stopLat)
                            extend
                              extend
                                mappingsource
                                  mappingsource src:0
              distinct
                project (stop,stopLong)
                  union
                    extend
                      extend
                        filter
                          project (stop,stopLong)
                            extend
                              extend
                                mappingsource
                                  mappingsource src:2
                    extend
                      extend
                        filter
                          project (stop,stopLong)
                            extend
                              extend
                                mappingsource
                                  mappingsource src:0
      distinct
        project (stop,wheelchairAccessible)
          union
            extend
              extend
                filter
                  project (stop,wheelchairAccessible)
                    extend
                      extend
                        mappingsource
                          mappingsource src:0
            extend
              extend
                filter
                  project (stop,wheelchairAccessible)
                    extend
                      extend
                        mappingsource
                          mappingsource src:3

sources:
  0: QuerySourceLogicalSource(STOPS.csv)
  1: QuerySourceLogicalSource(ROUTES.csv)
  2: QuerySourceLogicalSource(SHAPES.csv)
  3: QuerySourceLogicalSource(TRIPS.csv)
```

## q4

```sparql
#Q4: List all agencies and their routes. 
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
PREFIX gtfs: <http://vocab.gtfs.org/terms#>
PREFIX geo: <http://www.w3.org/2003/01/geo/wgs84_pos#>
PREFIX dct: <http://purl.org/dc/terms/>
SELECT * WHERE {
	?route a gtfs:Route .
	OPTIONAL { ?route gtfs:shortName ?routeShortName . }
	OPTIONAL { ?route gtfs:longName ?routeLongName . } 
	OPTIONAL { ?route dct:description ?routeDescription . } 
	?route gtfs:agency ?agency .
	?agency a gtfs:Agency .
	?agency foaf:page ?agencyPage .
	?agency foaf:name ?agencyName .
	OPTIONAL { ?agency foaf:phone ?agencyPhone . }
}
```

```text
project (agency,agencyName,agencyPage,agencyPhone,route,routeDescription,routeLongName,routeShortName)
  leftjoin
    join-optional(hash-undef-nonblocking)
      join
        join-inner(multi-smallest)
          join-inner(multi-smallest)
            join-inner(multi-smallest)
              join-inner(hash-undef)
                distinct
                  project (agency,agencyPage)
                    union
                      extend
                        extend
                          filter
                            project (agency,agencyPage)
                              extend
                                extend
                                  mappingsource
                                    mappingsource src:0
                      extend
                        extend
                          filter
                            project (agency,agencyPage)
                              extend
                                extend
                                  mappingsource
                                    mappingsource src:1
                      extend
                        extend
                          filter
                            project (agency,agencyPage)
                              extend
                                extend
                                  mappingsource
                                    mappingsource src:2
                join-inner(hash-undef)
                  join-inner(hash-undef)
                    join-inner(hash-undef)
                      distinct
                        project (route,agency)
                          extend
                            extend
                              filter
                                project (route,agency)
                                  extend
                                    join
                                      join-inner(hash-def)
                                        extend
                                          filter
                                            extend
                                              mappingsource
                                                mappingsource src:3
                                        filter
                                          extend
                                            extend
                                              mappingsource
                                                mappingsource src:0
                      distinct
                        project (agency)
                          extend
                            extend
                              extend
                                filter
                                  project (agency)
                                    extend
                                      mappingsource
                                        mappingsource src:0
                    leftjoin
                      join-optional(hash-undef-blocking)
                        leftjoin
                          join-optional(hash-undef-nonblocking)
                            leftjoin
                              join-optional(hash-undef-blocking)
                                distinct
                                  project (route)
                                    extend
                                      extend
                                        extend
                                          filter
                                            project (route)
                                              extend
                                                mappingsource
                                                  mappingsource src:3
                                distinct
                                  project (route,routeShortName)
                                    union
                                      extend
                                        extend
                                          filter
                                            project (route,routeShortName)
                                              extend
                                                extend
                                                  mappingsource
                                                    mappingsource src:3
                                      extend
                                        extend
                                          filter
                                            project (route,routeShortName)
                                              extend
                                                extend
                                                  mappingsource
                                                    mappingsource src:4
                            distinct
                              project (route,routeLongName)
                                extend
                                  extend
                                    filter
                                      project (route,routeLongName)
                                        extend
                                          extend
                                            mappingsource
                                              mappingsource src:3
                        distinct
                          project (route,routeDescription)
                            union
                              extend
                                extend
                                  filter
                                    project (route,routeDescription)
                                      extend
                                        extend
                                          mappingsource
                                            mappingsource src:3
                              extend
                                extend
                                  filter
                                    project (route,routeDescription)
                                      extend
                                        extend
                                          mappingsource
                                            mappingsource src:2
                  distinct
                    project (agency,agencyName)
                      union
                        extend
                          extend
                            filter
                              project (agency,agencyName)
                                extend
                                  extend
                                    mappingsource
                                      mappingsource src:0
                        extend
                          extend
                            filter
                              project (agency,agencyName)
                                extend
                                  extend
                                    mappingsource
                                      mappingsource src:2
      distinct
        project (agency,agencyPhone)
          extend
            extend
              filter
                project (agency,agencyPhone)
                  extend
                    extend
                      mappingsource
                        mappingsource src:0

sources:
  0: QuerySourceLogicalSource(AGENCY.csv)
  1: QuerySourceLogicalSource(FEED_INFO.csv)
  2: QuerySourceLogicalSource(STOPS.csv)
  3: QuerySourceLogicalSource(ROUTES.csv)
  4: QuerySourceLogicalSource(TRIPS.csv)
```

## q12

```sparql
#Q12: Number of stops that are wheelchair-accessible grouped by route
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
PREFIX gtfs: <http://vocab.gtfs.org/terms#>
PREFIX geo: <http://www.w3.org/2003/01/geo/wgs84_pos#>
PREFIX dct: <http://purl.org/dc/terms/>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
PREFIX gtfsaccessible: <http://transport.linkeddata.es/resource/WheelchairBoardingStatus/>
PREFIX gtfslocation: <http://transport.linkeddata.es/resource/LocationType/>
SELECT ?longName (count(?name) as ?count)
WHERE { 	
	?route a gtfs:Route .
	?route gtfs:longName ?longName .
	?trip a gtfs:Trip .
	?trip gtfs:route ?route .
	?stopTime a gtfs:StopTime .
	?stopTime gtfs:trip ?trip .
	?stopTime gtfs:stop ?stop .
 	?stop a gtfs:Stop .
 	?stop foaf:name  ?name .
 	?stop gtfs:wheelchairAccessible gtfsaccessible:1 .	
} GROUP BY ?longName
```

```text
project (longName,count)
  extend
    group
      join
        join-inner(multi-smallest)
          join-inner(multi-smallest)
            join-inner(multi-smallest)
              join-inner(multi-smallest)
                join-inner(multi-smallest)
                  join-inner(multi-smallest)
                    join-inner(multi-smallest)
                      join-inner(multi-smallest)
                        join-inner(hash-undef)
                          distinct
                            project (stop)
                              union
                                extend
                                  extend
                                    filter
                                      project (stop,view346)
                                        extend
                                          extend
                                            mappingsource
                                              mappingsource src:0
                                extend
                                  extend
                                    filter
                                      project (stop,view461)
                                        extend
                                          extend
                                            mappingsource
                                              mappingsource src:1
                          join-inner(hash-undef)
                            join-inner(hash-undef)
                              join-inner(hash-undef)
                                join-inner(hash-undef)
                                  join-inner(hash-undef)
                                    join-inner(hash-undef)
                                      join-inner(hash-undef)
                                        distinct
                                          project (trip,route)
                                            extend
                                              extend
                                                filter
                                                  project (trip,route)
                                                    extend
                                                      join
                                                        join-inner(hash-def)
                                                          extend
                                                            filter
                                                              extend
                                                                mappingsource
                                                                  mappingsource src:1
                                                          filter
                                                            extend
                                                              extend
                                                                mappingsource
                                                                  mappingsource src:2
                                        join-inner(hash-undef)
                                          distinct
                                            project (route)
                                              extend
                                                extend
                                                  extend
                                                    filter
                                                      project (route)
                                                        extend
                                                          mappingsource
                                                            mappingsource src:2
                                          distinct
                                            project (route,longName)
                                              extend
                                                extend
                                                  filter
                                                    project (route,longName)
                                                      extend
                                                        extend
                                                          mappingsource
                                                            mappingsource src:2
                                      distinct
                                        project (trip)
                                          extend
                                            extend
                                              extend
                                                filter
                                                  project (trip)
                                                    extend
                                                      mappingsource
                                                        mappingsource src:1
                                    distinct
                                      project (stopTime,trip)
                                        union
                                          extend
                                            extend
                                              filter
                                                project (stopTime,trip)
                                                  extend
                                                    join
                                                      join-inner(hash-def)
                                                        extend
                                                          filter
                                                            extend
                                                              mappingsource
                                                                mappingsource src:3
                                                        filter
                                                          extend
                                                            extend
                                                              mappingsource
                                                                mappingsource src:1
                                          extend
                                            extend
                                              filter
                                                project (stopTime,trip)
                                                  extend
                                                    join
                                                      join-inner(hash-def)
                                                        extend
                                                          filter
                                                            extend
                                                              mappingsource
                                                                mappingsource src:4
                                                        filter
                                                          extend
                                                            extend
                                                              mappingsource
                                                                mappingsource src:1
                                  distinct
                                    project (stopTime,stop)
                                      extend
                                        extend
                                          filter
                                            project (stopTime,stop)
                                              extend
                                                join
                                                  join-inner(hash-def)
                                                    extend
                                                      filter
                                                        extend
                                                          mappingsource
                                                            mappingsource src:4
                                                    filter
                                                      extend
                                                        extend
                                                          mappingsource
                                                            mappingsource src:0
                                distinct
                                  project (stop)
                                    extend
                                      extend
                                        extend
                                          filter
                                            project (stop)
                                              extend
                                                mappingsource
                                                  mappingsource src:0
                              distinct
                                project (stop,name)
                                  union
                                    extend
                                      extend
                                        filter
                                          project (stop,name)
                                            extend
                                              extend
                                                mappingsource
                                                  mappingsource src:5
                                    extend
                                      extend
                                        filter
                                          project (stop,name)
                                            extend
                                              extend
                                                mappingsource
                                                  mappingsource src:0
                            distinct
                              project (stopTime)
                                extend
                                  extend
                                    extend
                                      filter
                                        project (stopTime)
                                          extend
                                            mappingsource
                                              mappingsource src:4

sources:
  0: QuerySourceLogicalSource(STOPS.csv)
  1: QuerySourceLogicalSource(TRIPS.csv)
  2: QuerySourceLogicalSource(ROUTES.csv)
  3: QuerySourceLogicalSource(FREQUENCIES.csv)
  4: QuerySourceLogicalSource(STOP_TIMES.csv)
  5: QuerySourceLogicalSource(AGENCY.csv)
```

## q13

```sparql
#Q13: All the accesses of the stations.
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
PREFIX gtfs: <http://vocab.gtfs.org/terms#>
PREFIX geo: <http://www.w3.org/2003/01/geo/wgs84_pos#>
PREFIX dct: <http://purl.org/dc/terms/>
PREFIX gtfslocation: <http://transport.linkeddata.es/resource/LocationType/>
SELECT  * WHERE {     
    ?stop a gtfs:Stop .
    ?stop gtfs:parentStation ?parStation .
    OPTIONAL {?stop foaf:name ?accName} .
    ?stop gtfs:locationType gtfslocation:2 .
    ?parStation a gtfs:Stop .
    ?parStation foaf:name ?name      
}
```

```text
project (accName,name,parStation,stop)
  join
    join-inner(multi-smallest)
      join-inner(multi-smallest)
        join-inner(hash-undef)
          distinct
            project (parStation,name)
              union
                extend
                  extend
                    filter
                      project (parStation,name)
                        extend
                          extend
                            mappingsource
                              mappingsource src:0
                extend
                  extend
                    filter
                      project (parStation,name)
                        extend
                          extend
                            mappingsource
                              mappingsource src:1
          join-inner(hash-undef)
            distinct
              project (parStation)
                extend
                  extend
                    extend
                      filter
                        project (parStation)
                          extend
                            mappingsource
                              mappingsource src:1
            join-inner(hash-undef)
              leftjoin
                join-optional(hash-undef-blocking)
                  join
                    join-inner(hash-undef)
                      distinct
                        project (stop)
                          extend
                            extend
                              extend
                                filter
                                  project (stop)
                                    extend
                                      mappingsource
                                        mappingsource src:1
                      distinct
                        project (stop,parStation)
                          extend
                            extend
                              filter
                                project (stop,parStation)
                                  extend
                                    join
                                      join-inner(hash-def)
                                        extend
                                          filter
                                            extend
                                              mappingsource
                                                mappingsource src:1
                                        filter
                                          extend
                                            extend
                                              mappingsource
                                                mappingsource src:1
                  distinct
                    project (stop,accName)
                      union
                        extend
                          extend
                            filter
                              project (stop,accName)
                                extend
                                  extend
                                    mappingsource
                                      mappingsource src:0
                        extend
                          extend
                            filter
                              project (stop,accName)
                                extend
                                  extend
                                    mappingsource
                                      mappingsource src:1
              distinct
                project (stop)
                  extend
                    extend
                      filter
                        project (stop,view336)
                          extend
                            extend
                              mappingsource
                                mappingsource src:1

sources:
  0: QuerySourceLogicalSource(AGENCY.csv)
  1: QuerySourceLogicalSource(STOPS.csv)
```

## q18

```sparql
#Q18. All routes that have trips on Sunday
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
PREFIX gtfs: <http://vocab.gtfs.org/terms#>
PREFIX geo: <http://www.w3.org/2003/01/geo/wgs84_pos#>
PREFIX dct: <http://purl.org/dc/terms/>
PREFIX schema: <http://schema.org/>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT * WHERE {
	?service a gtfs:Service .
	?service gtfs:serviceRule ?serviceRule .
	?serviceRule a gtfs:CalendarRule .
	?serviceRule gtfs:sunday "true"^^xsd:boolean . 
	?trip gtfs:service ?service .
	?trip gtfs:route ?route  .
	{  ?route gtfs:longName ?longName } 
	UNION
	{  ?route gtfs:shortName ?shortName } 
	.                                             
}
```

```text
project (longName,route,service,serviceRule,shortName,trip)
  join
    join-inner(multi-smallest)
      join-inner(multi-smallest)
        join-inner(multi-smallest)
          join-inner(multi-smallest)
            join-inner(multi-smallest)
              join-inner(hash-undef)
                union
                  distinct
                    project (route,longName)
                      extend
                        extend
                          filter
                            project (route,longName)
                              extend
                                extend
                                  mappingsource
                                    mappingsource src:0
                  distinct
                    project (route,shortName)
                      union
                        extend
                          extend
                            filter
                              project (route,shortName)
                                extend
                                  extend
                                    mappingsource
                                      mappingsource src:0
                        extend
                          extend
                            filter
                              project (route,shortName)
                                extend
                                  extend
                                    mappingsource
                                      mappingsource src:1
                join-inner(hash-undef)
                  join-inner(hash-undef)
                    join-inner(hash-undef)
                      join-inner(hash-undef)
                        join-inner(hash-undef)
                          distinct
                            project (serviceRule)
                              extend
                                extend
                                  extend
                                    filter
                                      project (serviceRule)
                                        extend
                                          mappingsource
                                            mappingsource src:2
                          distinct
                            project (serviceRule)
                              extend
                                extend
                                  filter
                                    project (serviceRule,view86)
                                      extend
                                        extend
                                          mappingsource
                                            mappingsource src:2
                        distinct
                          project (service,serviceRule)
                            union
                              extend
                                extend
                                  filter
                                    project (service,serviceRule)
                                      extend
                                        join
                                          join-inner(hash-def)
                                            extend
                                              filter
                                                extend
                                                  mappingsource
                                                    mappingsource src:2
                                            filter
                                              extend
                                                extend
                                                  mappingsource
                                                    mappingsource src:2
                              extend
                                extend
                                  filter
                                    project (service,serviceRule)
                                      extend
                                        join
                                          join-inner(hash-def)
                                            extend
                                              filter
                                                extend
                                                  mappingsource
                                                    mappingsource src:3
                                            filter
                                              extend
                                                extend
                                                  mappingsource
                                                    mappingsource src:3
                      distinct
                        project (service)
                          union
                            extend
                              extend
                                extend
                                  filter
                                    project (service)
                                      extend
                                        mappingsource
                                          mappingsource src:2
                            extend
                              extend
                                extend
                                  filter
                                    project (service)
                                      extend
                                        mappingsource
                                          mappingsource src:3
                    distinct
                      project (trip,service)
                        union
                          extend
                            extend
                              filter
                                project (trip,service)
                                  extend
                                    join
                                      join-inner(hash-def)
                                        extend
                                          filter
                                            extend
                                              mappingsource
                                                mappingsource src:1
                                        filter
                                          extend
                                            extend
                                              mappingsource
                                                mappingsource src:2
                          extend
                            extend
                              filter
                                project (trip,service)
                                  extend
                                    join
                                      join-inner(hash-def)
                                        extend
                                          filter
                                            extend
                                              mappingsource
                                                mappingsource src:1
                                        filter
                                          extend
                                            extend
                                              mappingsource
                                                mappingsource src:3
                  distinct
                    project (trip,route)
                      extend
                        extend
                          filter
                            project (trip,route)
                              extend
                                join
                                  join-inner(hash-def)
                                    extend
                                      filter
                                        extend
                                          mappingsource
                                            mappingsource src:1
                                    filter
                                      extend
                                        extend
                                          mappingsource
                                            mappingsource src:0

sources:
  0: QuerySourceLogicalSource(ROUTES.csv)
  1: QuerySourceLogicalSource(TRIPS.csv)
  2: QuerySourceLogicalSource(CALENDAR.csv)
  3: QuerySourceLogicalSource(CALENDAR_DATES.csv)
```
