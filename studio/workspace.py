"""Isolated Git snapshots. The user's index is never used for writes."""
import contextlib
import hashlib
import os
from pathlib import Path
import subprocess
import tempfile


class StudioError(Exception):
    def __init__(self, code, detail=""):
        self.code, self.detail = code, detail
        super().__init__(code + (" · " + detail if detail else ""))


def git(root, *args, env=None, data=None):
    options = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    options.update(env or {})
    p = subprocess.run(["git", "-c", "core.hooksPath=" + os.devnull, "-c",
                        "core.fsmonitor=false", "-C", str(root), *map(str, args)],
                       input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=options)
    if p.returncode:
        raise StudioError("gitError", p.stderr.decode(errors="replace").strip()[:1600])
    return p.stdout


def project_root(path):
    root = Path(git(path, "rev-parse", "--show-toplevel").decode().strip()).resolve()
    git(root, "rev-parse", "--verify", "HEAD")
    return root


def ref(root):
    return git(root, "rev-parse", "--abbrev-ref", "HEAD").decode().strip()


@contextlib.contextmanager
def snapshot(repo, files, initial, paths=None):
    with tempfile.TemporaryDirectory() as tmp:
        env = {"GIT_INDEX_FILE": str(Path(tmp) / "index"), "GIT_WORK_TREE": str(files),
               "GIT_DIR": str(repo / ".git"), "GIT_LITERAL_PATHSPECS": "1"}
        if paths is None:
            # Respect the source repository's local excludes and its actual tracked set.
            listed = git(files, "ls-files", "-z", "--cached", "--others", "--exclude-standard")
            names = [name for name in listed.split(b"\0") if name and
                     os.path.lexists(files / os.fsdecode(name))]
            git(files, "read-tree", "--empty", env=env)
            if names:
                git(files, "add", "-f", "--pathspec-from-file=-", "--pathspec-file-nul",
                    env=env, data=b"\0".join(names) + b"\0")
        else:
            git(files, "read-tree", initial, env=env)
            # Missing paths absent from the baseline need no index entry.
            names = [p for p in paths if os.path.lexists(files / p) or
                     git(files, "ls-files", "--", p, env=env)]
            if names:
                git(files, "add", "-f", "-A", "--pathspec-from-file=-", "--pathspec-file-nul",
                    env=env, data=b"".join(os.fsencode(p) + b"\0" for p in names))
        yield env


def prepare(source, target):
    source = project_root(source)
    head = git(source, "rev-parse", "HEAD").decode().strip()
    branch = ref(source)
    if git(source, "ls-files", "--unmerged"):
        raise StudioError("unresolved")
    if b"160000 " in git(source, "ls-files", "--stage"):
        raise StudioError("submodules")
    target.parent.mkdir(parents=True, exist_ok=True)
    git(target.parent, "clone", "--quiet", "--local", "--no-hardlinks", "--no-checkout",
        "--", source, target)
    git(target, "remote", "remove", "origin")
    with snapshot(target, source, head) as env:
        tree = git(source, "write-tree", env=env).decode().strip()
    base = git(target, "-c", "user.name=Imece", "-c", "user.email=local@imece.invalid",
               "commit-tree", tree, "-p", head, "-m", "Starting workspace").decode().strip()
    git(target, "checkout", "--quiet", "--detach", base)
    return base, branch, head


def changes(task):
    root, base = Path(task["folder"]), task["base"]
    with snapshot(root, root, "HEAD") as env:
        args = ("diff", "--cached", "--no-ext-diff", "--no-textconv", "--no-renames")
        names = git(root, *args, "--name-only", "-z", base, env=env)
        patch = git(root, *args, "--binary", "--full-index", base, env=env)
    return [os.fsdecode(x) for x in names.split(b"\0") if x], patch


def apply(task, expected=None):
    source, repo = Path(task["project"]), Path(task["folder"])
    paths, patch = changes(task)
    if expected is not None and hashlib.sha256(patch).hexdigest() != expected:
        raise StudioError("reviewAgain")
    if not paths:
        raise StudioError("noChanges")
    if ref(source) != task["branch"] or (task["branch"] == "HEAD" and
            git(source, "rev-parse", "HEAD").decode().strip() != task["head"]):
        raise StudioError("branchChanged")
    if git(source, "ls-files", "--unmerged"):
        raise StudioError("unresolved")
    with snapshot(repo, source, task["base"], paths) as env:
        different = git(source, "diff", "--cached", "--name-only", "-z", task["base"], env=env)
    if different:
        raise StudioError("conflict", ", ".join(os.fsdecode(x) for x in different.split(b"\0") if x))
    git(source, "apply", "--check", "--binary", "--whitespace=nowarn", "-", data=patch)
    git(source, "apply", "--binary", "--whitespace=nowarn", "-", data=patch)
