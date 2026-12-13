from osgeo import gdal
from PIL import Image
import numpy as np,sys
for z in (10,11,12):
 for x in range(int(62.39/360*2**z),int(64.04/360*2**z)+1):
  for y in range(int((1-np.arcsinh(np.tan(np.radians(33.56)))/np.pi)*2**(z-1)),int((1-np.arcsinh(np.tan(np.radians(32.5)))/np.pi)*2**(z-1))+1):
   d=40075016.68557849/2**z
   a=x*d-20037508.342789244;b=20037508.342789244-y*d
   m=d*44/256
   h=gdal.Warp('',sys.argv[1],format='MEM',dstSRS='EPSG:3857',outputBounds=(a-m,b-d-m,a+d+m,b+m),width=344,height=344,resampleAlg='bilinear',dstNodata=-9999).ReadAsArray()
   v=np.where(h<-500,0,np.rint(h*2)+1000).astype('uint16')
   Image.fromarray(np.dstack([v>>8,v%256,v*0]).astype('uint8')).save(f'dist/{z}-{x}-{y}.png')
