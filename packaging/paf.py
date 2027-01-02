#!/usr/bin/env python3
"""Packs a folder in PortableApps.com Format into its .paf.exe, on Linux: paf.py <folder> <version> <installer> <nsis> <out folder>

<installer> is the unpacked PortableApps.com Installer (its own .paf.exe opens with 7-Zip), <nsis> the /usr of a Linux NSIS.
This is their standard installer and stays that way: their script is used unchanged, without extra pages or own code.
Only PortableApps.comInstallerConfig.nsh comes from here, as their wizard (Windows only) would write it."""
import configparser, os, shutil, subprocess, sys, tempfile, time
from pathlib import Path
folder, version = Path(sys.argv[1]), sys.argv[2]; tool, nsis, out = (Path(p).resolve() for p in sys.argv[3:6])
if not (tool / 'App/installer/PortableApps.comInstaller.nsi').is_file() or not (nsis / 'bin/makensis').is_file():
    sys.exit(f'error: no PortableApps.com Installer in {tool}, or no NSIS in {nsis}')
ini = configparser.ConfigParser(interpolation=None); ini.optionxform = str; ini.read(folder / 'App/AppInfo/appinfo.ini', encoding='utf-8')
d, start = ini['Details'], ini['Control']['Start']; name = f"{d['AppID']}_{version}_{d['Language']}"
config = {
    'PORTABLEAPPNAME': d['Name'], 'PORTABLEAPPNAMEDOUBLEDAMPERSANDS': d['Name'].replace('&', '&&'), 'APPID': d['AppID'],
    'VERSION': ini['Version']['PackageVersion'], 'FILENAME': name, 'REQUIRESADMIN': 'no', 'FINISHPAGERUN': start,
    'CHECKRUNNING': start, 'CLOSENAME': d['Name'], 'ADDONSDIRECTORYPRESERVE': 'NONE',
    'INSTALLERCOMMENTS': 'For additional details, visit PortableApps.com', 'INSTALLERADDITIONALTRADEMARKS': '',
    'INSTALLERLANGUAGE': d['Language'], 'REMOVEAPPDIRECTORY': 'true', 'REMOVEOTHERDIRECTORY': 'true',
}
with tempfile.TemporaryDirectory() as t:
    app = Path(t) / d['AppID']; shutil.copytree(folder, app); src = app / 'Other/Source'
    shutil.copytree(tool / 'App/installer', src, dirs_exist_ok=True)
    for f in ('Header', 'HeaderRTL'): shutil.copy(tool / f'App/default_bits/PortableApps.comInstaller{f}.bmp', src)
    (src / 'PortableApps.comInstallerConfig.nsh').write_text(''.join(f'!define {k} "{v}"\n' for k, v in config.items()), encoding='utf-8-sig')
    (app / 'App/AppInfo/pac_installer_log.ini').write_text('[PortableApps.comInstaller]\nInfo1=Do not delete or modify this file. It may be necessary for this app to function correctly.\n'
        + time.strftime('Run=false\nPackagingDate=%Y-%m-%d\nPackagingTime=%H:%M:%S\n'), newline='\r\n')
    r = subprocess.run([nsis / 'bin/makensis', '-V2', f"-X!addincludedir \"{tool / 'App/nsis/Include'}\"", f"-X!addplugindir /x86-unicode \"{tool / 'App/nsis/Plugins/x86-unicode'}\"",
        'PortableApps.comInstaller.nsi'], cwd=src, env=dict(os.environ, NSISDIR=str(nsis / 'share/nsis')), capture_output=True, text=True)
    if r.returncode: sys.exit(f'error: the .paf.exe could not be made\n{r.stdout[-3000:]}{r.stderr[-1500:]}')
    if r.stdout.strip(): print(r.stdout[-1500:])
    shutil.move(Path(t) / f'{name}.paf.exe', out / f'{name}.paf.exe')
