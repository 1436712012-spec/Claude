"""Measures the sound of finished films: level each second, what a phone speaker keeps, silence, clicks, balance, the loop.   listen.py FILM.mp4 ..."""
import subprocess,sys,numpy as np
from scipy.signal import butter,sosfilt
SR=48000; db=lambda x:20*np.log10(np.maximum(x,1e-9))
for f in sys.argv[1:]:
    p=subprocess.run(["ffmpeg","-v","error","-i",f,"-vn","-f","f32le","-ac","2","-ar",str(SR),"-"],capture_output=True); a=np.frombuffer(p.stdout,"f4").reshape(-1,2).astype("f8"); n=len(a)//SR
    r=lambda x:np.sqrt((x[:n*SR].reshape(n,-1)**2).mean(1)); full=r(a); m=a.mean(1); mono=np.sqrt((m[:n*SR].reshape(n,-1)**2).mean(1)); hp=sosfilt(butter(4,300,"high",fs=SR,output="sos"),m); ph=np.sqrt((hp[:n*SR].reshape(n,-1)**2).mean(1))
    w=SR//50; q=np.sqrt((m[:len(m)//w*w].reshape(-1,w)**2).mean(1)); quiet=np.where(db(q)<-55)[0]/50
    d=np.abs(np.diff(m,2)); loc=np.sqrt(np.convolve(d**2,np.ones(961)/961,"same")); k=np.where(d>14*loc+.02)[0]
    c=np.corrcoef(a.T)[0,1]; e=lambda x:np.sqrt((x**2).mean())
    print("\n##",f.split("/")[-1],"err:",p.stderr.decode()[:80] or "none","len %.2f"%(len(a)/SR)); print("level/s ",np.round(db(full)).astype(int).tolist()); print("phone/s ",np.round(db(ph)).astype(int).tolist())
    print("peak %.2f dB, samples>=.999: %d, L-R balance %.1f dB, correlation %.2f, mono loss max %.1f dB, dc %.5f"%(db(np.abs(a).max()),(np.abs(a)>=.999).sum(),db(e(a[:,0]))-db(e(a[:,1])),c,(db(full)-db(mono)).max(),m.mean()))
    print("silent 20ms bits:",len(quiet),quiet[:8].tolist(),"clicks:",(k[:8]/SR).round(3).tolist(),"seam: step %.4f, end %.0f dB start %.0f dB"%(abs(m[0]-m[-1]),db(e(m[-4800:])),db(e(m[:4800]))))
