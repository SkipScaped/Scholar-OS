import React, { useMemo, useState } from 'react';
import { Calculator, Cpu, FlaskConical, Sigma } from 'lucide-react';
import { CHEM_ION_GAS_TESTS, FORMULA_BANK, LAB_DIAGRAMS, WORKED_MATH_ARCHIVE } from '../../data/scholarSeed';
import {
  calculateMoles,
  convertNumberBase,
  convertPhysicsUnit,
  evaluateGate,
  formatSignificantFigures,
  type GateType,
} from '../../utils/scholarLogic';
import { soundFx } from '../../utils/soundFx';

export const StemToolsApp: React.FC = () => {
  const [tab, setTab] = useState<'formulas' | 'physics' | 'chemistry' | 'cs' | 'math' | 'diagrams'>('formulas');
  const [formulaSearch, setFormulaSearch] = useState('');

  // Physics Unit & Sig Fig state
  const [physVal, setPhysVal] = useState('72');
  const [physFrom, setPhysFrom] = useState('km/h');
  const [physTo, setPhysTo] = useState('m/s');
  const [sigVal, setSigVal] = useState('9.80665');
  const [sigFigs, setSigFigs] = useState(3);

  // Chemistry Stoichiometry
  const [chemMode, setChemMode] = useState<'mass' | 'solution' | 'gas'>('mass');
  const [massG, setMassG] = useState('18');
  const [molarMr, setMolarMr] = useState('18');
  const [conc, setConc] = useState('0.5');
  const [volCm3, setVolCm3] = useState('250');
  const [gasDm3, setGasDm3] = useState('12');

  // CS Tools
  const [baseInput, setBaseInput] = useState('255');
  const [baseFrom, setBaseFrom] = useState<2 | 10 | 16>(10);
  const [gateType, setGateType] = useState<GateType>('XOR');
  const [inA, setInA] = useState(true);
  const [inB, setInB] = useState(false);

  const filteredFormulas = useMemo(() => {
    const q = formulaSearch.trim().toLowerCase();
    if (!q) return FORMULA_BANK;
    return FORMULA_BANK.filter(
      (f) =>
        f.subject.toLowerCase().includes(q) ||
        f.name.toLowerCase().includes(q) ||
        f.formula.toLowerCase().includes(q) ||
        f.topic.toLowerCase().includes(q),
    );
  }, [formulaSearch]);

  const unitConv = convertPhysicsUnit(Number(physVal), physFrom, physTo);
  const sigFormatted = formatSignificantFigures(Number(sigVal), sigFigs);

  const molesResult =
    chemMode === 'mass'
      ? calculateMoles({ massGrams: Number(massG), molarMass: Number(molarMr) })
      : chemMode === 'solution'
      ? calculateMoles({ concMolDm3: Number(conc), volCm3: Number(volCm3) })
      : calculateMoles({ gasVolDm3: Number(gasDm3) });

  const baseConv = convertNumberBase(baseInput, baseFrom);

  return (
    <div className="p-5 space-y-4 text-slate-900 dark:text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 pb-3">
        <div>
          <h3 className="text-lg font-bold tracking-tight">STEM Reference & Precision Tools</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Offline-ready Formula Banks · Unit/Sig-Fig · Stoichiometry & Ion Tests · CS Gates/Binary · Lab Sketches
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-900/5 dark:bg-white/10">
          {(
            [
              ['formulas', 'Formulas'],
              ['physics', 'Physics Units'],
              ['chemistry', 'Chem Stoich & Ions'],
              ['cs', 'CS Gates & Binary'],
              ['math', 'Worked Math'],
              ['diagrams', 'Lab Diagrams'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                setTab(id);
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'formulas' && (
        <div className="space-y-3">
          <input
            value={formulaSearch}
            onChange={(e) => setFormulaSearch(e.target.value)}
            placeholder="Search formulas by name, symbol, or subject..."
            className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/75 dark:bg-slate-800 px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredFormulas.map((f) => (
              <div key={f.name} className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{f.subject} · {f.topic}</span>
                  <span className="font-mono">{f.units}</span>
                </div>
                <p className="text-sm font-bold">{f.name}</p>
                <p className="text-base font-mono text-sky-700 dark:text-sky-300">{f.formula}</p>
                <p className="text-xs text-amber-700 dark:text-amber-300">Examiner trap: {f.trap}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'physics' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-4 space-y-3">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <Calculator className="w-4 h-4 text-sky-500" />
              Physics Unit Converter
            </h4>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <input
                type="number"
                value={physVal}
                onChange={(e) => setPhysVal(e.target.value)}
                className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 font-mono"
              />
              <select
                value={physFrom}
                onChange={(e) => setPhysFrom(e.target.value)}
                className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2 py-1.5"
              >
                {['m/s', 'km/h', 'cm/s', 'm', 'km', 'cm', 'mm', 'J', 'kJ', 'MJ', 'Pa', 'kPa', 'A', 'mA'].map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
              <select
                value={physTo}
                onChange={(e) => setPhysTo(e.target.value)}
                className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2 py-1.5"
              >
                {['m/s', 'km/h', 'cm/s', 'm', 'km', 'cm', 'mm', 'J', 'kJ', 'MJ', 'Pa', 'kPa', 'A', 'mA'].map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div className="rounded-lg bg-sky-500/10 p-3 text-xs font-mono">
              {'error' in unitConv ? unitConv.error : unitConv.formulaNote}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-4 space-y-3">
            <h4 className="text-sm font-semibold">Significant Figures Helper</h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-1">
                <span>Raw Calculated Value</span>
                <input
                  value={sigVal}
                  onChange={(e) => setSigVal(e.target.value)}
                  className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span>Sig Figs (2 or 3 for 5054)</span>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={sigFigs}
                  onChange={(e) => setSigFigs(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 font-mono"
                />
              </label>
            </div>
            <div className="rounded-lg bg-emerald-500/10 p-3 text-xs font-mono">
              O Level Answer ({sigFigs} s.f.): <strong>{sigFormatted}</strong>
            </div>
          </div>
        </div>
      )}

      {tab === 'chemistry' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-sky-500" />
                Stoichiometry & Mole Calculator
              </h4>
              <div className="flex gap-1">
                {(['mass', 'solution', 'gas'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setChemMode(m)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      chemMode === m ? 'bg-sky-600 text-white' : 'bg-slate-900/10 dark:bg-white/10'
                    }`}
                  >
                    {m === 'mass' ? 'Mass / Mr' : m === 'solution' ? 'Concentration' : 'Gas (r.t.p.)'}
                  </button>
                ))}
              </div>
            </div>

            {chemMode === 'mass' && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <input value={massG} onChange={(e) => setMassG(e.target.value)} placeholder="Mass (g)" className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 font-mono" />
                <input value={molarMr} onChange={(e) => setMolarMr(e.target.value)} placeholder="Molar mass Mr" className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 font-mono" />
              </div>
            )}
            {chemMode === 'solution' && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <input value={conc} onChange={(e) => setConc(e.target.value)} placeholder="Conc (mol/dm³)" className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 font-mono" />
                <input value={volCm3} onChange={(e) => setVolCm3(e.target.value)} placeholder="Volume (cm³)" className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 font-mono" />
              </div>
            )}
            {chemMode === 'gas' && (
              <input value={gasDm3} onChange={(e) => setGasDm3(e.target.value)} placeholder="Gas Volume (dm³)" className="w-full rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-mono" />
            )}

            <div className="rounded-lg bg-sky-500/10 p-3 text-xs font-mono">
              {'error' in molesResult
                ? molesResult.error
                : `${molesResult.method} = ${formatSignificantFigures(molesResult.moles, 3)} mol`}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-4 space-y-2">
            <h4 className="text-sm font-semibold">Qualitative Cation, Anion & Gas Tests (5070)</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-1.5 pr-3">Category</th>
                    <th className="py-1.5 pr-3">Target</th>
                    <th className="py-1.5 pr-3">Test Reagent</th>
                    <th className="py-1.5">Positive Observation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                  {CHEM_ION_GAS_TESTS.map((row) => (
                    <tr key={row.target}>
                      <td className="py-1.5 pr-3 text-slate-500">{row.type}</td>
                      <td className="py-1.5 pr-3 font-semibold">{row.target}</td>
                      <td className="py-1.5 pr-3">{row.reagent}</td>
                      <td className="py-1.5 text-sky-700 dark:text-sky-300">{row.observation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'cs' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-4 space-y-3">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <Cpu className="w-4 h-4 text-sky-500" />
              Denary · Binary · Hexadecimal Practice
            </h4>
            <div className="flex gap-2 text-xs">
              <select
                value={baseFrom}
                onChange={(e) => setBaseFrom(Number(e.target.value) as 2 | 10 | 16)}
                className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5"
              >
                <option value={10}>Denary (Base 10)</option>
                <option value={2}>Binary (Base 2)</option>
                <option value={16}>Hex (Base 16)</option>
              </select>
              <input
                value={baseInput}
                onChange={(e) => setBaseInput(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 font-mono"
              />
            </div>
            <div className="rounded-lg bg-sky-500/10 p-3 text-xs font-mono space-y-1">
              {'error' in baseConv ? (
                <p>{baseConv.error}</p>
              ) : (
                <>
                  <p>Denary: {baseConv.decimal}</p>
                  <p>Binary: {baseConv.binary8}</p>
                  <p>Hexadecimal: 0x{baseConv.hex}</p>
                </>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-4 space-y-3">
            <h4 className="text-sm font-semibold">Boolean Logic Gate & Truth Table</h4>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {(['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR'] as GateType[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    setGateType(g);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-mono font-medium cursor-pointer ${
                    gateType === g ? 'bg-sky-600 text-white' : 'bg-slate-900/10 dark:bg-white/10'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setInA((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 font-mono cursor-pointer"
              >
                Input A = {inA ? '1' : '0'}
              </button>
              {gateType !== 'NOT' && (
                <button
                  type="button"
                  onClick={() => setInB((v) => !v)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 font-mono cursor-pointer"
                >
                  Input B = {inB ? '1' : '0'}
                </button>
              )}
              <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                Output Q = {evaluateGate(gateType, inA, inB) ? '1' : '0'}
              </span>
            </div>
          </div>
        </div>
      )}

      {tab === 'math' && (
        <div className="space-y-3">
          {WORKED_MATH_ARCHIVE.map((item) => (
            <div key={item.id} className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-4 space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Sigma className="w-3.5 h-3.5 text-sky-500" />
                {item.topic}
              </p>
              <p className="text-sm font-semibold">{item.question}</p>
              <div className="rounded-lg bg-slate-900/5 dark:bg-white/5 p-3 font-mono text-xs space-y-1">
                {item.steps.map((st) => (
                  <p key={st}>{st}</p>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'diagrams' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {LAB_DIAGRAMS.map((diag) => (
            <div key={diag.id} className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-200 dark:bg-slate-800 relative">
                <img
                  src={diag.image}
                  alt={diag.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">{diag.subject}</p>
                <h4 className="text-sm font-bold">{diag.title}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">{diag.caption}</p>
                <ul className="text-xs space-y-1 pt-1 text-sky-700 dark:text-sky-300">
                  {diag.examChecks.map((chk) => (
                    <li key={chk}>• {chk}</li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
