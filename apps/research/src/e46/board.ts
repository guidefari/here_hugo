import { wheelAsset } from "../wheels/assets";

export const boardTitle = "E46 / BMW 320Ci · Moodboard";

function commons(path: string, credit: string) {
  const file = path.slice(5);
  return {
    src: `https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}/960px-${file}`,
    source: `https://commons.wikimedia.org/wiki/File:${file}`,
    credit,
  };
}

function cabrio(id: number) {
  return {
    src: `https://img.bmw-syndikat.de/gallery/180/879/${id}_bmw-syndikat_bild.jpg`,
    source: "https://www.bmw-syndikat.de/bmwsyndikatfotos/topic34636_330CiA_Cabrio_VFL_mit_M194_Felgen_3er_BMW_-_E46.html",
    credit: "BMW Syndikat · 330CiA Cabrio",
  };
}

type Reference = ReturnType<typeof commons> & { title: string; note: string; alt: string };
type Print = Reference & { x: number; y: number; width: number; tilt: number };

export const prints: readonly Print[] = [
      {
        x: 460, y: 10, width: 525, tilt: -3,
        ...commons("1/17/1999-2000_BMW_323Ci_%28E46%29_coupe_01.jpg", "OSX · Public domain"),
        title: "Factory lines", alt: "Dark blue 323Ci seen from the rear quarter",
        note: "Keep the slim sills. From the back, that long window line does all the work.",
      },
      {
        x: 510, y: 440, width: 630, tilt: -2,
        ...commons("0/0c/2003_BMW_330Ci_Clubsport_Auto.jpg", "Calreyn88 · CC BY-SA 4.0"),
        title: "M Tech II", alt: "Blue 330Ci Clubsport with deep front apron",
        note: "Borrow the Clubsport’s deeper chin and side skirts. Keep the original early headlights.",
      },
      {
        x: 40, y: 90, width: 400, tilt: 4,
        ...commons("7/72/2005_BMW_330Ci_ZHP_Silver.jpg", "SpeedDemon · CC BY-SA 3.0"),
        title: "Silver on silver", alt: "Silver facelift 330Ci ZHP on silver wheels",
        note: "Look at the light along the door crease. Even the wheels disappear into the paint.",
      },
      {
        x: 1000, y: 55, width: 370, tilt: 5,
        ...commons("7/72/BMW_M3_E46_-_Flickr_-_Alexandre_Pr%C3%A9vot_%2812%29.jpg", "Alexandre Prévot · CC BY-SA 2.0"),
        title: "Yellow with black", alt: "Yellow E46 M3 with dark grilles",
        note: "Take the colour contrast from this M3. Would it still work on narrow arches?",
      },
      {
        x: 80, y: 455, width: 370, tilt: -5,
        src: wheelAsset("/wheels/photos/s68-bmw-wheel-style-68m-photo-crawl-e828ebdc97da.webp"),
        source: "https://bmwoemwheelstyles.com/bmw-oem-wheel-style-68/", credit: "BMW OEM Wheel Styles",
        title: "Style 68M", alt: "Silver Style 68M front wheel under a blue arch",
        note: "Five open pairs of spokes, plenty of tyre. This is the factory benchmark.",
      },
      {
        x: 8, y: 740, width: 335, tilt: 3,
        ...cabrio(491529), title: "Style 194M", alt: "Black 330Ci cabriolet on silver 194M wheels",
        note: "A later BMW wheel under an early E46 arch. Judge the gap above the tyre on this cabrio.",
      },
      {
        x: 1450, y: 450, width: 310, tilt: 5,
        ...cabrio(491494), title: "Brushed metal", alt: "Silver console trim against black leather",
        note: "Carry a thin band of silver from the dash down to the shifter.",
      },
      {
        x: 1395, y: 12, width: 280, tilt: -4,
        ...cabrio(532420), title: "Black leather", alt: "Close-up of a dark leather seat and side bolster",
        note: "Let the stitching and soft sheen of the bolsters break up an all-black cabin.",
      },
      {
        x: 1175, y: 260, width: 420, tilt: -3,
        ...cabrio(491523), title: "Analogue first", alt: "Black instrument cluster with analogue dials",
        note: "Keep the gauges and steering wheel centre stage. Hide the audio upgrade.",
      },
      {
        x: 1190, y: 615, width: 267, tilt: -6,
        ...cabrio(491491), title: "Built-in navigation", alt: "Factory-style navigation screen in the E46 centre stack",
        note: "Use this flush fit for CarPlay. Keep real buttons either side of the screen.",
      },
      {
        x: 730, y: 900, width: 360, tilt: 3,
        ...commons("c/c2/BMW_M54B25_001.jpg", "Aconcagua · CC BY-SA 3.0"),
        title: "Factory finish", alt: "M54B25 engine bay with original black covers",
        note: "A 2.5 here, ours is a 2.2. Restore the black plastics and tuck the wiring away.",
      },
      {
        x: 1110, y: 883, width: 335, tilt: -3,
        ...commons("a/af/BMW_S54B32_Engine.JPG", "Hatsukari715 · Public domain"),
        title: "Show the hardware", alt: "S54 engine with visible metal throttle bodies",
        note: "Borrow the rhythm of exposed metal against black from the S54. A finish reference, not a swap plan.",
      },
];
