#!/usr/bin/env python3

"""
Morph-KGC 2.10.0 (latest PyPI release) as a KROWN executor.

Added for this benchmark run (not part of the official challenge harness).
Copy of morphkgc.py (which pins the kgconstruct/morph-kgc:v2.2.0 image)
with a locally built image (images/morphkgc) and the same measuring wrapper
as the other engine. The INI file only sets output_format and output_file,
as in the official morphkgc.py; all other settings are Morph-KGC defaults
(number_of_processes = 2 x CPU count = 8 here, partial-aggregations mapping
partitioning, which removes duplicate triples).

The mapping file in the MorphKGCLatest case tree is the benchmark mapping
with RelativePathSource sources replaced by literal paths
(scripts/convert_for_morphkgc.py); the original is kept next to it as
mapping.rml.original.ttl.
"""

import os
import configparser
from timeout_decorator import timeout, TimeoutError  # type: ignore
from typing import Optional
from bench_executor.container import Container
from bench_executor.logger import Logger

VERSION = '2.10.0'
RUN_TIMEOUT = int(os.environ.get('KROWN_RUN_TIMEOUT', '600'))
TIMEOUT = RUN_TIMEOUT + 120  # backstop; the wrapper kills the engine first


class MorphKGCLatest(Container):
    """Morph-KGC container for executing RML mappings."""
    def __init__(self, data_path: str, config_path: str, directory: str,
                 verbose: bool):
        self._data_path = os.path.abspath(data_path)
        self._config_path = os.path.abspath(config_path)
        self._logger = Logger(__name__, directory, verbose)
        os.umask(0)
        os.makedirs(os.path.join(self._data_path, 'morphkgclatest'),
                    exist_ok=True)
        super().__init__(f'krown/morph-kgc:{VERSION}', 'MorphKGCLatest',
                         self._logger,
                         volumes=[f'{self._data_path}/morphkgclatest:/data',
                                  f'{self._data_path}/shared:/data/shared'])

    @property
    def root_mount_directory(self) -> str:
        return __name__.lower()

    @timeout(TIMEOUT)
    def _execute_with_timeout(self, arguments) -> bool:
        cmd = (f'python3 /opt/krown/measure.py /data/measure.json '
               f'{RUN_TIMEOUT} -- python3 -m morph_kgc '
               '/data/config_morphkgc.ini')
        return self.run_and_wait_for_exit(cmd)

    def execute(self, arguments: list) -> bool:
        try:
            return self._execute_with_timeout(arguments)
        except TimeoutError:
            self._logger.warning(f'Timeout ({TIMEOUT}s) reached for '
                                 'Morph-KGC')
            self.stop()
        return False

    def execute_mapping(self, mapping_file: str, output_file: str,
                        serialization: str,
                        rdb_username: Optional[str] = None,
                        rdb_password: Optional[str] = None,
                        rdb_host: Optional[str] = None,
                        rdb_port: Optional[int] = None,
                        rdb_name: Optional[str] = None,
                        rdb_type: Optional[str] = None,
                        multiple_files: bool = False) -> bool:
        if serialization == 'nquads':
            serialization = 'N-QUADS'
        elif serialization == 'ntriples':
            serialization = 'N-TRIPLES'
        else:
            raise NotImplementedError('Unsupported serialization:'
                                      f'"{serialization}"')
        config = configparser.ConfigParser()
        config['CONFIGURATION'] = {
            'output_format': serialization,
            'output_file': f'/data/shared/{output_file}',
        }
        # Optional: limit the worker processes (used only for the separate
        # one-process runs, MorphKGCLatest1P in scripts/driver.py; unset = default)
        if os.environ.get('KROWN_MORPH_PROCESSES'):
            config['CONFIGURATION']['number_of_processes'] = \
                os.environ['KROWN_MORPH_PROCESSES']
        config['DataSource0'] = {
            'mappings': f'/data/shared/{mapping_file}'
        }
        os.umask(0)
        path = os.path.join(self._data_path, 'morphkgclatest',
                            'config_morphkgc.ini')
        with open(path, 'w') as f:
            config.write(f)
        return self.execute([])
