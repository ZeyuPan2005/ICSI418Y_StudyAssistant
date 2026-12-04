"""Local Windows launcher. No dependency installation, database reset, or bootstrap."""
import argparse
import importlib.util
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
PORTS = (8001, 9000, 5173, 5174, 5175)


def prepare(inherited, ai_file, server_file):
    ai = {k:v for k,v in {**ai_file, **inherited}.items() if v is not None}
    server = {k:v for k,v in {**server_file, **inherited}.items() if v is not None}
    key = inherited.get('AI_INTERNAL_SERVICE_KEY') or ''
    if not key:
        keys = {v for v in (ai_file.get('AI_INTERNAL_SERVICE_KEY'), server_file.get('AI_INTERNAL_SERVICE_KEY')) if v}
        if len(keys) != 1:
            raise ValueError('Configure one matching AI_INTERNAL_SERVICE_KEY in both services, or set it once in this terminal.')
        key = keys.pop()
    if not key.strip() or key == 'replace-with-your-local-key':
        raise ValueError('Replace the internal service key placeholder.')
    ai['AI_INTERNAL_SERVICE_KEY'] = server['AI_INTERNAL_SERVICE_KEY'] = key
    if not ai.get('OPENAI_API_KEY') or ai['OPENAI_API_KEY'] == 'replace-with-your-api-key':
        raise ValueError('Configure OPENAI_API_KEY for text generation.')
    if not server.get('MONGO_URI') or server['MONGO_URI'] == 'replace-with-your-mongodb-uri':
        raise ValueError('Configure MONGO_URI for persistent local mode.')
    ai.setdefault('AUDIO_TRANSCRIPTION_PROVIDER', 'local')
    ai.setdefault('LOCAL_WHISPER_DEVICE', 'auto')
    ai.setdefault('LOCAL_WHISPER_MODEL', 'base')
    ai.setdefault('AI_CONVERSION_TIMEOUT_SECONDS', '180')
    server.setdefault('AI_INTERNAL_TIMEOUT_MS', '190000')
    server.setdefault('AI_INTERNAL_BASE_URL', 'http://127.0.0.1:8001')
    if server['AI_INTERNAL_BASE_URL'] not in ('http://127.0.0.1:8001','http://localhost:8001'):
        raise ValueError('Local launcher requires the AI service on port 8001.')
    if server.get('PORT','9000') != '9000' or server.get('NODE_ENV') == 'production':
        raise ValueError('Local launcher requires Express port 9000 and non-production mode.')
    if any(server.get(f'{role}_PUBLIC_ORIGIN',f'http://localhost:{port}') != f'http://localhost:{port}' for role,port in [('STUDENT',5173),('TEACHER',5174),('ADMIN',5175)]):
        raise ValueError('Local launcher requires localhost origins on ports 5173–5175.')
    import math
    try:
        budget=float(ai['AI_CONVERSION_TIMEOUT_SECONDS']); timeout=float(server['AI_INTERNAL_TIMEOUT_MS']); lease=float(server.get('MATERIAL_PROCESSING_LEASE_MS',str(timeout+20000)))
    except (TypeError, ValueError):
        raise ValueError('Invalid conversion timeout configuration.') from None
    if not all(math.isfinite(v) for v in (budget,timeout,lease)) or not 0 < budget*1000 < timeout < lease:
        raise ValueError('Require Python conversion timeout < Express timeout < processing lease.')
    return ai,server


def free(port):
    for family,host in ((socket.AF_INET,'127.0.0.1'),(socket.AF_INET6,'::1')):
        try:
            with socket.socket(family,socket.SOCK_STREAM) as sock:
                sock.settimeout(.2)
                if sock.connect_ex((host,port)) == 0:
                    return False
        except OSError:
            continue
    return True


