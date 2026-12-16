export const chapters = ["Exterior & wheels", "Chassis & engine", "Cabin & restoration"];

type Section = {
  id: string;
  name: string;
  caption: string;
  brief: string;
  notes: ReadonlyArray<[string, string]>;
};

export const sections: ReadonlyArray<Section> = [
  {
    id: "silhouette",
    name: "Coupé proportions",
    caption: "Start with the window line.",
    brief:
      "The February 2001 320Ci is the starting point. Look at the roof, the rear quarters and the height of the sill in profile.",
    notes: [
      ["Shape", "Photograph the car square on at stock height before deciding how much to change."],
      [
        "Arches",
        "Compare the narrow body with subtle metal widening. M3 shoulders are a visual reference; the panels and mounting points differ.",
      ],
    ],
  },
  {
    id: "bumpers",
    name: "Bumpers & skirts",
    caption: "Follow the lower edge.",
    brief:
      "Trace the line from the front apron through the sill to the rear valance. Keep enough clearance for everyday roads.",
    notes: [
      [
        "Front",
        "Study the standard early bumper, the M Tech II opening and the depth added by a splitter.",
      ],
      [
        "Side and rear",
        "Check how the skirt meets the rear arch and where the exhaust sits under the bumper.",
      ],
    ],
  },
  {
    id: "trim",
    name: "Lights & brightwork",
    caption: "Small changes, same early face.",
    brief:
      "Look at the grille surround, indicators, window trim, boot lip and tail lamps together.",
    notes: [
      [
        "Daylight",
        "Try chrome and Shadowline against the proposed paint. Compare amber and clear indicators in the same light.",
      ],
      [
        "Restoration",
        "Check lens clarity, weather seals, brittle clips and the finish of the black plastics before changing the design.",
      ],
    ],
  },
  {
    id: "paint",
    name: "Paint in daylight",
    caption: "Same colour, different light.",
    brief: "Look for a colour that carries the shoulder crease in sun, shade and overcast light.",
    notes: [
      ["Baseline", "Confirm the paint code on the car. The saved examples are colour studies."],
      [
        "Samples",
        "View silver, grey, deep green and brighter blues alongside the chosen wheel finish and cabin materials.",
      ],
    ],
  },
  {
    id: "wheels",
    name: "Wheel designs",
    caption: "Silver, mesh, radial, split spoke.",
    brief:
      "Start with the factory 17-inch Style 68M. Compare the face, spoke density and lip of the 32, 71, 194M and aftermarket designs.",
    notes: [
      [
        "Bulawayo set",
        "The advertised wheels look like E90 Style 194M. Confirm casting marks, part numbers, widths and offsets before treating them as genuine.",
      ],
      [
        "Condition",
        "Check for bends, cracks, old welds and tyre age. A photograph cannot establish fitment.",
      ],
    ],
  },
  {
    id: "fitment",
    name: "Tyres & ride height",
    caption: "Keep some sidewall.",
    brief:
      "Seventeen inches is the working preference for Zimbabwean roads. Compare the tyre shoulder, arch gap and clearance under the front lip.",
    notes: [
      [
        "Factory references",
        "Square: 8J ET47 with 225/45 R17. Staggered: 7.5J ET41 with 225/45 R17 front and 8.5J ET50 with 245/40 R17 rear.",
      ],
      [
        "Donor wheels",
        "The proposed ET34/37 set sits roughly 13 mm further out. The advertised rear is 245/45, not 245/40. Check tyre diameter, brake clearance, full lock and compression with a fitter.",
      ],
    ],
  },
  {
    id: "suspension",
    name: "Suspension",
    caption: "Composed on a rough road.",
    brief:
      "Near-factory height and good control on uneven roads come first. The saved coilover builds show stance, not a settled parts list.",
    notes: [
      [
        "Dampers & springs",
        "Compare Sachs or Bilstein B4 for comfort, B6 for firmer damping and B12/Eibach for a modest drop. Confirm axle loads and spring compatibility first.",
      ],
      [
        "Front end",
        "Inspect control arms, rubber bushes, top mounts, bump stops, boots and anti-roll bar links. Check the towers before fitting new hardware.",
      ],
      [
        "Rear end",
        "Inspect trailing arm, subframe and differential bushes, spring pads, shock mounts and joints. Finish with four-wheel alignment and a road test.",
      ],
    ],
  },
  {
    id: "brakes",
    name: "Brakes",
    caption: "Pedal feel, balance, clearance.",
    brief:
      "Start with a complete assessment of the 320Ci brakes. These photos show how the calipers sit behind the spokes, not a verified conversion.",
    notes: [
      [
        "Stock refresh",
        "Check discs, pads, calipers, hoses, hard lines, fluid, wear sensors and parking brake. Price the complete refresh first.",
      ],
      [
        "330Ci research",
        "The handover lists 325 mm front and 320 mm rear discs. Verify carriers, calipers, rear hubs, handbrake, backing plates, balance and wheel clearance with a specialist before committing.",
      ],
    ],
  },
  {
    id: "steering",
    name: "Steering & hubs",
    caption: "Find the play before alignment.",
    brief:
      "The aim is a quiet, accurate front end. These are inspection notes until we have photos of the actual rack and hubs.",
    notes: [
      [
        "Hydraulics",
        "Inspect the rack, pump, reservoir, hoses and fluid for leaks and signs of wear.",
      ],
      [
        "Linkage",
        "Check the steering coupling, inner and outer tie rods and rack boots. Record play before ordering parts.",
      ],
      [
        "Hubs & alignment",
        "Check wheel bearings and hardware. Set alignment after suspension work, then check steering feel and straight-line tracking on the road.",
      ],
    ],
  },
  {
    id: "shell",
    name: "Shell & rear floor",
    caption: "Look under the boot lining.",
    brief:
      "The boot and brace photos show access points. The condition of this car’s rear axle carrier panel still needs a lift inspection.",
    notes: [
      [
        "Rear axle carrier panel",
        "Inspect all four attachments, surrounding floor, internal spot welds and paths into the chassis rails. Discuss findings with an E46 body specialist before choosing reinforcement.",
      ],
      [
        "Steel first",
        "Check towers, trailing arm pockets, spring perches, sills, arches, jacking points and earlier repairs. Resolve rust and leaks before coatings or insulation.",
      ],
      [
        "Finish",
        "Restore seam sealer, cavity protection, underbody coating, heat shields, line clips and drains. Photograph the work before reassembly.",
      ],
    ],
  },
  {
    id: "cooling",
    name: "Engine bay & cooling",
    caption: "A tidy, serviceable six.",
    brief:
      "Keep the hoses, wiring and fasteners accessible. Use the saved bays to study routing, finishes and the contrast between metal and black plastics.",
    notes: [
      [
        "Health check",
        "Confirm the engine fitted, run diagnostics and check cooling, leaks, intake, ignition and oil consumption. Test compression if the findings warrant it.",
      ],
      [
        "Reliability",
        "Resolve cooling and electrical faults before power changes. Record the condition of mounts, hoses, seals and wiring.",
      ],
    ],
  },
  {
    id: "drivetrain",
    name: "Power & driveline",
    caption: "Drive the 2.2 first.",
    brief:
      "The factory M54B22 was rated at 125 kW and 210 Nm. A power target and a swap are both open questions.",
    notes: [
      [
        "Current car",
        "Identify the gearbox, differential, propshaft, axles and mounts. Establish what needs repair before discussing more torque.",
      ],
      [
        "BMW donor",
        "The M54B30 is the closest family candidate. Compare a complete 330Ci donor, including gearbox, electronics, rear axle and brakes, with restoring the 2.2.",
      ],
      [
        "Longer-term ideas",
        "The notes also mention a turbo M54, B58, JZ six and Lexus V8. Weigh right-hand-drive packaging, cooling, wiring, fabrication and registration as a complete project.",
      ],
    ],
  },
  {
    id: "seats",
    name: "Seats & upholstery",
    caption: "Bolsters, stitching, colour.",
    brief:
      "Try black leather, cinnamon, oxblood and charcoal Alcantara against a dark dashboard. Carry the choice through the rear bench and door cards.",
    notes: [
      [
        "Seat shape",
        "Compare re-covering the current seats with factory coupé sport seats. Keep tilt-forward access to the rear.",
      ],
      [
        "Compatibility",
        "Verify rails, wiring, occupancy sensors and restraint compatibility. Confirm the actual upholstery code before ordering material.",
      ],
    ],
  },
  {
    id: "materials",
    name: "Cabin finishes",
    caption: "Follow the trim across the dash.",
    brief:
      "Look at the door pulls, sill plates, console, headliner and the band of trim across the dashboard.",
    notes: [
      [
        "Materials",
        "Try brushed aluminium against the chosen upholstery. Match the door cards, quarter trim and armrest.",
      ],
      [
        "Reassembly",
        "Label fixings and switches when stripping the cabin. Sort the headliner, carpets, parcel shelf and worn clips before final assembly.",
      ],
    ],
  },
  {
    id: "cockpit",
    name: "Driving position",
    caption: "What sits in your eyeline?",
    brief:
      "Study the view from a right-hand-drive seat: wheel rim, gauges, shifter and the reach to the centre stack.",
    notes: [
      [
        "Touch points",
        "Consider a refurbished sport steering wheel, fresh gaiters and a weighted knob if the gearbox is manual.",
      ],
      [
        "Instruments",
        "Keep the analogue dials legible through the wheel. Check illumination, switches and warning lamps.",
      ],
    ],
  },
  {
    id: "audio",
    name: "Audio & navigation",
    caption: "Physical buttons within reach.",
    brief:
      "Compare the factory radio, period navigation and a flush CarPlay installation. Keep climate controls easy to reach.",
    notes: [
      [
        "Audio",
        "Plan discreet speakers and provision for an amplifier or DSP. Run wiring while the interior is out.",
      ],
      [
        "Integration",
        "Check the heater controls, available depth and trim fit before committing to a screen.",
      ],
    ],
  },
  {
    id: "insulation",
    name: "Seals & insulation",
    caption: "Quiet without unnecessary weight.",
    brief:
      "Start with water leaks, frameless-window adjustment, door seals and loose trim. Check tyre noise, mounts and exhaust drone separately.",
    notes: [
      [
        "Dry shell",
        "Finish rust repairs and welding first. Preserve the door moisture barriers, drains, window travel and service access.",
      ],
      [
        "Layers",
        "Use butyl on resonant panels, closed-cell foam between rattling trim and acoustic fibre for absorption. Consider a heavier barrier only where justified.",
      ],
      [
        "Weight",
        "The provisional allowance is 20–30 kg. Measure the usable area and retain healthy original insulation. Keep restraint and airbag areas clear.",
      ],
    ],
  },
  {
    id: "baseline",
    name: "Restoration sequence",
    caption: "Document it before stripping it.",
    brief:
      "A February 2001 pre-facelift 320Ci in Zimbabwe. The saved cars are references. The build sheet and condition report still need confirming.",
    notes: [
      [
        "Record",
        "Photograph every side, the cabin, wheel stamps, engine and underside. Confirm mileage units, original options and service history.",
      ],
      [
        "Scope",
        "Separate urgent repairs from a full restoration and optional upgrades. Decide how far to strip the shell after inspection.",
      ],
      [
        "Order of work",
        "Resolve structural issues and mock up major changes first. Restore the rolling chassis, cooling and driveline, then finish paint, insulation, trim and audio.",
      ],
    ],
  },
];
