"""Translate Ember's single-memory, freestanding Clang output to plain static JS.
This intentionally implements only the instructions emitted by the game build.
Reject unknown instructions or module features instead of guessing semantics.
"""
import base64, json, math, struct, sys
from pathlib import Path
class Reader:
 def __init__(self,data): self.data=data; self.i=0
 def byte(self):
  self.i+=1
  return self.data[self.i-1]
 def read(self,n):
  start=self.i;self.i+=n
  return self.data[start:self.i]
 def num(self,signed=False):
  shift=0;v=0
  while True:
   b=self.byte();v|=(b&127)<<shift;shift+=7
   if b<128: return v-(1<<shift) if signed and b&64 else v
 def vector(self):return self.read(self.num())
 def name(self):return self.vector().decode('utf8')
 def constant(self,op=None):
  if op==None:op=self.byte()
  if op==65:return str(self.num(True))
  if op==66:return str(self.num(True))+'n'
  assert op in (67,68),hex(op)
  return json.dumps(struct.unpack('<f' if op==67 else '<d',self.read(4 if op==67 else 8))[0])
def decode(source):
 file=Reader(source)
 assert file.read(8)==b'\0asm\1\0\0\0'
 sections={}
 while file.i<len(source):
  id=file.byte();sections[id]=file.vector()
 return sections
def items(sections,key):
 r=Reader(sections.get(key,b'\0'))
 for i in range(r.num()):yield i,r
 assert r.i==len(r.data),(key,r.i,len(r.data))
def compile_game(source):
 s=decode(source)
 assert not any(k in s for k in [8,9,13]),s.keys()
 types=[];funcs=[];out=['export function simulation(env){','const F=Math.fround,R=Math.sqrt, bits=new DataView(new ArrayBuffer(8));']
 for i,r in items(s,1):
  assert r.byte()==96
  types.append((r.vector(),r.vector()))
 for i,r in items(s,2):
  assert r.name()=='env'
  name=r.name();assert r.byte()==0,name
  funcs.append(types[r.num()])
  out.append('const f%d=env[%s];'%(i,json.dumps(name)))
 nimports=len(funcs)
 for i,r in items(s,3):funcs.append(types[r.num()])
 for i,r in items(s,5):
  assert i==0
  lim=r.num();size=r.num()
  if lim:r.num()
  out.append(f'const buffer=new ArrayBuffer({size}*65536),d=new DataView(buffer),u=new Uint8Array(buffer);')
 for i,r in items(s,6):
  typ=r.byte();mut=r.byte()
  out.append(f'let g{i}={r.constant()};');assert r.byte()==11
 for i,r in items(s,11):
  assert r.num()==0
  offset=r.constant();assert r.byte()==11
  data=base64.b64encode(r.vector()).decode('ascii')
  out.append(f'u.set(Uint8Array.from(atob("{data}"),c=>c.charCodeAt(0)),{offset});')
 for i,r in items(s,10):
  out.extend(function(Reader(r.vector()),i+nimports,funcs))
 out.append('return {memory:{buffer},')
 for i,r in items(s,7):
  name=r.name();kind=r.byte();idx=r.num()
  if kind!=0:continue
  args,res=funcs[idx]
  a=['p'+str(j) for j in range(len(args))]
  cast=[{127:f'({x}|0)',125:f'F({x})',124:f'+{x}',126:f'BigInt({x})'}[typ] for x,typ in zip(a,args)]
  out.append('%s:(%s)=>f%d(%s),'%(json.dumps(name),','.join(a),idx,','.join(cast)))
 out.append('};}')
 return '\n'.join(out)
