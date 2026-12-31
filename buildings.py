"""Encode distance to the nearest building into the blue channel of the elevation tiles.

    python3 buildings.py download buildings.parquet   # Overture Maps buildings for the tile area
    python3 buildings.py encode buildings.parquet      # rewrite blue in dist/z-x-y.png

Blue value per terrain cell:
    0       a building touches the cell
    1..254  shortest ground distance, in meters, from any part of the cell to a building
    255     255 m or more (or no building nearby)

Red and green (height) are left exactly as they were. Because blue holds a distance rather than a
yes/no mask, the app can apply any buffer from 0 to 254 m at runtime with a single comparison.

How the distance is measured: buildings are drawn on a fine grid (z15 Web Mercator pixels, about 4 m
on the ground here), a Euclidean distance transform is run on it, and each z12 cell keeps the
smallest distance found inside it. z11 and z10 cells take the minimum of the z12 cells they contain,
which is exact because the pixel grids nest. Distances are converted from Mercator to ground meters
with cos(latitude). Holes in buildings (courtyards) are filled.

Needs duckdb, shapely 2, scipy, numpy and Pillow. The download reads Overture's public S3 bucket
anonymously; AWS credentials in the environment are ignored.
"""
import math,os,sys,glob,time
import numpy as np

RELEASE='2026-12-16.0'
DIST='dist'
EQ=40075016.68557849     # Web Mercator world width in meters
FINE=15                  # zoom of the drawing grid
SUB=2**(FINE-12)         # fine pixels per z12 pixel
CAP=255                  # meters; blue 255 means this far or farther
BUF=44                   # elevation tile edge buffer, in pixels of that tile's zoom

def tiles():
    out=[]
    for f in glob.glob(os.path.join(DIST,'*-*-*.png')):
        z,x,y=map(int,os.path.basename(f)[:-4].split('-'))
        out.append((z,x,y,f))
    return out

