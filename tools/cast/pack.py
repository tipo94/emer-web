"""Pack the native Ember cast, keeping every triangle and every named motion clip.

    python3 cast/pack.py path/to/web/cast [Age12 Age20 Guardian ...]

The output can be served as ordinary static binary data. No runtime install,
Node package or external data source is required.
"""
import argparse
import os
from pathlib import Path
import subprocess
import shutil
import tempfile

here = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("destination", type=Path)
parser.add_argument("characters", nargs="*")
parser.add_argument("--forms", type=Path, default=here.parents[2] / "Ember/Content/Forms")
args = parser.parse_args()
args.destination.mkdir(parents=True, exist_ok=True)
files = {}
for src in sorted(args.forms.glob("*")):
    if src.suffix not in (".cast", ".form"):
        continue
    with open(src, "rb") as stream:
        header = stream.read(32)
    if header[:4] == b"AGE1" and (int.from_bytes(header[20:24], "little") > 1 or src.stem in ("RinShade", "HayateMantle", "MonkeyMantle12", "MonkeyMantle20")):
        files[src.stem] = src
files["Father"] = None
requested = list(dict.fromkeys(args.characters or files))
missing = [x for x in requested if x not in files]
if missing:
    raise SystemExit("Unknown character names: " + ", ".join(missing))
with tempfile.TemporaryDirectory(prefix="ember-cast-") as temp:
    exe = Path(temp) / "pack"
    if "Father" in requested:
        subprocess.run(["node", str(here / "father.mjs"), str(args.forms.parents[1]), temp],check=True)
        shutil.copyfile(args.forms / "Father.kit", Path(temp)/"Father.kit")
        files["Father"] = Path(temp)/"Father.form"
    subprocess.run([os.environ.get("CXX", "c++"), "-std=c++17", "-O3",
                    str(here / "pack.cpp"), "-I", str(args.forms.parents[1] / "Source/Ember"), "-lz", "-o", str(exe)], check=True)
    subprocess.run([str(exe), str(args.destination), *(str(files[k]) for k in requested)], check=True)
print(f"Packed {len(requested)} characters, {sum((args.destination / (k+'.bin')).stat().st_size for k in requested) / 2**20:.2f} MiB")