def function(r,index,funcs):
 args,result=funcs[index]
 locals=[]
 for _ in range(r.num()):
  count=r.num();locals.extend([r.byte()]*count)
 fn='function f%d(%s){'%(index,','.join(f'l{i}' for i in range(len(args))))
 lines=[];n=0;peak=0;label=0;blocks=[];dead=False
 def emit(line):
  if not dead: lines.append(line)
 def pop():
  nonlocal n
  n-=1
  assert n>=0 or dead,(index,r.i,n,op,blocks)
  return f's{n}'
 def push(exp):
  nonlocal n,peak
  emit(f's{n}={exp};');n+=1
  if not dead:peak=max(peak,n)
 def branch(depth):
  if depth==len(blocks):return 'return'+(f' s{n-1}' if result else '')+';'
  kind,num,start,ty,skip=blocks[-1-depth]
  if kind==3:return f'continue b{num};'
  mv=f's{start}=s{n-1};' if ty and start!=n-1 else ''
  return mv+f'break b{num};'
 while r.i<len(r.data):
  op=r.byte()
  if op==0:emit('throw Error("Invalid game state");');dead=True
  elif op==1:pass
  elif op in [2,3,4]:
   ty=r.byte();assert ty in [64,127,126,125,124]
   cond=pop() if op==4 else ''
   blocks.append((op,label,n,int(ty!=64),dead))
   emit(f'b{label}:'+('for(;;){' if op==3 else 'if('+cond+'){' if op==4 else '{'));label+=1
  elif op==5:
   dead=blocks[-1][4];n=blocks[-1][2];emit('}else{')
  elif op==11:
   if not blocks:
    if result:emit(f'return s{n-1};')
    break
   kind,num,start,ty,dead=blocks.pop()
   emit('break;}' if kind==3 else '}')
   n=start+ty;peak=max(n,peak)
  elif op==12:emit(branch(r.num()));dead=True
  elif op==13:emit('if('+pop()+'){'+branch(r.num())+'}')
  elif op==14:
   emit('switch('+pop()+'){')
   for k in range(r.num()):emit(f'case {k}:'+branch(r.num()))
   emit('default:'+branch(r.num())+'}');dead=True
  elif op==15:emit('return '+(pop() if result else '')+';');dead=True
  elif op==16:
   k=r.num();a,b=funcs[k];args2=[pop() for _ in a][::-1]
   expr=f'f{k}('+','.join(args2)+')'
   if b:push('F('+expr+')' if b[0]==125 else expr)
   else:emit(expr+';')
  elif op==26:pop()
  elif op==27:
   c,b,a=pop(),pop(),pop();push(f'{c}?{a}:{b}')
  elif op in [32,35]:push(('l' if op==32 else 'g')+str(r.num()))
  elif op in [33,36,34]:
   dest=('g' if op==36 else 'l')+str(r.num());emit(dest+'='+(f's{n-1}' if op==34 else pop())+';')
  elif 40<=op<=62:
   align=r.num();offset=r.num()
   if op<=53:
    ty=['Int32','BigInt64','Float32','Float64','Int8','Uint8','Int16','Uint16','Int8','Uint8','Int16','Uint16','Int32','Uint32'][op-40]
    expr=f'd.get{ty}({pop()}+{offset},true)'
    push('BigInt('+expr+')' if op>=48 else expr)
   else:
    ty=['Int32','BigInt64','Float32','Float64','Int8','Int16','Int8','Int16','Int32'][op-54]
    val=pop();addr=pop()
    if op>=60:val='Number(BigInt.asIntN(32,'+val+'))'
    emit(f'd.set{ty}({addr}+{offset},{val},true);')
  elif 65<=op<=68:push(r.constant(op))
  elif op in [69,80]:push(f'+(!{pop()})')
  elif 70<=op<=102:
   b,a=pop(),pop()
   if op<91:
    k=(op-70)%11
    if k in (3,5,7,9):
     a,b=[f'({x}>>>0)' if op<80 else f'BigInt.asUintN(64,{x})' for x in (a,b)]
    sign=['===','!==','<','<','>','>','<=','<=','>=','>='][k]
   else:sign=['===','!==','<','>','<=','>='][(op-91)%6]
   push(f'+({a}{sign}{b})')
  elif op==103:push(f'Math.clz32({pop()})')
  elif op==104:push('(x=>x?31-Math.clz32(x&-x):32)('+pop()+')')
  elif 106<=op<=120 or 124<=op<=138:
   b,a=pop(),pop();k=op-106 if op<124 else op-124
   if op>=124:
    if k>=13:
     if k==14:b=f'(-{b})'
     push(f'BigInt.asIntN(64,({a}<<({b}&63n))|(BigInt.asUintN(64,{a})>>((-{b})&63n)))')
     continue
    if k in (4,6,12):a=f'BigInt.asUintN(64,{a})'
    if k>=10:b=f'({b}&63n)'
    if k in (4,6):b=f'BigInt.asUintN(64,{b})'
    sign=['+','-','*','/','/','%','%','&','|','^','<<','>>','>>'][k]
    push(f'BigInt.asIntN(64,{a}{sign}{b})')
   elif k==2:push(f'Math.imul({a},{b})')
   elif k in (13,14):
    if k==14:b=f'(-{b})'
    push(f'({a}<<{b})|({a}>>>-{b})')
   else:
    if k in (4,6):a,b=f'({a}>>>0)',f'({b}>>>0)'
    sign=['+','-','*','/','/','%','%','&','|','^','<<','>>','>>>'][k]
    push(f'({a}{sign}{b})|0')
  elif 139<=op<=166:
   k=(op-139)%14
   if k<7:
    a=pop();f=['Math.abs','-','Math.ceil','Math.floor','Math.trunc','Math.round','R'][k]
    exp=f'{f}({a})'
   else:
    b,a=pop(),pop()
    exp=[f'{a}+{b}',f'{a}-{b}',f'{a}*{b}',f'{a}/{b}',f'Math.min({a},{b})',f'Math.max({a},{b})',f'(1/{b}<0?-Math.abs({a}):Math.abs({a}))'][k-7]
   push('F('+exp+')' if op<153 else exp)
  elif op==167:push('Number(BigInt.asIntN(32,'+pop()+'))')
  elif op in [168,169,170,171]:push(pop()+'|0')
  elif op in [172,173]:push('BigInt('+pop()+('>>>0)' if op==173 else ')'))
  elif 178<=op<=187:
   a=pop()
   if op in [179,184]:a+='>>>0'
   if op in [180,185]:a='Number('+a+')'
   if op in [181,186]:a='Number(BigInt.asUintN(64,'+a+'))'
   push('F('+a+')' if op<183 else a)
  elif op in [188,189,190,191]:
   a=pop();k=op-188;typ=['Float32','Float64','Int32','BigInt64']
   push(f'(bits.set{typ[k]}(0,{a}),bits.get{typ[k^2]}(0))')
  elif op in (192,193):
   shift=24 if op==192 else 16;push(f'({pop()}<<{shift})>>{shift}')
  elif op==252:
   sub=r.num()
   if sub in (0,1,2,3):
    low,high=(0,4294967295) if sub%2 else (-2147483648,2147483647)
    push(f'Math.max({low},Math.min({high},{pop()}))|0')
   elif sub==10:
    assert r.num()==0 and r.num()==0
    size,src,dst=pop(),pop(),pop();emit(f'u.copyWithin({dst},{src},{src}+{size});')
   elif sub==11:
    assert r.num()==0
    size,val,dst=pop(),pop(),pop();emit(f'u.fill({val},{dst},{dst}+{size});')
   else:raise ValueError((op,sub))
  else:raise ValueError(('unhandled instruction',hex(op),index,r.i))
 assert r.i==len(r.data)
 vars=[f'l{j+len(args)}='+('0n' if typ==126 else '0') for j,typ in enumerate(locals)]+[f's{j}' for j in range(peak)]
 return [fn]+(['let '+','.join(vars)+';'] if vars else [])+lines+['}']
if __name__=='__main__':
 Path(sys.argv[2]).write_text(compile_game(Path(sys.argv[1]).read_bytes()))
