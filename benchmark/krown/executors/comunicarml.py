#!/usr/bin/env python3

"""
Comunica materialize-rml as a KROWN executor. KROWN_COMUNICA_VERSION, the short
commit id, selects the image (default 7082dbf, the draft of November).

Added for this benchmark run (not part of the official challenge harness).
Modelled on carml.py. The engine has no CLI; the container runs a small
Node.js runner (images/comunica/run-comunica.js) under a measuring wrapper
(images/common/measure.py) that enforces the 600 s timeout and writes
/data/measure.json (wall time, exit code, peak process-tree memory).
"""

import os
from typing import Optional
from timeout_decorator import timeout, TimeoutError  # type: ignore
from bench_executor.container import Container
from bench_executor.logger import Logger

RUN_TIMEOUT = int(os.environ.get('KROWN_RUN_TIMEOUT', '600'))
TIMEOUT = RUN_TIMEOUT + 120  # backstop; the wrapper kills the engine first
HEAP_MB = 10000


class ComunicaRML(Container):
    """Comunica materialize-rml container for executing RML mappings."""

    def __init__(self, data_path: str, config_path: str, directory: str,
                 verbose: bool):
        self._data_path = os.path.abspath(data_path)
        self._config_path = os.path.abspath(config_path)
        self._logger = Logger(__name__, directory, verbose)
        self._verbose = verbose
        os.umask(0)
        os.makedirs(os.path.join(self._data_path, 'comunicarml'),
                    exist_ok=True)
        version = os.environ.get('KROWN_COMUNICA_VERSION', '7082dbf')
        super().__init__(f'krown/comunica-rml:{version}', 'ComunicaRML',
                         self._logger,
                         volumes=[f'{self._data_path}/comunicarml:/data',
                                  f'{self._data_path}/shared:/data/shared'])

    @property
    def root_mount_directory(self) -> str:
        return __name__.lower()

    @timeout(TIMEOUT)
    def _execute_with_timeout(self, arguments: list) -> bool:
        cmd = (f'python3 /opt/krown/measure.py /data/measure.json '
               f'{RUN_TIMEOUT} -- node --max-old-space-size={HEAP_MB} '
               f'/opt/krown/run-comunica.js {" ".join(arguments)}')
        self._logger.debug(f'Executing Comunica RML: {cmd}')
        return self.run_and_wait_for_exit(cmd)

    def execute(self, arguments: list) -> bool:
        try:
            return self._execute_with_timeout(arguments)
        except TimeoutError:
            self._logger.warning(f'Timeout ({TIMEOUT}s) reached for '
                                 'Comunica RML')
            self.stop()
        return False

    def execute_mapping(self, mapping_file: str, output_file: str,
                        serialization: str,
                        rdb_username: Optional[str] = None,
                        rdb_password: Optional[str] = None,
                        rdb_host: Optional[str] = None,
                        rdb_port: Optional[int] = None,
                        rdb_name: Optional[str] = None,
                        rdb_type: Optional[str] = None) -> bool:
        """Execute a mapping file. The runner writes N-Quads syntax, which is
        N-Triples for triples in the default graph, so both 'ntriples' and
        'nquads' are served by the same writer."""
        if serialization not in ('ntriples', 'nquads'):
            raise NotImplementedError(f'Unsupported serialization: '
                                      f'"{serialization}"')
        arguments = [os.path.join('/data/shared/', mapping_file),
                     os.path.join('/data/shared/', output_file),
                     '/data/shared']
        return self.execute(arguments)