def wait_http(process,url,seconds=45):
    until=time.monotonic()+seconds
    while time.monotonic()<until:
        if process.poll() is not None:
            raise RuntimeError('A service exited; inspect its console.')
        try:
            with urllib.request.urlopen(url,timeout=1) as response:
                if response.status==200: return
        except OSError: pass
        time.sleep(.5)
    raise RuntimeError('Service did not become reachable: '+url)


def main():
    parser=argparse.ArgumentParser(); parser.add_argument('--check-only',action='store_true'); args=parser.parse_args()
    if os.name!='nt' or os.environ.get('CONDA_DEFAULT_ENV')!='icsi418y':
        raise ValueError('Use Windows Anaconda Prompt with conda activate icsi418y.')
    from dotenv import dotenv_values
    ai,server=prepare(dict(os.environ),dotenv_values(ROOT/'.env'),dotenv_values(ROOT/'server/.env'))
    sys.path.insert(0,str(ROOT))
    from ai.processors.audio_provider import configuration
    provider,device,*_=configuration(ai)
    if provider=='local':
        for module in ('torch','whisper'):
            if importlib.util.find_spec(module) is None: raise ValueError('Missing local transcription dependency: '+module)
        if device=='cuda':
            import torch
            if not torch.cuda.is_available(): raise ValueError('CUDA requested but unavailable.')
    for name in ('FFMPEG_PATH','FFPROBE_PATH'):
        if not shutil.which(ai.get(name, {'FFMPEG_PATH':'ffmpeg','FFPROBE_PATH':'ffprobe'}[name])): raise ValueError('Missing media executable: '+name)
    node=shutil.which('node')
    vite=ROOT/'client/node_modules/vite/bin/vite.js'
    if not node or not vite.is_file() or not (ROOT/'server/node_modules/express').is_dir(): raise ValueError('Install existing Node dependencies with npm ci in server and client.')
    for port in PORTS:
        if not free(port): raise ValueError(f'Port {port} is already occupied; stop existing services.')
    print('Preflight passed: shared internal key, required config, dependencies and ports. No credentials printed.')
    if args.check_only: return
    # Only pass necessary OS variables to frontend processes; no backend/API credentials.
    frontend={k:v for k,v in os.environ.items() if k.upper() in {'PATH','PATHEXT','SYSTEMROOT','WINDIR','COMSPEC','TEMP','TMP','USERPROFILE','APPDATA','LOCALAPPDATA','HOMEDRIVE','HOMEPATH','PROGRAMFILES','PROGRAMFILES(X86)','PROGRAMDATA','SYSTEMDRIVE','NUMBER_OF_PROCESSORS','OS'}}
    frontend['VITE_API_MODE']='real'
    processes=[]
    try:
        for cmd,cwd,env,url in [([sys.executable,'-m','uvicorn','ai.main:app','--host','127.0.0.1','--port','8001'],ROOT,ai,'http://127.0.0.1:8001/internal/health'),([node,'server.js'],ROOT/'server',server,'http://127.0.0.1:9000/'),* [([node,str(vite),'--config',f'apps/{role}/vite.config.js'],ROOT/'client',frontend,f'http://localhost:{port}/') for role,port in [('student',5173),('teacher',5174),('admin',5175)]]]:
            p=subprocess.Popen(cmd,cwd=cwd,env=env,creationflags=subprocess.CREATE_NEW_CONSOLE); processes.append(p);wait_http(p,url);print('Reachable: '+url,flush=True)
    except (Exception,KeyboardInterrupt):
        # Preserve running processes for diagnosis; never silently kill or reset data.
        print('Startup interrupted. Inspect launched consoles and stop them with Ctrl+C before retrying.',file=sys.stderr);raise
    print('All five services reachable. This does not verify live conversion, login or persistence. Stop each service with Ctrl+C.')


if __name__=='__main__':
    try: main()
    except (ValueError,RuntimeError) as exc: print('Startup stopped: '+str(exc),file=sys.stderr);sys.exit(1)
    except Exception: print('Startup stopped. Check local configuration and service consoles.',file=sys.stderr);sys.exit(1)
