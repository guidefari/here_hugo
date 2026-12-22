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
      "Leave the cutaway on and watch the plug tips as the engine turns. Each tip flashes right at top dead centre as its cylinder switches from compression to power.",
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
    sources: ["bmwMs43", "bmwX5Engine", "tisPlugs", "tisFiring", "catCoilsLate"],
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
];
