"""The jobs' tests. They write to a folder of their own: this is loaded before any of the jobs, which take
the folders they write to as they are loaded.

    python3 -m unittest discover -s backend/tests -t backend
"""

import atexit
import os
import shutil
import tempfile

TOP = tempfile.mkdtemp(prefix="magshelper-tests-")
atexit.register(shutil.rmtree, TOP, ignore_errors=True)
os.environ["MAGSHELPER_HELD"] = os.path.join(TOP, "held")
os.environ["MAGSHELPER_DATA"] = os.path.join(TOP, "data")
