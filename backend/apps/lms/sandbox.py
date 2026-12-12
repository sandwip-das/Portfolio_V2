"""
Isolated Python Scientific Sandbox adapter for LMS Playground & coding evaluations.
- Runs inside an isolated Python subprocess (-I) with empty working directory and scrubbed env.
- Enforces AST whitelist/denylist blocking OS/process/network/filesystem escape primitives.
- Enforces strict execution timeout and captures stdout, stderr, and inline Matplotlib figures.
- Extensible adapter registry prepared for future Fortran / C++ runtimes.
"""

import ast
import base64
import os
import subprocess
import sys
import tempfile
from dataclasses import dataclass

BLOCKED_MODULES = frozenset({
    'os', 'sys', 'subprocess', 'socket', 'shutil', 'pathlib', 'ctypes',
    'importlib', 'urllib', 'http', 'ftplib', 'poplib', 'imaplib', 'smtplib',
    'telnetlib', 'webbrowser', 'multiprocessing', 'threading', 'asyncio', 'pty',
    'fcntl', 'resource', 'signal', 'pickle', 'marshal', 'shelve', 'sqlite3',
})

BLOCKED_BUILTINS = frozenset({'eval', 'exec', 'compile', '__import__', 'open', 'input', 'breakpoint'})
MAX_CODE_CHARS = 12_000
TIMEOUT_SECONDS = 5


@dataclass
class SandboxResult:
    ok: bool
    stdout: str
    stderr: str
    plots: list[str]
    runtime: str


def _validate_python_ast(source: str) -> str | None:
    if len(source) > MAX_CODE_CHARS:
        return f'Code exceeds maximum size of {MAX_CODE_CHARS} characters.'
    try:
        tree = ast.parse(source, mode='exec')
    except SyntaxError as exc:
        return f'SyntaxError on line {exc.lineno}: {exc.msg}'

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root_pkg = alias.name.split('.')[0]
                if root_pkg in BLOCKED_MODULES:
                    return f'Security policy blocks importing restricted module "{root_pkg}".'
        elif isinstance(node, ast.ImportFrom):
            root_pkg = (node.module or '').split('.')[0]
            if root_pkg in BLOCKED_MODULES:
                return f'Security policy blocks importing from restricted module "{root_pkg}".'
        elif isinstance(node, ast.Name) and node.id in BLOCKED_BUILTINS:
            return f'Security policy blocks built-in "{node.id}".'
        elif isinstance(node, ast.Attribute) and node.attr.startswith('__') and node.attr.endswith('__'):
            return f'Security policy blocks dunder attribute "{node.attr}".'
    return None


def run_python_sandbox(code: str) -> SandboxResult:
    """Execute validated learner Python code in a hardened isolated subprocess."""
    violation = _validate_python_ast(code)
    if violation:
        return SandboxResult(ok=False, stdout='', stderr=violation, plots=[], runtime='python3-scientific')

    harness = (
        'import base64, io\n'
        'try:\n'
        '    import matplotlib\n'
        '    matplotlib.use("Agg")\n'
        '    import matplotlib.pyplot as plt\n'
        '    _HAS_PLT = True\n'
        'except Exception:\n'
        '    _HAS_PLT = False\n'
        + code
        + '\n'
        'if _HAS_PLT:\n'
        '    for _fignum in plt.get_fignums():\n'
        '        _buf = io.BytesIO()\n'
        '        plt.figure(_fignum).savefig(_buf, format="png", bbox_inches="tight", dpi=110)\n'
        '        print("__PLOT_B64__:" + base64.b64encode(_buf.getvalue()).decode("ascii"))\n'
        '    plt.close("all")\n'
    )

    with tempfile.TemporaryDirectory(prefix='pv2_sandbox_') as tmp_dir:
        safe_env = {
            'PATH': os.environ.get('PATH', ''),
            'PYTHONIOENCODING': 'utf-8',
            'MPLCONFIGDIR': tmp_dir,
            'HOME': tmp_dir,
        }
        try:
            proc = subprocess.run(
                [sys.executable, '-I', '-c', harness],
                cwd=tmp_dir,
                env=safe_env,
                capture_output=True,
                text=True,
                timeout=TIMEOUT_SECONDS,
            )
        except subprocess.TimeoutExpired:
            return SandboxResult(
                ok=False,
                stdout='',
                stderr=f'Execution timed out after {TIMEOUT_SECONDS} seconds.',
                plots=[],
                runtime='python3-scientific',
            )

    raw_lines = (proc.stdout or '').splitlines()
    stdout_lines = []
    plots = []
    for line in raw_lines:
        if line.startswith('__PLOT_B64__:'):
            plots.append('data:image/png;base64,' + line.split(':', 1)[1])
        else:
            stdout_lines.append(line)

    return SandboxResult(
        ok=(proc.returncode == 0),
        stdout='\n'.join(stdout_lines)[:8000],
        stderr=(proc.stderr or '')[:4000],
        plots=plots[:4],
        runtime='python3-scientific',
    )


SANDBOX_ADAPTERS = {
    'python3-scientific': run_python_sandbox,
}


def execute_sandbox_code(code: str, runtime_identifier: str = 'python3-scientific') -> SandboxResult:
    """Dispatch code execution cleanly to the registered language runtime adapter."""
    adapter = SANDBOX_ADAPTERS.get(runtime_identifier)
    if not adapter:
        return SandboxResult(
            ok=False,
            stdout='',
            stderr=f'Runtime "{runtime_identifier}" is not currently enabled.',
            plots=[],
            runtime=runtime_identifier,
        )
    return adapter(code)
