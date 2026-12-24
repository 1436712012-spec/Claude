"""The cut. Every picture cue is taken from the recorded voice: a key strikes on its syllable, five launches fall on five syllables.
usage: timeline.py -> $S/edit/cuts.txt (for the renderer) and $S/edit/timeline.json (for sound, subtitles, captions)"""
import json,os
S=os.environ.get('S','/tmp/claude-0/s/515785261087/scratchpad'); FPS=24; V=json.load(open(S+'/vo/vo.json'))
cuts=[]; vo={}; T=0.; digits=[]; caps=[]; ev=[] # ev: (time, name, value) for the sound
def say(i,t): vo[i]=t; return t
def c0(i,k): return vo[i]+V[i]['clauses'][k]['t0']
def c1(i,k): return vo[i]+min(V[i]['clauses'][k]['t1'],V[i]['dur'])
def syl(i,k): return [vo[i]+a for a,b in V[i]['clauses'][k]['syl']]
def end(i): return vo[i]+V[i]['dur']
def cut(shot,t1,base=None,dur=None,**cue):
    """from the running time T to t1; cues are absolute times; base: start of the take when it is entered in the middle"""
    global T
    a=round(T*FPS); n=round(t1*FPS)-a; b=T if base is None else base
    q={k:round(v-b,4) for k,v in cue.items()}
    if base is not None: q['t0']=round(a/FPS-b,4)
    if dur is not None: q['dur']=round(dur,4)
    cuts.append(dict(i=len(cuts),shot=shot,start=a,n=n,cue=q)); T=(a+n)/FPS; return a/FPS
