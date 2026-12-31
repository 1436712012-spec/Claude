"""Direct phoneme-level control of Kokoro v1.1-zh: explicit pinyin overrides, speaker blending, and the
model's own per-phoneme durations, which later drive subtitles, cuts and picture cues."""
import os,sys,re,warnings,numpy as np,onnxruntime as ort; warnings.filterwarnings('ignore')
S=os.environ.get('FILM_SCRATCH','/tmp/claude-0/s/515785261087/scratchpad'); D=S+'/models/kokoro-multi-lang-v1_1/kokoro-multi-lang-v1_1'
TOK={}
for l in open(D+'/tokens.txt',encoding='utf8'):
    l=l.rstrip('\n')
    if l: k,v=l.rsplit(' ',1); TOK[k if k else ' ']=int(v)
MAP={"b":"ㄅ","p":"ㄆ","m":"ㄇ","f":"ㄈ","d":"ㄉ","t":"ㄊ","n":"ㄋ","l":"ㄌ","g":"ㄍ","k":"ㄎ","h":"ㄏ","j":"ㄐ","q":"ㄑ","x":"ㄒ","zh":"ㄓ","ch":"ㄔ","sh":"ㄕ","r":"ㄖ","z":"ㄗ","c":"ㄘ","s":"ㄙ","a":"ㄚ","o":"ㄛ","e":"ㄜ","ie":"ㄝ","ai":"ㄞ","ei":"ㄟ","ao":"ㄠ","ou":"ㄡ","an":"ㄢ","en":"ㄣ","ang":"ㄤ","eng":"ㄥ","er":"ㄦ","i":"ㄧ","u":"ㄨ","v":"ㄩ","ii":"ㄭ","iii":"十","ve":"月","ia":"压","ian":"言","iang":"阳","iao":"要","in":"阴","ing":"应","iong":"用","iou":"又","ong":"中","ua":"穵","uai":"外","uan":"万","uang":"王","uei":"为","uen":"文","ueng":"瓮","uo":"我","van":"元","vn":"云"}
INV={v:k for k,v in MAP.items()}
def syl(p): # 'chong2' -> zhuyin+tone, using the training front end's conventions
    from pypinyin.contrib.tone_convert import to_initials,to_finals
    t=p[-1]; b=p[:-1]; i=to_initials(b,strict=True) or ''; f=to_finals(b,strict=True,v_to_u=False).replace('ü','v')
    if i in('z','c','s') and f=='i': f='ii'
    if i in('zh','ch','sh','r') and f=='i': f='iii'
    return (MAP[i] if i else '')+MAP[f]+t
_g=None
def phon(text):
    global _g
    if _g is None:
        from misaki import zh; _g=zh.ZHG2P(version='1.1')
    out=''
    for part in re.split(r'(\{[^}]*\})',text):
        if not part: continue
        if part[0]=='{':
            w=part[1:-1].split('|')[1]; z='/'.join(''.join(syl(p) for p in a.split()) for a in w.split('/')); out+=('/' if out and out[-1] not in '/ ,.;:!?' else '')+z+'\1'
        else:
            q=_g(part)[0]; q=q if not out.endswith('\1') or q[:1] in ',.;:!?' else '/'+q; out=out.rstrip('\1')+q
    return re.sub(r'([,.;:!?])(?=[^ ])',r'\1 ',out.replace('\1','').strip())
def pin(ph): # human-readable check
    s=''; 
    for c in ph: s+=INV.get(c,c)
    return s.replace('iii','i').replace('ii','i')
_s=None; _v=None
def style(mix,n):
    global _v
    if _v is None: _v=np.memmap(D+'/voices.bin',np.float32,'r').reshape(103,510,256)
    return sum(w*np.asarray(_v[k,min(n,509)]) for k,w in mix.items()).astype(np.float32)
def synth(ph,mix={67:1.0},speed=.86,threads=2):
    """-> audio (24 kHz float), [(char, start s, end s)]"""
    global _s
    if _s is None:
        o=ort.SessionOptions(); o.intra_op_num_threads=threads; _s=ort.InferenceSession(D+'/model.onnx',o,providers=['CPUExecutionProvider'])
    ids=[TOK[c] for c in ph if c in TOK]; miss=[c for c in ph if c not in TOK]
    if miss: raise ValueError(f'unknown phonemes {miss}')
    a,d=_s.run(None,{'tokens':np.array([[0]+ids+[0]],np.int64),'style':style(mix,len(ids))[None],'speed':np.array([speed],np.float32)}); d=np.asarray(d).ravel(); h=len(a)/d.sum()/24000; e=np.cumsum(d)*h; return np.asarray(a,np.float32),[(c,e[i],e[i+1]) for i,c in enumerate(ph)]

PUN={'，':',','。':'.','？':'?','！':'!','：':':'}
def parse(text):
    """-> [(clause, punctuation, extra gap s, starts a new subtitle card?)]"""
    out=[]; card=True
    for m in re.finditer(r'((?:\{[^}]*\}|[^，。？！：<>^{}])+)([，。？！：])(?:<([\d.]+)>)?(\^?)',text): out.append((m[1],m[2],float(m[3] or 0),card)); card=bool(m[4])
    assert ''.join(re.sub(r'\{([^|]*)\|[^}]*\}',r'\1',c)+p for c,p,_,_ in out)==re.sub(r'<[\d.]+>|\^','',re.sub(r'\{([^|]*)\|[^}]*\}',r'\1',text)),text
    return out
plain=lambda c:re.sub(r'\{([^|]*)\|[^}]*\}',r'\1',c)
def speak(text,mix,speed,low=1.0,threads=2):
    """one take of a line. low>1 deepens the voice (synthesised faster, played slower). -> raw audio, clause list"""
    cl=parse(text); ph=''; rng=[]
    for c,p,g,k in cl:
        q=phon(c); a=len(ph); ph+=q; b=len(ph); ph+=PUN[p]+' '; rng.append((a,b))
    ph=ph.rstrip(); x,d=synth(ph,mix,speed*low,threads)
    if low!=1:
        from scipy.signal import resample; n=int(round(len(x)*low)); pad=2400; x=resample(np.concatenate([np.zeros(pad,np.float32),x,np.zeros(pad,np.float32)]),int(round((len(x)+2*pad)*low)))[int(pad*low):][:n].astype(np.float32); d=[(c,a*low,b*low) for c,a,b in d]
    out=[]
    for (c,p,g,k),(a,b) in zip(cl,rng):
        syl=[]; st=d[a][1]
        for i in range(a,b):
            if d[i][0].isdigit(): syl.append((st,d[i][2])); st=d[i][2]
            elif d[i][0]=='/': st=d[i][2]
        e=d[b][2] if b<len(d) else d[-1][2]; e2=d[b+1][2] if b+1<len(d) else e
        out.append(dict(text=plain(c),pun=p,gap=g,card=k,t0=d[a][1],t1=d[b-1][2],pause=(d[b][1],e2) if b<len(d) else (d[-1][2],d[-1][2]),syl=syl))
    return x,out
