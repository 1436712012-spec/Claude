"""Does an independent recogniser hear what the script says? Compares toneless pinyin, so homophones do not count as errors."""
import re,sys,json,numpy as np,soundfile as sf,soxr,sherpa_onnx as so
from pypinyin import lazy_pinyin
from narration import lines
import os; S=os.environ.get('FILM_SCRATCH','/tmp/claude-0/s/515785261087/scratchpad'); M=S+'/models/asr/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17'
R=so.OfflineRecognizer.from_sense_voice(model=M+'/model.int8.onnx' if os.path.exists(M+'/model.int8.onnx') else M+'/model.onnx',tokens=M+'/tokens.txt',language='zh',use_itn=False,num_threads=2)
def ed(a,b):
    d=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        p,d[0]=d[0],i
        for j,y in enumerate(b,1): p,d[j]=d[j],min(d[j]+1,d[j-1]+1,p+(x!=y))
    return d[-1]
E=T=0
for i,_,t,_ in lines():
    t=re.sub(r'\{([^|}]*)\|[^}]*\}',r'\1',re.sub(r'<[\d.]+>|\^','',t)); t=''.join(re.findall(r'[\u4e00-\u9fff]',t)); x,sr=sf.read(f'{S}/vo/{i}.wav',dtype='float32'); s=R.create_stream(); s.accept_waveform(16000,soxr.resample(x,sr,16000)); R.decode_stream(s); h=''.join(re.findall(r'[\u4e00-\u9fff]',s.result.text)); a,b=lazy_pinyin(t),lazy_pinyin(h); e=ed(a,b); E+=e; T+=len(a)
    if e: print(i,e,'/',len(a),'\n  ',t,'\n  ',h,flush=True)
print('pinyin error rate %.4f (%d of %d)'%(E/T,E,T))
