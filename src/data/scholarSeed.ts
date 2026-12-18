import type { ConfidenceLevel, Flashcard, MistakeEntry, SubjectCode, TestScore } from '../utils/scholarLogic';

export interface NoteItem {
  id: string;
  title: string;
  subject: SubjectCode;
  topic: string;
  content: string;
  summary?: string;
  isCheatSheet: boolean;
  googleDocId?: string;
  googleDocUrl?: string;
  updatedAt: string;
}

export interface StudyTask {
  id: string;
  title: string;
  subject: SubjectCode | 'General';
  dueDate: string;
  priority: 'high' | 'medium' | 'low';
  completed: boolean;
}

export interface ScheduleBlock {
  id: string;
  timeRange: string;
  title: string;
  category: 'Deep Study' | 'Active Recall' | 'Past Paper' | 'Hobby' | 'Rest';
  subject: string;
  technique: string;
}

export interface ExamCountdown {
  id: string;
  subject: SubjectCode;
  paper: string;
  examDate: string;
  targetGrade: string;
}

export interface SyllabusTopic {
  id: string;
  subject: SubjectCode;
  code: string;
  title: string;
  paperFocus: string;
  subtopics: string[];
  confidence: ConfidenceLevel;
}

export interface WorkbookQuestion {
  id: string;
  subject: SubjectCode;
  topic: string;
  prompt: string;
  commandWord: string;
  marks: number;
  markSchemeKeywords: string[];
  workedSolution: string;
}

export interface StrategyVideo {
  id: string;
  title: string;
  url: string;
  channel: string;
  focus: string;
  keyTakeaways: string[];
}

export interface StemShort {
  id: string;
  subject: SubjectCode;
  title: string;
  educator: string;
  durationSec: number;
  youtubeId: string;
  youtubeUrl: string;
  conceptSummary: string;
  equation: string;
  visualKind: 'wave' | 'titration' | 'logic' | 'projectile' | 'vector' | 'atom';
  quickQuestion: string;
  quickAnswer: string;
}

export const GCE_SYLLABUS_PAPERS: Record<
  SubjectCode,
  { syllabusCode: string; edition: string; papers: Array<{ name: string; duration: string; marks: string; weight: string }> }
> = {
  Physics: {
    syllabusCode: '5054',
    edition: 'Cambridge GCE O Level (2025–2027)',
    papers: [
      { name: 'Paper 1: Multiple Choice', duration: '1h 00m', marks: '40 marks', weight: '30%' },
      { name: 'Paper 2: Theory', duration: '1h 45m', marks: '80 marks', weight: '50%' },
      { name: 'Paper 3 Practical / Paper 4 ATP', duration: '1h 30m / 1h 00m', marks: '40 marks', weight: '20%' },
    ],
  },
  Chemistry: {
    syllabusCode: '5070',
    edition: 'Cambridge GCE O Level (2025–2027)',
    papers: [
      { name: 'Paper 1: Multiple Choice', duration: '1h 00m', marks: '40 marks', weight: '30%' },
      { name: 'Paper 2: Theory', duration: '1h 45m', marks: '80 marks', weight: '50%' },
      { name: 'Paper 3 Practical / Paper 4 ATP', duration: '1h 30m / 1h 00m', marks: '40 marks', weight: '20%' },
    ],
  },
  'Computer Science': {
    syllabusCode: '2210',
    edition: 'Cambridge GCE O Level (2025–2027)',
    papers: [
      { name: 'Paper 1: Computer Systems', duration: '1h 45m', marks: '75 marks', weight: '50%' },
      { name: 'Paper 2: Algorithms, Programming & Logic', duration: '1h 45m', marks: '75 marks', weight: '50%' },
    ],
  },
  Mathematics: {
    syllabusCode: '4024',
    edition: 'Cambridge GCE O Level Syllabus D (2025–2027)',
    papers: [
      { name: 'Paper 1: Non-Calculator', duration: '2h 00m', marks: '100 marks', weight: '50%' },
      { name: 'Paper 2: Calculator', duration: '2h 00m', marks: '100 marks', weight: '50%' },
    ],
  },
};

