#!/usr/bin/env python3
"""Minimal mapping change needed for Morph-KGC 2.10.0.

Morph-KGC 2.10.0 does not resolve RML-IO source descriptions of the form
    rml:source [ a rml:RelativePathSource ; rml:root rml:MappingDirectory ; rml:path "P" ]
(it takes the blank node's identifier as a file name and fails with
FileNotFoundError). This script replaces each such source with the plain
literal  rml:source "P"  which Morph-KGC reads as a file path. P is kept
verbatim (the benchmark uses absolute paths such as /data/shared/data.csv,
valid inside the container). Nothing else in the mapping is changed.

Usage: convert_for_morphkgc.py <in.ttl> <out.ttl>
"""
import sys
from rdflib import Graph, Namespace, Literal, RDF

RML = Namespace('http://w3id.org/rml/')
g = Graph()
g.parse(sys.argv[1], format='turtle')
n = 0
for ls, src in list(g.subject_objects(RML.source)):
    if (src, RDF.type, RML.RelativePathSource) in g:
        path = g.value(src, RML.path)
        root = g.value(src, RML.root)
        assert root in (None, RML.MappingDirectory), root
        g.remove((ls, RML.source, src))
        for t in list(g.triples((src, None, None))):
            g.remove(t)
        g.add((ls, RML.source, Literal(str(path))))
        n += 1
g.serialize(destination=sys.argv[2], format='turtle')
print(f'{sys.argv[1]}: replaced {n} RelativePathSource(s)')
