const catalogue = "https://bmwfans.info/parts-catalog/E46-Coupe/Europe/320Ci-M54/R-N/browse/engine";
const training = "https://archive.org/download/BMWTechnicalTrainingDocuments";

const catalogueSource = (page: string, title: string) => ({
  title: `Parts catalogue, E46 320Ci coupé: ${title}`,
  href: `${catalogue}/${page}`,
  kind: "Catalogue copy",
});

export const sources = {
  bmwE46Engines: {
    title: "BMW Technical Training ST034: E46 Engines (M52TU and M54)",
    href: `${training}/ST034%20E46%20Complete%20Vehicle/9%20Engines.pdf`,
    kind: "BMW document",
  },
  bmwE85Engine: {
    title: "BMW Technical Training: E85 M54 Engine",
    href: "http://www.unofficialbmw.com/images/03%20E85%20M54%20Engine.pdf",
    kind: "BMW document",
  },
  bmwE60Engine: {
    title: "BMW E60 engine training data for the 2.2, 2.5 and 3.0 (Chinese edition)",
    href: "https://share.qclt.com/bmw%E8%B5%84%E6%96%99/E60%20CHN/04%20E60_engine_chs.pdf",
    kind: "BMW document",
  },
  tisB22: {
    title: "BMW TIS technical data: M54 B22, E46 320Ci coupé",
    href: "https://workshop-manuals.com/bmw/3_series_e46/320ci_m54_coupe/3_technical_data/11__engine_(m54)/0__engine_general/2_td__engine_in_general_m54_b22",
    kind: "BMW data, mirrored",
  },
  tisPistons: {
    title: "BMW TIS technical data: pistons with rings and pins, M54 B22",
    href: "https://workshop-manuals.com/bmw/3_series_e46/320ci_m54_conver/3_technical_data/11__engine_(m54)/25__piston_with_rings_and_pin/3_td__pistons_with_rings_and_pins_m54_b22",
    kind: "BMW data, mirrored",
  },
  tisRodBolts: {
    title: "BMW TIS tightening torques: connecting rods and bearings",
    href: "https://workshop-manuals.com/bmw/3_series_e46/330ci_m54_coupe/4_tightening_torques/11__engine_(m54)/21__crankshaft_with_bearing/3_azd__connecting_rods_and_bearings",
    kind: "BMW data, mirrored",
  },
  tisHead: {
    title: "BMW TIS: removing and installing the cylinder head (M52TU, M54, M56)",
    href: "https://workshop-manuals.com/bmw/5_series_e39/530i_m54_sal/2_repair_instructions/11__engine_(m54)/12__cylinder_head_with_cover/2_ra__removing_and_installing_replacing_cylinder_head_(m52tu___m54___m56)/page_556",
    kind: "BMW data, mirrored",
  },
  tisOilPump: {
    title: "BMW TIS: removing and installing the oil pump (M52TU, M54, M56)",
    href: "https://workshop-manuals.com/bmw/3_series_e46/330i_m54_sal/2_repair_instructions/11__engine_(m54)/41__oil_pump_with_filter_and_drive/1_ra__removing_and_installing_replacing_oil_pump_(m52tu___m54___m56)",
    kind: "BMW data, mirrored",
  },
  headThreads: {
    title: "Engine Builder: BMW head bolt threads pulling out of the block",
    href: "https://www.enginebuildermag.com/2009/10/bmw-head-bolt-threads-pulling-out-of-block-during-engine-reassembly",
    kind: "Trade press, from a BMW bulletin",
  },
  timeSert: {
    title: "FCP Euro: How to Time-Sert an aluminium M54 block",
    href: "https://www.fcpeuro.com/blog/how-to-time-sert-an-aluminum-bmw-m54-engine-block-m52tu-m56",
    kind: "Retailer guide",
  },
  torque: {
    title: "Meksta: M54 rebuild and common faults, with torque values",
    href: "https://meksta.com/en/engines/bmw-m54",
    kind: "Machine shop",
  },
  rodLength: {
    title: "M54 structure and dimensions: rod lengths, crank materials, counterweights",
    href: "https://edukr.ru/en/gas-stations---gas-stations/dvigatel-bmw-m54-tehnicheskie-harakteristiki-i-foto-dvigatel-bmw-m54-tehnicheskie-harakteristik",
    kind: "Secondary source",
  },
  mahle: {
    title: "MAHLE Motorsport: M54B30 piston data sheet",
    href: "https://www.mahle.com/media/usa/motorsports/bmw-m54-b30-webpage.pdf",
    kind: "Manufacturer data",
  },
  valvetrain: {
    title: "M54B30 press specification: valve angles, lift, duration and VANOS range",
    href: "https://www.bimmerfest.com/threads/m54-engine-details.421650",
    kind: "Forum transcription",
  },
  ventilation: {
    title: "Department Six: M54 crankcase ventilation, citing BMW SI B11 03 08",
    href: "https://www.departmentsix.com/articles/bmw-m54-ccv-oil-separator-symptoms-diagnosis",
    kind: "Secondary source",
  },
  oilRings: {
    title: "E46 Fanatics: M54B30 oil consumption and the oil control ring",
    href: "https://www.e46fanatics.com/threads/m54b30-high-oil-consumption.1259657",
    kind: "Owner reports",
  },
  pumpNut: {
    title: "FCP Euro: safety-wiring the oil pump nut on an E36 or E46",
    href: "https://www.fcpeuro.com/blog/how-to-safety-wire-an-oil-pump-nut-on-your-bmw-e36-e46",
    kind: "Retailer guide",
  },
  panLeak: {
    title: "Pelican Parts: E46 oil pan gasket replacement",
    href: "https://www.pelicanparts.com/BMW/techarticles/BMW-3-Series-E46/105-ENGINE-Oil_Pan_Gasket_Replacement/105-ENGINE-Oil_Pan_Gasket_Replacement.htm",
    kind: "Retailer guide",
  },
  panAccess: {
    title: "E46 Fanatics: M54 oil pan and pump, stripped on a stand",
    href: "https://www.e46fanatics.com/threads/project-m54-engine-oil-pan-and-pump.912459",
    kind: "Owner reports",
  },
  chainRoute: {
    title: "Haris Cars: M54 engine guide",
    href: "https://hariscars.com/blog/bmw-m54-engine-guide",
    kind: "Secondary source",
  },
  coverLeak: {
    title: "Bimmerly: M54 reliability",
    href: "https://bimmerly.com/m54-reliability",
    kind: "Secondary source",
  },
  catCrank: catalogueSource("crankshaft_with_bearing_shells", "crankshaft"),
  catDamper: catalogueSource("belt_drive_vibration_damper", "vibration damper"),
  catRods: catalogueSource("crankshaft_connecting_rod", "connecting rods"),
  catPistons: catalogueSource("crankshaft_pistons", "pistons"),
  catBlock: catalogueSource("engine_block", "engine block"),
  catBlockParts: catalogueSource("engine_block_mounting_parts", "block mounting parts"),
  catHead: catalogueSource("cylinder_head", "cylinder head"),
  catHeadParts: catalogueSource("cylinder_head_attached_parts", "cylinder head attached parts"),
  catCover: catalogueSource("cylinder_head_cover", "cylinder head cover"),
  catValvetrain: catalogueSource("valve_timing_gear_cam_shaft", "camshafts and valves"),
  catChainLower: catalogueSource("timing_timing_chain_lower_p", "lower timing chain"),
  catChainUpper: catalogueSource("valve_train_timing_chain_upper_intake", "upper timing chain"),
  catTimingCase: catalogueSource("timing_case", "timing case"),
  catPan: catalogueSource("oil_pan_oil_level_indicator", "oil pan"),
  catPump: catalogueSource("lubrication_system_oil_pump_with_drive", "oil pump"),
} satisfies Record<string, { title: string; href: string; kind: string }>;

export type SourceId = keyof typeof sources;