def extent12():
    """Bounding box, in global z12 pixels, of every tile including its buffer, aligned to 4."""
    xs0,ys0,xs1,ys1=[],[],[],[]
    for z,x,y,_ in tiles():
        k=2**(12-z)
        xs0.append((x*256-BUF)*k);ys0.append((y*256-BUF)*k)
        xs1.append(((x+1)*256+BUF)*k);ys1.append(((y+1)*256+BUF)*k)
    x0,y0=min(xs0)//4*4,min(ys0)//4*4
    x1,y1=-(-max(xs1)//4)*4,-(-max(ys1)//4)*4
    return x0,y0,x1,y1

def lonlat(px,py,z):
    n=256*2**z
    return px/n*360-180,math.degrees(math.atan(math.sinh(math.pi*(1-2*py/n))))

def download(path):
    import duckdb
    x0,y0,x1,y1=extent12()
    w,n=lonlat(x0,y0,12);e,s=lonlat(x1,y1,12)
    pad=.01
    w,s,e,n=w-pad,s-pad,e+pad,n+pad
    print(f'bbox {w:.4f},{s:.4f},{e:.4f},{n:.4f}')
    for k in ('AWS_ACCESS_KEY_ID','AWS_SECRET_ACCESS_KEY','AWS_SESSION_TOKEN'):os.environ.pop(k,None)
    c=duckdb.connect()
    c.sql("INSTALL httpfs;LOAD httpfs;INSTALL spatial;LOAD spatial;CREATE SECRET (TYPE s3, KEY_ID '', SECRET '', REGION 'us-west-2');")
    t=time.time()
    c.sql(f"""COPY (
      SELECT id, subtype, class, height, sources[1].dataset AS source, ST_AsWKB(geometry) AS wkb
      FROM read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=buildings/type=building/*',hive_partitioning=1)
      WHERE bbox.xmin<{e} AND bbox.xmax>{w} AND bbox.ymin<{n} AND bbox.ymax>{s}
    ) TO '{path}' (FORMAT parquet, COMPRESSION zstd)""")
    print(c.sql(f"SELECT count(*), source FROM '{path}' GROUP BY source ORDER BY 1 DESC").fetchall(),f'{time.time()-t:.0f}s')

def encode(path):
    import duckdb,shapely
    from shapely import STRtree
    from scipy.ndimage import distance_transform_edt
    from PIL import Image,ImageDraw
    x0,y0,x1,y1=extent12()
    t=time.time()
    wkb=duckdb.connect().sql(f"SELECT wkb FROM '{path}'").fetchnumpy()['wkb']
    geoms=shapely.from_wkb([bytes(b) for b in wkb])
    # lon/lat -> global fine-grid pixel coordinates
    n=256*2**FINE
    def proj(c):
        lon,lat=c[:,0],np.radians(np.clip(c[:,1],-85,85))
        return np.column_stack([(lon+180)/360*n,(1-np.arcsinh(np.tan(lat))/np.pi)/2*n])
    geoms=shapely.transform(geoms,proj)
    tree=STRtree(geoms)
    print(f'{len(geoms)} buildings loaded in {time.time()-t:.0f}s')

    H,W=y1-y0,x1-x0
    d12=np.full((H,W),CAP,np.uint8)
    mpp=EQ/n                               # Mercator meters per fine pixel
    lat_rows=lambda gy:np.cos(np.radians([lonlat(0,v,FINE)[1] for v in gy]))
    margin=int(CAP/(mpp*math.cos(math.radians(33.6))))+4   # fine pixels covering CAP meters
    step=256                               # z12 pixels per chunk side
    busy=0
    for cy in range(0,H,step):
        for cx in range(0,W,step):
            h,w=min(step,H-cy),min(step,W-cx)
            fx0,fy0=(x0+cx)*SUB-margin,(y0+cy)*SUB-margin
            FW,FH=w*SUB+2*margin,h*SUB+2*margin
            hits=tree.query(shapely.box(fx0,fy0,fx0+FW,fy0+FH))
            if not len(hits):continue
            busy+=1
            img=Image.new('1',(FW,FH),0);draw=ImageDraw.Draw(img)
            for g in geoms[hits]:
                for poly in getattr(g,'geoms',[g]):
                    if poly.geom_type!='Polygon':continue
                    ring=np.asarray(poly.exterior.coords)-[fx0,fy0]
                    draw.polygon([tuple(p) for p in ring],fill=1,outline=1)  # outline: small sheds still mark a pixel
            mask=np.asarray(img)
            dist=distance_transform_edt(~mask)*mpp                          # Mercator meters
            dist*=lat_rows(np.arange(fy0,fy0+FH)+.5)[:,None]                # ground meters
            core=dist[margin:margin+h*SUB,margin:margin+w*SUB]
            cell=core.reshape(h,SUB,w,SUB).min(axis=(1,3))
            d12[cy:cy+h,cx:cx+w]=np.where(cell<=0,0,np.clip(np.ceil(cell),1,CAP)).astype(np.uint8)
    print(f'{busy} chunks with buildings, distances done in {time.time()-t:.0f}s')

    mosaic={12:d12}
    mosaic[11]=d12.reshape(H//2,2,W//2,2).min(axis=(1,3))
    mosaic[10]=d12.reshape(H//4,4,W//4,4).min(axis=(1,3))
    for z,x,y,f in tiles():
        k=2**(12-z)
        ox,oy=(x*256-BUF)-x0//k,(y*256-BUF)-y0//k
        blue=mosaic[z][oy:oy+344,ox:ox+344]
        im=np.array(Image.open(f).convert('RGB'))
        assert blue.shape==(344,344),(f,blue.shape)
        im[:,:,2]=blue
        Image.fromarray(im).save(f)
    print(f'{len(tiles())} tiles written in {time.time()-t:.0f}s')

if __name__=='__main__':
    {'download':download,'encode':encode}[sys.argv[1]](sys.argv[2])
