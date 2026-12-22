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
];
