import type { Part } from "./part-types";

export const systemParts: ReadonlyArray<Part> = [
  {
    id: "ignition",
    name: "Ignition",
    summary: "Six coils, six plugs, and the sensors that decide when each cylinder fires.",
    job: [
      "Each cylinder has its own coil sitting directly above its spark plug, driven by Siemens MS43 engine management in firing order 1-5-3-6-2-4. Secondary voltage can reach 40,000 volts to jump the gap under peak compression.",
      "BMW specifies quad-electrode plugs (Bosch FGR 7DQP or NGK BKR 6E QUP) seated in the centre of each combustion chamber. Their gap is fixed and not adjusted.",
      "Timing comes from four sensors: a Hall crankshaft sensor reading a 58-tooth wheel with a two-tooth gap at the rear of the block, Hall sensors on both camshafts at the front of the head, and two knock sensors bolted under the intake manifold that retard a knocking cylinder in 3-degree steps.",
    ],
    tryThis:
      "The inspection view lifts the coils straight out of the central plug wells, leaving the valve cover fitted. The connector sockets and ignition cable duct face the exhaust side, opposite the oil filler. The rail on the intake side is the fuel rail, not the ignition loom.",
    seal: "Each coil boot seals the top of the spark plug well, while the valve cover's inner plug-well gaskets keep oil out from below. Both camshaft sensors seal into the front of the head with 17×3 O-rings, and the intake VANOS solenoid needs a new sealing ring whenever it comes out for access.",
    failures: [
      {
        title: "Single-cylinder misfire (P0301 to P0306)",
        text: "Internal coil breakdown or arcing across a cracked boot. Swap the suspect coil with a neighbouring cylinder: if the misfire follows the coil, it is confirmed faulty.",
        evidence: "e46VaultCoils",
      },
      {
        title: "Hard starting, long cranking or stalling",
        text: "Typical signs of a failing crankshaft position sensor. Check the DME fault memory before replacing parts.",
        evidence: "bmwMs43",
      },
      {
        title: "Loss of pull with VANOS shut off",
        text: "A failed intake or exhaust camshaft sensor drops MS43 into failsafe mode with no VANOS adjustment and noticeably less torque.",
        evidence: "bmwMs43",
      },
      {
        title: "Moisture or oil in the plug wells",
        text: "Oil leaking past the inner valve cover gasket or water getting past a boot can trigger misfires across several cylinders at once.",
        evidence: "bmwX5Engine",
      },
    ],
    refit: [
      {
        title: "Bolted coils to September 2002, rod coils after",
        text: "Early M54s (including February 2001 cars) use Bremi or Bosch coils held by two M6 bolts each, with ground straps at cylinders 1 and 6. From September 2002 BMW switched to push-in rod coils with no bolts.",
        evidence: "catCoilsEarly",
      },
      {
        title: "Spark plugs go in clean and dry",
        text: "BMW TIS lists 30 ± 3 Nm on ungreased M14×1.25 threads (Bentley quotes 25 Nm). Always start them by hand so you do not cross-thread the aluminium head.",
        evidence: "tisPlugTorque",
      },
      {
        title: "Clean knock sensor faces and protect impulse wheels",
        text: "Wipe the block mounting pads clean and dry under both knock sensors, and take care not to bend the camshaft impulse wheels when changing sensors.",
        evidence: "tisKnock",
      },
      {
        title: "Never probe coil terminal 1 with a test light",
        text: "Primary flyback voltage reaches roughly 350 volts when the field collapses.",
        evidence: "bmwMs43",
      },
    ],
    tools: [
      {
        name: "Spark plug socket and torque limiter",
        spec: "12 1 171 / 12 1 200",
        kind: "BMW special",
        purpose:
          "Deep thin-wall 16 mm plug socket (with rubber or magnetic insert) to reach down the plug tubes.",
        evidence: "tisPlugReplace",
      },
      {
        name: "10 mm and 8 mm sockets",
        spec: "10 mm, 8 mm",
        kind: "Ordinary",
        purpose:
          "Removes the two mounting bolts on each early coil (10 mm) and the ground straps at cylinders 1 and 6 (8 mm).",
        evidence: "beisanVanos",
      },
      {
        name: "32 mm solenoid spanner",
        spec: "32 2 110",
        kind: "BMW special",
        purpose: "Removes the intake VANOS solenoid so the intake camshaft sensor can come out.",
        evidence: "tisInCamSensor",
      },
      {
        name: "Torque wrench",
        spec: "10 to 30 Nm",
        kind: "Ordinary",
        purpose: "Torques bolted coils to 10 Nm and spark plugs to 30 ± 3 Nm.",
        evidence: "tisPlugTorque",
      },
    ],
    spares: [
      {
        name: "Ignition coil, Bremi",
        number: "12 13 7 599 219",
        quantity: "6",
        note: "To September 2002; Bosch 12 13 1 703 228",
        source: "catCoilsEarly",
      },
      {
        name: "Spark plug connector boot",
        number: "12 13 1 730 412",
        quantity: "6",
        note: "Bremi, to September 2002",
        source: "catCoilsEarly",
      },
      {
        name: "Spark plug, High Power",
        number: "12 12 0 037 607",
        quantity: "6",
        note: "NGK BKR6EQUP or Bosch FGR7DQP",
        source: "catCoilsEarly",
      },
      {
        name: "Crankshaft position sensor",
        number: "12 14 1 709 616",
        quantity: "1",
        source: "catSensors",
      },
      {
        name: "Camshaft sensor, intake",
        number: "12 14 7 539 165",
        quantity: "1",
        source: "catSensors",
      },
      {
        name: "Camshaft sensor, exhaust",
        number: "12 14 7 518 628",
        quantity: "1",
        source: "catSensors",
      },
      {
        name: "Camshaft sensor O-ring",
        number: "12 14 1 748 398",
        quantity: "2",
        note: "17×3",
        source: "catSensors",
      },
      {
        name: "Knock sensor harness",
        number: "13 62 7 568 422",
        quantity: "1",
        source: "catSensors",
      },
    ],
    sources: [
      "bmwMs43",
      "bmwX5Engine",
      "tisPlugs",
      "tisFiring",
      "catCoilsLate",
      "tisIgnitionHarness",
    ],
  },
  {
    id: "vanos",
    name: "Double VANOS",
    summary: "Hydraulic pistons at the front of the head that twist both camshafts on the move.",
    job: [
      "Double VANOS shifts the timing of both the intake and exhaust camshafts while the engine is running, using engine oil pressure. Each hydraulic piston pushes a helical-toothed cup into its camshaft sprocket, turning straight-line motion into rotation.",
      "At rest, the intake cam sits retarded and the exhaust cam sits advanced under a preload spring. To hold any intermediate position, Siemens MS43 pulses the intake and exhaust solenoids at roughly 100 to 220 Hz.",
      "Published double-VANOS travel is up to 40 crankshaft degrees on the intake cam and 25 degrees on the exhaust, broadening low-speed torque without giving up top-end breathing.",
    ],
    tryThis:
      "Explode the engine and look at the front of the head. The twin-barrel aluminium housing bolts in front of the upper chain with an orange steel gasket behind it and a solenoid on each side.",
    seal: "One flat steel gasket plus a dab of Drei Bond 1209 on the lower joint corners seals the housing to the head. Inside, each piston relies on two Teflon rings backed by rubber O-rings; outside, both solenoids, both front screw plugs and the oil supply banjo bolt each carry replaceable seals.",
    failures: [
      {
        title: "Hardened piston O-rings",
        text: "Heat flattens the factory rubber rings so oil leaks past the pistons, robbing torque below 3,000 rpm. Remove the unit and feel for loose piston fit in the bores to confirm.",
        evidence: "beisanVanos",
      },
      {
        title: "Exhaust VANOS fault code (P1397)",
        text: "On 2001 and later M54 engines, P1397 flags an exhaust-side adjustment fault. Rule out the exhaust camshaft position sensor before pulling the VANOS unit.",
        evidence: "beisanVanos",
      },
      {
        title: "Metallic rattle at light throttle",
        text: "Play inside the VANOS piston bearing assemblies creates a rattle that new seals alone will not quiet; fixing it takes a matched anti-rattle ring kit.",
        evidence: "bimmerworldVanos",
      },
      {
        title: "Wrong oil viscosity triggering faults",
        text: "Because the pistons run directly on engine oil pressure, overly thick oil can slow movement enough to set a DME fault.",
        evidence: "bmwX5Engine",
      },
    ],
    refit: [
      {
        title: "Never crank the engine with VANOS off",
        text: "With the helical cups disconnected, the intake shaft can slip out of time and push valves into pistons.",
        evidence: "tisVanos",
      },
      {
        title: "Piston screws have a left-hand thread",
        text: "They tighten anticlockwise. TIS quotes 10 Nm and Beisan quotes 8 Nm; check that your torque wrench actually clicks on left-hand threads, or the bolts will snap.",
        evidence: "tisVanosTorque",
      },
      {
        title: "Key tightening torques",
        text: "Front screw plugs 50 Nm, oil supply banjo bolt 32 Nm, and solenoids 30 Nm. Beisan quotes 8 Nm for the six M6 nuts and one bolt holding the unit to the head.",
        evidence: "tisVanosTorque",
      },
      {
        title: "Verify cam timing if swapping the unit",
        text: "BMW instructs checking and, if needed, resetting camshaft timing whenever the adjuster unit is replaced.",
        evidence: "tisVanos",
      },
    ],
    tools: [
      {
        name: "Camshaft and crank timing kit",
        spec: "11 2 300 / 11 3 240 / 11 4 220",
        kind: "BMW special",
        purpose:
          "Locks crank TDC, both camshafts and primary chain tension if timing needs resetting.",
        evidence: "tisVanos",
      },
      {
        name: "VANOS air adapter and cap pliers",
        spec: "11 3 450 / 11 6 170",
        kind: "BMW special",
        purpose:
          "Cycles the unit with 2 to 8 bar compressed air to check operation and removes blind caps.",
        evidence: "tisVanos",
      },
      {
        name: "32 mm solenoid wrench",
        spec: "11 6 420",
        kind: "BMW special",
        purpose: "Unscrews the large hex body of the intake and exhaust VANOS solenoids.",
        evidence: "tisVanosSolenoidTool",
      },
      {
        name: "T30 Torx, 8 mm hex and 19 mm spanner",
        spec: "T30, 8 mm hex, 19 mm",
        kind: "Ordinary",
        purpose:
          "Removes the front blind plugs (8 mm hex), left-hand piston bolts (T30) and oil line banjo (19 mm).",
        evidence: "beisanVanos",
      },
    ],
    spares: [
      {
        name: "Double VANOS adjuster unit",
        number: "11 36 1 440 134",
        quantity: "1",
        source: "catVanos",
      },
      {
        name: "VANOS steel gasket",
        number: "11 36 1 433 817",
        quantity: "1",
        source: "catVanos",
      },
      {
        name: "VANOS solenoid valve",
        number: "11 36 1 432 532",
        quantity: "2",
        source: "catVanos",
      },
      {
        name: "Solenoid O-ring",
        number: "11 36 1 703 713",
        quantity: "2",
        note: "21×2.5",
        source: "catVanos",
      },
      {
        name: "Front screw plug with seal",
        number: "11 36 1 438 338",
        quantity: "2",
        source: "catVanos",
      },
      {
        name: "VANOS oil pressure pipe",
        number: "11 36 1 705 532",
        quantity: "1",
        source: "catVanos",
      },
      {
        name: "Banjo bolt crush washer",
        number: "32 41 1 093 596",
        quantity: "4",
        note: "Copper A14×20, 2 per end",
        source: "catVanos",
      },
      {
        name: "Piston fit bolt",
        number: "11 36 1 748 745",
        quantity: "2",
        note: "Left-hand thread",
        source: "catVanos",
      },
    ],
    sources: ["bmwX5Engine", "bmwE46Engines", "vanosTech", "beisanVanos", "catVanos"],
  },
  {
    id: "cooling",
    name: "Cooling system",
    summary:
      "Pump, map-controlled thermostat, radiator and tank, and the system that ends most M54s.",
    job: [
      "The belt-driven water pump pushes coolant along a cast passage to the rear of the cylinder head first, then forward to the thermostat; only a metered portion enters the block. That keeps the combustion chambers cool while the bores run slightly warmer to cut friction.",
      "Siemens MS43 actively controls coolant temperature. Unheated, the thermostat begins to open around 103 °C (TIS lists approx. 97 °C stamped on the body); under load or above 113 °C, an internal electric heater opens it earlier to pull pump inlet temperature down toward 85 °C.",
      "Total fill with the heater core is 8.4 litres, pressurised to 2.0 bar by the expansion tank cap. On cars fitted with a mechanical fan clutch, it engages around 90 °C and releases at 60 °C.",
    ],
    tryThis:
      "Turn the engine and watch the water pump pulley and impeller spin at the front of the block, right beneath the thermostat housing. Turn Cutaway off to see the full radiator and expansion tank.",
    seal: "A 68×5 O-ring seals the water pump into the timing case (coat with coolant only, never grease). The thermostat and its housing are one part with a moulded gasket. Quick-fit hoses and the expansion tank seal on dry O-rings with no anti-seize, and both radiator and block drain plugs take new sealing rings.",
    failures: [
      {
        title: "Splitting expansion tank",
        text: "Heat cycles make the plastic tank brittle until a fine seam crack weeps or bursts under 2 bar pressure. Look for dried white crust along the side.",
        evidence: "e46VaultCooling",
      },
      {
        title: "Water pump impeller failure",
        text: "Plastic impellers can crack on the shaft or shed blades, causing rapid overheating with no visible leak on the floor.",
        evidence: "e46VaultCooling",
      },
      {
        title: "Thermostat stuck open or closed",
        text: "Fails open (gauge never reaches centre) or closed (rapid overheat while the lower radiator hose stays cool).",
        evidence: "e46VaultCooling",
      },
      {
        title: "Hidden leaks under pressure",
        text: "Pump the cold system to 1.5 bar and watch for two minutes. BMW considers it sound if the drop is no more than 0.1 bar.",
        evidence: "tisCoolantLeak",
      },
      {
        title: "Head coolant sensor fault",
        text: "If the rear head temperature sensor drops out, MS43 substitutes a fixed 80 °C reading.",
        evidence: "bmwMs43",
      },
    ],
    refit: [
      {
        title: "Fan clutch nut is left-hand thread",
        text: "On mechanical-fan cars, turn the 32 mm nut clockwise (facing the engine) to loosen. TIS lists 45 Nm for M54 (40 Nm general); with tool 11 5 040, 30 Nm on the wrench delivers 40 Nm.",
        evidence: "tisFanClutch",
      },
      {
        title: "Bleed slowly with the heater on full",
        text: "Cap and bleed screw open, ignition on, heater set to maximum temperature and lowest fan speed. Fill until bubble-free coolant flows from the bleed screw, shut it, warm until the thermostat opens, and set final level below 30 °C.",
        evidence: "tisBleed",
      },
      {
        title: "Light torques on plastic and aluminium",
        text: "Water pump nuts M6 10 Nm (M7 15, M8 22), thermostat bolts M6 10 Nm, block drain M14 25 Nm, radiator drain 2.5 Nm, and the plastic bleed screw just 2 Nm.",
        evidence: "tisCoolantTorque",
      },
      {
        title: "Never reuse old coolant",
        text: "BMW instructs draining completely and refilling with fresh mix rather than straining old coolant back in.",
        evidence: "tisCoolantRules",
      },
    ],
    tools: [
      {
        name: "32 mm fan spanner and pulley holder",
        spec: "11 5 040 / 11 5 030",
        kind: "BMW special",
        purpose:
          "Holds the water pump pulley bolts while breaking loose the left-hand fan clutch nut.",
        evidence: "tisFanClutch",
      },
      {
        name: "Two M6 jacking screws",
        spec: "M6 bolts",
        kind: "Ordinary",
        purpose:
          "Thread evenly into the pump flange ears to push a stuck pump straight out of the timing case.",
        evidence: "tisWaterPump",
      },
      {
        name: "Cooling system pressure tester",
        spec: "17 0 002 / 005 / 007 / 008",
        kind: "BMW special",
        purpose:
          "Pressurises the system to 1.5 bar for leak testing and verifies the 2.0 bar cap relief valve.",
        evidence: "tisCoolantLeak",
      },
      {
        name: "Low-range torque wrench",
        spec: "2 to 25 Nm",
        kind: "Ordinary",
        purpose:
          "Stops you snapping the 2 Nm plastic bleed screw or pulling the M6 water pump studs.",
        evidence: "tisCoolantTorque",
      },
    ],
    spares: [
      {
        name: "Mechanical water pump",
        number: "11 51 7 509 985",
        quantity: "1",
        source: "catWaterPump",
      },
      {
        name: "Water pump O-ring",
        number: "11 51 1 711 484",
        quantity: "1",
        note: "68×5",
        source: "catWaterPump",
      },
      {
        name: "Thermostat with housing",
        number: "11 53 1 437 040",
        quantity: "1",
        source: "catWaterPump",
      },
      {
        name: "Thermostat housing gasket",
        number: "11 53 7 509 357",
        quantity: "1",
        source: "catWaterPump",
      },
      {
        name: "Expansion tank, manual",
        number: "17 11 7 573 781",
        quantity: "1",
        source: "catExpansionTank",
      },
      {
        name: "Expansion tank cap",
        number: "17 11 7 639 022",
        quantity: "1",
        note: "2.0 bar",
        source: "catExpansionTank",
      },
      {
        name: "Upper radiator hose",
        number: "17 12 7 510 952",
        quantity: "1",
        source: "catWaterHoses",
      },
      {
        name: "Bleed screw",
        number: "17 11 1 712 788",
        quantity: "1",
        note: "To Oct 2003; later 11 53 7 793 373",
        source: "catWaterHoses",
      },
      {
        name: "Coolant hard-pipe O-ring",
        number: "11 53 1 435 808",
        quantity: "4",
        note: "20×3, under intake manifold",
        source: "catWaterHoses",
      },
      {
        name: "Radiator cooling unit",
        number: "17 11 7 505 661",
        quantity: "1",
        note: "Manual transmission",
        source: "catRadiator",
      },
    ],
    sources: [
      "bmwE46Engines",
      "bmwE85Engine",
      "bmwMs43",
      "tisStatData",
      "tisCoolantVol",
      "tisCapPressure",
      "tisFanData",
      "tisFanTorque",
      "tisPumpTorque",
      "tisStatTorque",
    ],
  },
  {
    id: "breathing",
    name: "Crankcase breathing",
    summary:
      "The oil separator and hoses behind most unexplained leaks, whistling and oil burning.",
    job: [
      "Combustion gas that slips past the piston rings pressurises the crankcase. On the M54, oily vapour leaves the front corner of the valve cover for a cyclone liquid-vapour separator tucked under the intake manifold.",
      "The cyclone spins oil droplets out and drains them back into the oil pan through a hose tied into the dipstick guide tube. Cleaned vapour rises into an external distribution rail feeding all six intake runners.",
      "A spring-loaded diaphragm balances manifold vacuum: narrow at idle, wider under load. BMW service bulletin SI B11 03 08 specifies 16.0 mbar (±10%) of crankcase vacuum on a healthy M54.",
    ],
    tryThis:
      "Follow the intake-side hoses from the front corner of the valve cover down to the cyclone canister, then down to the dipstick tube and back up to the distribution rail.",
    seal: "Four push-fit clipped components make up the circuit: valve cover vent pipe, pressure regulating valve, intake distribution pipe and dipstick return hose. The dipstick tube seals into the oil pan with a 19.5×3 O-ring.",
    failures: [
      {
        title: "Torn diaphragm or cracked hoses",
        text: "Causes mixture and lean codes (P0171/P0174), misfires, a loud whistling sound, or heavy vacuum making the oil filler cap hard to lift at idle.",
        evidence: "bmwMs43",
      },
      {
        title: "Blocked separator or return port",
        text: "Obstruction builds positive crankcase pressure that forces oil past the valve cover, oil pan and crankshaft seals.",
        evidence: "bmwSibCcv",
      },
      {
        title: "Cold-weather condensation freezing",
        text: "Water vapour collected in the valve can freeze solid in sub-zero weather, blocking crankcase breathing altogether; BMW lists cold-climate insulated versions.",
        evidence: "bluebeeCcv",
      },
      {
        title: "Oil consumption and smoke",
        text: "A failed valve or clogged dipstick drain pulls liquid oil straight into the intake. Test crankcase vacuum before condemning piston rings.",
        evidence: "e46VaultCcv",
      },
    ],
    refit: [
      {
        title: "Replace the valve and every hose together",
        text: "Heat bakes the plastic vent pipes brittle so they crack during removal. Bentley advises renewing all four parts at once.",
        evidence: "bentleyCcv",
      },
      {
        title: "Check the dipstick tube drain passage",
        text: "With the dipstick tube out, verify its internal oil return port is completely clear of sludge before fitting the new drain hose.",
        evidence: "bentleyCcv",
      },
      {
        title: "Can be done without removing the manifold",
        text: "Working from underneath after removing the airbox, boots and throttle gives tight but workable access. If the manifold comes off, renew its profile gaskets and torque M7 nuts to 15 Nm (M8 22 Nm, dipstick bracket 22 Nm).",
        evidence: "bentleyCcv",
      },
    ],
    tools: [
      {
        name: "Slack-tube manometer",
        spec: "99 00 0 001 410",
        kind: "BMW special",
        purpose:
          "Measures crankcase vacuum at the oil filler opening against the 16.0 mbar specification.",
        evidence: "bmwMs43",
      },
      {
        name: "Metric socket set and extensions",
        kind: "Ordinary",
        purpose:
          "Clears the airbox, intake boots, throttle housing and dipstick bracket to reach under the manifold.",
        evidence: "bentleyCcv",
      },
      {
        name: "Torque wrench",
        spec: "10 to 22 Nm",
        kind: "Ordinary",
        purpose:
          "Tightens the M8 dipstick bracket bolt (22 Nm) and intake manifold hardware if removed.",
        evidence: "tisDipstickTorque",
      },
    ],
    spares: [
      {
        name: "Pressure regulating valve (CCV)",
        number: "11 61 7 501 566",
        quantity: "1",
        note: "Cold-climate 11 61 7 533 400",
        source: "catCcv",
      },
      {
        name: "Valve cover vent hose",
        number: "11 15 7 532 649",
        quantity: "1",
        note: "Cold-climate 11 15 7 532 629",
        source: "catCcv",
      },
      {
        name: "Return pipe to dipstick tube",
        number: "11 61 7 504 536",
        quantity: "1",
        source: "catCcv",
      },
      {
        name: "Connecting line to manifold",
        number: "11 61 7 504 535",
        quantity: "1",
        note: "Cold-climate 11 61 7 533 399",
        source: "catCcv",
      },
      {
        name: "Upper vent pipe",
        number: "11 61 1 432 559",
        quantity: "1",
        note: "Cold-climate 11 61 7 533 398",
        source: "catCcv",
      },
      {
        name: "Dipstick tube O-ring",
        number: "11 43 1 740 045",
        quantity: "1",
        note: "19.5×3",
        source: "catPan",
      },
    ],
    sources: ["bmwMs43", "bmwSibCcv", "bentleyCcv", "ventilation", "tisManifoldTorque", "catCcv"],
  },
  {
    id: "intake-fuel",
    name: "Intake and fuel",
    summary: "Resonance manifold, DISA flap, electronic throttle, fuel rail and six injectors.",
    job: [
      "Incoming air flows through a Siemens hot-film air mass meter and twin rubber boots into the electronic throttle body. A Bosch T-shaped idle control valve sits right above the throttle and meters air through a 5.5 mm passage to one intake valve per cylinder.",
      "The plastic manifold holds the DISA resonance valve: vacuum holds its flap shut at low revs to create a longer intake path for midrange torque, then a spring opens it at higher rpm (BMW training cites 3,750 to 4,100 rpm depending on edition).",
      "A returnless fuel rail sits along the top of the runners at 3.5 bar (±0.2 bar), regulated inside the underbody fuel filter. Six Siemens twin-outlet injectors spray directly onto the intake valves.",
    ],
    tryThis:
      "Look along the intake side of the head: six curved runners arch into the plenum, with the rectangular DISA valve on the outer face, the throttle and boots underneath, and the steel fuel rail along the top.",
    seal: "A moulded profile gasket seals all six runners to the cylinder head. The throttle body takes a 75.5 mm profile gasket, the idle valve sits in a rubber grommet, DISA relies on an outer O-ring plus a small flap-shaft seal, and each injector carries upper and lower O-rings.",
    failures: [
      {
        title: "Loose DISA flap pin",
        text: "Rattling from the side of the intake manifold warns of a worn flap pivot. If the metal pin backs out it can drop into the plenum and enter a cylinder. Undo its two screws and check play.",
        evidence: "ecsDisa",
      },
      {
        title: "Split intake boots and vacuum leaks",
        text: "Underside cracks in the rubber boots or a leaking DISA shaft seal admit unmetered air past the MAF, causing rough idle and high positive fuel trims (lean codes P0171/P0174).",
        evidence: "e46VaultVacuum",
      },
      {
        title: "Sticking idle control valve",
        text: "Oil mist and carbon can jam the rotary shutter or block the small idle air passages, leading to hunting or stalling at junctions.",
        evidence: "bmwMs43Alt",
      },
      {
        title: "Leaking fuel injector",
        text: "Causes long hot cranking, fuel smell or a misfire on start-up. BMW checks rail bleed-off and investigates any drop greater than 0.5 bar.",
        evidence: "bmwMs43Alt",
      },
    ],
    refit: [
      {
        title: "Seat the idle valve grommet in the manifold first",
        text: "BMW TIS notes to press the new rubber grommet into the manifold housing first, then push the idle valve home.",
        evidence: "tisIcv",
      },
      {
        title: "Reset adaptations after replacing the throttle",
        text: "MS43 throttle adaptations must be reset with a diagnostic tool whenever the throttle body is swapped.",
        evidence: "tisThrottle",
      },
      {
        title: "Mark the oxygen sensor plugs near the rail",
        text: "The rear oxygen sensor connectors sit right beside the injector rail and are easy to cross on reassembly.",
        evidence: "tisFuelRail",
      },
      {
        title: "Relieve fuel pressure and observe light torques",
        text: "The rail holds 3 to 5 bar even with the key off. Torque manifold M7 nuts to 15 Nm (M8 22, M6 10), injector rail M6 bolts to 10 Nm and DISA screws to 10 Nm.",
        evidence: "tisFuelRail",
      },
    ],
    tools: [
      {
        name: "Fuel pressure gauge and relay bypass",
        spec: "13 5 220 / 61 3 050",
        kind: "BMW special",
        purpose: "Checks 3.5 bar delivery pressure and tests injectors for bleed-down.",
        evidence: "tisFuelPressure",
      },
      {
        name: "Hose clamp pliers",
        spec: "13 3 010",
        kind: "BMW special",
        purpose: "Releases and seats intake and fuel line clamps without nicking rubber boots.",
        evidence: "tisFuelPressure",
      },
      {
        name: "BMW diagnostic tool",
        kind: "Specialist",
        purpose:
          "Resets MS43 throttle adaptations after replacement and reads live short- and long-term fuel trims.",
        evidence: "tisThrottle",
      },
      {
        name: "Torque wrench and Torx bits",
        spec: "10 to 22 Nm",
        kind: "Ordinary",
        purpose: "Removes the DISA screws (10 Nm) and torques manifold nuts and fuel rail bolts.",
        evidence: "ecsDisa",
      },
    ],
    spares: [
      {
        name: "Intake manifold profile gasket set",
        number: "11 61 1 436 631",
        quantity: "1",
        source: "catIntake",
      },
      {
        name: "DISA adjuster unit",
        number: "11 61 7 544 806",
        quantity: "1",
        source: "catIntake",
      },
      {
        name: "Throttle housing profile gasket",
        number: "13 54 7 504 728",
        quantity: "1",
        note: "75.5 mm",
        source: "catThrottle",
      },
      {
        name: "Idle control valve grommet",
        number: "11 61 1 437 453",
        quantity: "1",
        source: "catIntake",
      },
      {
        name: "Upper rubber intake boot",
        number: "13 54 1 705 209",
        quantity: "1",
        source: "catMaf",
      },
      {
        name: "Lower intake elbow boot",
        number: "13 54 1 435 627",
        quantity: "1",
        source: "catMaf",
      },
      {
        name: "Fuel injector, Siemens",
        number: "13 53 7 546 244",
        quantity: "6",
        source: "catInjectors",
      },
      {
        name: "Injector O-ring, upper",
        number: "13 64 1 437 487",
        quantity: "6",
        note: "7.52×3.52",
        source: "catInjectors",
      },
      {
        name: "Injector O-ring, lower",
        number: "13 64 1 437 486",
        quantity: "6",
        note: "9.2×2.8",
        source: "catInjectors",
      },
    ],
    sources: [
      "bmwX5Engine",
      "bmwMs43Alt",
      "tisManifoldTorque",
      "tisInjectorTorque",
      "disaFailing",
      "catIntake",
      "catMaf",
      "catThrottle",
      "catInjectors",
    ],
  },
  {
    id: "oil-circuit",
    name: "Oil circuit",
    summary: "From the sump pickup and chain-driven pump to the filter housing and bearings.",
    job: [
      "A duocentric pump bolted under the front of the block is driven by its own short chain from the crankshaft nose. It draws oil through a submerged strainer and regulates gallery pressure to 4.0 bar (0.5 bar minimum at hot idle).",
      "Service fill with a new filter element is 6.5 litres. Pressurised oil passes through the vertical filter housing on the front intake side of the block, which splits flow to the main bearings, rods, top end and the dedicated banjo line feeding double VANOS.",
      "Six oil spray nozzles in the block (positioned in main bearing seats 2 to 7 on the 2.2 B22) spray oil onto the undersides of the piston crowns to carry away combustion heat.",
    ],
    tryThis:
      "Look beneath the front crank sprocket to see the short oil pump chain and pickup dish inside the pan, then look up the intake side of the block to the vertical filter canister and its orange gasket.",
    seal: "A moulded rubber profile gasket (11 42 1 719 855) seals the filter housing to the block. The filter lid carries a 91×4 O-ring plus two 7×2.5 stem O-rings, the VANOS oil line uses copper banjo crush washers, and inside the sump the pickup pipe and pressure control sleeve each take an O-ring.",
    failures: [
      {
        title: "Oil down the front-left of the block",
        text: "The filter housing profile gasket hardens and shrinks with age, weeping oil down the side of the block where it mimics a pan leak. Clean the area and trace the highest fresh oil.",
        evidence: "bimmerworldOfhg",
      },
      {
        title: "Oil pump sprocket nut backing off",
        text: "Sustained high-rpm vibration can back the nut off until the sprocket slips off its splines, dropping oil pressure instantly. Risk is highest on tracked cars, though street failures happen.",
        evidence: "autopianPumpNut",
      },
      {
        title: "Oil pressure lamp or switch doubt",
        text: "Remove the switch at the base of the filter housing and screw in a mechanical gauge to compare against BMW's 0.5 bar hot-idle minimum and 4.0 bar governed spec.",
        evidence: "tisOilPressureCheck",
      },
    ],
    refit: [
      {
        title: "The oil pump sprocket nut is left-hand thread",
        text: "Tightens anticlockwise to 25 Nm. Always inspect or safety-wire it whenever the oil pan is dropped.",
        evidence: "tisOilPump",
      },
      {
        title: "Verify locating dowels and housing torques",
        text: "Check the two dowel sleeves on the block before bolting the housing back on. Torque the six M8 bolts to 22 Nm, the screw-on filter cap to 25 Nm, the VANOS banjo bolt to 32 Nm and the M12×1.5 pressure switch to 27 Nm.",
        evidence: "tisOilFilter",
      },
      {
        title: "Renew the pickup O-ring when the pump is out",
        text: "A flattened 20×3 pickup O-ring allows the pump to pull air instead of solid oil.",
        evidence: "tisOilPump",
      },
    ],
    tools: [
      {
        name: "Oil pressure gauge adapter set",
        spec: "11 4 050 / 13 3 061 / 063",
        kind: "BMW special",
        purpose:
          "Threads into the pressure switch port to confirm real hot-idle and regulated pressure.",
        evidence: "tisOilPressureCheck",
      },
      {
        name: "Torque wrench and metric sockets",
        spec: "22 to 32 Nm",
        kind: "Ordinary",
        purpose:
          "Tightens the six M8 housing bolts (22 Nm), filter cap (25 Nm), pressure switch (27 Nm) and VANOS banjo (32 Nm).",
        evidence: "tisOilFilterTorque",
      },
      {
        name: "Left-hand torque wrench",
        spec: "25 Nm, reverse thread",
        kind: "Specialist",
        purpose: "Required to torque the left-hand oil pump sprocket nut accurately.",
        evidence: "pumpNut",
      },
      {
        name: "Engine support cross member",
        spec: "00 0 200",
        kind: "BMW special",
        purpose:
          "Holds the engine while lowering the front subframe to drop the sump and reach the pump.",
        evidence: "tisSupportBeam",
      },
    ],
    spares: [
      {
        name: "Oil filter housing profile gasket",
        number: "11 42 1 719 855",
        quantity: "1",
        source: "catOilFilter",
      },
      {
        name: "Oil filter element kit",
        number: "11 42 7 512 300",
        quantity: "1",
        source: "catOilFilter",
      },
      {
        name: "Filter cover O-ring",
        number: "11 42 1 741 000",
        quantity: "1",
        note: "91×4",
        source: "catOilFilter",
      },
      {
        name: "Filter stem O-ring",
        number: "11 42 7 549 573",
        quantity: "2",
        note: "7×2.5",
        source: "catOilFilter",
      },
      {
        name: "Oil pressure switch",
        number: "12 61 8 611 273",
        quantity: "1",
        note: "M12×1.5",
        source: "catOilFilter",
      },
      {
        name: "Pickup pipe O-ring",
        number: "11 41 7 507 429",
        quantity: "1",
        note: "20×3",
        source: "catPump",
      },
      {
        name: "Oil pump sprocket nut",
        number: "07 11 9 905 857",
        quantity: "1",
        note: "M10×1, left-hand thread",
        source: "catPump",
      },
      {
        name: "Oil pump drive chain",
        number: "11 41 7 576 915",
        quantity: "1",
        source: "catPump",
      },
    ],
    sources: [
      "tisOilPumpData",
      "tisOilCapacity",
      "tisOilPumpTorque",
      "tisOilSwitch",
      "tisOilSwitchTorque",
      "tisMainBearingsSal",
      "bimmerworldPumpNut",
      "catOilFilter",
      "catPump",
    ],
  },
  {
    id: "exhaust",
    name: "Exhaust manifolds",
    summary: "Twin three-into-one manifolds with built-in catalysts and four oxygen sensors.",
    job: [
      "Exhaust leaves the head through two separate banks, cylinders 1 to 3 and 4 to 6, each carrying a catalytic converter welded directly into its manifold. Placing the catalysts right beside the head gets them up to operating temperature much faster from a cold start.",
      "Four Bosch LSH 25 oxygen sensors (0 to 800 mV) track the flow: two pre-cat regulating sensors sit on top of the collectors to trim fuel mixture, while two post-cat monitoring sensors near the outlet flanges check converter health.",
      "If a catalyst loses oxygen-storage capacity, the downstream sensor trace starts mirroring the upstream waveform and sets a catalyst efficiency fault.",
    ],
    tryThis:
      "Orbit behind the exhaust side to see both three-cylinder banks feed their cylindrical converters, with the pre-cat sensors on top and post-cat sensors near the lower flanges.",
    seal: "Two layered metal gaskets with integrated heat shields seal both banks against the head under sixteen M7 copper nuts. Two flat flange seals (18 10 7 502 346) join the outlets to the exhaust pipes, while the four oxygen sensors seal on their M18×1.5 threads.",
    failures: [
      {
        title: "Buzz at 1,000 to 1,200 rpm on early RHD cars",
        text: "BMW service bulletin SI 11 05 covers right-hand-drive M54s built up to April 2002 (including February 2001): the manifold heat shield buzzes against nearby hardware. Fit the revised gaskets with two damping pieces.",
        evidence: "tisSibRhdExhaust",
      },
      {
        title: "Cold-start ticking and seized studs",
        text: "A leaking manifold gasket ticks loudest on cold starts before heat expands the joint, and corroded M7 studs easily snap or back out of the aluminium head.",
        evidence: "e46VaultExhaust",
      },
      {
        title: "DME software false oxygen sensor codes",
        text: "On cars built up to September 2003, BMW notes that over-sensitive DME logic can trigger oxygen sensor faults that new sensors alone will not cure; check DME software first.",
        evidence: "tisSibO2Software",
      },
      {
        title: "Worn catalytic converter",
        text: "Confirmed by comparing live pre-cat and post-cat sensor graphs: a spent catalyst lets the rear trace mimic the front.",
        evidence: "bmwMs43Alt",
      },
    ],
    refit: [
      {
        title: "Remove the front manifold first",
        text: "BMW TIS states that the rear manifold (cylinders 4 to 6) can only come out once the front manifold (1 to 3) is removed.",
        evidence: "tisExhaustManifold",
      },
      {
        title: "Right-hand-drive steering spindle clearance",
        text: "On RHD cars, the exhaust sits beside the steering shaft. Detach the lower steering spindle (renewing its two Torx bolts, 32 30 1 094 718) and support the engine raised by about 5 mm to remove the right engine mount arm.",
        evidence: "tisSibRhdExhaust",
      },
      {
        title: "New copper nuts and thread compound",
        text: "Fit 16 new M7 copper nuts with copper paste to 20 Nm. Torque the four oxygen sensors to 50 Nm with anti-seize on the threads only, and mark the 1 to 3 and 4 to 6 rear sensor plugs before unplugging.",
        evidence: "tisExhaustTorque",
      },
    ],
    tools: [
      {
        name: "22 mm oxygen sensor sockets",
        spec: "11 7 020 / 11 7 030",
        kind: "BMW special",
        purpose:
          "Slotted 22 mm sockets shaped to clear the tight rear sensor bodies on banks 4 to 6 (020) and 1 to 3 (030).",
        evidence: "tisO2Tool20",
      },
      {
        name: "Engine support cross member",
        spec: "00 0 200",
        kind: "BMW special",
        purpose:
          "Lifts the engine roughly 5 mm so the right-hand mount arm can be removed for access.",
        evidence: "tisExhaustManifold",
      },
      {
        name: "Torque wrench",
        spec: "20 to 50 Nm",
        kind: "Ordinary",
        purpose: "Tightens the 16 M7 manifold nuts to 20 Nm and the four oxygen sensors to 50 Nm.",
        evidence: "tisO2Torque",
      },
    ],
    spares: [
      {
        name: "Manifold gasket with heat shield",
        number: "11 62 7 522 585",
        quantity: "2",
        note: "RHD; fit damping pieces 11 62 7 522 386 on cars to May 2002",
        source: "catExhaust",
      },
      {
        name: "Exhaust manifold copper nut",
        number: "11 72 1 437 202",
        quantity: "16",
        note: "M7",
        source: "catExhaust",
      },
      {
        name: "Lower flange flat seal",
        number: "18 10 7 502 346",
        quantity: "2",
        source: "catExhaust",
      },
      {
        name: "Exhaust flange nut",
        number: "18 30 1 737 774",
        quantity: "4",
        note: "M10",
        source: "catExhaust",
      },
      {
        name: "Regulating oxygen sensor, cyl 1–3",
        number: "11 78 7 503 441",
        quantity: "1",
        note: "570 mm lead, RHD",
        source: "catLambda",
      },
      {
        name: "Regulating oxygen sensor, cyl 4–6",
        number: "11 78 1 437 586",
        quantity: "1",
        note: "990 mm lead, RHD",
        source: "catLambda",
      },
      {
        name: "Monitor oxygen sensor, post-cat",
        number: "11 78 1 433 940",
        quantity: "2",
        note: "990 mm lead, RHD",
        source: "catLambda",
      },
    ],
    sources: [
      "bmwX5Engine",
      "bmwE46Engines",
      "bmwMs43Alt",
      "tisO2Replace",
      "bimmerworldStud",
      "catExhaust",
      "catLambda",
    ],
  },
  {
    id: "front-end",
    name: "Front of the engine",
    summary:
      "Timing cover, front crank seal, two serpentine belts, alternator, power steering and A/C.",
    job: [
      "The lower timing cover seals the timing chains inside the front of the block and holds the front crankshaft radial seal. Just ahead of it, the crankshaft vibration damper doubles as the drive pulley for both serpentine belts.",
      "A 6-rib main belt (6PK×1538) drives the water pump, alternator and power steering pump across a tensioner and idler pulley on the intake side.",
      "A separate belt runs the air-conditioning compressor on the exhaust side: cars up to September 2002 take a 5-rib belt (5PK×863), changing to a 4-rib belt (4PK×863) later. BMW gives damper runout limits of 0.20 mm radial and 0.40 mm axial.",
    ],
    tryThis:
      "Look straight at the front of the engine and turn it slowly: the damper drives both belts, spinning the water pump, alternator and steering pump on the intake side and the A/C compressor on the exhaust side.",
    seal: "Two flat gaskets seal the lower timing cover to the block, with liquid sealant where it meets the head gasket and the oil pan gasket along the bottom edge. The 48×65×10 front crankshaft seal presses flush into the cover's bore.",
    failures: [
      {
        title: "Belt chirp, squeal or wobbling pulleys",
        text: "Worn tensioner or idler bearings develop play or roughness when spun by hand with the belt removed.",
        evidence: "e46VaultBelt",
      },
      {
        title: "Belts softened by oil or coolant leaks",
        text: "Leaks from the valve cover, oil filter housing or power steering lines swell belt rubber. BMW states any belt fouled with oil or hydraulic fluid must be replaced.",
        evidence: "tisMainBelt",
      },
      {
        title: "Oil mist behind the vibration damper",
        text: "A hardened front crankshaft lip seal flings oil outward off the hub. Pull the damper to confirm before blaming the timing cover gaskets.",
        evidence: "tisFrontSeal",
      },
      {
        title: "Hydraulic or mechanical tensioners",
        text: "BMW fitted both mechanical and hydraulic tensioners across the M54 run, and many cars have been converted. Inspect what is actually bolted on before ordering pulleys.",
        evidence: "tisAcBelt",
      },
    ],
    refit: [
      {
        title: "Central damper bolt is 410 Nm",
        text: "The single-use M18×1.5 hub bolt takes 410 Nm and a second person holding the brace. Check whether your damper is one-piece (central bolt) or two-piece (outer M8 bolts at 22 Nm), and line up the keyway groove on fitting.",
        evidence: "tisDamperTorque",
      },
      {
        title: "Timing cover tightening sequence",
        text: "Hold the new gaskets onto the cover with a light smear of grease, start every bolt at roughly 5 Nm, tighten alternately and go round again (M6 10, M7 15, M8 22, M10 47 Nm). Check the protruding head gasket edge for damage.",
        evidence: "tisTimingCoverSal",
      },
      {
        title: "Accessory torques and reused belt direction",
        text: "Mark the travel direction on any belt you plan to refit so it runs the same way. Power steering pump bolts 21 Nm (renew banjo sealing rings), A/C compressor M8 bolts 21 Nm, alternator pulley 70 Nm.",
        evidence: "tisMainBelt",
      },
    ],
    tools: [
      {
        name: "Damper holding brace and puller",
        spec: "11 8 190 / 200 / 210",
        kind: "BMW special",
        purpose:
          "Locks the damper against the 410 Nm central bolt and draws it off the crank snout.",
        evidence: "tisDamperReplace",
      },
      {
        name: "Front crank seal puller and installer",
        spec: "11 2 380 / 11 3 280",
        kind: "BMW special",
        purpose: "Extracts the old 48×65×10 seal and presses the new one flush with an oiled lip.",
        evidence: "tisFrontSeal",
      },
      {
        name: "22 mm socket and 410 Nm torque wrench",
        spec: "22 mm, 410 Nm",
        kind: "Specialist",
        purpose: "Breaks loose and torques the single-use M18×1.5 central damper bolt.",
        evidence: "bimmerworldCrankBolt",
      },
      {
        name: "24 mm alternator pulley socket",
        spec: "12 7 110",
        kind: "BMW special",
        purpose: "Removes and torques the alternator drive pulley to 70 Nm.",
        evidence: "tisAltTool",
      },
    ],
    spares: [
      {
        name: "Main serpentine belt (6PK×1538)",
        number: "11 28 7 636 379",
        quantity: "1",
        source: "catMainBelt",
      },
      {
        name: "A/C compressor belt (5PK×863)",
        number: "11 28 1 437 450",
        quantity: "1",
        note: "To September 2002; 4PK×863 11 28 7 512 762 later",
        source: "catAcBelt",
      },
      {
        name: "Main belt deflection idler pulley",
        number: "11 28 7 841 228",
        quantity: "1",
        source: "catMainBelt",
      },
      {
        name: "A/C belt tensioner pulley",
        number: "11 28 1 433 571",
        quantity: "1",
        note: "To September 2002",
        source: "catAcBelt",
      },
      {
        name: "Front crankshaft radial seal",
        number: "11 14 2 249 532",
        quantity: "1",
        note: "48×65×10",
        source: "catTimingCase",
      },
      {
        name: "Timing case gaskets",
        number: "11 14 1 433 639",
        quantity: "1",
        note: "Plus 11 14 1 707 260, 1 off",
        source: "catTimingCase",
      },
      {
        name: "Central damper hub bolt",
        number: "11 21 1 720 633",
        quantity: "1",
        note: "M18×1.5, single use",
        source: "catDamper",
      },
      {
        name: "Vibration damper",
        number: "11 23 1 438 995",
        quantity: "1",
        note: "To September 2002",
        source: "catDamper",
      },
    ],
    sources: [
      "tisDamperData",
      "tisDamperTwoPiece",
      "tisCaseCoverTorque",
      "tisSteeringTorque",
      "tisAcTorque",
      "tisAltTorque",
      "catMainBelt",
      "catAcBelt",
      "catTimingCase",
      "catDamper",
    ],
  },
  {
    id: "back-end",
    name: "Back of the engine",
    summary: "Rear main seal, dual-mass flywheel, self-adjusting clutch and pilot bearing.",
    job: [
      "At the gearbox end of the crankshaft sits the rear main seal cover, followed by a dual-mass flywheel (240 mm outer diameter on the shared 320Ci unit) whose internal springs absorb firing pulses before they reach the transmission.",
      "The 2.2 manual uses a 228 mm 10-spline friction disc clamped under a self-adjusting clutch (SAC) pressure plate: an internal wedge ring turns as the lining wears to keep pedal weight steady over the life of the clutch.",
      "A sliding release bearing presses the diaphragm fingers, while a 15×32×10 pilot bearing pressed into the crankshaft nose centres the gearbox input shaft. BMW limits flywheel runout to 0.30 mm axial and 0.20 mm radial.",
    ],
    tryThis:
      "Orbit behind the gearbox end and pull the Explode slider: the rear seal cover, dual-mass flywheel, 228 mm clutch disc, self-adjusting pressure plate and release bearing fan out along the crank axis.",
    seal: "The 90×110×12 rear crankshaft radial seal is supplied fitted in its alloy end cover, backed by a steel gasket (11 14 1 432 240) to the block and sharing the oil pan gasket along the bottom with sealant at the two corners. Both the cover bolts and the eight flywheel bolts are sealant-coated because their threads enter oil spaces.",
    failures: [
      {
        title: "Clutch slip from wear or oil contamination",
        text: "Oil weeping past the rear main seal or unsealed flywheel bolts soaks the lining. BMW replaces the friction disc once lining thickness falls below 1 mm above the rivets.",
        evidence: "tisClutchTrouble",
      },
      {
        title: "Cracking noise in the last third of pedal travel",
        text: "BMW bulletin SI 21 02 covers M54B22 cars built up to June 2003: the SAC reset ring binds and cracks. The cure is the updated exchange clutch kit (21 21 7 523 620).",
        evidence: "tisSibSacCrack",
      },
      {
        title: "Difficulty engaging gears",
        text: "A seized crankshaft pilot bearing, a disc rusted to the input splines or a hydraulic fault keeps the input shaft spinning with the pedal pressed.",
        evidence: "tisClutchTrouble",
      },
      {
        title: "Judder or input-shaft noise after gearbox removal",
        text: "Missing locating dowels between the engine block and bellhousing pull the transmission out of line with the crankshaft.",
        evidence: "tisSibDowels",
      },
    ],
    refit: [
      {
        title: "Do not touch or kink the rear main seal lip",
        text: "Push the new cover straight onto the crank flange using only its supplied installation bush, with new sealant-coated bolts (M6 10 Nm, M8 22 Nm).",
        evidence: "tisRearSeal",
      },
      {
        title: "New micro-encapsulated flywheel bolts",
        text: "Clean all eight crank threads and fit new M12×1.5×50 bolts. Note that BMW's E46 TIS torque table omits the M54 row (listing 105 or 120 Nm on other engines; E46 Vault quotes 105 Nm), so confirm against your manual.",
        evidence: "tisFlywheelReplace",
      },
      {
        title: "Check clutch bolt grade and SAC locking spider",
        text: "Fit new M8 pressure plate bolts to 25 Nm (grade 8.8) or 34 Nm (grade 10.9). Remove a new SAC's transport locking piece only after bolting the cover down; a reused SAC must be reset first.",
        evidence: "tisClutchSac",
      },
      {
        title: "Never grease the guide sleeve, and check pilot bearing type",
        text: "BMW warns not to grease the release-bearing guide sleeve, and never to fit a crankshaft pilot bearing if a replacement flywheel already contains its own needle bearing.",
        evidence: "tisClutchRelease",
      },
    ],
    tools: [
      {
        name: "Flywheel locking tool",
        spec: "11 2 170",
        kind: "BMW special",
        purpose:
          "Locks the starter ring gear so the crank cannot turn while loosening or torquing flywheel bolts.",
        evidence: "tisFlywheelReplace",
      },
      {
        name: "SAC clutch press and centring mandrel",
        spec: "21 2 170 / 180 / 21 2 142",
        kind: "BMW special",
        purpose:
          "Preloads the self-adjusting pressure plate evenly and centres the 10-spline friction disc.",
        evidence: "tisClutchSac",
      },
      {
        name: "14 mm hex key",
        spec: "14 mm Allen",
        kind: "Ordinary",
        purpose:
          "Unscrews the SAC transport locking piece once the pressure plate is bolted to the flywheel.",
        evidence: "tisClutchSac",
      },
      {
        name: "15 mm pilot bearing puller and drift",
        spec: "11 2 340 / 11 2 350",
        kind: "BMW special",
        purpose:
          "Pulls the 15×32×10 pilot bearing from the crank nose and seats the replacement square.",
        evidence: "tisPilotBearing",
      },
    ],
    spares: [
      {
        name: "Rear crankshaft lip seal",
        number: "11 14 2 249 533",
        quantity: "1",
        note: "90×110×12; also in cover kit 11 14 1 438 274",
        source: "catBlockParts",
      },
      {
        name: "Rear seal cover steel gasket",
        number: "11 14 1 432 240",
        quantity: "1",
        source: "catBlockParts",
      },
      {
        name: "Dual-mass flywheel",
        number: "21 21 7 512 474",
        quantity: "1",
        note: "240 mm outer diameter",
        source: "catFlywheel",
      },
      {
        name: "Flywheel mounting bolt",
        number: "11 22 2 243 051",
        quantity: "8",
        note: "M12×1.5×50, micro-encapsulated",
        source: "catFlywheel",
      },
      {
        name: "Crankshaft pilot bearing",
        number: "11 21 1 720 310",
        quantity: "1",
        note: "15×32×10",
        source: "catFlywheel",
      },
      {
        name: "Clutch kit, 228 mm",
        number: "21 21 7 515 140",
        quantity: "1",
        note: "To March 2003; updated exchange 21 21 7 523 620",
        source: "catClutch",
      },
      {
        name: "Clutch release bearing",
        number: "21 51 7 521 471",
        quantity: "1",
        source: "catClutch",
      },
      {
        name: "Pressure plate bolt",
        number: "07 11 9 906 045",
        quantity: "6",
        note: "M8×16",
        source: "catClutch",
      },
    ],
    sources: [
      "bmwE46Engines",
      "tisFlywheelData",
      "tisFlywheelTorque",
      "tisClutchTorque",
      "tisCaseCoverTorque",
      "sachsClutch",
      "bimmerworldPilot",
      "e46VaultClutch",
      "catFlywheel",
      "catClutch",
      "catBlockParts",
    ],
  },
];
