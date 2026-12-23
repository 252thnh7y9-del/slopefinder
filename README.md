# San Diego Slope Finder
Run python3 -m http.server 8000 -d dist and open http://localhost:8000. All assets local. Node 18+ runs node test.js. Deploy dist as static files.
USGS 3DEP NAD83 heights in meters, nodata -999999. Downloaded Dec 12 2026 from https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1/TIFF/current/ID/USGS_1_ID.tif for IDs n33w116 n33w117 n33w118 n34w116 n34w117 n34w118. Los Pinos sample 1453.24 m.
To replace data use georeferenced DEMs with meter elevations and declared nodata covering the same region. Debian python3-gdal python3-numpy python3-pil gdal-bin. Run gdalbuildvrt mosaic.vrt /path/to/*.tif then /usr/bin/python3 prepare.py mosaic.vrt. Bilinear resampling to Web Mercator, half-meter encoding, 44 pixel buffer. Scale corrected at tile center. See in-app method for score.
USGS PAD-US query on Dec 12 2026, pages at offsets 0 and 2000, simplified boundaries only for screening.
https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/PADUS_Public_Access/FeatureServer/0/query?geometry=-117.61,32.5,-115.96,33.56&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=Unit_Nm,Pub_Access,MngNm_Desc&geometryPrecision=5&maxAllowableOffset=0.00025&f=geojson

Major roads: U.S. Census Bureau TIGER/Line 2025 California primary and secondary roads, clipped to the study area. Rebuild with GDAL and Python 3:
```
curl -fsSL https://www2.census.gov/geo/tiger/TIGER2025/PRISECROADS/tl_2025_06_prisecroads.zip -o /tmp/roads.zip
ogr2ogr -f GeoJSON -clipsrc -117.61 32.50 -115.96 33.56 -t_srs EPSG:4326 -select FULLNAME,RTTYP,MTFCC -lco COORDINATE_PRECISION=6 /tmp/sd-full.json /vsizip//tmp/roads.zip
curl -fsSL https://www2.census.gov/geo/tiger/TIGER2025/ROADS/tl_2025_06073_roads.zip -o /tmp/localroads.zip
/usr/bin/python3 roads.py /tmp/sd-full.json /vsizip//tmp/localroads.zip
```

City labels use Census TIGER/Line 2025 California place internal points within the map bounds, retaining the original San Diego, Julian, Oceanside and mountain reference points. Rebuild and test with:
```
curl -fsSL https://www2.census.gov/geo/tiger/TIGER2025/PLACE/tl_2025_06_place.zip -o /tmp/places.zip
ogr2ogr -f CSV /tmp/places.csv /vsizip//tmp/places.zip -select NAME,INTPTLAT,INTPTLON,LSAD -spat -117.61 32.5 -115.96 33.56
python3 places.py /tmp/places.csv
node test-labels.js
```

County roads use 2025 TIGER/Line San Diego street aliases on identical segments, before simplification. Interstate and state highway numbers remain visible.

Local streets use 2025 San Diego County TIGER/Line S1400 roads. Rebuild after downloading the roads archive above with `/usr/bin/python3 streets.py /vsizip//tmp/localroads.zip`. Level 12 includes lines at least 1 km long, levels 13–16 include all local streets. Street labels prioritize longer streets. A mapped road may be private or closed.

### FAA screening overlay
Downloaded 2026-12-12 from https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/ using each service's /FeatureServer/0/query endpoint. Query envelope -117.61,32.5,-115.96,33.56 with geometryType=esriGeometryEnvelope, spatialRel=esriSpatialRelIntersects, inSR=4326, outSR=4326, geometryPrecision=7, f=geojson. Save DoD_Mar_13 and Special_Use_Airspace with outFields=* as DoD_Mar_130.json and Special_Use_Airspace0.json. For FAA_UAS_FacilityMap_Data use outFields=OBJECTID,CEILING,APT1_NAME,APT2_NAME,APT3_NAME,MAP_EFF and orderByFields=OBJECTID. Increment resultOffset by returned record count until exceededTransferLimit clears and save the combined features array as facilities.json. Run /usr/bin/python3 air.py /path/to/extracts and node test-air.js. Review counts, dates, altitude attributes and update displayed snapshot dates before replacing a snapshot. The snapshot contained 2,247 facility cells, 61 national security features (air.py leaves out the offshore US Territorial Waters Boundaries-42 area, so 60 are shown) and 3 surface restricted areas. The FAA part-time national security and prohibited area queries returned no features in this envelope. Live NOTAMs, TFRs, activation schedules and other airspace classes are outside this screening layer. Facility grids are reference values for authorization review, not approvals or exact controlled airspace boundaries.

City boundaries use the same 2025 TIGER/Line California place file, keeping incorporated cities (CLASSFP C1) that touch the map area, simplified to about 4 m. Rebuild with:
```
curl -fsSL https://www2.census.gov/geo/tiger/TIGER2025/PLACE/tl_2025_06_place.zip -o /tmp/places.zip
unzip -o /tmp/places.zip -d /tmp/places
pip install pyshp shapely
python3 cities.py /tmp/places/tl_2025_06_place.shp
```

Unincorporated points in the popup show their county from 2025 TIGER/Line counties, clipped to the map's pannable area. Rebuild with:
```
curl -fsSL https://www2.census.gov/geo/tiger/TIGER2025/COUNTY/tl_2025_us_county.zip -o /tmp/county.zip
unzip -o /tmp/county.zip -d /tmp/county
python3 counties.py /tmp/county/tl_2025_us_county.shp
```

`rules.md` is the public copy of the RC aircraft rules notes (`aircraftrules.md`), linked from the sidebar. After editing it, rebuild `dist/rules.html` with `pip install markdown` and `python3 rules.py`.

Publishing: the GitHub Pages workflow runs `npm ci` and `npm run build`, which copies `dist` to `_site`, minifies every script that `index.html` loads with esbuild and renames each one with a hash of its contents (for example `app.944b23287d.js`), so browsers always fetch changed code. Edit the readable files in `dist`; `_site` is generated and not committed. To check a build locally: `npm ci && npm run build && python3 -m http.server 8000 -d _site`.

The California state border (`dist/state.json`) is the 2025 TIGER/Line Pacific coastline plus the California–Mexico land border from the 2025 TIGER/Line state boundary, clipped to the map's pannable area and simplified to about 4 m. Rebuild with:
```
curl -fsSL https://www2.census.gov/geo/tiger/TIGER2025/COASTLINE/tl_2025_us_coastline.zip -o /tmp/coast.zip
curl -fsSL https://www2.census.gov/geo/tiger/TIGER2025/STATE/tl_2025_us_state.zip -o /tmp/state.zip
unzip -o /tmp/coast.zip -d /tmp/state && unzip -o /tmp/state.zip -d /tmp/state
python3 state.py /tmp/state/tl_2025_us_coastline.shp /tmp/state/tl_2025_us_state.shp
```

## Building distances (blue channel, `buildings` branch)

The blue channel of each elevation tile holds the ground distance in meters from that cell to the
nearest building: 0 means a building touches the cell, 1–254 is the distance, 255 means 255 m or more.
Heights (red and green) are unchanged. Data: Overture Maps buildings, release 2026-12-16.0 (ODbL;
merges OpenStreetMap, Microsoft ML Buildings, Google Open Buildings and Esri Community Maps).

    pip install duckdb scipy shapely numpy pillow
    python3 buildings.py download buildings.parquet   # ~370 MB, ~15 s; keep it out of the repo
    python3 buildings.py encode buildings.parquet      # ~3 min; rewrites blue in dist/*-*-*.png

The app reads blue for the **Building buffer** slider (0–200 m, default 20 m): cells at or within
the buffer score 0.
