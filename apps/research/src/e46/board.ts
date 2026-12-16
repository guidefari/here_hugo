import { wheelAsset } from "../wheels/assets";
import saved from "./instagram.json";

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
type Print = Reference & { id: string; preview?: string; original?: string; video?: string };
type Topic = {
  name: string;
  question: string;
  brief: string;
  photos: readonly Print[];
};

const collections: readonly Topic[] = [
  {
    name: "Bodywork",
    question: "Factory lines or M Tech II?",
    brief: "Keep the early coupé silhouette. Compare the depth of the bumpers and where the sill meets each arch.",
    photos: [
      {
        id: "factory-lines",
        ...commons("1/17/1999-2000_BMW_323Ci_%28E46%29_coupe_01.jpg", "OSX · Public domain"),
        title: "Factory lines", alt: "Dark blue 323Ci seen from the rear quarter",
        note: "Keep the slim sills. From the back, that long window line does all the work.",
      },
      {
        id: "m-tech-ii",
        ...commons("0/0c/2003_BMW_330Ci_Clubsport_Auto.jpg", "Calreyn88 · CC BY-SA 4.0"),
        title: "M Tech II", alt: "Blue 330Ci Clubsport with deep front apron",
        note: "Borrow the Clubsport’s deeper chin and side skirts. Keep the original early headlights.",
      },
      {
        id: "early-nose",
        ...cabrio(975317), title: "Early front end", alt: "Black pre-facelift 330Ci cabriolet seen head on",
        note: "Use the cabriolet for the grille and lamp shapes. Keep those proportions whichever bumper goes on.",
      },
    ],
  },
  {
    name: "Paint",
    question: "Blend in or stand out?",
    brief: "Compare how daylight picks up the shoulder line. Both are colour studies, not a record of the 320Ci’s current paint.",
    photos: [
      {
        id: "silver-on-silver",
        ...commons("7/72/2005_BMW_330Ci_ZHP_Silver.jpg", "SpeedDemon · CC BY-SA 3.0"),
        title: "Silver on silver", alt: "Silver facelift 330Ci ZHP on silver wheels",
        note: "Look at the light along the door crease. Even the wheels disappear into the paint.",
      },
      {
        id: "yellow-with-black",
        ...commons("7/72/BMW_M3_E46_-_Flickr_-_Alexandre_Pr%C3%A9vot_%2812%29.jpg", "Alexandre Prévot · CC BY-SA 2.0"),
        title: "Yellow with black", alt: "Yellow E46 M3 with dark grilles",
        note: "Take the colour contrast from this M3. Would it still work on narrow arches?",
      },
    ],
  },
  {
    name: "Wheels & stance",
    question: "Which wheels and stance?",
    brief: "A little lower, with enough sidewall for a long drive. Compare spoke shape and the space under the arch. Fitment still needs checking.",
    photos: [
      {
        id: "style-68m",
        src: wheelAsset("/wheels/photos/s68-bmw-wheel-style-68m-photo-crawl-e828ebdc97da.webp"),
        source: "https://bmwoemwheelstyles.com/bmw-oem-wheel-style-68/", credit: "BMW OEM Wheel Styles",
        title: "Style 68M", alt: "Silver Style 68M front wheel under a blue arch",
        note: "Five open pairs of spokes, plenty of tyre. This is the factory benchmark.",
      },
      {
        id: "style-194m",
        ...cabrio(491529), title: "Style 194M", alt: "Black 330Ci cabriolet on silver 194M wheels",
        note: "A later BMW wheel under an early E46 arch. Judge the gap above the tyre on this cabrio.",
      },
      {
        id: "style-32",
        src: wheelAsset("/wheels/photos/s32-bmw-oem-wheel-style-32.webp"),
        source: "https://bmwoemwheelstyles.com/bmw-oem-wheel-style-32/", credit: "BMW OEM Wheel Styles",
        title: "Style 32", alt: "Silver BMW Style 32 radial-spoke wheel",
        note: "A finer spoke pattern for comparison. This catalogue shot shows the face, not the fitment.",
      },
    ],
  },
  {
    name: "Cabin",
    question: "How much contrast?",
    brief: "Black leather and aluminium are the starting point. Try cinnamon, oxblood or charcoal Alcantara against a dark dash.",
    photos: [
      {
        id: "brushed-metal",
        ...cabrio(491494), title: "Brushed metal", alt: "Silver console trim against black leather",
        note: "Carry a thin band of silver from the dash down to the shifter.",
      },
      {
        id: "black-leather",
        ...cabrio(532420), title: "Black leather", alt: "Close-up of a dark leather seat and side bolster",
        note: "Let the stitching and soft sheen of the bolsters break up an all-black cabin.",
      },
    ],
  },
  {
    name: "Controls",
    question: "How visible should tech be?",
    brief: "Keep the original gauges and physical controls. The choice is where to put navigation and how much of the audio upgrade to show.",
    photos: [
      {
        id: "analogue-first",
        ...cabrio(491523), title: "Analogue first", alt: "Black instrument cluster with analogue dials",
        note: "Keep the gauges and steering wheel centre stage. Hide the audio upgrade.",
      },
      {
        id: "built-in-navigation",
        ...cabrio(491491), title: "Built-in navigation", alt: "Factory-style navigation screen in the E46 centre stack",
        note: "Use this flush fit for CarPlay. Keep real buttons either side of the screen.",
      },
      {
        id: "drivers-view",
        ...cabrio(491496), title: "From the driver’s seat", alt: "BMW steering wheel framing the dials beside the factory screen",
        note: "Check how the wheel frames the gauges and how far the screen sits from the driver’s line of sight.",
      },
    ],
  },
  {
    name: "Mechanical finish",
    question: "Covers or exposed metal?",
    brief: "Start with the M54B22 straight-six. Look at the finish on the hardware, the wiring runs and the condition of the rubber.",
    photos: [
      {
        id: "factory-finish",
        ...commons("c/c2/BMW_M54B25_001.jpg", "Aconcagua · CC BY-SA 3.0"),
        title: "Factory finish", alt: "M54B25 engine bay with original black covers",
        note: "A 2.5 here, ours is a 2.2. Restore the black plastics and tuck the wiring away.",
      },
      {
        id: "show-the-hardware",
        ...commons("a/af/BMW_S54B32_Engine.JPG", "Hatsukari715 · Public domain"),
        title: "Show the hardware", alt: "S54 engine with visible metal throttle bodies",
        note: "Borrow the rhythm of exposed metal against black from the S54. A finish reference, not a swap plan.",
      },
    ],
  },
];

