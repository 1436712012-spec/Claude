import urllib.request,re,sys
def ls(prefix,bucket='noaa-goes16',n=1000):
    u=f"https://{bucket}.s3.amazonaws.com/?list-type=2&prefix={prefix}&max-keys={n}"
    x=urllib.request.urlopen(u,timeout=30).read().decode(); return re.findall(r"<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>",x)
if __name__=='__main__':
    for k,s in ls(sys.argv[1]): print(s,k)
