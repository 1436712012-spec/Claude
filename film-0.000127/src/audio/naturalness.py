"""NISQA-TTS (Mittag & Moeller 2020): predicts how natural synthetic speech sounds, 1..5. usage: naturalness.py a.wav b.wav ..."""
import sys,types,os,numpy as np
S=os.environ.get('FILM_SCRATCH','/tmp/claude-0/s/515785261087/scratchpad')
for m in ('matplotlib','matplotlib.pyplot','seaborn'): sys.modules.setdefault(m,types.ModuleType(m))
sys.path.insert(0,S+'/models/nisqa'); import torch,NISQA_lib as NL
torch.set_num_threads(1); ck=torch.load(S+'/models/nisqa/nisqa_tts.tar',map_location='cpu',weights_only=True); A=ck['args']
import inspect; ks=[k for k in inspect.signature(NL.NISQA.__init__).parameters if k in A]
net=NL.NISQA(**{k:A[k] for k in ks}); net.load_state_dict(ck['model_state_dict'],strict=True); net.eval()
def mos(f):
    s=NL.get_librosa_melspec(f,sr=None,n_fft=A['ms_n_fft'],hop_length=A['ms_hop_length'],win_length=A['ms_win_length'],n_mels=A['ms_n_mels'],fmax=A['ms_fmax'])
    x,n=NL.segment_specs(f,s,A['ms_seg_length'],A['ms_seg_hop_length'])
    with torch.no_grad(): return float(net(x[None].float(),torch.tensor([int(n)]))[0,0])
if __name__=='__main__':
    for f in sys.argv[1:]: print(f'{os.path.basename(f)}\t{mos(f):.3f}',flush=True)
