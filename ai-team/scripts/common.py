import json
import os
import re
import subprocess
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PROTECTED_PREFIXES = (".git/", ".github/", "ai-team/", "migrations/")
PROTECTED_NAMES = {"wrangler.toml", "package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock"}
PATCH_SCHEMA = {
    "type": "object",
    "properties": {"summary": {"type": "string"}, "patch": {"type": "string"}},
    "required": ["summary", "patch"],
    "additionalProperties": False
}


def run(command, *, cwd=ROOT, input_text=None, check=True):
    return subprocess.run(command, cwd=cwd, input=input_text, text=True,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=check)


def api_request(method, url, payload=None):
    token = os.environ.get("GITHUB_TOKEN", "")
    if not token:
        raise RuntimeError("GITHUB_TOKEN is missing.")
    data = None if payload is None else json.dumps(payload).encode()
    request = urllib.request.Request(url, data=data, method=method, headers={
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
        "User-Agent": "wissam-ai-team"
    })
    with urllib.request.urlopen(request, timeout=45) as response:
        raw = response.read().decode("utf-8")
        return json.loads(raw) if raw else {}


def redact_sensitive(value):
    patterns = [
        r"sk-[A-Za-z0-9_-]{20,}",
        r"AIza[0-9A-Za-z_-]{25,}",
        r"gh[pousr]_[A-Za-z0-9_]{20,}",
        r"github_pat_[A-Za-z0-9_]{20,}",
        r"(?i)(authorization\s*:\s*bearer\s+)[A-Za-z0-9._-]{12,}",
        r"(?i)((?:OPENAI|GEMINI|GROQ|ANTHROPIC)_API_KEY\s*[:=]\s*[\"']?)[A-Za-z0-9_./+=-]{8,}",
        r"(?i)((?:api[_-]?key|access[_-]?token|client[_-]?secret|password)\s*[:=]\s*[\"']?)[A-Za-z0-9_./+=-]{12,}"
    ]
    result = value
    for pattern in patterns:
        result = re.sub(pattern, r"\1[REDACTED_SECRET]" if "(" in pattern else "[REDACTED_SECRET]", result)
    return result


def output_text(response):
    chunks = []
    for item in response.get("output", []):
        for part in item.get("content", []):
            if part.get("type") in ("output_text", "text") and part.get("text"):
                chunks.append(part["text"])
    if not chunks:
        raise RuntimeError("OpenAI response did not contain output text.")
    return "\n".join(chunks)


def openai_json(prompt):
    key = os.environ.get("OPENAI_API_KEY")
    if not key:
        raise RuntimeError("Missing OPENAI_API_KEY. Add it in GitHub Actions Secrets.")
    model = os.environ.get("OPENAI_MODEL", "").strip()
    if not model:
        raise RuntimeError("OPENAI_MODEL is missing. Set it to a currently supported model ID in GitHub Actions Variables.")
    payload = {
        "model": model, "input": prompt, "max_output_tokens": 14000, "store": False,
        "text": {"format": {"type": "json_schema", "name": "wissam_patch",
                            "strict": True, "schema": PATCH_SCHEMA}}
    }
    request = urllib.request.Request(
        "https://api.openai.com/v1/responses",
        data=json.dumps(payload).encode(),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
        method="POST"
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            data = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")[:1200]
        raise RuntimeError(f"OpenAI API error {exc.code}: {detail}") from exc
    return json.loads(output_text(data))


def collect_context(limit_files=18, limit_chars=70000):
    allowed = (".html", ".js", ".mjs", ".css", ".json", ".py", ".md", ".toml")
    excluded = (".github/", "ai-team/", "migrations/", "docs/", "node_modules/")
    names = run(["git", "ls-files"]).stdout.splitlines()
    chunks, total = [], 0
    for name in names:
        if name.startswith(excluded) or name in PROTECTED_NAMES or Path(name).name.startswith(".env"):
            continue
        if not name.endswith(allowed):
            continue
        try:
            value = (ROOT / name).read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        if len(value) > 12000:
            value = value[:12000] + "\n[TRUNCATED]"
        if total + len(value) > limit_chars:
            continue
        chunks.append(f"\n--- FILE: {name} ---\n{redact_sensitive(value)}")
        total += len(value)
        if len(chunks) >= limit_files:
            break
    return "\n".join(chunks)


def validate_patch(patch, max_files=10):
    if not patch or len(patch) > 120000:
        raise RuntimeError("Patch is empty or exceeds the 120 KB safety limit.")
    if redact_sensitive(patch) != patch:
        raise RuntimeError("Patch contains a value matching a secret pattern; rejected.")
    if chr(96) * 3 in patch:
        raise RuntimeError("Patch must be raw unified diff, without Markdown fences.")
    paths = []
    for line in patch.splitlines():
        if line.startswith("diff --git "):
            match = re.match(r"diff --git a/(.+) b/(.+)$", line)
            if not match:
                raise RuntimeError("Malformed diff header.")
            old, new = match.groups()
            if old != new:
                raise RuntimeError("Renames are not allowed in automated patches.")
            name = new
            if name.startswith("/") or ".." in Path(name).parts:
                raise RuntimeError("Unsafe file path in patch.")
            if name.startswith(PROTECTED_PREFIXES) or name in PROTECTED_NAMES:
                raise RuntimeError(f"Automated change to protected path is blocked: {name}")
            if Path(name).name.startswith(".env") or name.lower().endswith((".pem", ".key", ".p12", ".pfx")) or "secret" in name.lower() or name.lower() in {".npmrc", ".pypirc", ".netrc"}:
                raise RuntimeError(f"Potential secret/config path is blocked: {name}")
            paths.append(name)
        if line.startswith(("deleted file mode ", "rename from ", "rename to ", "GIT binary patch", "new file mode 120000", "new file mode 100755")) or line == "+++ /dev/null":
            raise RuntimeError("File deletion, rename, or binary patch is not allowed.")
    if not paths or len(set(paths)) > max_files:
        raise RuntimeError("Patch must change between 1 and 10 text files.")
    return sorted(set(paths))


def apply_patch(patch):
    validate_patch(patch)
    run(["git", "apply", "--check", "-"], input_text=patch)
    run(["git", "apply", "-"], input_text=patch)


def git_commit_and_push(branch, message):
    run(["git", "add", "--all"])
    if not run(["git", "status", "--porcelain"]).stdout.strip():
        raise RuntimeError("Patch did not produce any changes.")
    run(["git", "config", "user.name", "wissam-ai-orchestrator"])
    run(["git", "config", "user.email", "actions@users.noreply.github.com"])
    run(["git", "commit", "-m", message])
    run(["git", "push", "origin", f"HEAD:refs/heads/{branch}"])
