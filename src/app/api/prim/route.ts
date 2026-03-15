import { NextResponse } from 'next/server';

interface ParsedDeparture {
  direction: string;
  expectedDepartureTime: string;
  waitMinutes: number;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lineId = searchParams.get('lineId'); // e.g. C01382
  const stopIds = searchParams.get('stopIds'); // comma separated, e.g. 463164,22057

  if (!lineId || !stopIds) {
    return NextResponse.json({ error: 'Missing lineId or stopIds' }, { status: 400 });
  }

  const apiKey = process.env.PRIM_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'Missing PRIM_API_KEY server-side' }, { status: 500 });
  }

  const ids = stopIds.split(',');
  
  try {
    // Fetch all monitoring refs for this station (often 2 or more for different platforms/directions)
    const fetchPromises = ids.map(async (id) => {
        const monitoringRef = `STIF:StopPoint:Q:${id}:`;
        const url = `https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring?MonitoringRef=${monitoringRef}`;
        
        try {
            const res = await fetch(url, {
                headers: {
                   apikey: apiKey,
                   Accept: 'application/json'
                },
                // Prim API should not be heavily cached if we want real-time
                cache: 'no-store'
            });
            if (!res.ok) return null;
            return await res.json();
        } catch (e) {
            console.error(`Fetch failed for ${url}`, e);
            return null;
        }
    });

    const rawResults = await Promise.all(fetchPromises);
    
    // Parse them
    type DirectionMap = Record<string, number[]>;
    const departuresByDirection: DirectionMap = {};
    const now = new Date();

    const targetLineRef = `STIF:Line::${lineId}:`;

    rawResults.forEach(data => {
        if (!data) return;
        
        const deliveries = data?.Siri?.ServiceDelivery?.StopMonitoringDelivery || [];
        if (!deliveries.length) return;
        
        const visits = deliveries[0]?.MonitoredStopVisit || [];
        
        visits.forEach((visit: any) => {
            const journey = visit.MonitoredVehicleJourney || {};
            const lineRef = journey.LineRef?.value || '';
            
            // Only keep the targeted line
            if (lineRef !== targetLineRef) return;
            
            let directionName = "Inconnue";
            if (journey.DestinationName && journey.DestinationName.length > 0) {
                directionName = journey.DestinationName[0].value;
            } else if (journey.DirectionName && journey.DirectionName.length > 0) {
                directionName = journey.DirectionName[0].value;
            }
            
            const call = journey.MonitoredCall || {};
            let expectedTimeStr = call.ExpectedDepartureTime || call.ExpectedArrivalTime;
            
            if (expectedTimeStr) {
                try {
                    // Python script did: replace Z with +00:00. In JS, Date handles ISO perfectly.
                    const departureTime = new Date(expectedTimeStr);
                    const waitTimeDeltaMs = departureTime.getTime() - now.getTime();
                    let waitMinutes = Math.floor(waitTimeDeltaMs / 60000);
                    
                    waitMinutes = Math.max(0, waitMinutes);
                    
                    if (!departuresByDirection[directionName]) {
                        departuresByDirection[directionName] = [];
                    }
                    departuresByDirection[directionName].push(waitMinutes);
                } catch(e) {
                   // ignore parsing errors
                }
            }
        });
    });

    // Format output just like the python script
    const responseData = Object.entries(departuresByDirection).map(([direction, times]) => {
        // Sort ascending
        const sortedTimes = times.sort((a, b) => a - b);
        // Take top 2
        return {
            direction,
            times: sortedTimes.slice(0, 2) // We only want next 2 trains
        };
    });

    return NextResponse.json(responseData);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Failed to fetch prim data' }, { status: 500 });
  }
}
