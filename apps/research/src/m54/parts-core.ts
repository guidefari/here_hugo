import type { Part } from "./part-types";

export const coreParts: ReadonlyArray<Part> = [
  {
    id: "oil-pan",
    name: "Oil pan",
    summary: "The reservoir at the bottom, and the hardest gasket to reach.",
    job: [
      "Oil drains back here after it has been through the bearings, the camshafts and the VANOS unit. The pump sits inside the pan, driven by its own short chain from the crankshaft, and sends the oil round again.",
      "The pan gasket is a steel frame with rubber bonded to its inner edge. It never sees oil pressure. It only has to stop oil that is splashing about from finding a way out.",
    ],
    tryThis:
      "Pull the engine apart with the explode slider. The orange frame under the block is the pan gasket.",
    seal: "Pan to block, one steel and rubber frame gasket. The block, front timing case and rear seal cover all meet this joint, so there are four corners where separate castings share one gasket.",
    failures: [
      {
        title: "Oil at the pan seam",
        text: "The gasket dries out and weeps. Clean everything and look for the highest fresh oil before blaming it, because a leak from the oil filter housing runs down and looks the same.",
        evidence: "panLeak",
      },
      {
        title: "Oil pump nut working loose",
        text: "The nut that holds the pump sprocket can back off, mostly on engines that live at high revs. If the sprocket comes off, oil pressure disappears at once.",
        evidence: "pumpNut",
      },
    ],
    refit: [
      {
        title: "The front subframe is in the way",
        text: "In the car, the engine is supported from above and the front subframe comes down to clear the pan. With the engine out, it is a simple job, so do it then.",
        evidence: "panAccess",
      },
      {
        title: "The pump nut has a left-hand thread",
        text: "BMW flags this in its procedure. It tightens anticlockwise. Check it any time the pan is off.",
        evidence: "tisOilPump",
      },
      {
        title: "Sealant at the four corners",
        text: "A small amount goes where the front and rear covers meet the block, then the bolts are tightened evenly.",
        evidence: "panAccess",
      },
    ],
    tools: [
      {
        name: "Engine support cross member",
        spec: "00 0 200",
        kind: "BMW special",
        purpose:
          "Holds the engine from above while the front subframe is lowered. Only needed with the engine in the car.",
        evidence: "tisSupportBeam",
      },
      {
        name: "Low-range torque wrench",
        spec: "10 to 12 Nm",
        kind: "Ordinary",
        purpose: "Tightens the M6 pan bolts evenly (10 Nm for 8.8 grade, 12 Nm for 10.9).",
        evidence: "tisPanTorque",
      },
      {
        name: "Left-hand torque wrench",
        spec: "25 Nm, reverse thread",
        kind: "Specialist",
        purpose:
          "Needed if you tighten the oil pump sprocket nut, since many click wrenches only measure clockwise.",
        evidence: "pumpNut",
      },
      {
        name: "Drei Bond 1209 sealant",
        spec: "3 × 2 mm bead",
        kind: "Consumable",
        purpose: "Seals the four joint seams where the front and rear covers meet the block.",
        evidence: "tisSump",
      },
    ],
    spares: [
      { name: "Oil pan gasket", number: "11 13 1 437 237", quantity: "1", source: "catPan" },
      {
        name: "Drain plug washer",
        number: "07 11 9 963 151",
        quantity: "1",
        note: "Copper, A12×17",
        source: "catPan",
      },
      { name: "Oil level sensor seal", number: "12 61 1 744 292", quantity: "1", source: "catPan" },
      {
        name: "Dipstick tube O-ring",
        number: "11 43 1 740 045",
        quantity: "1",
        note: "19.5×3",
        source: "catPan",
      },
      {
        name: "Oil pump sprocket nut",
        number: "07 11 9 905 857",
        quantity: "1",
        note: "M10×1, left-hand thread",
        source: "catPump",
      },
      { name: "Oil pump chain", number: "11 41 7 576 915", quantity: "1", source: "catPump" },
    ],
    sources: ["catPan", "catPump"],
  },
  {
    id: "crankshaft",
    name: "Crankshaft",
    summary: "Turns six pistons going up and down into one shaft going round.",
    job: [
      "Seven main journals run in the block along the centre line. Between them sit six crankpins, offset by half the stroke. A piston pushing on an offset pin makes the shaft turn, the way a foot turns a bicycle crank.",
      "The pins come in three pairs, 120 degrees apart: 1 and 6, 2 and 5, 3 and 4. That mirror image, front to back, is why a straight six is so smooth. Each piston's movement is cancelled by the others without a balance shaft.",
    ],
    tryThis:
      "Switch between 2.2 and 3.0 and watch the throws. The offset grows from 36 mm to 44.8 mm. Most of the 3.0's extra capacity comes from here.",
    seal: "Two rotating lip seals: a small one at the front in the timing case, and a 90 mm one at the back behind the flywheel.",
    failures: [
      {
        title: "Oil leaking from the front or rear seal",
        text: "Check crankcase ventilation before you fit new seals. BMW lists seal damage as a result of both too much and too little crankcase pressure, so a blocked breather can ruin the new ones too.",
        evidence: "ventilation",
      },
      {
        title: "Worn or scored journals",
        text: "Usually the result of lost oil pressure or dirty oil. Measure every journal and look at the bearing shells. They record what the engine has been through.",
        evidence: "practice",
      },
    ],
    refit: [
      {
        title: "Shells are chosen by colour",
        text: "Main bearing shells come in yellow, green and white for fine differences in thickness, and in undersizes for a reground crank. Match them to the marks and measurements, not to the old set.",
        evidence: "catCrank",
      },
      {
        title: "The sixth main bearing locates the crank",
        text: "BMW puts the thrust bearing there. It controls how far the crank can move front to back, so check end float at that journal.",
        evidence: "bmwE46Engines",
      },
      {
        title: "Main bearing bolts are single use",
        text: "Quoted at 20 Nm, then 70 degrees. They stretch when tightened, so new ones go in every time.",
        evidence: "torque",
      },
    ],
    tools: [
      {
        name: "22 mm hex socket and 410 Nm torque wrench",
        spec: "22 mm, 410 Nm",
        kind: "Specialist",
        purpose: "Removes and torques the M18×1.5 central vibration damper bolt.",
        evidence: "bimmerworldCrankBolt",
      },
      {
        name: "Damper holding brace and puller",
        spec: "11 8 190 / 200 / 210",
        kind: "BMW special",
        purpose:
          "Holds the one-piece damper while cracking the central bolt, and pulls it if it sticks on the nose.",
        evidence: "tisDamperBrace",
      },
      {
        name: "Front seal puller and installer",
        spec: "11 2 380 / 11 3 280",
        kind: "BMW special",
        purpose:
          "Draws the front lip seal out of the timing case and presses the new one in square.",
        evidence: "tisFrontSealTools",
      },
      {
        name: "Torque angle dial",
        spec: "00 9 120",
        kind: "BMW special",
        purpose: "Measures the 70-degree final turn on the M10 main bearing cap bolts.",
        evidence: "tisAngleDial",
      },
      {
        name: "Plastigage PG1",
        spec: "00 2 590",
        kind: "Specialist",
        purpose: "Measures radial oil clearance on the main bearing shells during dry assembly.",
        evidence: "tisPlastigage",
      },
      {
        name: "Dial gauge and holder, plus plastic hammer",
        spec: "00 2 500 / 00 2 510",
        kind: "Specialist",
        purpose: "Seats the thrust bearing with light taps and measures front-to-back axial play.",
        evidence: "tisDialGauge",
      },
    ],
    spares: [
      {
        name: "Rear crankshaft seal",
        number: "11 14 2 249 533",
        quantity: "1",
        note: "90×110×12",
        source: "catBlockParts",
      },
      {
        name: "Rear seal cover gasket",
        number: "11 14 1 432 240",
        quantity: "1",
        source: "catBlockParts",
      },
      {
        name: "Front crankshaft seal",
        number: "11 14 2 249 532",
        quantity: "1",
        note: "48×65×10",
        source: "catTimingCase",
      },
      {
        name: "Main bearing shell, yellow",
        number: "11 21 1 706 847",
        quantity: "6",
        note: "Standard size. Green 706 848, white 706 849",
        source: "catCrank",
      },
      {
        name: "Main bearing cap bolt",
        number: "11 11 1 740 345",
        quantity: "14",
        note: "M10×92",
        source: "catBlock",
      },
      {
        name: "Vibration damper",
        number: "11 23 1 438 995",
        quantity: "1",
        note: "To September 2002",
        source: "catDamper",
      },
    ],
    sources: ["bmwE46Engines", "rodLength", "catCrank", "tisDamperTorque", "tisMainBearings"],
  },
  {
    id: "rods",
    name: "Connecting rods",
    summary: "The link that swings at one end and slides at the other.",
    job: [
      "The small end follows the piston in a straight line. The big end follows the crankpin in a circle. The rod joins the two, so it leans over twice in every turn and presses the piston against the cylinder wall as it does.",
      "Because it leans, the piston does not move evenly. With the crank a quarter turn past the top, a 2.2 piston has already covered 56 per cent of its stroke.",
      "The cap is made by snapping it off a finished rod. The rough break fits back together only one way, which locates the cap exactly.",
    ],
    tryThis:
      "Set the crank to 90 degrees and look at cylinder 1. The rod is close to its steepest angle.",
    failures: [
      {
        title: "Big end bearing wear",
        text: "A deep knock that follows engine speed and gets worse under load. Stop the engine. A shell that has spun will take the crankpin with it.",
        evidence: "practice",
      },
      {
        title: "Bent rod",
        text: "Water in a cylinder does not compress. If the engine has ever taken in water, check each rod for straightness.",
        evidence: "practice",
      },
    ],
    refit: [
      {
        title: "Never mix the caps",
        text: "Each cap belongs to one rod and faces one way. Mark them before you take anything apart, and keep the broken faces clean.",
        evidence: "practice",
      },
      {
        title: "New bolts, washed and oiled",
        text: "BMW specifies 5 Nm, then 20 Nm. The final step is quoted as 70 degrees. The bolts are single use.",
        evidence: "tisRodBolts",
      },
    ],
    tools: [
      {
        name: "External Torx socket set",
        kind: "Ordinary",
        purpose:
          "Fits the external Torx rod bolt heads. Check the bolt in hand before ordering a single socket size.",
        evidence: "bimmerworldRodBolt",
      },
      {
        name: "Torque wrench and angle dial",
        spec: "5 Nm, 20 Nm + 70°",
        kind: "BMW special",
        purpose: "Tightens the new rod bolts in three stages using angle dial 00 9 120.",
        evidence: "tisRodBolts",
      },
      {
        name: "Connecting rod guide mandrels",
        spec: "11 2 470 / 11 3 480",
        kind: "BMW special",
        purpose:
          "Screw into the rod bolt holes so the big end guides over the crankpin without nicking the journal.",
        evidence: "tisRodGuides",
      },
      {
        name: "Plastigage PG1",
        spec: "00 2 590",
        kind: "Specialist",
        purpose: "Checks big-end bearing clearance before final oiled assembly.",
        evidence: "tisPlastigage",
      },
    ],
    spares: [
      {
        name: "Connecting rod set",
        number: "11 24 1 437 212",
        quantity: "1 set",
        note: "Listed as “cracked” rods, meaning split by fracture",
        source: "catRods",
      },
      {
        name: "Rod bolt",
        number: "11 24 1 739 729",
        quantity: "12",
        note: "44 mm",
        source: "catRods",
      },
      {
        name: "Bearing shell, blue",
        number: "11 24 1 284 850",
        quantity: "6",
        note: "Standard, 45 mm pin",
        source: "catRods",
      },
      {
        name: "Bearing shell, red",
        number: "11 24 1 284 849",
        quantity: "6",
        note: "Standard, 45 mm pin",
        source: "catRods",
      },
      { name: "Small end bush", number: "11 24 1 278 209", quantity: "6", source: "catRods" },
    ],
    sources: ["rodLength", "torque", "catRods", "tisAngleDial"],
  },
  {
    id: "pistons",
    name: "Pistons and rings",
    summary: "The moving floor of the combustion chamber, sealed by three thin rings.",
    job: [
      "The piston takes the force of each burn and passes it to the rod through a 22 mm pin. Its skirt slides on a film of oil, and the rings do the sealing.",
      "The top two rings hold in the gas. The third scrapes oil off the wall and drains it back through the piston. BMW gave the M54 shorter piston skirts than the engine before it, with a graphite coating and lower-friction rings.",
    ],
    tryThis:
      "Leave the cutaway on and follow one colour. Each cylinder draws in, squeezes, burns and clears out, and the engine turns twice to do all four.",
    seal: "Three rings per piston. Their end gaps matter: too tight and the ring jams as it heats, too wide and gas escapes into the crankcase.",
    failures: [
      {
        title: "Oil consumption",
        text: "Owners who have opened these engines report the drain holes in the oil control ring blocking with carbon, so oil stays on the wall and burns. Test the crankcase ventilation first. It causes the same symptom and is far cheaper to fix.",
        evidence: "oilRings",
      },
      {
        title: "Low or uneven compression",
        text: "BMW gives 10 to 11 bar as the minimum, and all six should be close. If a low cylinder improves with a little oil down the plug hole, suspect the rings and not the valves.",
        evidence: "tisB22",
      },
    ],
    refit: [
      {
        title: "Piston and pin are a pair",
        text: "BMW matches them and says to replace them together. Keep every piston with its own pin and its own cylinder.",
        evidence: "tisPistons",
      },
      {
        title: "Measure the ring gaps",
        text: "Push each new ring into its own bore with an upturned piston and check the gap with a feeler gauge. Stagger the gaps when the rings go on.",
        evidence: "practice",
      },
    ],
    tools: [
      {
        name: "80 mm piston ring compressor",
        spec: "11 2 260 (2.2 bore)",
        kind: "BMW special",
        purpose:
          "Compresses the rings as the piston enters the 80 mm B22 bore. The 84 mm sleeve (11 8 141) is for 2.5 and 3.0 pistons only.",
        evidence: "tisPistonInstall",
      },
      {
        name: "Piston ring pliers",
        kind: "Specialist",
        purpose: "Opens rings squarely to slip them on and off without twisting or snapping them.",
        evidence: "tisPistonRings",
      },
      {
        name: "Outside micrometer",
        spec: "75 to 100 mm",
        kind: "Specialist",
        purpose: "Measures piston skirt diameter 10 mm up from the bottom edge to check clearance.",
        evidence: "tisPistonMeasure",
      },
      {
        name: "Feeler gauge set",
        spec: "0.10 to 0.30 mm top ring",
        kind: "Ordinary",
        purpose: "Checks each ring's end gap squarely inside its bore before assembly.",
        evidence: "tisRingClearance",
      },
    ],
    spares: [
      {
        name: "Piston ring kit",
        number: "11 25 7 516 838",
        quantity: "6",
        note: "Standard. First oversize 516 840",
        source: "catPistons",
      },
      {
        name: "Piston, Mahle",
        number: "11 25 7 504 899",
        quantity: "6",
        note: "Standard. First oversize 504 901",
        source: "catPistons",
      },
      {
        name: "Piston pin circlip",
        number: "07 11 9 934 460",
        quantity: "12",
        note: "C22×1.5",
        source: "catPistons",
      },
    ],
    sources: ["bmwE46Engines", "mahle", "catPistons"],
  },
  {
    id: "block",
    name: "Cylinder block",
    summary: "An aluminium casting with six iron cylinders set into it.",
    job: [
      "The block holds the crankshaft at the bottom and guides the pistons at the top. It is aluminium for weight. BMW says this design saved 51 lb over the iron block it replaced.",
      "Aluminium is too soft for piston rings to run on, so each cylinder has a cast iron liner. Coolant flows around the outside of the bores.",
    ],
    tryThis:
      "Turn the cutaway off and on. The darker tubes inside the pale casting are the iron liners.",
    seal: "Four faces are sealed: the head on top, the pan below, the timing case in front and the rear seal cover behind. The oil filter housing bolts to the side with its own gasket.",
    failures: [
      {
        title: "Head bolt threads pulling out",
        text: "The weak point of the aluminium block. Overheating softens the metal around the threads, and they strip when the new bolts are tightened. The damage often stays hidden until reassembly.",
        evidence: "headThreads",
      },
      {
        title: "Worn or oval bores",
        text: "There is little metal to spare. BMW allows a single rebore of 0.25 mm. Beyond that, the block needs new liners or replacing.",
        evidence: "bmwE46Engines",
      },
    ],
    refit: [
      {
        title: "Test the threads before the head comes off",
        text: "On an engine that has overheated, loosen and retighten each head bolt first. If they all hold, carry on, then check the deck for flatness and look for liners standing proud.",
        evidence: "headThreads",
      },
      {
        title: "Stripped threads can be repaired",
        text: "BMW's answer was a new engine. Specialists fit solid steel thread inserts using a drilling jig, sometimes with the engine still in the car.",
        evidence: "timeSert",
      },
    ],
    tools: [
      {
        name: "Dial bore gauge",
        spec: "80.000 mm, max 0.005 oval",
        kind: "Specialist",
        purpose: "Checks each liner at bottom, middle and top for wear, taper and out-of-round.",
        evidence: "tisBlockBores",
      },
      {
        name: "Straightedge and feeler gauges",
        spec: "max 0.15 mm warp",
        kind: "Specialist",
        purpose: "Checks the block deck for distortion after an overheat.",
        evidence: "timeSert",
      },
      {
        name: "Time-Sert kit and Baum drill jig",
        spec: "TS1015, M10×1.5, 24.5 mm",
        kind: "Specialist",
        purpose:
          "Keeps the drill and tap square while fitting solid steel inserts for pulled head bolt threads.",
        evidence: "timeSert",
      },
      {
        name: "Vacuum and compressed air",
        kind: "Ordinary",
        purpose: "Clears aluminium swarf from the bolt holes and water jacket after thread repair.",
        evidence: "timeSert",
      },
    ],
    spares: [
      {
        name: "Block gasket set",
        number: "11 11 1 432 478",
        quantity: "1",
        source: "catBlockParts",
      },
      {
        name: "Oil spray nozzle",
        number: "11 42 1 748 199",
        quantity: "6",
        note: "Oil jets listed with the block",
        source: "catBlockParts",
      },
      { name: "Block with pistons", number: "11 11 7 502 916", quantity: "1", source: "catBlock" },
    ],
    sources: ["bmwE46Engines", "catBlock", "catBlockParts", "tisPistonMeasure"],
  },
  {
    id: "head-gasket",
    name: "Head gasket",
    summary: "One thin sheet keeping fire, oil and coolant apart.",
    job: [
      "This is the hardest working seal in the engine. The large holes hold in combustion pressure. The smaller ones let coolant and oil pass between block and head without meeting each other.",
      "It also meters the coolant. BMW sends most of the flow through the head and lets only part of it into the block, controlled by the size of the holes in this gasket. The head stays cool while the cylinders run warmer, which cuts friction.",
    ],
    tryThis:
      "Look down on it with the engine exploded. Fourteen bolt holes surround six bores, so every cylinder is clamped at four corners.",
    seal: "The seal depends on even clamping. The gasket cannot make up for a warped head, a dirty deck or one bolt that will not hold.",
    failures: [
      {
        title: "Failure after overheating",
        text: "Usually the last step in a chain: a cooling part fails, the engine overheats, the aluminium head distorts, and the clamping force is no longer even.",
        evidence: "torque",
      },
      {
        title: "What to look for",
        text: "Coolant that disappears with no leak, bubbles in the expansion tank, white exhaust smoke that stays once warm, or milky oil. A chemical test for exhaust gas in the coolant settles it.",
        evidence: "practice",
      },
    ],
    refit: [
      {
        title: "Two thicknesses",
        text: "The standard gasket is 0.70 mm. The 1.00 mm version makes up for a head that has been skimmed. Measure the head, then order.",
        evidence: "catHeadParts",
      },
      {
        title: "Dry bolt holes",
        text: "BMW warns that oil trapped in the threaded holes can crack the block and gives a false torque reading. Clean and dry all fourteen.",
        evidence: "tisHead",
      },
    ],
    tools: [
      {
        name: "Hardwood spatula",
        kind: "Ordinary",
        purpose: "Scrapes old gasket residue off the aluminium deck and head without gouging them.",
        evidence: "tisHeadCoupe",
      },
      {
        name: "Precision straightedge and feelers",
        spec: "max 0.05 mm warp",
        kind: "Specialist",
        purpose: "Checks the head sealing face across its length and both diagonals.",
        evidence: "tisHeadFlatness",
      },
      {
        name: "Torque wrench and angle dial",
        spec: "40 Nm + 90° + 90°",
        kind: "BMW special",
        purpose:
          "Clamps the 14 head bolts in sequence using angle dial 00 9 120. The 30 Nm spec is for iron blocks only.",
        evidence: "tisHeadTorque",
      },
    ],
    spares: [
      {
        name: "Head gasket, 0.70 mm",
        number: "11 12 7 506 983",
        quantity: "1",
        note: "Standard, for the 80 mm bore 2.2",
        source: "catHeadParts",
      },
      {
        name: "Head gasket, 1.00 mm",
        number: "11 12 7 506 984",
        quantity: "1",
        note: "For a machined head",
        source: "catHeadParts",
      },
      {
        name: "Head bolt set",
        number: "11 12 1 740 065",
        quantity: "1 set",
        note: "M10×110, single use",
        source: "catHeadParts",
      },
      {
        name: "Head bolt washer",
        number: "11 12 7 550 856",
        quantity: "14",
        source: "catHeadParts",
      },
    ],
    sources: ["bmwE46Engines", "bmwE85Engine", "catHeadParts", "tisAngleDial"],
  },
  {
    id: "head",
    name: "Cylinder head",
    summary: "The lid on the cylinders, with a passage for everything going in or out.",
    job: [
      "Air comes in on one side and exhaust leaves on the other. Each cylinder has two intake valves, two exhaust valves and a spark plug in the middle.",
      "The camshafts sit in separate bearing ledges on top. The head also carries most of the engine's coolant, because it takes most of the heat.",
    ],
    tryThis:
      "Look from the front. The valves lean outwards on both sides, which leaves room for the spark plug between them.",
    seal: "Head gasket below and valve cover gasket above, with the intake and exhaust manifolds sealed on either side.",
    failures: [
      {
        title: "Warping",
        text: "An aluminium head bolted to an aluminium block still distorts if it gets hot enough. Lay a straight edge along it and across both diagonals any time it comes off.",
        evidence: "headThreads",
      },
      {
        title: "Cracks",
        text: "A crack can open only when hot, so it may not show on the bench. Have a head from an overheated engine pressure tested before you spend money on valves.",
        evidence: "practice",
      },
    ],
    refit: [
      {
        title: "Tighten from the middle out",
        text: "BMW numbers the bolts 1 to 14. The quoted values are 40 Nm, then 90 degrees, then another 90 degrees. The bolts are single use.",
        evidence: "torque",
      },
      {
        title: "Keep the bearing ledges matched",
        text: "The intake and exhaust ledges are separate parts. Label the caps and lifters by position so each goes back where it has worn in.",
        evidence: "practice",
      },
    ],
    tools: [
      {
        name: "Long thin-wall E12 Torx socket",
        spec: "E12, 83 30 0 490 856",
        kind: "Specialist",
        purpose:
          "Reaches down into the recessed head bolt bores where a standard thick-walled socket jams.",
        evidence: "turnerHeadSocket",
      },
      {
        name: "Camshaft locking and press kit",
        spec: "11 3 240 / 11 3 260",
        kind: "BMW special",
        purpose:
          "Both camshafts and their bearing ledges come off before you can reach the head bolts.",
        evidence: "tisCamPress",
      },
      {
        name: "Head pressure-testing fixture",
        spec: "11 7 390",
        kind: "BMW special",
        purpose:
          "Machine-shop rig that seals the water jacket to test for hidden cracks under pressure.",
        evidence: "tisHeadPressure",
      },
    ],
    spares: [
      {
        name: "Cylinder head with bearing ledges",
        number: "11 12 7 514 539",
        quantity: "1",
        source: "catHead",
      },
      {
        name: "Intake valve seat",
        number: "11 12 1 435 927",
        quantity: "12",
        note: "31.5 mm, first oversize",
        source: "catHead",
      },
      {
        name: "Exhaust valve seat",
        number: "11 12 1 435 930",
        quantity: "12",
        note: "28.5 mm, first oversize",
        source: "catHead",
      },
      {
        name: "Valve guide",
        number: "11 12 1 735 533",
        quantity: "As needed",
        note: "12.7 mm, first oversize",
        source: "catHead",
      },
    ],
    sources: ["bmwE46Engines", "tisHead", "catHead"],
  },
  {
    id: "valves",
    name: "Valves and lifters",
    summary: "Twenty-four small doors, each opened by a cam and shut by a spring.",
    job: [
      "The cam pushes a lifter, the lifter pushes the valve, and the spring brings it back. At 6,500 rpm that happens 54 times a second.",
      "The lifters fill with engine oil and take up the slack on their own, so there is no valve clearance to adjust. The 2.2 has smaller valves than its siblings: 30 mm intake and 27 mm exhaust, to suit its narrower bore.",
    ],
    tryThis:
      "Drag the crank slowly past 360 degrees and watch cylinder 1. The exhaust valves are closing as the intake valves open. That moment is called overlap.",
    seal: "Each stem has a small rubber seal that keeps the oil in the head out of the cylinder. When the valve is shut, its face seals against a hard ring pressed into the head.",
    failures: [
      {
        title: "Hardened stem seals",
        text: "Oil creeps down the stems while the engine stands or idles, then burns as a puff of blue smoke when you pull away.",
        evidence: "practice",
      },
      {
        title: "Ticking lifters",
        text: "A tick that fades as the engine warms often means a lifter that has drained down or is dirty. Check oil level and quality before replacing any.",
        evidence: "practice",
      },
      {
        title: "Bent valves",
        text: "Turning the engine with the cam timing wrong can push a valve into a piston. Rotate it by hand for two full turns before you ever use the starter.",
        evidence: "practice",
      },
    ],
    refit: [
      {
        title: "Do the seals while the head is off",
        text: "Two kits cover all 24 valves. It adds little to a head rebuild and saves a fiddly job later.",
        evidence: "catValvetrain",
      },
      {
        title: "Store lifters upright, in order",
        text: "They stay full of oil that way, and each returns to the bore and cam lobe it has worn against.",
        evidence: "practice",
      },
    ],
    tools: [
      {
        name: "Lifter suction cups and tray",
        spec: "11 3 250 / 11 3 030",
        kind: "BMW special",
        purpose:
          "Hold the bucket lifters as the bearing strip lifts off, and keep all 24 ordered by cylinder.",
        evidence: "tisLifterCups",
      },
      {
        name: "Valve spring compressor",
        spec: "11 0 342 / 11 1 441",
        kind: "BMW special",
        purpose: "Compresses the spring retainer so the two small collets can be lifted out.",
        evidence: "tisValveSprings",
      },
      {
        name: "Stem seal pliers",
        spec: "11 1 480",
        kind: "BMW special",
        purpose:
          "Reaches down the narrow spring pocket to pull old hardened stem seals off the guides.",
        evidence: "tisSealPliers",
      },
      {
        name: "6 mm seal sleeves and driver",
        spec: "11 1 960 / 11 1 200",
        kind: "BMW special",
        purpose:
          "Covers the sharp collet grooves while sliding new seals down the 6 mm stem and seating them home.",
        evidence: "tisSealSleeves",
      },
    ],
    spares: [
      {
        name: "Valve stem seal kit",
        number: "11 34 9 064 457",
        quantity: "2",
        source: "catValvetrain",
      },
      {
        name: "Intake valve",
        number: "11 34 1 438 381",
        quantity: "12",
        note: "30.0 mm head",
        source: "catValvetrain",
      },
      {
        name: "Exhaust valve",
        number: "11 34 7 502 351",
        quantity: "12",
        note: "27.0 mm head",
        source: "catValvetrain",
      },
      { name: "Valve spring", number: "11 34 7 504 268", quantity: "24", source: "catValvetrain" },
      {
        name: "Hydraulic lifter",
        number: "11 32 1 748 884",
        quantity: "24",
        source: "catValvetrain",
      },
      { name: "Valve collet", number: "11 34 1 461 405", quantity: "48", source: "catValvetrain" },
    ],
    sources: ["valvetrain", "catValvetrain", "tisValveSeals"],
  },
  {
    id: "camshafts",
    name: "Camshafts",
    summary: "The engine's memory of when each valve should open.",
    job: [
      "One shaft runs the intake valves and the other runs the exhaust. Each lobe is a round shaft with a bump on it. The height of the bump sets how far the valve opens, and its width sets for how long.",
      "They turn at half crank speed, because each valve opens once for every two turns of the crank.",
      "On this engine the timing is not fixed. A hydraulic unit at the front, VANOS, twists both camshafts relative to the chain while the engine runs. That gets its own chapter.",
    ],
    tryThis:
      "Step the crank through 360 degrees and watch one lobe. It has turned only half way round.",
    failures: [
      {
        title: "Worn lobes",
        text: "Look for pitting or a dull band across the nose of each lobe. Lost lift means a cylinder that breathes less than the others.",
        evidence: "practice",
      },
      {
        title: "Timing faults that are not the cams",
        text: "Rattle, weak low-speed pull or a camshaft timing code usually point to worn VANOS seals. Check those before you suspect the shafts.",
        evidence: "torque",
      },
    ],
    refit: [
      {
        title: "Lower them evenly",
        text: "The valve springs push up hard. Undo the bearing caps a little at a time along the whole shaft, or it can crack.",
        evidence: "practice",
      },
      {
        title: "Lock the timing before removal",
        text: "The crank and both camshafts are held with special tools while the sprockets are set. Paint marks are not accurate enough with VANOS.",
        evidence: "practice",
      },
    ],
    tools: [
      {
        name: "Camshaft press",
        spec: "11 3 260",
        kind: "BMW special",
        purpose:
          "Holds the shaft down against valve spring pressure while releasing or tightening the caps so it does not snap.",
        evidence: "tisCamPress",
      },
      {
        name: "Camshaft locking blocks",
        spec: "11 3 240 / 11 3 244",
        kind: "BMW special",
        purpose: "Locks the rear flats of both camshafts square to the head at cylinder 1 TDC.",
        evidence: "tisCamLock",
      },
      {
        name: "Crankshaft TDC locking pin",
        spec: "11 2 300",
        kind: "BMW special",
        purpose:
          "Pins the flywheel through the block at cylinder 1 ignition TDC before setting timing.",
        evidence: "tisCrankPin",
      },
      {
        name: "Double VANOS setting plate",
        spec: "11 6 150",
        kind: "BMW special",
        purpose:
          "Sets the helical sprocket hubs to the timing marks before the VANOS unit goes back on.",
        evidence: "tisVanosPlate",
      },
      {
        name: "T30 Torx, 8 mm hex, 19 mm spanner",
        spec: "plus 10/11/13 mm sockets",
        kind: "Ordinary",
        purpose:
          "Removes the VANOS front plugs, left-hand piston bolts (T30), oil line banjo (19 mm) and mounting hardware.",
        evidence: "beisanVanos",
      },
    ],
    spares: [
      {
        name: "Intake camshaft",
        number: "11 31 1 438 079",
        quantity: "1",
        source: "catValvetrain",
      },
      {
        name: "Exhaust camshaft",
        number: "11 31 1 435 416",
        quantity: "1",
        source: "catValvetrain",
      },
      {
        name: "Camshaft sensor O-ring",
        number: "12 14 1 748 398",
        quantity: "2",
        note: "17×3",
        source: "catBlockParts",
      },
    ],
    sources: ["valvetrain", "bmwE46Engines", "catValvetrain"],
  },
  {
    id: "timing-chain",
    name: "Timing chains",
    summary: "Two chains that keep the valves and pistons in step.",
    job: [
      "The long lower chain runs from the crankshaft up to the exhaust camshaft. The short upper chain carries the drive across to the intake camshaft.",
      "The cam sprocket has twice as many teeth as the crank sprocket, which is what makes the camshafts turn at half speed. Tensioners take up slack and plastic rails stop the chain from whipping.",
    ],
    tryThis:
      "Look from the front and play the engine slowly. One turn of the small sprocket moves the large one half way.",
    seal: "The chains run in oil, so the case around them must seal. It has two metal gaskets, the front crank seal and sealant where it meets the head and pan.",
    failures: [
      {
        title: "Rattle on a cold start",
        text: "A second or two of noise before oil pressure builds points to the tensioner. A rattle that stays suggests worn rails or a stretched chain, though VANOS can sound similar.",
        evidence: "practice",
      },
      {
        title: "Plastic in the oil pan",
        text: "Brown or black fragments are pieces of guide rail. They can block the oil pickup, so find out where they came from.",
        evidence: "practice",
      },
    ],
    refit: [
      {
        title: "Rails and tensioner together",
        text: "If the timing case is already open during a restoration, renew the guide rails and tensioner, and inspect the chain and sprockets for wear.",
        evidence: "practice",
      },
    ],
    tools: [
      {
        name: "Primary chain pre-tensioner",
        spec: "11 4 220",
        kind: "BMW special",
        purpose:
          "Screws in place of the hydraulic tensioner to set light, repeatable slack while timing the cams.",
        evidence: "tisChainPreTensioner",
      },
      {
        name: "Very low-range torque wrench",
        spec: "0.7 Nm (00 9 250)",
        kind: "Specialist",
        purpose:
          "Sets the pre-tensioner to exactly 0.7 Nm before tightening the cam sprocket nuts.",
        evidence: "tisCamReplace",
      },
      {
        name: "Secondary tensioner pin and chain jig",
        spec: "11 3 292 / 11 6 180",
        kind: "BMW special",
        purpose:
          "Pins the upper tensioner compressed and aligns both upper sprockets with the short chain.",
        evidence: "tisChainJig",
      },
      {
        name: "Pin punch under 5 mm",
        spec: "< 5 mm",
        kind: "Ordinary",
        purpose: "Drives out the two locating dowels when pulling the lower timing cover.",
        evidence: "tisTimingCover",
      },
    ],
    spares: [
      { name: "Lower chain", number: "11 31 1 432 176", quantity: "1", source: "catChainLower" },
      {
        name: "Lower guide rail",
        number: "11 31 1 726 480",
        quantity: "1",
        source: "catChainLower",
      },
      {
        name: "Tensioner seal ring",
        number: "07 11 9 963 418",
        quantity: "1",
        note: "A26×31",
        source: "catChainLower",
      },
      { name: "Upper chain", number: "11 31 1 432 177", quantity: "1", source: "catChainUpper" },
      {
        name: "Upper chain tensioner",
        number: "11 31 1 738 700",
        quantity: "1",
        source: "catChainUpper",
      },
      {
        name: "Upper guide rail",
        number: "11 31 1 722 651",
        quantity: "1",
        source: "catChainUpper",
      },
      {
        name: "Timing case gaskets",
        number: "11 14 1 433 639",
        quantity: "1",
        note: "And 11 14 1 707 260, 1 off",
        source: "catTimingCase",
      },
    ],
    sources: ["chainRoute", "catChainLower", "catChainUpper", "catTimingCase"],
  },
  {
    id: "valve-cover",
    name: "Valve / tappet cover and gasket",
    summary: "The cover, its outer gasket and the seals around the six plug wells.",
    job: [
      "The cover closes the top of the engine over the camshafts. Inside it, a labyrinth separates oil droplets from crankcase fumes before those fumes go back to the intake.",
      "On the early cover shown here, one outer gasket seals the cover to the cylinder head. Two separate three-well seal strips keep valvetrain oil out of the six spark plug wells. These are not the head gasket below the head.",
    ],
    tryThis:
      "The inspection view lifts the cover but leaves the gaskets on their mating lands. Orange highlights the outer perimeter and the two three-well strips. Use Seat tappet cover to close the joint; real gaskets are black rubber.",
    seal: "A set of moulded rubber gaskets, held by fifteen nuts that each sit on a washer and a rubber seal. The rubber grips, not the nut, so more torque does not cure a leak.",
    failures: [
      {
        title: "Oil on the exhaust side, or a burning smell",
        text: "The outer gasket has gone hard and oil is dripping towards the hot manifold. This and the oil filter housing gasket are the two usual leaks on an M54.",
        evidence: "coverLeak",
      },
      {
        title: "Oil in the spark plug wells",
        text: "The inner gasket has failed. Oil soaks the plugs and coil boots and can cause a misfire.",
        evidence: "torque",
      },
      {
        title: "A leak that keeps coming back",
        text: "Pressure in the crankcase pushes oil past a good gasket. Have the ventilation system measured before you reseal it again.",
        evidence: "ventilation",
      },
    ],
    refit: [
      {
        title: "Two gasket sets, split by date",
        text: "The catalogue changes both the cover and its gaskets in September 2002. A car built in February 2001 takes the earlier set, unless someone has changed the cover.",
        evidence: "catCover",
      },
      {
        title: "Replace the nut seals as well",
        text: "There are fifteen, and they harden at the same rate as the main gasket.",
        evidence: "catCover",
      },
    ],
    tools: [
      {
        name: "10 mm deep socket",
        spec: '1/4" drive',
        kind: "Ordinary",
        purpose: "Reaches all 11 perimeter nuts and the 4 centre nuts over the long studs.",
        evidence: "ecsValveCover",
      },
      {
        name: "8 mm socket and T30 Torx bit",
        spec: "8 mm, T30",
        kind: "Ordinary",
        purpose:
          "Removes the two coil harness ground wires (8 mm) and the cabin microfilter housing (T30) for clearance.",
        evidence: "ecsValveCover",
      },
      {
        name: "Low-range torque wrench",
        spec: "8 to 10 Nm",
        kind: "Ordinary",
        purpose:
          "Tightens the 15 cover nuts gently (Beisan quotes 8 Nm, ECS quotes 10 Nm). The studs strip easily.",
        evidence: "beisanVanos",
      },
      {
        name: "Drei Bond 1209 sealant",
        kind: "Consumable",
        purpose:
          "Dabs into the sharp corners at the VANOS joint and rear half-moons before lowering the cover.",
        evidence: "ecsValveCover",
      },
    ],
    spares: [
      {
        name: "Gasket set, to September 2002",
        number: "11 12 9 070 990",
        quantity: "1",
        source: "catCover",
      },
      {
        name: "Gasket set, from September 2002",
        number: "11 12 0 030 496",
        quantity: "1",
        source: "catCover",
      },
      { name: "Nut seal", number: "11 12 1 437 395", quantity: "15", source: "catCover" },
      { name: "Oil filler cap seal", number: "11 12 7 526 447", quantity: "1", source: "catCover" },
      {
        name: "Valve cover, to September 2002",
        number: "11 12 1 432 928",
        quantity: "1",
        source: "catCover",
      },
    ],
    sources: [
      "bmwE46Engines",
      "ventilation",
      "catCover",
      "tisCylinderHeadCover",
      "earlyCoverGasket",
    ],
  },
];
