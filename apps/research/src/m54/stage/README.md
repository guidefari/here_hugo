# Procedural M54 geometry

The interactive assembly remains an explanatory reconstruction, not measured CAD.
Geometry changes use real component photographs for recognizable features, not
photo textures or redistributed seller assets.

References inspected by GPT-6.1 Sol, 27 December 2026:

- [B22 piston/rod, BMW 7504899](https://globalparts.co.uk/other-engine-parts/7504899/bmw-e46-e60-e85-320i-520i-2-2i-petrol-m54-engine-connecting-rod-piston-conrod):
  flared I-section rod, cap shoulders, open piston pin supports and side windows.
- [Nüral replacement-piston catalogue](https://katalog.federalmogulpowertrain.com.tr/urun/87-70208-std/):
  B22-only 49.5 mm piston height, 51 mm pin length and 1.2/1.5/2 mm rings.
  These dimensions are not applied to B25/B30.
- [Identified B22 engine gallery](https://globalparts.co.uk/engines/0140984/bmw-e46-320i-z4-e85-2-2i-bare-engine-m54-b22-226s1-170hp-68k-miles-warranty):
  rear deep sump, front shallow pan, ribbed block and molded cover.
  The pickup is routed into the rear bowl, with shallow-pan clearance for the
  existing front oil pump.

Casting ribs, port shapes, skirt windows, wall thicknesses, fillets, fastener
locations and sump contours are visual approximations. The existing deck height
and piston crown position remain unchanged: the replacement catalogue's 29.6 mm
compression height conflicts with that simplified stack. Exact OEM crown pockets
and position-dependent crank counterweights remain unresolved.

Parts retain their original assembly ownership so picking, cutaway, chapter focus,
explosion and animation share the same geometry. `engine-model.test.ts` exercises
all three variants, finite geometry/transforms, part ownership and rear sump placement.

## Stock ignition and tappet-cover identification

The early, bolted-coil layout is used consistently. In model coordinates the
intake side is +Z, exhaust is -Z, front/pulley end is -X and cylinder 6 is at +X.
Coil sockets and the ignition wiring duct face exhaust/-Z, opposite the oil
filler. Spark plugs and boots stay in the central wells. The intake-side fuel
rail is a different assembly.

Evidence:

- [BMW TIS, E46 320i M54 ignition harness](<https://workshop-manuals.com/bmw/3_series_e46/320i_m54_sal/2_repair_instructions/12__engine_electrical_system_(m54)/51__engine_wiring_loom/2_ra__replacing_wiring_harness_section_for_ignition_coils_(m54)/>):
  connector/duct orientation and cable-duct ground between cylinders 2 and 3.
- [BMW TIS, E46 320i M54 cover sealing](<https://workshop-manuals.com/bmw/3_series_e46/320i_m54_sal/2_repair_instructions/11__engine_(m54)/12__cylinder_head_with_cover/1_ra__removing_and_installing_sealing_cylinder_head_cover_(m52tu___m54___m56)/>):
  functional head/cover joint, distinct from removable cosmetic trim.
- [Photographed Elring early gasket set, 11129070990](https://www.bimmerworld.com/Engine/Gaskets/Valve-Cover-Gasket-Set-OEM-Elring-11129070990.html):
  one outer seal and two separate connected three-well strips.

```text
Lifted functional tappet / valve cover
                 ↑
Outer gasket on the head perimeter
Inner seals on plug-tube mouths: [O-O-O] [O-O-O]
                 ↓
Cylinder head, not the head-to-block gasket below it
```

`CoverGasket` inspection lifts the cover and coils, places the wiring duct aside,
and leaves the gasket set on its mating lands. `Coils` lifts only the coils and
boots, leaving plugs, wiring and the functional cover in place. Both modes stop
animation and hold the lower assembly together. Closing inspection restores the
normal playback/cutaway/explosion settings. Labels follow the camera; orange is
a teaching highlight, not the real black-rubber colour.

Gasket sections, end contours, seating heights, mounting-plate dimensions and
coil casing details remain procedural approximations. This is an upright
instructional assembly, not a calibrated engine-bay scan or a removal procedure.

## Whole-engine exterior and bay-identification pass

Reference-backed audit and whole-engine revisions, 27 December 2026:

- [Identified B22 bare engine gallery](https://globalparts.co.uk/engines/0140984/bmw-e46-320i-z4-e85-2-2i-bare-engine-m54-b22-226s1-170hp-68k-miles-warranty):
  lower-skirt orthogonal block casting lattice versus smooth upper cylinder
  bulges, stepped intake/exhaust head port faces, front timing chest with
  thermostat and water-pump openings, rear deep sump with exhaust-side drain
  plug, and high front-intake oil filter housing above the alternator bracket.
- [M54B22/B25 intake manifold family 11617525752 / 7501527](https://deutschcar27.fr/produit/collecteur-dadmission-bmw-e39-e46-e60-e61-e83-e85-z3-m54-oem-7501527/)
  and [Autoriven 7501527 gallery](https://autoriven.eu/bmw-oem-7501527-intake-manifold-for-m54-2-0-2-5l-326/):
  broad flattened plenum with parting lip, six wide noncircular runner lobes,
  upper secondary bridge, injector bosses, four-bolt underside throttle pad and
  side-mounted DISA aperture.
- [Wikimedia Commons BMW M54 engine-bay photographs](https://commons.wikimedia.org/wiki/Category:BMW_M54_engine)
  (including `File:BMW 330Ci Sport Convertible - Flickr - The Car Spy (15).jpg`
  for the E46 bay and `File:BMW M54B25 001.jpg`–`003.jpg`):
  front-intake oil filter cap access ahead of the manifold, VANOS lifting eye,
  valve-cover breather hose routing, red dipstick pull ring ahead of the DISA
  valve, intake accordion boot/MAF arrangement and E46 expansion tank beside the
  radiator.
- BMW Technical Training ST034 (E46 Complete Vehicle): confirms the stock E46
  installation tilts the engine 30° toward the exhaust side. The interactive
  stage intentionally keeps the bore axis upright so the z=0 cutaway plane,
  vertical explosion axes and service-inspection lifts remain legible and
  consistent across views.

Verified structural corrections made in this pass:

1. Enclosed the front timing chest with tapered lofted walls and rebuilt the
   asymmetric early valve cover with smoothly lofted cam banks and a
   forward-sloping organic VANOS dome so both timing chains and sprockets stay
   enclosed in solid view while remaining visible in cutaway.
2. Resolved the oil-filter-housing/alternator collision: placed the vertical
   oil filter housing and ribbed 36 mm hex cap cleanly at the front-intake corner
   ahead of the plenum, with the slotted alternator and power steering pump
   stacked below it and the A/C compressor low on the exhaust side.
3. Rebuilt both serpentine belts with exact pulley-tangent routing across crank,
   power steering, tensioner, alternator, idler, water pump and A/C pulleys.
4. Replaced the cylindrical plenum and round runner pipes with swept oval-section
   curved runner lobes (`sweptOval`) arching into an organically lofted,
   rounded-end 7501527-family plenum (`loftRings`), side DISA valve, underside
   throttle pad, ribbed accordion boot, MAF sensor and red dipstick pull ring.
5. Moved the block's orthogonal rib lattice from the upper wall to the lower
   skirt, rebuilt the E46 rear-sump oil pan as a single smoothly lofted casting
   from shallow bridge to rounded rear bowl, and added tapered close-coupled
   exhaust catalytic converters and heat-shielded 3-port flanges.

Explicit limits: dimensions, wall thicknesses, hose radii, belt tensioner arm
geometry, radiator fin pitch and fastener coordinates remain visual
approximations rather than measured CAD. Cosmetic top engine/coil trim covers
and surrounding E46 body/subframe/airbox housings are omitted so functional
components and service access remain visible.