export const INITIAL_SYLLABUS: SyllabusTopic[] = [
  // Physics 5054 (2025-2027)
  {
    id: 'syl-5054-1',
    subject: 'Physics',
    code: '5054.1',
    title: 'Motion, Forces and Energy',
    paperFocus: 'Papers 1, 2, 3/4',
    subtopics: [
      'Physical quantities, measurement & scalars vs vectors (vector triangle/parallelogram)',
      'Motion: speed-time & distance-time graphs, acceleration of free fall g = 9.8 m/s²',
      'Mass, weight (W = mg), density (ρ = m/V), and Hooke’s law F = kx',
      'Resultant force (F = ma), circular motion, turning effect (moment = Fd), centre of gravity',
      'Momentum (p = mv), impulse (FΔt = Δp), and conservation of momentum',
      'Energy stores, work done (W = Fd), KE = ½mv², GPE = mgΔh, efficiency & power (P = W/t)',
      'Pressure (p = F/A) and hydrostatic liquid pressure (Δp = ρgΔh)',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5054-2',
    subject: 'Physics',
    code: '5054.2',
    title: 'Thermal Physics',
    paperFocus: 'Papers 1, 2, 3/4',
    subtopics: [
      'Kinetic particle model of solids, liquids, gases & Brownian motion',
      'Gas pressure, Boyle’s law (p₁V₁ = p₂V₂) & Kelvin temperature scale (T(K) = θ(°C) + 273)',
      'Thermal expansion, specific heat capacity (c = ΔE / mΔθ), melting, boiling & evaporation',
      'Conduction, convection, and infrared radiation (emitters, absorbers & vacuum flask)',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5054-3',
    subject: 'Physics',
    code: '5054.3',
    title: 'Waves',
    paperFocus: 'Papers 1, 2, 3/4',
    subtopics: [
      'Transverse vs longitudinal waves, amplitude, wavelength, frequency, period (v = fλ)',
      'Ripple tank reflection, refraction, and diffraction through gaps & around edges',
      'Light: plane mirror reflection, Snell’s law (n = sin i / sin r), critical angle & TIR (n = 1 / sin c)',
      'Thin converging & diverging lenses, real vs virtual images, myopia/hypermetropia & dispersion',
      'Electromagnetic spectrum properties, uses, hazards & analogue vs digital signals',
      'Sound waves, echoes, speed in solids/liquids/gases, pitch, loudness & ultrasound',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5054-4',
    subject: 'Physics',
    code: '5054.4',
    title: 'Electricity and Magnetism',
    paperFocus: 'Papers 1, 2, 3/4',
    subtopics: [
      'Magnetic fields, induced magnetism, permanent magnets vs electromagnets',
      'Electrostatic charge, electric fields, current (I = Q/t), EMF & PD (V = W/Q)',
      'Resistance (R = V/I), I-V characteristics (ohmic, filament lamp, diode) & R = ρL/A',
      'Series & parallel circuits, potential dividers, LDRs, thermistors & relay switching',
      'Electrical power (P = IV = I²R = V²/R), kWh energy & mains safety (fuse, earth wire, double insulation)',
      'Electromagnetic induction, Lenz’s law, a.c. generator, d.c. motor, transformers (Vp/Vs = Np/Ns) & CRO',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5054-5',
    subject: 'Physics',
    code: '5054.5',
    title: 'Nuclear Physics',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Nuclear model of the atom, Rutherford alpha-scattering evidence & isotopes',
      'Nuclear fission and nuclear fusion energy release',
      'Alpha (α), beta (β), and gamma (γ) radiation properties, deflection & ionising power',
      'Random radioactive decay, background radiation, half-life calculations & safety precautions',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5054-6',
    subject: 'Physics',
    code: '5054.6',
    title: 'Space Physics (Latest 5054 Core)',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Earth’s rotation, tilted axis (seasons), Moon phases & gravitational field strength',
      'Solar System bodies, elliptical orbits & average orbital speed (v = 2πr / T)',
      'Sun as a star, Milky Way galaxy, light-years & life cycle of low-mass and high-mass stars',
      'Redshift of distant galaxies, Cosmic Microwave Background Radiation (CMBR) & Hubble’s Law (H₀)',
    ],
    confidence: 'amber',
  },

  // Chemistry 5070 (2025-2027)
  {
    id: 'syl-5070-1',
    subject: 'Chemistry',
    code: '5070.1',
    title: 'States of Matter',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Kinetic particle theory, heating/cooling curves & changes of state',
      'Effect of temperature & pressure on gas volume and rate of diffusion (Mr dependence)',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5070-2',
    subject: 'Chemistry',
    code: '5070.2',
    title: 'Atoms, Elements and Compounds',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Protons, neutrons, electrons, isotopes & relative atomic mass Ar calculations',
      'Ionic bonding & giant ionic lattices (dot-and-cross diagrams & properties)',
      'Simple covalent molecules, giant covalent structures (diamond, graphite, silicon(IV) oxide)',
      'Metallic bonding & malleability/conductivity via delocalised electrons',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5070-3',
    subject: 'Chemistry',
    code: '5070.3',
    title: 'Stoichiometry',
    paperFocus: 'Papers 1, 2, 3/4',
    subtopics: [
      'Chemical formulae, balanced symbol & ionic equations with state symbols',
      'Mole concept (Avogadro 6.02×10²³), n = m/Mr, n = C×V(dm³), and molar gas volume (24 dm³ at r.t.p.)',
      'Empirical & molecular formulae, limiting reactants, % yield & % purity calculations',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5070-4',
    subject: 'Chemistry',
    code: '5070.4',
    title: 'Electrochemistry',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Electrolysis of molten salts, concentrated halides, dilute H₂SO₄ & CuSO₄(aq) (inert vs copper electrodes)',
      'Half-equations at cathode and anode & electroplating applications',
      'Hydrogen–oxygen fuel cells: electrode reactions, advantages & storage disadvantages',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5070-5',
    subject: 'Chemistry',
    code: '5070.5',
    title: 'Chemical Energetics',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Exothermic vs endothermic reactions, reaction pathway diagrams & activation energy Ea',
      'Enthalpy change ΔH from bond breaking minus bond making (kJ/mol)',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5070-6',
    subject: 'Chemistry',
    code: '5070.6',
    title: 'Chemical Reactions',
    paperFocus: 'Papers 1, 2, 3/4',
    subtopics: [
      'Physical vs chemical changes; collision theory (concentration, pressure, surface area, temp, catalyst)',
      'Reversible reactions, dynamic equilibrium, Le Chatelier’s principle, Haber (NH₃) & Contact (H₂SO₄) processes',
      'Redox: oxidation numbers, electron transfer (OIL RIG), oxidising & reducing agents (KMnO₄ / KI)',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5070-7',
    subject: 'Chemistry',
    code: '5070.7',
    title: 'Acids, Bases and Salts',
    paperFocus: 'Papers 1, 2, 3/4',
    subtopics: [
      'Proton donors/acceptors, strong vs weak acids, pH scale & universal indicator / thymolphthalein / methyl orange',
      'Acidic, basic, amphoteric (Al₂O₃, ZnO), and neutral oxides',
      'Salt preparation: titration, excess insoluble base/metal/carbonate, and ionic precipitation',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5070-8',
    subject: 'Chemistry',
    code: '5070.8',
    title: 'The Periodic Table',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Group I alkali metals trends, Group VII halogens & halogen displacement reactions',
      'Transition elements (variable oxidation states, coloured compounds, catalysts) & Group VIII noble gases',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5070-9',
    subject: 'Chemistry',
    code: '5070.9',
    title: 'Metals',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Metallic properties, alloys (brass, stainless steel) & why alloys are harder',
      'Reactivity series, thermal decomposition of nitrates/carbonates/hydroxides',
      'Rust prevention (barrier, sacrificial zinc), Blast Furnace (Fe) & Hall-Héroult electrolysis (Al)',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5070-10',
    subject: 'Chemistry',
    code: '5070.10',
    title: 'Chemistry of the Environment',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Chemical tests for water (anhydrous CoCl₂ / CuSO₄), water purification & NPK fertilisers',
      'Air composition, pollutants (CO, SO₂, NOx, particulates), catalytic converters & greenhouse effect',
      'Photosynthesis equation & carbon cycle balance',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5070-11',
    subject: 'Chemistry',
    code: '5070.11',
    title: 'Organic Chemistry',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Homologous series, structural isomerism & IUPAC naming up to C4',
      'Fractional distillation of petroleum, cracking, alkanes (substitution) & alkenes (addition/Br₂ test)',
      'Alcohols (fermentation vs hydration, oxidation), carboxylic acids & esterification',
      'Addition polymers (poly(ethene)) & condensation polymers (nylon polyamide, PET polyester) & plastics pollution',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-5070-12',
    subject: 'Chemistry',
    code: '5070.12',
    title: 'Experimental Techniques & Chemical Analysis',
    paperFocus: 'Papers 1, 2, 3/4',
    subtopics: [
      'Volumetric apparatus (burette, pipette, balance), acid-base titration & Rf chromatography',
      'Purification: filtration, crystallisation, simple & fractional distillation, melting/boiling point purity',
      'Qualitative analysis: flame tests, cations (NaOH/NH₃), anions (CO₃²⁻, Cl⁻, Br⁻, I⁻, NO₃⁻, SO₄²⁻, SO₃²⁻) & gases',
    ],
    confidence: 'amber',
  },

  // Computer Science 2210 (2025-2027)
  {
    id: 'syl-2210-1',
    subject: 'Computer Science',
    code: '2210.1',
    title: 'Data Representation',
    paperFocus: 'Paper 1',
    subtopics: [
      'Binary, denary, hexadecimal conversions, binary addition & overflow',
      'Logical binary shifts & two’s complement representation for negative 8-bit integers',
      'ASCII & Unicode, sound sampling (sample rate/resolution), bitmap images (resolution/colour depth) & RLE/lossy compression',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-2210-2',
    subject: 'Computer Science',
    code: '2210.2',
    title: 'Data Transmission',
    paperFocus: 'Paper 1',
    subtopics: [
      'Packet structure (header, payload, trailer), packet switching, serial vs parallel & simplex/half/full-duplex',
      'USB interface, error detection (parity bit/block, checksum, echo check, check digits, ARQ)',
      'Symmetric vs asymmetric encryption (public/private key exchange)',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-2210-3',
    subject: 'Computer Science',
    code: '2210.3',
    title: 'Hardware',
    paperFocus: 'Paper 1',
    subtopics: [
      'Von Neumann architecture (ALU, CU, PC, MAR, MDR, CIR, ACC), Fetch-Decode-Execute cycle & cores/cache/clock',
      'Embedded systems, input/output devices (actuators, QR, touchscreen, OLED/LCD, 3D printers)',
      'RAM vs ROM, magnetic/optical/solid-state storage, virtual memory & cloud storage',
      'NIC, MAC address, IPv4/IPv6 static vs dynamic addresses & routers',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-2210-4',
    subject: 'Computer Science',
    code: '2210.4',
    title: 'Software',
    paperFocus: 'Paper 1',
    subtopics: [
      'System vs application software, OS functions, hardware/software interrupts & ISR handling',
      'High-level vs low-level languages, assembly, compilers vs interpreters & IDE tools',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-2210-5',
    subject: 'Computer Science',
    code: '2210.5',
    title: 'The Internet and its Uses',
    paperFocus: 'Paper 1',
    subtopics: [
      'Internet vs WWW, URLs, HTTP/HTTPS TLS protocol, DNS lookup, web browsers & session vs persistent cookies',
      'Digital currency & blockchain distributed ledgers',
      'Cyber security: brute-force, DDoS, phishing, pharming, malware, SQL injection & biometric/2FA/firewall defences',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-2210-6',
    subject: 'Computer Science',
    code: '2210.6',
    title: 'Automated and Emerging Technologies',
    paperFocus: 'Paper 1',
    subtopics: [
      'Automated systems using sensors, ADC/DAC, microprocessors & feedback loops to actuators',
      'Robotics characteristics, roles & impacts in industry, medicine, and transport',
      'Artificial Intelligence: expert systems (knowledge base, rule base, inference engine) & machine learning',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-2210-7',
    subject: 'Computer Science',
    code: '2210.7',
    title: 'Algorithm Design and Problem-Solving',
    paperFocus: 'Paper 2',
    subtopics: [
      'Program Development Life Cycle (Analysis, Design, Coding, Testing) & structure diagrams',
      'Flowcharts & Cambridge Pseudocode standard algorithms: linear search, bubble sort, totalling, counting, min/max/avg',
      'Validation (range, length, type, presence, format, check digit) vs verification (double entry, visual check)',
      'Normal, abnormal, extreme & boundary test data + trace tables',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-2210-8',
    subject: 'Computer Science',
    code: '2210.8',
    title: 'Programming',
    paperFocus: 'Paper 2',
    subtopics: [
      'Data types, variables/constants, selection (IF..THEN..ELSE, CASE OF), iteration (FOR, REPEAT..UNTIL, WHILE)',
      'String handling (LENGTH, SUBSTRING, UCASE, LCASE), MOD/DIV, ROUND & RANDOM',
      'Procedures, functions, parameters, local vs global scope, 1D/2D arrays & file handling (OPENFILE/READFILE/WRITEFILE)',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-2210-9',
    subject: 'Computer Science',
    code: '2210.9',
    title: 'Databases',
    paperFocus: 'Paper 2',
    subtopics: [
      'Single-table databases, fields, records, primary keys & data types',
      'SQL queries: SELECT, FROM, WHERE, ORDER BY, SUM, COUNT, AND/OR operators',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-2210-10',
    subject: 'Computer Science',
    code: '2210.10',
    title: 'Boolean Logic',
    paperFocus: 'Paper 2',
    subtopics: [
      'Standard gate symbols & truth tables: NOT, AND, OR, NAND, NOR, XOR',
      'Translating logic statements/expressions into logic circuits & completing multi-input truth tables',
    ],
    confidence: 'amber',
  },

  // Mathematics 4024 (2025-2027)
  {
    id: 'syl-4024-1',
    subject: 'Mathematics',
    code: '4024.1',
    title: 'Number (Non-Calc & Calc Fluency)',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Integers, primes, HCF/LCM, fractions, decimals, recurring decimals & exact surds (2025+ addition)',
      'Indices (fractional/negative), standard form, upper/lower bounds & limits of accuracy',
      'Direct & inverse proportion, percentages, reverse percentage, simple & compound interest',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-4024-2',
    subject: 'Mathematics',
    code: '4024.2',
    title: 'Algebra and Graphs',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Expansion, factorisation, algebraic fractions, indices & rearranging complex formulae',
      'Linear, simultaneous & quadratic equations (factorising, formula, completing the square) & inequalities',
      'Sequences (linear, quadratic, cubic, geometric nth term), functions, inverse f⁻¹(x) & composite fg(x)',
      'Distance-time & speed-time graphs (gradient/area), tangents & introductory differentiation (turning points)',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-4024-3',
    subject: 'Mathematics',
    code: '4024.3',
    title: 'Coordinate Geometry',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Gradient, midpoint, distance between points & y = mx + c / ax + by + c = 0',
      'Equations of parallel and perpendicular lines (m₁m₂ = −1)',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-4024-4',
    subject: 'Mathematics',
    code: '4024.4',
    title: 'Geometry',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Constructions, bearings, scale drawings, congruence (SSS/SAS/ASA/RHS) & similarity (area/volume scale factors)',
      'Symmetry, interior/exterior angles of polygons & geometric proof',
      'Circle theorems (angles in same segment, cyclic quads, tangent-radius, alternate segment theorem)',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-4024-5',
    subject: 'Mathematics',
    code: '4024.5',
    title: 'Mensuration',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Arc length, area of sector/segment, perimeter & area of compound 2D shapes',
      'Surface area & volume of prisms, cylinders, pyramids, cones, spheres & frustums',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-4024-6',
    subject: 'Mathematics',
    code: '4024.6',
    title: 'Trigonometry',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Pythagoras, exact trig values (0°, 30°, 45°, 60°, 90° for Paper 1 Non-Calc), SOHCAHTOA & trig equations (0°–360°)',
      'Sine rule (including ambiguous case), cosine rule, Area = ½ab sin C & 3D trigonometry',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-4024-7',
    subject: 'Mathematics',
    code: '4024.7',
    title: 'Transformations and Vectors',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Describing & drawing translations, reflections, rotations & enlargements (fractional/negative scale factor)',
      'Column vectors, magnitude |a|, parallel vectors & vector geometry proofs',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-4024-8',
    subject: 'Mathematics',
    code: '4024.8',
    title: 'Probability',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Combined events, sample space diagrams, Venn diagrams & set notation',
      'Tree diagrams (with & without replacement) & conditional probability',
    ],
    confidence: 'amber',
  },
  {
    id: 'syl-4024-9',
    subject: 'Mathematics',
    code: '4024.9',
    title: 'Statistics',
    paperFocus: 'Papers 1 & 2',
    subtopics: [
      'Mean, median, mode, range, grouped frequency estimates & modal class',
      'Histograms with unequal class widths (frequency density), cumulative frequency curves, quartiles & IQR',
      'Scatter diagrams, correlation, line of best fit & stem-and-leaf / box-and-whisker comparisons',
    ],
    confidence: 'amber',
  },
];

export const STRATEGY_VIDEOS: StrategyVideo[] = [
  {
    id: 'yt-strat-1',
    title: 'Active Recall & High-Yield Revision Systems',
    url: 'https://www.youtube.com/watch?v=9nlzBTtvO8A&list=LL&index=8',
    channel: 'Study Strategy Playbook',
    focus: 'Blurting, spaced testing & cutting passive re-reading',
    keyTakeaways: [
      'Replace passive highlighting with closed-book blurting + red-pen gap checking.',
      'Convert every syllabus objective into a toggleable active-recall prompt.',
      'Space difficult topics at 1d, 3d, 7d, and 14d intervals before mocks.',
    ],
  },
  {
    id: 'yt-strat-2',
    title: 'Mark-Scheme Engineering & Past-Paper Loops',
    url: 'https://www.youtube.com/watch?v=Nkzsr1j1EX4&list=LL&index=7',
    channel: 'Exam Craft Playbook',
    focus: 'Decoding Cambridge examiner reports & keyword precision',
    keyTakeaways: [
      'Tag every lost mark by root cause: concept gap, command word, or sig-fig slip.',
      'Build a living Mistake Log that turns missed questions into same-week drills.',
      'Memorize exact mark-scheme trigger phrases for 3-4 mark "Explain" questions.',
    ],
  },
  {
    id: 'yt-strat-3',
    title: 'Deep Focus Blocks & Anti-Burnout Study Maxing',
    url: 'https://www.youtube.com/watch?v=RmhSpR1fjv4&list=LL&index=6',
    channel: 'Focus Architecture',
    focus: '90-minute ultradian cycles + intentional hobby recovery',
    keyTakeaways: [
      'Pair 50/10 or 90/20 deep-work blocks with strict single-task focus.',
      'Schedule protected daily hobby blocks so dopamine stays steady across exam season.',
      'End every study day with a 5-minute tomorrow-priority queue.',
    ],
  },
  {
    id: 'yt-strat-4',
    title: 'Encoding Complex STEM Concepts Visually',
    url: 'https://www.youtube.com/watch?v=zj46fh9844I&list=LL&index=5',
    channel: 'Concept Mapping Lab',
    focus: 'Higher-order linking across Physics, Chemistry & Math',
    keyTakeaways: [
      'Map equations to physical intuition before drilling numerical plug-and-chug.',
      'Use micro-sketches for forces, titration setups, and binary trace tables.',
      'Teach a concept aloud in 60 seconds to spot fragile assumptions.',
    ],
  },
  {
    id: 'yt-strat-5',
    title: 'Night-Before & Exam-Week Peak Execution',
    url: 'https://www.youtube.com/watch?v=vFigxsV-7Xo&list=LL&index=4',
    channel: 'Peak Exam Routine',
    focus: 'Single-page cheat sheets, sleep protection & paper pacing',
    keyTakeaways: [
      'Use 1-page formula & qualitative-test sheets instead of cramming full textbooks.',
      'Budget ~1 minute per mark during Papers 2 and 4; skip & flag traps early.',
      'Protect 8 hours of sleep before calculation-heavy Math and Physics papers.',
    ],
  },
];

export const TRUSTED_EDUCATORS = [
  { name: 'That Chemistry Tutor', subjects: ['Chemistry'], specialty: 'Stoichiometry, electrolysis & O Level lab tests' },
  { name: 'The Organic Chemistry Tutor', subjects: ['Physics', 'Chemistry', 'Mathematics'], specialty: 'Worked numerical problem walkthroughs' },
  { name: 'Cognito', subjects: ['Physics', 'Chemistry'], specialty: 'Crisp animated concept explainers' },
  { name: 'FreeScienceLessons', subjects: ['Physics', 'Chemistry'], specialty: 'Mark-scheme exact definitions & required practicals' },
  { name: 'CS Newb / Craig n Dave', subjects: ['Computer Science'], specialty: 'Pseudocode, trace tables & logic gates' },
  { name: 'ExamSolutions / Ginger Mathematician', subjects: ['Mathematics'], specialty: 'Past paper Paper 1 & Paper 2 worked solutions' },
];

export const STEM_SHORTS: StemShort[] = [
  {
    id: 'short-1',
    subject: 'Physics',
    title: 'Wave Speed vs Frequency Shift',
    educator: 'Cognito · STEM Video',
    durationSec: 58,
    youtubeId: '1DFAy8MXkMA',
    youtubeUrl: 'https://www.youtube.com/watch?v=1DFAy8MXkMA',
    conceptSummary: 'When water waves enter shallower water, frequency stays constant (set by the source), while wavelength and speed decrease.',
    equation: 'v = f × λ',
    visualKind: 'wave',
    quickQuestion: 'Wave enters shallow glass block: what stays constant?',
    quickAnswer: 'Frequency (f) remains unchanged; wavelength (λ) and speed (v) decrease.',
  },
  {
    id: 'short-2',
    subject: 'Chemistry',
    title: 'Mole Ratio & Titration Endpoint',
    educator: 'Chemistry Shorts · O Level Lab',
    durationSec: 50,
    youtubeId: 'Xd515c8jqvY',
    youtubeUrl: 'https://www.youtube.com/shorts/Xd515c8jqvY',
    conceptSummary: 'Always convert cm³ to dm³ (÷ 1000) before multiplying by concentration, then scale using the balanced stoichiometric coefficient ratio.',
    equation: 'n = C × (V / 1000)',
    visualKind: 'titration',
    quickQuestion: '25.0 cm³ of 0.20 mol/dm³ HCl contains how many moles?',
    quickAnswer: '0.20 × (25.0 / 1000) = 0.0050 mol (2 s.f.).',
  },
  {
    id: 'short-3',
    subject: 'Computer Science',
    title: 'XOR & Logic Gate Truth Tables',
    educator: 'CS 2210 · Gate Explainers',
    durationSec: 45,
    youtubeId: 'Lu4f-6zy6ZE',
    youtubeUrl: 'https://www.youtube.com/watch?v=Lu4f-6zy6ZE',
    conceptSummary: 'XOR outputs 1 only when inputs differ (A ≠ B). Paired with an AND gate for Carry, it forms a 1-bit Half Adder.',
    equation: 'S = A ⊕ B · C = A · B',
    visualKind: 'logic',
    quickQuestion: 'What is the output of (1 XOR 1) NOR 0?',
    quickAnswer: '1 XOR 1 = 0, then 0 NOR 0 = 1.',
  },
  {
    id: 'short-4',
    subject: 'Physics',
    title: 'Projectile & Motion Physics Short',
    educator: 'Physics Shorts · Micro-Lab',
    durationSec: 55,
    youtubeId: 'QXz3ZJJo9Kk',
    youtubeUrl: 'https://www.youtube.com/shorts/QXz3ZJJo9Kk',
    conceptSummary: 'Ignoring air resistance, horizontal velocity remains constant (aₓ = 0) while vertical velocity accelerates downward at g = 9.8 m/s².',
    equation: 's = ut + ½gt²',
    visualKind: 'projectile',
    quickQuestion: 'At maximum height, what is the vertical velocity component?',
    quickAnswer: 'vᵧ = 0 m/s (horizontal velocity vₓ stays unchanged).',
  },
  {
    id: 'short-5',
    subject: 'Mathematics',
    title: 'Visual Trigonometry & Vectors',
    educator: 'Math Shorts · ExamSolutions',
    durationSec: 42,
    youtubeId: 'IxBR2WU0CF8',
    youtubeUrl: 'https://www.youtube.com/shorts/IxBR2WU0CF8',
    conceptSummary: 'Break any journey from A to C via B as AC = AB + BC, and resolve triangles using SOHCAHTOA and exact non-calculator values.',
    equation: 'AC = AB + BC',
    visualKind: 'vector',
    quickQuestion: 'If OA = (3, -2) and OB = (7, 4), find AB.',
    quickAnswer: 'AB = OB - OA = (4, 6).',
  },
  {
    id: 'short-6',
    subject: 'Chemistry',
    title: 'Electrolysis & Ion Discharge Short',
    educator: 'That Chemistry Tutor · Shorts',
    durationSec: 48,
    youtubeId: 'WpuBxtvj1yM',
    youtubeUrl: 'https://www.youtube.com/shorts/WpuBxtvj1yM',
    conceptSummary: 'Cations migrate to the negative cathode (reduction); anions migrate to the positive anode (oxidation) following reactivity & halide discharge rules.',
    equation: 'Cu²⁺ + 2e⁻ → Cu',
    visualKind: 'atom',
    quickQuestion: 'Why do solid ionic lattices NOT conduct electricity?',
    quickAnswer: 'Ions are fixed in the lattice and cannot move freely until molten or aqueous.',
  },
];

export const COMMAND_WORDS = [
  { word: 'State', marks: '1 mark', meaning: 'Give a concise factual answer with zero explanation or working needed.' },
  { word: 'Define', marks: '1–2 marks', meaning: 'Give the exact formal syllabus meaning including quantities or units (e.g., "per unit time").' },
  { word: 'Describe', marks: '2–3 marks', meaning: 'State what happens or what you observe (trend, colour change, graph shape)—do NOT explain why.' },
  { word: 'Explain', marks: '2–4 marks', meaning: 'Give the scientific reason or mechanism ("because...", particle collisions, energy transfer, or force balance).' },
  { word: 'Calculate', marks: '2–4 marks', meaning: 'Write formula -> substitute numbers -> evaluate -> state unit to 2 or 3 significant figures.' },
  { word: 'Deduce / Predict', marks: '1–2 marks', meaning: 'Conclude directly from the data or pattern provided in the question.' },
  { word: 'Suggest', marks: '1–2 marks', meaning: 'Apply syllabus knowledge to an unfamiliar scenario; multiple valid scientific answers may be credited.' },
];

export const FORMULA_BANK: Array<{
  subject: SubjectCode;
  topic: string;
  name: string;
  formula: string;
  units: string;
  trap: string;
}> = [
  { subject: 'Physics', topic: 'Mechanics', name: 'Newton Second Law', formula: 'F = m × a', units: 'N = kg × m/s²', trap: 'Use resultant force, not a single applied force.' },
  { subject: 'Physics', topic: 'Mechanics', name: 'Momentum & Impulse', formula: 'p = m × v  |  FΔt = Δp', units: 'kg·m/s or N·s', trap: 'Assign negative sign for reversed rebound velocity.' },
  { subject: 'Physics', topic: 'Space Physics (5054.6)', name: 'Average Orbital Speed', formula: 'v = 2πr / T', units: 'm/s', trap: 'Convert orbital period T into seconds and radius r to metres.' },
  { subject: 'Physics', topic: 'Electricity', name: 'Electrical Power', formula: 'P = I × V = I²R = V²/R', units: 'W = A × V', trap: 'Convert mA to A (÷1000) before squaring.' },
  { subject: 'Physics', topic: 'Waves', name: 'Refractive Index (Snell)', formula: 'n = sin(i) / sin(r) = 1 / sin(c)', units: 'dimensionless', trap: 'Measure angles from the normal, never the surface.' },
  { subject: 'Physics', topic: 'Thermal', name: 'Specific Heat Capacity', formula: 'Q = m × c × ΔT', units: 'J = kg × J/(kg·°C) × °C', trap: 'Check whether mass is in g or kg to match c.' },
  { subject: 'Chemistry', topic: 'Stoichiometry', name: 'Moles from Mass / Solution / Gas', formula: 'n = m/Mr  |  n = C×V(dm³)  |  n = V/24', units: 'mol', trap: 'Always divide cm³ by 1000 to convert to dm³.' },
  { subject: 'Chemistry', topic: 'Energetics', name: 'Enthalpy Change Sign', formula: 'ΔH = Σ(bonds broken) − Σ(bonds formed)', units: 'kJ/mol', trap: 'Exothermic reactions always have negative ΔH.' },
  { subject: 'Mathematics', topic: 'Algebra', name: 'Quadratic Formula', formula: 'x = (-b ± √(b² - 4ac)) / 2a', units: 'exact surd in Paper 1; 2 d.p./3 s.f. in Paper 2', trap: 'Bracket negative b values when squaring b².' },
  { subject: 'Mathematics', topic: 'Trigonometry', name: 'Cosine & Sine Rules', formula: 'a² = b² + c² - 2bc cos(A)  |  a/sinA = b/sinB', units: 'degrees mode', trap: 'Verify calculator is in DEG mode, not RAD.' },
  { subject: 'Computer Science', topic: 'Data Representation', name: 'Image & Sound File Size', formula: 'Bits = width × height × colour depth  |  rate × res × s', units: '1 KiB = 1024 B = 8192 b', trap: 'Distinguish KiB (1024) from KB (1000) in 2210.' },
];

export const CHEM_ION_GAS_TESTS = [
  { type: 'Gas', target: 'Hydrogen (H₂)', reagent: 'Lighted splint', observation: 'Burns with a squeaky pop' },
  { type: 'Gas', target: 'Oxygen (O₂)', reagent: 'Glowing splint', observation: 'Relights the glowing splint' },
  { type: 'Gas', target: 'Carbon dioxide (CO₂)', reagent: 'Bubble through limewater', observation: 'Turns limewater milky / white precipitate' },
  { type: 'Gas', target: 'Ammonia (NH₃)', reagent: 'Damp red litmus paper', observation: 'Turns damp red litmus blue; pungent smell' },
  { type: 'Gas', target: 'Chlorine (Cl₂)', reagent: 'Damp blue litmus paper', observation: 'Turns red briefly then bleaches white' },
  { type: 'Gas', target: 'Sulfur dioxide (SO₂)', reagent: 'Acidified aqueous KMnO₄', observation: 'Purple KMnO₄ turns colourless' },
  { type: 'Cation', target: 'Copper(II), Cu²⁺', reagent: 'Add NaOH(aq) / NH₃(aq)', observation: 'Light blue precipitate; dissolves in excess NH₃ to deep blue' },
  { type: 'Cation', target: 'Iron(II), Fe²⁺', reagent: 'Add NaOH(aq)', observation: 'Dirty green precipitate insoluble in excess' },
  { type: 'Cation', target: 'Iron(III), Fe³⁺', reagent: 'Add NaOH(aq)', observation: 'Red-brown precipitate insoluble in excess' },
  { type: 'Cation', target: 'Zinc(II), Zn²⁺ / Aluminium, Al³⁺', reagent: 'Add NaOH(aq) & NH₃(aq)', observation: 'White ppt soluble in excess NaOH; only Zn²⁺ dissolves in excess NH₃' },
  { type: 'Anion', target: 'Chloride (Cl⁻)', reagent: 'Dilute HNO₃ then AgNO₃(aq)', observation: 'White precipitate (AgCl)' },
  { type: 'Anion', target: 'Bromide (Br⁻) / Iodide (I⁻)', reagent: 'Dilute HNO₃ then AgNO₃(aq)', observation: 'Cream ppt (AgBr) / Yellow ppt (AgI)' },
  { type: 'Anion', target: 'Sulfate (SO₄²⁻)', reagent: 'Dilute HNO₃ then Ba(NO₃)₂(aq)', observation: 'White precipitate (BaSO₄)' },
  { type: 'Anion', target: 'Nitrate (NO₃⁻)', reagent: 'NaOH(aq) + Al foil, warm', observation: 'Ammonia gas evolved turning damp red litmus blue' },
];

export const LAB_DIAGRAMS = [
  {
    id: 'diag-titration',
    subject: 'Chemistry' as SubjectCode,
    title: 'Acid-Alkali Titration Setup',
    image: new URL('../assets/images/chem_lab_diagram_1797269467538.jpg', import.meta.url).href,
    caption: 'Burette (0.05 cm³ precision), 25.0 cm³ volumetric pipette, and conical flask over white tile.',
    examChecks: [
      'Rinse burette with titrant (not water) before filling.',
      'Read meniscus at eye level from the bottom curve.',
      'Repeat until concordant titres within 0.20 cm³.',
    ],
  },
  {
    id: 'diag-optics',
    subject: 'Physics' as SubjectCode,
    title: 'Prism Dispersion, Pendulum & Logic Rig',
    image: new URL('../assets/images/physics_optics_diagram_1797269467850.jpg', import.meta.url).href,
    caption: 'Optics prism refraction bench, simple pendulum T = 2π√(L/g), and digital logic gate board.',
    examChecks: [
      'Violet refracts most (shortest λ, highest n); red refracts least.',
      'Time 20 oscillations and divide by 20 from the equilibrium centre fiducial mark.',
      'Check common ground and active-HIGH logic levels.',
    ],
  },
];

export const WORKED_MATH_ARCHIVE = [
  {
    id: 'math-1',
    topic: '4024.7 · Vectors & Geometry',
    question: 'In triangle OAB, OA = 2a, OB = 2b. M is midpoint of AB. Point P lies on OM such that OP:PM = 3:1. Express AP in terms of a and b.',
    steps: [
      '1) AB = OB − OA = 2b − 2a',
      '2) OM = OA + ½AB = 2a + (b − a) = a + b',
      '3) OP = ¾OM = ¾a + ¾b',
      '4) AP = OP − OA = (¾a + ¾b) − 2a = -5/4 a + ¾b',
    ],
  },
  {
    id: 'math-2',
    topic: '4024.2 · Differentiation & Kinematics',
    question: 'A particle moves so displacement s = t³ − 6t² + 9t metres. Find times when velocity is instantaneously zero.',
    steps: [
      '1) Differentiate s with respect to t: v = ds/dt = 3t² − 12t + 9',
      '2) Set v = 0: 3(t² − 4t + 3) = 0',
      '3) Factorise: 3(t − 1)(t − 3) = 0 -> t = 1 s or t = 3 s',
    ],
  },
];

export const PAST_PAPERS_VAULT = [
  {
    id: 'pp-1',
    subject: 'Physics' as SubjectCode,
    code: '5054/22 · Oct/Nov 2024',
    topic: 'Thermal Physics & Specific Latent Heat',
    keywords: ['constant temperature', 'potential energy increases', 'intermolecular bonds overcome', 'E = mL'],
    examinerTip: 'Never say kinetic energy increases during melting/boiling; state that internal potential energy rises while average KE stays constant.',
  },
  {
    id: 'pp-2',
    subject: 'Chemistry' as SubjectCode,
    code: '5070/21 · May/June 2024',
    topic: 'Haber Process & Dynamic Equilibrium',
    keywords: ['rate of forward = rate of reverse', '450 °C compromise', '200 atm', 'iron catalyst', 'fewer gas moles on right'],
    examinerTip: 'Always mention BOTH equal forward/reverse rates AND constant macroscopic concentrations for dynamic equilibrium.',
  },
  {
    id: 'pp-3',
    subject: 'Computer Science' as SubjectCode,
    code: '2210/22 · May/June 2024',
    topic: 'Pseudocode Linear Search & Validation',
    keywords: ['FLAG ← FALSE', 'REPEAT ... UNTIL', 'boundary check', 'OUTPUT "Not found" outside loop'],
    examinerTip: 'Never print "Not found" inside the loop body; check a boolean Found flag after the loop finishes.',
  },
  {
    id: 'pp-4',
    subject: 'Mathematics' as SubjectCode,
    code: '4024/22 · Oct/Nov 2024',
    topic: 'Circle Theorems & Sine Rule',
    keywords: ['angle at centre = 2 × circumference', 'alternate segment theorem', 'opposite angles in cyclic quad sum to 180°'],
    examinerTip: 'State the exact geometric reason beside every intermediate angle step to secure method marks.',
  },
];

// Clean empty personal starting state (zero demo records)
export const INITIAL_NOTES: NoteItem[] = [];
export const INITIAL_FLASHCARDS: Flashcard[] = [];
export const INITIAL_MISTAKES: MistakeEntry[] = [];
export const INITIAL_TEST_SCORES: TestScore[] = [];
export const INITIAL_TASKS: StudyTask[] = [];
export const INITIAL_EXAMS: ExamCountdown[] = [];
export const INITIAL_SCHEDULE: ScheduleBlock[] = [];
export const INITIAL_WORKBOOK: WorkbookQuestion[] = [];

export const NIGHT_BEFORE_CHECKLIST = [
  'Pack 2 black pens, sharpened HB pencil, 30 cm clear ruler, protractor, compass, and scientific calculator (DEG mode for calculator papers; leave calculator out for 4024 Paper 1).',
  'Scan 1-page Formula & Qualitative Ion/Gas Test cheat sheets only — no heavy cramming.',
  'Review your active Mistake Log entries so you do not repeat unit, command-word, or sig-fig traps.',
  'Stop screens 30 minutes before bedtime and protect 8 hours of sleep.',
];