def E(t,name,v=0): ev.append((round(t,4),name,v))
def digit(ch,t): digits.append((ch,round(t,4)))
def cap(text,a,b): caps.append((text,round(a,3),round(b,3)))
# ------------------------------------------------------------------ prologue
B=T; say('p1',B+1.3); say('p2',B+8.4); say('p3',B+13.6); bang=c0('p1',1)-.05
cut('origin',B+20,bang=bang,eye=B+9.0,dive=c0('p3',1)-.1,end=B+20)
E(B+.1,'inhale'); E(bang,'bang'); E(B+9.0,'eye'); E(c0('p3',1)-.1,'dive'); E(B+19.6,'black')
# ------------------------------------------------------------------ 0  coffee
B=T; say('a1',B+1.3); say('a2',B+8.0); k=[B+.40+.46*i for i in range(8)]; feed=c0('a2',3)-.45; j=[x-.02 for x in syl('a2',4)[:5]]
cut('typing',B+15.5,feed=feed,**{f'k{i}':x for i,x in enumerate(k)},**{f'j{i}':x for i,x in enumerate(j)},end=B+15.5)
digit('0',k[0]); [E(x,'key',i) for i,x in enumerate(k)]; E(feed,'feed'); [E(x,'key',10+i) for i,x in enumerate(j)]
B=T; say('a3',B+.7); say('a4',B+5.3); say('a5',B+11.7)
cut('coffee',B+17.5,pour=B+.6,melt=c0('a4',0)-.6,dive=c0('a5',0)+1.6,end=B+17.5)
E(B+.05,'cup'); E(B+.6,'pour'); E(c0('a4',0)-.6,'melt'); E(c0('a5',0)+1.6,'fall')
# ------------------------------------------------------------------ .  butterfly
B=T; say('b1',B+1.1); say('b2',B+6.8); say('b3',B+13.6); beat=c0('b2',3)+.05
cut('butterfly',B+16.5,wake=B+.4,name=c0('b1',2)-.15,rise=B+6.6,beat=beat,go=B+15.5)
digit('.',c0('b1',2)); E(B+.4,'wake'); E(beat,'beat'); E(B+15.5,'dust')
cut('release',B+22); cap('南非  27.0°S  30.0°E    2022-11-08  14:00',B+17.2,B+21.4); E(B+16.5,'wind_on')
# ------------------------------------------------------------------ 0  sea
B=T; say('c1',B+1.0); say('c2',B+6.4); say('c3',B+12.9); say('c4',B+21.7)
cut('ocean',B+5.5); digit('0',B+.5); E(B,'sea')
cut('fish',c0('c2',3)-.12,gone=c0('c2',0)+.75); E(cuts[-1]['start']/24,'fish'); E(c0('c2',0)+.75,'gone')
b=T; cut('beans',c0('c3',3)-.30,open=c0('c3',0)+.55,spp=T+10); E(b,'beans'); E(c0('c3',0)+.55,'hole')
b=T; cut('pivot',c0('c4',1)-.20,wide=c0('c3',4)-.35); E(b,'field')
b=T; cut('pork',B+31,lift=b+2.05); E(b,'pork'); E(b+2.05,'lift')
# ------------------------------------------------------------------ 0  rain
B=T; say('d1',B+1.5); say('d2',B+7.5); say('d3',B+13.8); say('d4',B+18.6); say('d5',B+28.8)
f=[B+.55,c0('d1',2)+.25,c0('d2',2)+.1,c0('d2',4)+.02,c0('d4',2)-.02,B+27.6]; move=c0('d3',1)+.05; drop=c0('d5',1)-.35; hand=c0('d5',3)-.25
cut('rain',B+35,**{f'f{i}':x for i,x in enumerate(f)},move=move,form=c0('d4',3)-.1,drop=drop,hand=hand,end=B+35)
digit('0',B+.55); E(B,'rain'); [E(x,'thunder',i) for i,x in enumerate(f)]; E(move,'turn'); [E(drop+.62*i,'drop',i) for i in range(3)]; E(hand,'hand')
# ------------------------------------------------------------------ 0  cloud
B=T; say('e1',B+1.5); say('e2',B+7.0); say('e3',B+14.4); m=[x-.03 for x in syl('e2',4)[:5]]; no=c0('e3',3)+.02; D=dict(word=B+.8,blink=c0('e3',2)-.35,no=no,dark=no+1.35,**{f'm{i}':x for i,x in enumerate(m)})
cut('petrov',c0('e2',0)-.12,base=B,dur=22.,**D); digit('0',B+.8); E(B+.8,'siren')
b=T; cut('glint',c0('e2',4)-.22,glint=c0('e2',1)+.25,lock=c0('e2',3)+.05); E(b,'satellite'); E(c0('e2',1)+.25,'glint'); E(c0('e2',3)+.05,'lock')
cut('petrov',B+22,base=B,dur=22.,**D); [E(x,'launch',i) for i,x in enumerate(m)]; E(no,'no'); E(no+1.35,'silence'); E(c0('e3',2)-.35,'blink')
b=T; say('e4',b+1.4); cut('dawn',b+8); E(b,'dawn')
# ------------------------------------------------------------------ 1  fire
B=T; say('f1',B+.8); fan=c0('f1',2)-.2; pick=c0('f1',5); hit=c0('f1',6)+1.35
cut('rock',B+12,fan=fan,pick=pick,hit=hit); digit('1',B+.6); E(B,'rock'); E(fan,'fan'); E(pick,'pick'); E(hit,'hit')
B=T; say('f2',B+1.1); cut('burrow',B+8,open=B+1.3,blink=B+3.4,blink2=c0('f2',3)-.1); E(B,'burrow'); [E(x,'blinkS') for x in(B+1.3,B+3.4,c0('f2',3)-.1)]; E(c0('f2',3),'heart')
B=T; say('f3',B+1.3); say('f4',B+11.4); one=c0('f4',1)+.1
cut('flames',B+18,gen=B+1.4,one=one,end=B+18); E(B,'flames'); E(B+1.4,'gen'); E(one,'one')
# ------------------------------------------------------------------ 2  ball
B=T; say('g1',B+.9); cut('box',B+8,xray=c0('g1',2)-.25,shut=B+6.9); digit('2',B+.5); E(B,'box'); E(c0('g1',2)-.25,'xray'); E(B+6.9,'shut')
B=T; say('g2',B+.8); cut('napkin',B+11.5,write=B+.9); E(B,'napkin'); E(B+.9,'write')
B=T; say('g3',B+.7); brk=c0('g3',4)-.15; cut('stadium',B+10,fall=B+2.8,**{'break':brk}); cap('卢赛尔体育场    2022-12-18    加时赛补时  第 123 分钟',c0('g3',2),B+9.7); E(B,'stadium'); E(brk,'break')
B=T; say('g4',B+.7); cut('ghosts',B+7,**{'in':c0('g4',2),'out':c0('g4',3)}); E(B,'ghosts'); E(c0('g4',2),'in'); E(c0('g4',3),'out')
B=T; say('g5',B+.8); hits=c0('g5',5)-.1; minute=c0('g5',6)+.75; city=c0('g5',8)-.1; cut('wind',B+15.5,hits=hits,minute=minute,city=city); E(B,'wind'); E(hits,'hits'); E(minute,'minute'); E(city,'city'); caps.append(('@DATE',round(B+1.2,3),round(B+15.0,3),B,minute))
B=T; say('g6',B+.5); look=c0('g6',1)+.05; cut('collapse',B+6.5,look=look); E(B,'collapse'); E(look,'look')
B=T; say('g7',B+1.3); cut('gold',B+11,ask=c0('g7',5)-.1,wing=c0('g7',6)+.1); E(B,'gold'); E(c0('g7',5)-.1,'ask'); E(c0('g7',6)+.1,'wing')
# ------------------------------------------------------------------ 7  you
B=T; say('h1',B+.8); cut('china',c0('h1',4)+.05,soft=c0('h1',4)+.05-1.7); digit('7',B+.6); E(B,'china')
b=T; gust=c0('h1',5)-.25; say('h2',b+4.5); turn=c0('h2',1)-.35; cut('window',B+15,gust=gust,turn=turn,blink=c0('h2',2)+.55); E(b,'window'); E(gust,'gust'); E(turn,'cat'); E(c0('h2',2)+.55,'purr')
B=T; say('k1',B+.9); say('k2',B+5.5); say('k3',B+21.3); Q=dict(brk=c0('k2',0)+.6,five=c0('k2',2)+.35,shade=c0('k2',3)-.1,fast=c0('k2',5)-.1,far=c0('k2',6)-.15,pull=c0('k2',8)-.15,split=c0('k2',8)+1.35); Q['near']=Q['split']+1.0
cut('balls',B+26.5,**Q); [E(v,'b_'+n) for n,v in Q.items()]; E(B,'balls')
B=T; say('h3',B+.45); say('h4',B+7.7); M=dict(m1=c0('h3',1)-.08,m2=c0('h3',2)-.08,m3=c0('h3',3)-.08,all=c0('h4',0)-.05,just=c0('h4',2)-.05,then=c0('h4',3),you=c0('h4',4)-.03)
cut('montage',B+16.5,**M); E(B,'montage'); [E(v,'x_'+n) for n,v in M.items()]
B=T; say('h5',B+1.1); say('h6',B+7.0); say('m1',B+14.0); d=[B+1.2,B+1.55,B+2.0,B+2.5,B+3.0]; w=syl('h6',1); e=[x-.02 for x in w[-3:]]; run=c0('h6',2)-.35; split=c1('h6',2)-.35; many=c0('m1',1)-.1; flap=end('m1')+.45
cut('attractor',B+21,**{f'd{i}':x for i,x in enumerate(d)},**{f'e{i}':x for i,x in enumerate(e)},run=run,split=split,many=many,flap=flap); [E(x,'key2',i) for i,x in enumerate(d)]; [E(x,'key3',i) for i,x in enumerate(e)]; E(run,'run'); E(split,'part'); E(many,'many'); E(flap,'flap')
B=T; b=[B+1,B+1.5,B+2,B+3,B+4]; n1,n2,n7=B+5,B+9,B+13; say('m2',n1+.7); say('m3',n2+.7); say('m4',n7+.7); up=c0('m4',1)-.25
cut('title',B+37,**{f'b{i}':x for i,x in enumerate(b)},n1=n1,n2=n2,n7=n7,up=up); [E(x,'beat0',i) for i,x in enumerate(b)]; E(n1,'do'); E(n2,'re'); E(n7,'ti'); E(up,'up'); LAST=(B+20.2,B+25.0); CR=(B+26,B+35.6)
# ------------------------------------------------------------------ subtitles: one card at a time, held a little after the voice
cards=[]
for i,t in sorted(vo.items(),key=lambda x:x[1]):
    q=V[i]['cards']; [cards.append([s,t+a,min(t+z,end(i))]) for s,a,z in q]
