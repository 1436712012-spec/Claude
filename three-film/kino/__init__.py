"""Mesa keeps compiled shaders on disk as machine code. A container can wake up on another processor, where that code is illegal: one cache per processor."""
import hashlib, os

try: _cpu = next(l for l in open('/proc/cpuinfo') if l.startswith(('flags', 'Features')))
except (OSError, StopIteration): _cpu = ''
os.environ.setdefault('MESA_SHADER_CACHE_DIR', os.path.expanduser(f'~/.cache/kino/{hashlib.md5(_cpu.encode()).hexdigest()[:10]}'))
