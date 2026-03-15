import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const res = await fetch('https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/referentiel-des-lignes/records?limit=100&refine=transportmode:"metro"', { next: { revalidate: 3600 } });
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
    const data = await res.json();
    
    // Sort lines by name (e.g. 1, 2, 3, 3B...) and filter out future lines like 15, 16, 17, 18
    const lines = data.results
      .filter((r: any) => !['15', '16', '17', '18'].includes(r.shortname_line))
      .map((r: any) => ({
        id: r.id_line, // e.g., C01382
        name: r.name_line,
        shortName: r.shortname_line,
        color: r.colourweb_hexa,
        textColor: r.textcolourweb_hexa,
      }))
      .sort((a: any, b: any) => {
        return a.shortName.localeCompare(b.shortName, undefined, { numeric: true });
      });

    return NextResponse.json(lines);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Failed to fetch lines' }, { status: 500 });
  }
}
