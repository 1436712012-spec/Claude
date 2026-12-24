import re,sys; from voice import *; from narration import lines
for i,sp,t,s in lines():
    c=re.sub(r'<[\d.]+>|\^','',t); print(i,pin(phon(c)))