for k,c in enumerate(cards): lim=cards[k+1][1]-.08 if k+1<len(cards) else 1e9; c[1]=round(c[1]-.06,3); c[2]=round(min(c[2]+.45,lim),3)
if __name__=='__main__':
    o=sorted(vo.items(),key=lambda x:x[1])
    for (a,ta),(b,tb) in zip(o,o[1:]): assert tb>=ta+V[a]['dur']+.15,(a,b,round(tb-ta-V[a]['dur'],2))
    os.makedirs(S+'/edit',exist_ok=True)
    with open(S+'/edit/cuts.txt','w') as f:
        for c in cuts: f.write(' '.join([str(c['i']),c['shot'],str(c['start']),str(c['n'])]+[f'{k}={v}' for k,v in c['cue'].items()])+'\n')
    json.dump(dict(fps=FPS,dur=T,frames=round(T*FPS),cuts=cuts,vo={k:round(v,4) for k,v in vo.items()},cards=cards,digits=digits,captions=caps,events=sorted(ev),last=LAST,credits=CR),open(S+'/edit/timeline.json','w'),ensure_ascii=False,indent=0)
    for c in cuts: print('%2d %-10s %7.2f  %6.2f s'%(c['i'],c['shot'],c['start']/24,c['n']/24))
    print('total %.2f s = %d:%05.2f, %d frames, voice %.1f s'%(T,T//60,T%60,round(T*FPS),sum(V[i]['dur'] for i in vo)))
