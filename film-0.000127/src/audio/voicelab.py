"""TTS engines + objective judges (DNSMOS quality, SenseVoice read-back, pitch statistics)."""
import os,sys,numpy as np,sherpa_onnx as so,onnxruntime as ort,re,soundfile as sf
from scipy.signal import resample_poly
S=os.environ.get('FILM_SCRATCH','/tmp/claude-0/s/515785261087/scratchpad'); M=S+'/models'
def kokoro(threads=1,speed=1.0):
    d=f'{M}/kokoro-multi-lang-v1_1/kokoro-multi-lang-v1_1'
    c=so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=so.OfflineTtsKokoroModelConfig(model=d+'/model.onnx',voices=d+'/voices.bin',tokens=d+'/tokens.txt',data_dir=d+'/espeak-ng-data',dict_dir=d+'/dict',lexicon=f'{d}/lexicon-us-en.txt,{d}/lexicon-zh.txt'),num_threads=threads),rule_fsts=f'{d}/phone-zh.fst,{d}/date-zh.fst,{d}/number-zh.fst')
    return so.OfflineTts(c)
def asr(threads=1):
    d=f'{M}/asr/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17'; m=d+'/model.int8.onnx'
    return so.OfflineRecognizer.from_sense_voice(model=m if os.path.exists(m) else d+'/model.onnx',tokens=d+'/tokens.txt',num_threads=threads,use_itn=False,language='zh')
def read(rec,x,sr):
    s=rec.create_stream(); s.accept_waveform(sr,x.astype(np.float32)); rec.decode_stream(s); return s.result.text
han=lambda t:re.sub(r'[^\u4e00-\u9fff]','',t)
def cer(a,b):
    a,b=han(a),han(b); d=np.arange(len(b)+1)
    for i,x in enumerate(a,1):
        p=d.copy(); d[0]=i
        for j,y in enumerate(b,1): d[j]=min(p[j]+1,d[j-1]+1,p[j-1]+(x!=y))
    return d[-1]/max(1,len(a))
_o=ort.SessionOptions(); _o.intra_op_num_threads=1
_s1=ort.InferenceSession(M+'/dnsmos.onnx',_o,providers=['CPUExecutionProvider'])
def dnsmos(x,sr):
    y=resample_poly(x,16000,sr).astype(np.float32); L=int(9.01*16000)
    while len(y)<L: y=np.concatenate([y,y])
    r=[]
    for i in range(0,max(1,len(y)-L+1),16000):
        s,b,o=_s1.run(None,{'input_1':y[None,i:i+L]})[0][0]; r.append((np.polyval([-0.08397278,1.22083953,0.0052439],s),np.polyval([-0.13166888,1.60915514,-0.39604546],b),np.polyval([-0.06766283,1.11546468,0.04602535],o)))
    return np.mean(r,0) # SIG, BAK, OVRL
def pitch(x,sr):
    y=resample_poly(x,8000,sr); n=320; h=160; f=[]
    for i in range(0,len(y)-n*2,h):
        w=y[i:i+n*2]; w=w-w.mean(); e=(w*w).mean()
        if e<1e-4: continue
        a=np.correlate(w,w,'full')[len(w)-1:]; lo,hi=int(8000/400),int(8000/65); k=lo+np.argmax(a[lo:hi]); 
        if a[k]>0.45*a[0]: f.append(8000/k)
    f=np.array(f); 
    return (np.median(f),12*np.std(np.log2(f/np.median(f)))) if len(f)>5 else (0,0)
