const catalogueBase = "https://bmwfans.info/parts-catalog/E46-Coupe/Europe/320Ci-M54/R-N/browse";
const training = "https://archive.org/download/BMWTechnicalTrainingDocuments";
const tisCoupeBase = "https://workshop-manuals.com/bmw/3_series_e46/320ci_m54_coupe";
const tisSaloonBase = "https://workshop-manuals.com/bmw/3_series_e46/320i_m54_sal";

const catalogueSource = (page: string, title: string, section = "engine") => ({
  title: `Parts catalogue, E46 320Ci coupé: ${title}`,
  href: `${catalogueBase}/${section}/${page}`,
  kind: "Catalogue copy",
});

const tisCoupe = (path: string, title: string) => ({
  title: `BMW TIS: ${title}`,
  href: `${tisCoupeBase}/${path}`,
  kind: "BMW data, mirrored",
});

const tisSaloon = (path: string, title: string) => ({
  title: `BMW TIS: ${title}`,
  href: `${tisSaloonBase}/${path}`,
  kind: "BMW data, mirrored",
});

export const sources = {
  tisIgnitionHarness: tisSaloon(
    "2_repair_instructions/12__engine_electrical_system_(m54)/51__engine_wiring_loom/2_ra__replacing_wiring_harness_section_for_ignition_coils_(m54)/",
    "ignition-coil harness and cable-duct routing, E46 320i M54",
  ),
  tisCylinderHeadCover: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/12__cylinder_head_with_cover/1_ra__removing_and_installing_sealing_cylinder_head_cover_(m52tu___m54___m56)/",
    "cylinder-head cover removal and sealing, E46 320i M54",
  ),
  earlyCoverGasket: {
    title: "Elring early M54 gasket set: outer seal and two three-well strips (11129070990)",
    href: "https://www.bimmerworld.com/Engine/Gaskets/Valve-Cover-Gasket-Set-OEM-Elring-11129070990.html",
    kind: "Component supplier photograph",
  },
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
  bmwX5Engine: {
    title: "BMW Technical Training ST036: M54 Engine (X5 Complete Vehicle)",
    href: `${training}/ST036%20X5%20Complete%20Vehicle/03_M54%20Engine.pdf`,
    kind: "BMW document",
  },
  bmwMs43: {
    title: "BMW Technical Training ST055: Siemens MS42 and MS43 Engine Electronics",
    href: `${training}/ST055%20Engine%20Electronics%20(Archive%202)/01_MS42%20MS43.pdf`,
    kind: "BMW document",
  },
  tisPlugs: tisSaloon(
    "3_technical_data/12__engine_electrical_system_(m54)/12__ignition_wires_spark_plugs/1_td__ignition_harness_spark_plugs_m54/",
    "spark plugs specification, M54",
  ),
  tisFiring: tisSaloon(
    "3_technical_data/12__engine_electrical_system_(m54)/12__ignition_wires_spark_plugs/2_td__ignition_harness_spark_plugs_e46/",
    "firing order, E46 M54",
  ),
  tisPlugTorque: tisSaloon(
    "4_tightening_torques/12__engine_electrical_system_(m54)/12__ignition_wires_spark_plugs/1_azd__spark_plugs/",
    "spark plug tightening torque",
  ),
  tisPlugReplace: tisSaloon(
    "2_repair_instructions/12__engine_electrical_system_(m54)/12__ignition_wires_spark_plugs/1_ra__replacing_all_spark_plugs/",
    "replacing all spark plugs",
  ),
  tisInCamSensor: tisSaloon(
    "2_repair_instructions/12__engine_electrical_system_(m54)/14__electronic_switching_or_contr.units/2_ra__replacing_pulse_generator_on_inlet_camshaft_(m52tu___m54___m56)/",
    "replacing intake camshaft sensor",
  ),
  tisKnock: tisSaloon(
    "2_repair_instructions/12__engine_electrical_system_(m54)/14__electronic_switching_or_contr.units/5_ra__replacing_knock_sensor_(m52tu_m54_m56)/page_747/",
    "replacing knock sensors",
  ),
  tisVanos: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/36__variable_camshaft_timing/1_ra__removing_and_installing_or_replacing_double_vanos_adjustment_unit_(m52tu___m54_/page_666/",
    "removing and installing the double VANOS unit",
  ),
  tisVanosTorque: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/36__variable_camshaft_timing/1_azd__variable_camshaft_control/",
    "double VANOS tightening torques",
  ),
  tisVanosSolenoidTool: tisSaloon(
    "10_special_tool/11__engine_(m54)/40_swz__socket_wrench_waf32/",
    "32 mm VANOS solenoid wrench 11 6 420",
  ),
  vanosTech: {
    title: "Automotive Tech Info: BMW VANOS variable valve timing evolution and service",
    href: "https://automotivetechinfo.com/wp-content/uploads/2013/03/VANOS-Variable-Valve-Timing-Evolution-Troubles-Service.pdf",
    kind: "Trade press",
  },
  bimmerworldVanos: {
    title: "BimmerWorld: M52TU and M54 VANOS rattle repair kit",
    href: "https://www.bimmerworld.com/Engine/Engine-Maintenance/VANOS-Rattle-Repair-Kit-E46-E39-M52TU-M54.html",
    kind: "Retailer listing",
  },
  tisWaterPump: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/51__water_pump_with_drive/1_ra__removing_and_installing_complete_water_pump_(m52___s52___m52tu___m54___m56)/page_689/",
    "removing and installing the water pump",
  ),
  tisPumpTorque: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/51__water_pump_with_drive/1_azd__water_pump_and_drive/",
    "water pump tightening torques",
  ),
  tisFanClutch: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/52__fan/1_ra__removing_and_installing_replacing_fan_clutch_(s52___s54___m52___m52tu___m54___m5/page_692/",
    "removing and installing the fan clutch",
  ),
  tisFanTorque: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/52__fan/1_azd__fan/",
    "fan clutch tightening torque",
  ),
  tisFanData: tisSaloon(
    "3_technical_data/11__engine_(m54)/52__fan/1_td__fan_coupling_m54/",
    "fan clutch operating temperatures, M54",
  ),
  tisStatData: tisSaloon(
    "3_technical_data/11__engine_(m54)/53__thermostat_and_connections/1_td__thermostat_and_connections_m54/",
    "thermostat technical data, M54",
  ),
  tisStatTorque: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/53__thermostat_and_connections/1_azd__thermostat_and_connections/",
    "thermostat housing tightening torques",
  ),
  tisCoolantVol: tisSaloon(
    "3_technical_data/17__cooling_system_(m54)/0__coolant_checking_cooling_system/1_td__coolant_cooling_system_test_e46_m52tu_m54/",
    "cooling system capacity, E46 M54",
  ),
  tisCapPressure: tisSaloon(
    "3_technical_data/17__cooling_system_(m54)/0__coolant_checking_cooling_system/2_td__radiator_and_mounting_parts_m52tu_m54/",
    "radiator cap relief pressure, M54",
  ),
  tisCoolantRules: tisSaloon(
    "2_repair_instructions/17__cooling_system_(m54)/0__coolant_checking_cooling_system/1_ra__instructions_for_working_on_cooling_system/",
    "instructions for working on the cooling system",
  ),
  tisCoolantLeak: tisSaloon(
    "2_repair_instructions/17__cooling_system_(m54)/0__coolant_checking_cooling_system/3_ra__checking_cooling_system_for_water_leaks/",
    "pressure testing the cooling system",
  ),
  tisBleed: tisSaloon(
    "2_repair_instructions/17__cooling_system_(m54)/0__coolant_checking_cooling_system/6_ra__venting_cooling_system_and_checking_for_leaks_(m54___m56)/",
    "bleeding the cooling system (M54)",
  ),
  tisCoolantTorque: tisSaloon(
    "4_tightening_torques/17__cooling_system_(m54)/0__coolant_checking_cooling_system/1_azd__coolant/",
    "cooling system tightening torques",
  ),
  e46VaultCooling: {
    title: "E46 Vault: M54 cooling system failures",
    href: "https://catatwo.github.io/e46vault/problems/cooling-system/",
    kind: "Owner guide",
  },
  bmwSibCcv: {
    title: "BMW Service Bulletin SI B11 03 08: Crankcase ventilation pressure testing (NHTSA)",
    href: "https://static.nhtsa.gov/odi/tsbs/2018/MC-10145282-9999.pdf",
    kind: "BMW bulletin",
  },
  bentleyCcv: {
    title: "Bentley Publishers: E46 M54 crankcase breather valve replacement",
    href: "https://bentleypubs.atlassian.net/wiki/spaces/tech/pages/437454696/M54+crankcase+breather+valve+replacing+E46",
    kind: "Service manual",
  },
  tisDipstickTorque: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/43__oil_filling_dipstick/1_azd__guide_tube_for_oil_dipstick/",
    "oil dipstick guide tube tightening torque",
  ),
  tisManifoldTorque: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/61__intake_manifold/1_azd__intake_manifold/",
    "intake manifold tightening torques",
  ),
  e46VaultCcv: {
    title: "E46 Vault: M54 crankcase ventilation (CCV)",
    href: "https://catatwo.github.io/e46vault/problems/ccv-valve/",
    kind: "Owner guide",
  },
  bluebeeCcv: {
    title: "DIYAuto: Testing BMW pressure-controlled crankcase ventilation",
    href: "https://www.diyauto.com/manufacturers/bmw/generations/5-series-e39/diys/how-to-test-the-bmw-e39-pressure-controlled-crankcase-ventilation-system-ccv-by-bluebee",
    kind: "Owner guide",
  },
  bmwMs43Alt: {
    title: "BMW Technical Training ST055: MS42 and MS43 Fuel, Idle and DISA Systems",
    href: `${training}/ST055%20Engine%20Electronics%20%28Archive%201%29/3%20MS42%20MS43.pdf`,
    kind: "BMW document",
  },
  tisIcv: tisSaloon(
    "2_repair_instructions/13__fuel_system_(m54)/41__speed_governor/1_ra__replacing_idle_speed_control_valve_(m52tu_m54)/page_819/",
    "replacing the idle speed control valve",
  ),
  tisThrottle: tisSaloon(
    "2_repair_instructions/13__fuel_system_(m54)/54__throttle_and_operation/1_ra__removing_and_installing_sealing_throttle_assembly_(m54)/page_831/",
    "sealing and resetting the throttle assembly",
  ),
  tisFuelRail: tisSaloon(
    "2_repair_instructions/13__fuel_system_(m54)/53__injection_nozzle_and_lines/1_ra__replacing_complete_injection_pipe_(m54)/page_824/",
    "replacing the fuel injection rail",
  ),
  tisFuelPressure: tisSaloon(
    "2_repair_instructions/13__fuel_system_(m54)/31__fuel_pump_with_drive_and_line/2_ra__checking_fuel_pump_delivery_pressure_(m54)/page_809/",
    "checking fuel delivery pressure (M54)",
  ),
  tisInjectorTorque: tisSaloon(
    "4_tightening_torques/13__fuel_system_(m54)/64__start_valves/1_azd__fuel_injectors/",
    "fuel injector rail tightening torque",
  ),
  ecsDisa: {
    title: "ECS Tuning: BMW M54 DISA valve installation and failure inspection",
    href: "https://blog.ecstuning.com/bmw-m54-disa-valve-installation-instructions/",
    kind: "Retailer guide",
  },
  disaFailing: {
    title: "BMWTuning: Failing M54 DISA valve symptoms and seals",
    href: "https://bmwtuning.co/failing-disa-valve/",
    kind: "Secondary source",
  },
  e46VaultVacuum: {
    title: "E46 Vault: M54 vacuum leaks and intake boots",
    href: "https://catatwo.github.io/e46vault/problems/vacuum-leaks",
    kind: "Owner guide",
  },
  tisOilPumpData: tisSaloon(
    "3_technical_data/11__engine_(m54)/40__oil_supply/1_td__oil_pump_with_strainer_and_drive_m54/",
    "oil pump regulated pressure, M54",
  ),
  tisOilCapacity: tisSaloon(
    "3_technical_data/11__engine_(m54)/40__oil_supply/2_td__oil_supply_e46___m54___rear_end/",
    "engine oil fill volume, E46 M54",
  ),
  tisOilFilter: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/42__oil_filter_and_lines/1_ra__removing_and_installing_complete_full-flow_oil_filter_(m52___s52___m52tu___m54_/page_686/",
    "removing and installing the oil filter housing",
  ),
  tisOilFilterTorque: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/42__oil_filter_and_lines/1_azd__oil_filter_and_pipes/",
    "oil filter housing tightening torques",
  ),
  tisOilPumpTorque: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/41__oil_pump_with_filter_and_drive/1_azd__oil_pump_with_strainer_and_drive/",
    "oil pump tightening torques",
  ),
  tisOilPressureCheck: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/40__oil_supply/1_ra__checking_engine_oil_pressure/",
    "checking engine oil pressure",
  ),
  tisOilSwitch: tisSaloon(
    "2_repair_instructions/12__engine_electrical_system_(m54)/61__oil_pressure-oil_temperature-oil_gauge/2_ra__removing_and_installing_replacing_oil_pressure_switch_(m52tu_m54_m56)/",
    "replacing the oil pressure switch",
  ),
  tisOilSwitchTorque: tisSaloon(
    "4_tightening_torques/12__engine_electrical_system_(m54)/61__oil_pressure-oil_temperature-oil_gauge/1_azd__oil_pressure_oil_temperature_oil_level_display/",
    "oil pressure switch tightening torque",
  ),
  tisMainBearingsSal: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/21__crankshaft_with_bearing/2_ra__replacing_all_main_crankshaft_bearing_shells_(m52___s52___m52tu___m54___m56)/",
    "main bearing shells and B22 oil spray nozzles",
  ),
  bimmerworldOfhg: {
    title: "BimmerWorld: M52/M54 oil filter housing profile gasket (11 42 1 719 855)",
    href: "https://www.bimmerworld.com/Engine/Gaskets/Oil-Filter-Housing-Gasket-OEM-E36-E46-E39-X3-X5-Z3-Z4-11421719855.html",
    kind: "Retailer listing",
  },
  autopianPumpNut: {
    title: "The Autopian: How the BMW oil pump sprocket nut backs off",
    href: "https://www.theautopian.com/how-one-little-nut-has-been-known-to-kill-bmws/",
    kind: "Trade article",
  },
  bimmerworldPumpNut: {
    title: "BimmerWorld: Oil pump nut with threadlocker for E46 M54",
    href: "https://www.bimmerworld.com/Engine/Gaskets/Oil-Pump-Nut-with-Threadlocker-BMW-E46-11417897238.html",
    kind: "Retailer listing",
  },
  tisExhaustManifold: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/62__exhaust_manifold/1_ra__removing_and_installing_both_exhaust_manifolds_with_catalytic_converters_(m52tu_/page_705/",
    "removing and installing both exhaust manifolds with catalytic converters",
  ),
  tisExhaustTorque: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/62__exhaust_manifold/1_azd__exhaust_manifold/",
    "exhaust manifold tightening torque",
  ),
  tisO2Replace: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/78__emission_control_oxygen_sensor/2_ra__replacing_both_oxygen_monitor_sensors_(m52tu___m54___m56)/page_713/",
    "replacing oxygen monitor sensors",
  ),
  tisO2Torque: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/78__emission_control_oxygen_sensor/1_azd__emissions-control_lambda_oxygen_sensor/",
    "oxygen sensor tightening torque",
  ),
  tisO2Tool20: tisSaloon(
    "10_special_tool/11__engine_(m54)/41_swz__socket_wrench_socket_waf_22/",
    "22 mm oxygen sensor socket 11 7 020",
  ),
  tisSibRhdExhaust: tisSaloon(
    "1_service_information/11__engine_(m54)/5_si__m54_rhd_exhaust_manifold_gasket_with_heat_shield_e36_e39_e46_m54/page_54/",
    "service bulletin: RHD M54 exhaust manifold gasket with heat shield",
  ),
  tisSibO2Software: tisSaloon(
    "1_service_information/11__engine_(m54)/4_si__engine_emergency_program_lamp_lights_up_e36_7_e39_e46_e52_e53_with_m54_s54_a/",
    "service bulletin: M54 DME oxygen sensor software sensitivity",
  ),
  bimmerworldStud: {
    title: "BimmerWorld: Genuine BMW M7×39 exhaust manifold stud",
    href: "https://www.bimmerworld.com/Engine/Gaskets/Genuine-BMW-Stud-Bolt-M7X39-11127506203-E39-E46-E53-E83-E85.html",
    kind: "Retailer listing",
  },
  e46VaultExhaust: {
    title: "E46 Vault: M54 exhaust manifold gaskets and faults",
    href: "https://catatwo.github.io/e46vault/engine/exhaust/manifold",
    kind: "Owner guide",
  },
  tisDamperData: tisSaloon(
    "3_technical_data/11__engine_(m54)/23__vibration_damper/2_td__vibration_damper_m54/",
    "vibration damper runout limits, M54",
  ),
  tisDamperTwoPiece: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/23__vibration_damper/2_azd__vibration_damper/",
    "two-piece vibration damper bolt torques",
  ),
  tisDamperReplace: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/23__vibration_damper/1_ra__removing_and_installing_or_replacing_vibration_damper_(m52tu___m54___m56)/page_596/",
    "removing and installing the vibration damper",
  ),
  tisTimingCoverSal: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/14__housing_cover/1_ra__removing_and_installing_lower_timing_case_cover_(m52___s52___m52tu___m54)/page_573/",
    "removing and sealing the lower timing case cover",
  ),
  tisFrontSeal: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/14__housing_cover/2_ra__replacing_radial_seal_in_lower_timing_case_cover/page_576/",
    "replacing the front crankshaft radial seal",
  ),
  tisCaseCoverTorque: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/14__housing_cover/1_azd__case_covers/",
    "timing and end cover tightening torques",
  ),
  tisMainBelt: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/28__v-ribbed_belt_w.tens.-deflect.elemt/1_ra__replacing_alternator_drive_belt_(m52___s52___m52tu___m54___m56)/page_614/",
    "replacing the main drive belt",
  ),
  tisAcBelt: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/28__v-ribbed_belt_w.tens.-deflect.elemt/2_ra__replacing_a_c_compressor_drive_belt_(m52___s52___m52tu___m54___m56)/",
    "replacing the A/C compressor drive belt",
  ),
  tisAltTorque: tisSaloon(
    "4_tightening_torques/12__engine_electrical_system_(m54)/31__alternator_with_drive_and_mounting/1_azd__alternator_with_drive_and_mounting_parts/",
    "alternator pulley and terminal torques",
  ),
  tisSteeringTorque: tisSaloon(
    "4_tightening_torques/32__steering_and_wheel_alignment/41__pump_and_oil_supply/1_azd__pump_and_oil_supply/",
    "power steering pump tightening torques",
  ),
  tisAcTorque: tisSaloon(
    "4_tightening_torques/64__heating_and_air_conditioning/52__compressor/1_azd__a_c_compressor/",
    "A/C compressor tightening torque",
  ),
  tisAltTool: tisSaloon(
    "10_special_tool/12__engine_electrical_system_(m54)/6_swz__socket_wrench_socket_waf_24/",
    "24 mm alternator pulley socket 12 7 110",
  ),
  e46VaultBelt: {
    title: "E46 Vault: M54 serpentine drive belts and pulleys",
    href: "https://catatwo.github.io/e46vault/maintenance/diy/drive-belt",
    kind: "Owner guide",
  },
  tisRearSeal: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/14__housing_cover/3_ra__replacing_crankshaft_radial_seal_(transmission_side)/page_578/",
    "replacing the rear crankshaft radial seal",
  ),
  tisFlywheelData: tisSaloon(
    "3_technical_data/11__engine_(m54)/22__flywheel/1_td__flywheel_m54/",
    "flywheel runout limits, M54",
  ),
  tisFlywheelReplace: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/22__flywheel/1_ra__removing_and_installing_or_replacing_flywheel_(m52___s52___m52tu___m54___s54)/page_593/",
    "removing and installing the flywheel",
  ),
  tisFlywheelTorque: tisSaloon(
    "4_tightening_torques/11__engine_(m54)/22__flywheel/1_azd__flywheel/",
    "flywheel bolt tightening torques",
  ),
  tisClutchSac: tisSaloon(
    "2_repair_instructions/21__clutch/21__clutch_with_driving_disc/1_t2_only_6_/page_1006/",
    "removing and installing self-adjusting clutch (SAC)",
  ),
  tisClutchTorque: tisSaloon(
    "4_tightening_torques/21__clutch/21__clutch_with_driving_disc/1_azd__clutch_disc_and_drive_plate/",
    "clutch pressure plate bolt torques",
  ),
  tisClutchRelease: tisSaloon(
    "2_repair_instructions/21__clutch/51__clutch_release_controller_w._lever/1_ra__removing_and_installing_or_replacing_clutch_release_bearing_lever/page_1010/",
    "replacing the clutch release bearing and lever",
  ),
  tisClutchTrouble: tisSaloon(
    "2_repair_instructions/21__clutch/90__troubleshooting/1_ra__troubleshooting_the_clutch/page_1024/",
    "clutch troubleshooting",
  ),
  tisPilotBearing: tisSaloon(
    "2_repair_instructions/11__engine_(m54)/21__crankshaft_with_bearing/3_ra__replacing_grooved_ball_bearing_in_crankshaft_(m52___s52___m52tu___m54___s50___s5/",
    "replacing the crankshaft pilot bearing",
  ),
  tisSibSacCrack: tisSaloon(
    "1_service_information/21__clutch/2_si__cracking_noises_when_clutch_is_operated_e36_7_e46_e39_e38_e53_with_m52_tu_m/",
    "service bulletin: cracking noises when operating SAC clutch",
  ),
  tisSibDowels: tisSaloon(
    "1_service_information/21__clutch/1_si__complaints_concerning_engine_clutch_transmission_(dowels_missing)_all_vehicles/",
    "service bulletin: missing engine-to-gearbox locating dowels",
  ),
  sachsClutch: {
    title: "Sachs Performance: E46 320i M54B22 228 mm clutch and 240 mm dual-mass flywheel data",
    href: "https://www.sachsperformance.com/en/clutch-kit/performance-clutch-sachs/bmw-3-e46/320i-125kw?ed=1",
    kind: "Manufacturer data",
  },
  bimmerworldPilot: {
    title: "BimmerWorld: Crankshaft pilot bearing (11 21 1 720 310)",
    href: "https://www.bimmerworld.com/Driveline-Shifter/Clutch-Parts/Pilot-Bearing-11-21-1-720-310.html",
    kind: "Retailer listing",
  },
  e46VaultClutch: {
    title: "E46 Vault: Clutch replacement and flywheel torque notes",
    href: "https://catatwo.github.io/e46vault/transmission/clutch/replacement",
    kind: "Owner guide",
  },
  e46VaultCoils: {
    title: "E46 Vault: M54 ignition coils",
    href: "https://catatwo.github.io/e46vault/problems/ignition-coils/",
    kind: "Owner guide",
  },
  tisB22: {
    title: "BMW TIS technical data: M54 B22, E46 320Ci coupé",
    href: `${tisCoupeBase}/3_technical_data/11__engine_(m54)/0__engine_general/2_td__engine_in_general_m54_b22`,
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
  tisAngleDial: tisCoupe(
    "10_special_tool/0__maintenance_and_general_data/165_swz__torque_angle_measuring_dial/",
    "torque angle measuring dial 00 9 120",
  ),
  tisSupportBeam: tisCoupe(
    "10_special_tool/0__maintenance_and_general_data/30_swz__cross_member/",
    "engine support cross member 00 0 200",
  ),
  tisSump: tisCoupe(
    "2_repair_instructions/11__engine_(m54)/13__oil_sump/1_ra__removing_and_installing_sealing_or_replacing_oil_sump_(m52tu___m54___m56)/page_580/",
    "removing and sealing the oil sump",
  ),
  tisPanTorque: tisCoupe(
    "4_tightening_torques/11__engine_(m54)/13__oil_sump/2_azd__oil_pan/",
    "oil pan tightening torques",
  ),
  tisDamperTorque: tisCoupe(
    "4_tightening_torques/11__engine_(m54)/23__vibration_damper/1_azd__vibration_damper/",
    "vibration damper tightening torque",
  ),
  tisDamperBrace: tisCoupe(
    "10_special_tool/11__engine_(m54)/47_swz__brace_(part_1)/",
    "vibration damper brace 11 8 190",
  ),
  tisDamperPuller: tisCoupe(
    "10_special_tool/11__engine_(m54)/49_swz__puller/",
    "vibration damper puller 11 8 210",
  ),
  tisFrontSealTools: tisCoupe(
    "10_special_tool/11__engine_(m54)/22_swz__installer_bush/",
    "front crankshaft seal installer 11 3 280",
  ),
  tisPlastigage: tisCoupe(
    "10_special_tool/0__maintenance_and_general_data/109_swz__plastigage_(5)/",
    "Plastigage PG1 bearing clearance check",
  ),
  tisMainBearings: tisCoupe(
    "2_repair_instructions/11__engine_(m54)/21__crankshaft_with_bearing/2_ra__replacing_all_main_crankshaft_bearing_shells_(m52___s52___m52tu___m54___m56)/page_599/",
    "replacing main crankshaft bearing shells",
  ),
  tisDialGauge: tisCoupe(
    "10_special_tool/0__maintenance_and_general_data/105_swz__dial_gauge_holder/",
    "dial gauge holder 00 2 500 for crankshaft axial play",
  ),
  tisRodGuides: tisCoupe(
    "10_special_tool/11__engine_(m54)/17_swz__guide_mandrel_(2)/",
    "connecting rod guide mandrels 11 2 470",
  ),
  tisPistonInstall: tisCoupe(
    "2_repair_instructions/11__engine_(m54)/25__piston_with_rings_and_pin/1_ra__removing_and_installing_or_replacing_all_pistons_(m52___s52___m52tu___m54___m56)/page_619/",
    "removing and installing pistons (80 mm ring compressor 11 2 260)",
  ),
  tisPistonRings: tisCoupe(
    "2_repair_instructions/11__engine_(m54)/25__piston_with_rings_and_pin/2_ra__replacing_piston_rings_on_all_pistons_(m52___s52___m52tu___m54___m56)/",
    "replacing piston rings",
  ),
  tisPistonMeasure: tisCoupe(
    "2_repair_instructions/11__engine_(m54)/25__piston_with_rings_and_pin/1_ra__removing_and_installing_or_replacing_all_pistons_(m52___s52___m52tu___m54___m56)/page_618/",
    "measuring pistons and cylinder bores",
  ),
  tisRingClearance: tisCoupe(
    "3_technical_data/11__engine_(m54)/25__piston_with_rings_and_pin/4_td__pistons_with_rings_and_pins_m54_b22/",
    "piston ring end clearance, M54 B22",
  ),
  tisBlockBores: tisCoupe(
    "3_technical_data/11__engine_(m54)/11__engine_block/2_td__engine_block_cylinder_crankcase_m54_b22/",
    "engine block bore tolerances, M54 B22",
  ),
  tisHeadCoupe: tisCoupe(
    "2_repair_instructions/11__engine_(m54)/12__cylinder_head_with_cover/2_ra__removing_and_installing_replacing_cylinder_head_(m52tu___m54___m56)/page_565/",
    "cleaning the head gasket face",
  ),
  tisHeadFlatness: tisCoupe(
    "2_repair_instructions/11__engine_(m54)/12__cylinder_head_with_cover/8_ra__resurfacing_cylinder_head_sealing_surface_(m52___m52tu___m54___m56)/",
    "cylinder head flatness limit (0.05 mm)",
  ),
  tisHeadTorque: tisCoupe(
    "4_tightening_torques/11__engine_(m54)/12__cylinder_head_with_cover/1_azd__cylinder_head_with_cover/",
    "cylinder head bolt tightening torques",
  ),
  tisHeadPressure: tisCoupe(
    "10_special_tool/11__engine_(m54)/43_swz__complete_pressure_testing_fixture/",
    "cylinder head pressure testing fixture 11 7 390",
  ),
  tisValveSprings: tisCoupe(
    "2_repair_instructions/11__engine_(m54)/34__valves_with_springs/3_ra__replacing_all_valve_springs_(m52___s52___m52tu___m54___m56)/page_669/",
    "replacing valve springs and storing lifters",
  ),
  tisValveSeals: tisCoupe(
    "2_repair_instructions/11__engine_(m54)/34__valves_with_springs/2_ra__replacing_all_valve_stem_seals_(m52___s52___m52tu___m54___m56)/page_667/",
    "replacing valve stem seals",
  ),
  tisLifterCups: tisCoupe(
    "10_special_tool/11__engine_(m54)/20_swz__suction_cup/",
    "lifter suction cups 11 3 250",
  ),
  tisSealPliers: tisCoupe(
    "10_special_tool/11__engine_(m54)/8_swz__pliers/",
    "valve stem seal pliers 11 1 480",
  ),
  tisSealSleeves: tisCoupe(
    "10_special_tool/11__engine_(m54)/9_swz__assembly_sleeves/",
    "valve stem seal assembly sleeves 11 1 960",
  ),
  tisCamPress: tisCoupe(
    "10_special_tool/11__engine_(m54)/21_swz__fixture/",
    "camshaft press 11 3 260",
  ),
  tisCamLock: tisCoupe(
    "10_special_tool/11__engine_(m54)/19_swz__locking_fixture/",
    "camshaft locking fixture 11 3 240",
  ),
  tisCrankPin: tisCoupe(
    "10_special_tool/11__engine_(m54)/13_swz__plug_mandrel/",
    "crankshaft TDC locking pin 11 2 300",
  ),
  tisVanosPlate: tisCoupe(
    "10_special_tool/11__engine_(m54)/36_swz__adjusting_plate/",
    "double VANOS setting plate 11 6 150",
  ),
  tisCamReplace: tisCoupe(
    "2_repair_instructions/11__engine_(m54)/31__camshaft/1_ra__replacing_camshaft_(m52tu___m54___m56)/page_644/",
    "camshaft timing and chain pre-tensioning",
  ),
  tisChainPreTensioner: tisCoupe(
    "10_special_tool/11__engine_(m54)/27_swz__chain_tensioner/",
    "primary chain pre-tensioner 11 4 220",
  ),
  tisChainJig: tisCoupe(
    "10_special_tool/11__engine_(m54)/38_swz__fixture/",
    "secondary sprocket and chain fixture 11 6 180",
  ),
  tisTimingCover: tisCoupe(
    "2_repair_instructions/11__engine_(m54)/14__housing_cover/1_ra__removing_and_installing_lower_timing_case_cover_(m52___s52___m52tu___m54)/page_583/",
    "removing and installing lower timing case cover",
  ),
  beisanVanos: {
    title: "Beisan Systems: 6-cylinder double VANOS procedure (E46/E39)",
    href: "https://beisansystems.com/6-cylinder-double-vanos-procedure-e46-e39/",
    kind: "Specialist guide",
  },
  ecsValveCover: {
    title: "ECS Tuning: BMW M54 valve cover gasket replacement",
    href: "https://assets.ecstuning.com/edoc/PDF_11508_BMW_M54_Valve_cover_gasket_replacement.pdf",
    kind: "Retailer guide",
  },
  turnerHeadSocket: {
    title: "Turner Motorsport: thin-wall E12 Torx head bolt socket (83 30 0 490 856)",
    href: "https://www.turnermotorsport.com/p-11461-head-bolt-e12-torx-socket-with-extension-38-drive/",
    kind: "Retailer listing",
  },
  bimmerworldCrankBolt: {
    title: "BimmerWorld: crankshaft vibration damper bolt (22 mm hex)",
    href: "https://www.bimmerworld.com/Engine/Gaskets/Crankshaft-Pulley-Dampener-Bolt-BMW-11211720633.html",
    kind: "Retailer listing",
  },
  bimmerworldRodBolt: {
    title: "BimmerWorld: connecting rod bolt with external Torx head",
    href: "https://www.bimmerworld.com/Engine/Gaskets/Connecting-Rod-Bolt-M9x47MM-11247589671.html",
    kind: "Retailer listing",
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
  catCoilsEarly: catalogueSource(
    "igtn_coil_sparkplug_connector_sparkplug",
    "ignition coils and spark plugs (to September 2002)",
    "engine_electrical_system",
  ),
  catCoilsLate: catalogueSource(
    "ignition_coil_spark_plug",
    "ignition coils and spark plugs (from September 2002)",
    "engine_electrical_system",
  ),
  catSensors: catalogueSource("sensors", "engine sensors", "engine_electrical_system"),
  catVanos: catalogueSource("cylinder_head_vanos", "double VANOS"),
  catWaterPump: catalogueSource("waterpump_thermostat", "water pump and thermostat"),
  catExpansionTank: catalogueSource(
    "expansion_tank_manual_transmission",
    "expansion tank (manual)",
    "radiator",
  ),
  catRadiator: catalogueSource("cooling_unit", "radiator", "radiator"),
  catWaterHoses: catalogueSource("cooling_system_water_hoses", "cooling hoses", "radiator"),
  catCcv: catalogueSource("crankcase_ventilation_oil_separator", "crankcase ventilation"),
  catIntake: catalogueSource("intake_manifold_system", "intake manifold and DISA"),
  catMaf: catalogueSource(
    "hot_film_air_mass_meter",
    "air mass meter and intake boots",
    "fuel_preparation_system",
  ),
  catThrottle: catalogueSource(
    "throttle_housing_assy",
    "throttle housing",
    "fuel_preparation_system",
  ),
  catInjectors: catalogueSource(
    "valves_pipes_of_fuel_injection_system",
    "fuel rail and injectors",
    "fuel_preparation_system",
  ),
  catOilFilter: catalogueSource("lubrication_system_oil_filter", "oil filter housing"),
  catExhaust: catalogueSource(
    "exhaust_manifold_with_catalyst",
    "exhaust manifolds and catalytic converters",
  ),
  catLambda: catalogueSource("lambda_probe_fixings", "oxygen sensors"),
  catMainBelt: catalogueSource(
    "belt_drive_water_pump_alternator",
    "main belt drive, tensioner and idler",
  ),
  catAcBelt: catalogueSource("belt_drive_climate_compressor", "A/C compressor belt drive"),
  catFlywheel: catalogueSource("flywheel_twin_mass_flywheel", "twin-mass flywheel"),
  catClutch: catalogueSource("clutch", "clutch disc, pressure plate and release bearing", "clutch"),
} satisfies Record<string, { title: string; href: string; kind: string }>;

export type SourceId = keyof typeof sources;
