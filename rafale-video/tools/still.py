# Find frozen moments in a render: runs of >= 4 frames that barely change.  usage: python tools/still.py out/video_durif.mp4
import subprocess, numpy as np, json, sys
W,H=108,192
raw=subprocess.run(['ffmpeg','-v','error','-i',sys.argv[1],'-vf',f'scale={W}:{H}','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True).stdout
f=np.frombuffer(raw,np.uint8).reshape(-1,H,W).astype(np.float32)
d=np.abs(np.diff(f,axis=0)).mean(axis=(1,2))
still=d<0.25; runs=[]; i=0
while i<len(still):
    if still[i]:
        j=i
        while j<len(still) and still[j]: j+=1
        if j-i>=3: runs.append((i/30,(j+1)/30,j-i+1))
        i=j
    else: i+=1
print('frozen runs (>=4 identical-looking frames):', len(runs))
for a,b,n in runs: print(f"  {a:6.2f}-{b:6.2f}  {n} images")
print('min diff', d.min().round(3), ' median', np.median(d).round(3))
