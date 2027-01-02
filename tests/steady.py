#!/usr/bin/env python3
"""Memory, threads and open files of the program stay level under many requests, and closing the page ends it. tests/steady.py <program> [rounds]"""
import place, http.client, os, re, shutil, subprocess, sys, tempfile, time, concurrent.futures as cf
d = tempfile.mkdtemp(prefix='dbs-steady-'); p = subprocess.Popen([sys.argv[1], '--no-window'], stdout=subprocess.PIPE, text=True, env={**os.environ, 'DISPLAY_BOARD_STUDIO_DATA': d})
try:
    m = re.match(r'http://127.0.0.1:(\d+)(/\w+/)', p.stdout.readline()); port, base = int(m[1]), m[2]
    def ask(path, body=None):
        c = http.client.HTTPConnection('127.0.0.1', port, timeout=30); c.request('POST' if body is not None else 'GET', base + path, body); r = c.getresponse(); r.read(); c.close(); return r.status
    def state():
        s = open(f'/proc/{p.pid}/status').read(); return int(re.search(r'VmRSS:\s+(\d+)', s)[1]), int(re.search(r'Threads:\s+(\d+)', s)[1]), len(os.listdir(f'/proc/{p.pid}/fd'))
    ev = http.client.HTTPConnection('127.0.0.1', port, timeout=30); ev.request('GET', base + 'api/events'); er = ev.getresponse(); er.read1(100)
    big = b'{"v":1,"shows":[],"x":"' + b'a' * 300000 + b'"}'; jobs = [('designer.js', None), ('api/save', big), ('api/load', None), ('api/stats', None), ('api/info', None), ('api/till', b'get\nloyverse\n/x'), ('api/screens', b'127.0.0.1')]
    marks = []
    with cf.ThreadPoolExecutor(12) as pool:
        for _ in range(int((sys.argv[2:] or [4])[0])): list(pool.map(lambda i: ask(*jobs[i % 6]), range(6000))); time.sleep(1); marks.append(state())
    print('memory KB, threads, files after each 6000 requests:', marks)
    level = marks[-1][0] - marks[1][0] < 2000 and marks[-1][1] <= marks[0][1] + 1 and marks[-1][2] <= marks[0][2] + 1
    er.close(); ev.close(); t = time.time()
    try: p.wait(25); ended = True
    except subprocess.TimeoutExpired: ended = False
    print(f'ended {time.time() - t:.0f} s after its page closed' if ended else 'STILL RUNNING', '- file "running" gone:', not os.path.exists(d + '/running'))
    good = level and ended and p.returncode == 0; print('steady ok' if good else 'FAILED'); sys.exit(not good)
finally:
    if p.poll() is None: p.kill()
    shutil.rmtree(d)
