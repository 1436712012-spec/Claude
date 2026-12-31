"""ZipVoice (flow matching, trained on natural speech) driven by a *synthetic* reference voice:
the prompt is always one of the Kokoro preset voices, never a recording of a real person."""
import sys,time,os,numpy as np,soundfile as sf; from voicelab import *
def zipvoice(threads=1,guidance=1.0,t_shift=.5):
    d=f'{M}/zv/sherpa-onnx-zipvoice-distill-fp32-zh-en-emilia'; v=f'{M}/sherpa-onnx-zipvoice-distill-zh-en-emilia/sherpa-onnx-zipvoice-distill-zh-en-emilia/vocos_24khz.onnx'
    z=so.OfflineTtsZipvoiceModelConfig(tokens=d+'/tokens.txt',encoder=d+'/encoder.onnx',decoder=d+'/decoder.onnx',vocoder=v,data_dir=d+'/espeak-ng-data',lexicon=d+'/lexicon.txt',guidance_scale=guidance,t_shift=t_shift)
    return so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(zipvoice=z,num_threads=threads)))
def say(t,text,pw,ptxt,psr,speed=1.0,steps=8,sil=.2,seed=None):
    g=so.GenerationConfig(); g.reference_audio=pw.tolist(); g.reference_sample_rate=psr; g.reference_text=ptxt; g.speed=speed; g.num_steps=steps; g.silence_scale=sil
    a=t.generate(text,g); return np.array(a.samples,np.float32),a.sample_rate
if __name__=='__main__':
    print([x for x in dir(so.GenerationConfig()) if x[0]!='_']); O=S+'/voice/zv'; os.makedirs(O,exist_ok=True); k,n=int(sys.argv[1]),int(sys.argv[2]); kk=kokoro(1); r=asr(1); t=zipvoice(1)
    PT='很久以前，有人问我，风是从哪里来的。我想了很久，然后慢慢地告诉他，它从每一个人的身边来。'
    L=['在你按下播放之前，宇宙已经运行了一百三十八亿年。这中间，没有一件事，出过差错。只要错一件，现在坐在这里的，就不是你。','世界总是习惯，把一个人，四舍五入。可未来，是从被舍掉的那一位，开始不同的。']
    for sid in [30,22,16,67,88,80][k::n]:
        p=kk.generate(PT,sid=sid,speed=.92); pw=np.array(p.samples,np.float32); sf.write(f'{O}/p{sid:03d}.wav',pw,p.sample_rate)
        for j,T in enumerate(L):
            t0=time.time(); x,sr=say(t,T,pw,PT,p.sample_rate,speed=.95); sf.write(f'{O}/z{sid:03d}_{j}.wav',x,sr); q=pitch(x,sr); print(f'z{sid:03d}_{j} ovrl {dnsmos(x,sr)[2]:.3f} f0 {q[0]:.0f} st {q[1]:.2f} cer {cer(T,read(r,x,sr)):.3f} len {len(x)/sr:.2f} t {time.time()-t0:.0f}',flush=True)
