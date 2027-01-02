"""Where tests write, as packaging/where.sh says: `work`, and `work`/tmp for everything temporary."""
import os, subprocess, tempfile
work = subprocess.run(['bash', '-c', '. "$0" && work_dir', os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/packaging/where.sh'], capture_output=True, text=True, check=True).stdout.strip()
tempfile.tempdir = os.environ['TMPDIR'] = work + '/tmp'; os.makedirs(tempfile.tempdir, exist_ok=True)