const featured = new Set([
  "Black coupé in daylight", "White M3 front quarter",
  "Green against the mountains", "Turquoise in daylight",
  "Silver mesh on black", "CSL wheels on silver",
  "Cinnamon leather and black trim", "Dark leather and dash",
  "Manual shifter and console", "Right-hand-drive cockpit",
  "White bay with dark covers", "Intake and engine covers",
]);

export const topics: readonly Topic[] = collections.map(topic => {
  const references = saved.flatMap(post => post.media.filter(item => item.topic === topic.name).map((item): Print => {
    const position = post.media.length > 1 ? ` · ${item.slide}/${post.media.length}` : "";
    const source = new URL(post.source);
    if (post.media.length > 1) source.searchParams.set("img_index", String(item.slide));
    return {
      id: item.preview, title: item.title, alt: item.title, src: item.display,
      preview: item.preview, original: item.original, source: source.href,
      credit: `@${post.username} on Instagram${position}`,
      note: "posterOnly" in item ? "Cover image. Watch the reel on Instagram." : "",
      ...("video" in item && typeof item.video === "string" ? { video: item.video } : {}),
    };
  }));
  return {
    ...topic,
    photos: [
      ...references.filter(photo => featured.has(photo.title)),
      ...topic.photos,
      ...references.filter(photo => !featured.has(photo.title)),
    ],
  };
});
