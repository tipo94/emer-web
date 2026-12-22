"""Create three independently extractable Untasked attachments and verify every file."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import tempfile
root=Path(__file__).resolve().parents[1]
dist=root/'dist'
upload=root/'upload'
upload.mkdir(exist_ok=True)
groups=[('Ember.zip',root,['source_manifest.json','PUBLISH.txt']+[str(p.relative_to(root)) for p in sorted(dist.rglob('*')) if p.is_file() and p.relative_to(dist).parts[0] not in ('stage','trails') and not p.name.startswith('.')]),
        ('Stages.zip',dist/'stage',sorted(p.name for p in (dist/'stage').glob('*.js'))),
        ('Trails.zip',dist/'trails',sorted(p.name for p in (dist/'trails').glob('*.js')))]
with tempfile.TemporaryDirectory() as test:
 test=Path(test)
 for name,folder,paths in groups:
  out=upload/name
  with ZipFile(out,'w',ZIP_DEFLATED,compresslevel=7) as z:
   for item in paths:z.write(folder/item,item)
  assert out.stat().st_size<20*1024**2
  print(name,out.stat().st_size)
  with ZipFile(out) as z:
   assert z.testzip() is None
   z.extractall(test/folder.relative_to(root))
 files=lambda path:{p.relative_to(path) for p in path.rglob('*') if p.is_file() and not p.name.startswith('.')}
 assert files(test/'dist')==files(dist)
 for p in files(dist):assert (test/'dist'/p).read_bytes()==(dist/p).read_bytes()
 print('The extracted site is byte-identical to dist.')
