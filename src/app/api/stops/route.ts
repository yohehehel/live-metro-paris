import { NextResponse } from 'next/server';

// Haversine distance
function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3; // metres
  const φ1 = lat1 * Math.PI/180;
  const φ2 = lat2 * Math.PI/180;
  const Δφ = (lat2-lat1) * Math.PI/180;
  const Δλ = (lon2-lon1) * Math.PI/180;

  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
          Math.cos(φ1) * Math.cos(φ2) *
          Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lineId = searchParams.get('lineId');

  if (!lineId) {
    return NextResponse.json({ error: 'Missing lineId' }, { status: 400 });
  }

  try {
    const res = await fetch(`https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/arrets-lignes/records?limit=100&refine=id:"IDFM:${lineId}"`, { next: { revalidate: 3600 } });
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
    const data = await res.json();
    
    // Deduplicate stops by name
    const uniqueStopsMap = new Map();
    
    data.results.forEach((r: any) => {
       const stopIdNumber = r.stop_id.replace('IDFM:', '');
       if (!uniqueStopsMap.has(r.stop_name)) {
           uniqueStopsMap.set(r.stop_name, {
               name: r.stop_name,
               stopIds: [stopIdNumber],
               lon: parseFloat(r.stop_lon),
               lat: parseFloat(r.stop_lat)
           });
       } else {
           uniqueStopsMap.get(r.stop_name).stopIds.push(stopIdNumber);
       }
    });

    let stops = Array.from(uniqueStopsMap.values());
    
    if (stops.length > 0) {
        // Simple geometric sort: 
        // 1. Find the two stops that are furthest apart (these are usually the two terminuses)
        let maxDist = 0;
        let terminusA = stops[0];
        let terminusB = stops[0];
        
        for (let i = 0; i < stops.length; i++) {
          for (let j = i + 1; j < stops.length; j++) {
            const d = getDistance(stops[i].lat, stops[i].lon, stops[j].lat, stops[j].lon);
            if (d > maxDist) {
              maxDist = d;
              terminusA = stops[i];
              terminusB = stops[j];
            }
          }
        }
        
        // 2. Sort all stops by their distance to Documented Terminus A
        // For a mostly straight line this works well. For loop-like lines it's an approximation, but better than alphabetical.
        stops.sort((a, b) => {
           const distA = getDistance(a.lat, a.lon, terminusA.lat, terminusA.lon);
           const distB = getDistance(b.lat, b.lon, terminusA.lat, terminusA.lon);
           return distA - distB;
        });
    }

    // Strip out lat/lon to save bandwidth since the frontend only needs name + stopIds
    const finalStops = stops.map(s => ({
       name: s.name,
       stopIds: s.stopIds
    }));

    return NextResponse.json(finalStops);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Failed to fetch stops' }, { status: 500 });
  }
}
