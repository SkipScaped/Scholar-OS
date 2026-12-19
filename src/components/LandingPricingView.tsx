import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  buildWhatsAppUrl,
  DEFAULT_WHATSAPP_INTL_DISPLAY,
  DEFAULT_WHATSAPP_LOCAL_DISPLAY,
  getConfiguredLicenseApiUrl,
  getConfiguredPatreonClientId,
  getConfiguredPatreonUrl,
  maskDeviceId,
  type VerifiedLicense,
} from '../utils/license';
import {
  LandingMotionProvider,
  useGsapLandingChoreography,
  useGsapRevealKey,
  useLandingMotion,
} from './landing/LandingMotionContext';
import {
  AllBoardsPosterWall,
  FinderFormatMatrix,
  LabWaveformSimulator,
  ScholarScriptStepper,
  StudyWorkflowReplay,
} from './landing/LandingSimulators';
import {
  FloatingSectionControls,
  LocalAiRuntimeVisualizer,
  MotionTickerStrip,
  PixelKineticBackdrop,
  PixelSignalEqualizer,
  ScrollProgressBar,
  SystemArchitectureGraphic,
} from './landing/MotionVisuals';
import {
  BitmapSvgText,
  HeroPixelCanvas,
  PixelIcon,
  ServicePixelArt,
  TrailCanvas,
} from './landing/PixelGraphics';
import { TOKENS } from './landing/glyphs';
import {
  CORE_PILLARS,
  FAQS,
  FOUR_STEPS,
  HERO_CYCLE,
  LOCAL_AI_MODELS,
  PATREON_INCLUDED,
  type PillarId,
} from './landing/landingData';

export interface LandingPricingViewProps {
  licenseStatus: 'checking' | 'locked' | 'unlocked';
  license: VerifiedLicense | null;
  deviceId: string;
  licenseError: string | null;
  isVerifying: boolean;
  onVerifyKey: (key: string) => Promise<void>;
  onStartPatreonOAuth: () => void;
  onReturnToOs?: () => void;
  onClearLicense?: () => void;
  onOpenAuth?: (mode: 'signup' | 'login') => void;
}

const NAV_LINKS = [
  { label: 'Workspace', id: 'workspace' },
  { label: 'Local AI', id: 'local-ai' },
  { label: 'All Boards', id: 'boards' },
  { label: 'How It Works', id: 'how-it-works' },
  { label: 'FAQ', id: 'faq' },
] as const;

type SpotlightMode = 'patreon' | 'boards' | 'pillar';
type UnlockTab = 'key' | 'patreon';

const FOOTER_STAIRCASE_COLORS = [TOKENS.rust, TOKENS.blue, TOKENS.pink, TOKENS.green] as const;

function FooterPixelStaircase() {
  const { motionOn } = useLandingMotion();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cols = 48;
  const rows = 5;

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const colGroups = svg.querySelectorAll<SVGGElement>('[data-stair-col]');
    if (!motionOn) {
      gsap.killTweensOf(colGroups);
      gsap.set(colGroups, { clearProps: 'transform' });
      return;
    }

    const tw = gsap.to(colGroups, {
      y: -4,
      duration: 1.15,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
      force3D: true,
      stagger: {
        each: 0.035,
        from: 'edges',
      },
    });
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) tw.play();
        else tw.pause();
      },
      { threshold: 0.05 },
    );
    io.observe(svg);
    return () => {
      io.disconnect();
      tw.kill();
    };
  }, [motionOn]);

  const colNodes: React.ReactNode[] = [];
  for (let c = 0; c < cols; c++) {
    const height = ((c * 3 + Math.floor(c / 6)) % rows) + 1;
    const color = FOOTER_STAIRCASE_COLORS[Math.floor(c / 3) % FOOTER_STAIRCASE_COLORS.length];
    const rects: React.ReactNode[] = [];
    for (let r = rows - height; r < rows; r++) {
      rects.push(
        <rect key={`${c}-${r}`} x={c * 10} y={r * 10} width="10" height="10" fill={color} />,
      );
    }
    colNodes.push(
      <g key={`col-${c}`} data-stair-col>
        {rects}
      </g>,
    );
  }
  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${cols * 10} ${rows * 10}`}
      preserveAspectRatio="none"
      className="w-full h-10 sm:h-14 block pixel-crisp overflow-visible"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {colNodes}
    </svg>
  );
}

function FaqAccordionItem({
  question,
  answer,
  isOpen,
  onToggle,
}: {
  question: string;
  answer: string;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const { motionOn } = useLandingMotion();
  const iconRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const icon = iconRef.current;
    if (!icon) return;
    if (!motionOn) {
      gsap.set(icon, { rotation: isOpen ? 180 : 0 });
      return;
    }
    gsap.to(icon, { rotation: isOpen ? 180 : 0, duration: 0.25, ease: 'power3.out' });
  }, [isOpen, motionOn]);

  return (
    <div data-gsap-stagger>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full py-5 text-left flex items-center justify-between gap-4 cursor-pointer group"
      >
        <span className="text-base font-semibold text-[var(--ink)] group-hover:text-[var(--rust-text)] transition-colors">
          {question}
        </span>
        <span
          ref={iconRef}
          className="shrink-0 w-7 h-7 border border-[var(--ink)] inline-flex items-center justify-center bg-[var(--paper)]"
        >
          <PixelIcon name={isOpen ? 'minus' : 'plus'} size={12} />
        </span>
      </button>
      <div
        className={`grid overflow-hidden ${
          motionOn ? 'transition-[grid-template-rows,opacity] duration-300 ease-out' : ''
        } ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="pb-5 pr-10 text-sm text-[var(--ink)]/85 leading-relaxed">
            {answer}
          </div>
        </div>
      </div>
    </div>
  );
}

function LandingContent({
  licenseStatus,
  license,
  deviceId,
  licenseError,
  isVerifying,
  onVerifyKey,
  onStartPatreonOAuth,
  onReturnToOs,
  onClearLicense,
  onOpenAuth,
}: LandingPricingViewProps) {
  const { motionOn, toggleMotion, scrollRef, scrollToSection, scrollToTop } = useLandingMotion();
  const contentRef = useRef<HTMLDivElement | null>(null);
  const keyInputRef = useRef<HTMLInputElement | null>(null);
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);
  const spotlightBodyRef = useRef<HTMLDivElement | null>(null);
  const pillarPreviewRef = useRef<HTMLDivElement | null>(null);
  const unlockBodyRef = useRef<HTMLDivElement | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [heroIdx, setHeroIdx] = useState(0);
  const [activePillar, setActivePillar] = useState<PillarId>('local-ai');
  const [spotlightMode, setSpotlightMode] = useState<SpotlightMode>('patreon');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [unlockTab, setUnlockTab] = useState<UnlockTab>('key');
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [copiedDevice, setCopiedDevice] = useState(false);

  useGsapRevealKey(spotlightBodyRef, spotlightMode);
  useGsapRevealKey(pillarPreviewRef, activePillar);
  useGsapRevealKey(unlockBodyRef, unlockTab);

  useEffect(() => {
    if (!menuOpen || !mobileDrawerRef.current || !motionOn) return;
    const tw = gsap.fromTo(
      mobileDrawerRef.current,
      { opacity: 0, y: -12 },
      { opacity: 1, y: 0, duration: 0.24, ease: 'power2.out', clearProps: 'transform,opacity' },
    );
    return () => {
      tw.kill();
    };
  }, [menuOpen, motionOn]);

  const isUnlocked = licenseStatus === 'unlocked' && Boolean(license);
  const patreonUrl = getConfiguredPatreonUrl();
  const buyWhatsAppUrl = buildWhatsAppUrl(
    'Hi! I would like to buy a Scholar OS 1-device license key ($5/mo).',
  );
  const investWhatsAppUrl = buildWhatsAppUrl(
    'Hi! I am interested in investing in Scholar OS and would love to discuss the project.',
  );
  const licenseApiUrl = getConfiguredLicenseApiUrl();
  const patreonClientId = getConfiguredPatreonClientId();
  const patreonOAuthReady = Boolean(licenseApiUrl && patreonClientId);

  useGsapLandingChoreography(contentRef);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.dataset.menuOpen = menuOpen ? 'true' : 'false';
    }
  }, [menuOpen, scrollRef]);

  // If a Patreon OAuth callback returns an error or an activation error occurs, jump to #unlock
  useEffect(() => {
    if (licenseError) {
      scrollToSection('unlock');
    }
  }, [licenseError, scrollToSection]);

  const currentHero = HERO_CYCLE[heroIdx] ?? HERO_CYCLE[0];
  const currentPillarObj =
    CORE_PILLARS.find((p) => p.id === activePillar) ?? CORE_PILLARS[0];

  const handleJumpToUnlock = (focusKey = false) => {
    setMenuOpen(false);
    scrollToSection('unlock');
    if (focusKey) {
      setUnlockTab('key');
      window.setTimeout(() => keyInputRef.current?.focus(), 320);
    }
  };

  const handleBoardCta = (mode: 'signup' | 'login') => {
    if (isUnlocked && onOpenAuth) {
      onOpenAuth(mode);
      return;
    }
    handleJumpToUnlock(true);
  };

  const handleCopyDeviceId = async () => {
    if (!deviceId) return;
    try {
      await navigator.clipboard.writeText(deviceId);
      setCopiedDevice(true);
      window.setTimeout(() => setCopiedDevice(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleKeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onVerifyKey(licenseKeyInput);
  };

  return (
    <div ref={contentRef} className="relative min-h-full">
      <ScrollProgressBar />
      <TrailCanvas />

      {/* Sticky 3-Zone Neo-Swiss Header */}
      <header
        data-surface="sodium"
        className="sticky top-0 z-40 border-b border-[var(--ink)] bg-[var(--sodium)]"
      >
        <div className="swiss-container h-16 flex items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            onClick={scrollToTop}
            aria-label="Scholar OS home"
            className="inline-flex items-center gap-2 sm:gap-2.5 text-[var(--ink)] cursor-pointer shrink-0 min-w-0"
          >
            <span className="inline-flex items-center justify-center w-6 h-6 bg-[var(--ink)] text-[var(--sodium)] shrink-0">
              <PixelIcon name="arrow-ur" size={12} />
            </span>
            <span className="sm:hidden inline-flex items-center">
              <BitmapSvgText text="SCHOLAR OS" cellH={2.0} fill={TOKENS.ink} bold />
            </span>
            <span className="hidden sm:inline-flex items-center">
              <BitmapSvgText text="SCHOLAR OS" cellH={2.6} fill={TOKENS.ink} bold />
            </span>
          </button>

          <nav aria-label="Primary sections" className="hidden lg:flex items-center gap-6">
            {NAV_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="u-anim text-sm font-medium text-[var(--ink)] whitespace-nowrap cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {isUnlocked && onReturnToOs ? (
              <button
                type="button"
                onClick={onReturnToOs}
                className="hidden sm:inline-flex btn-swiss btn-sm text-xs font-semibold whitespace-nowrap"
              >
                <span>Open Scholar OS</span>
                <PixelIcon name="arrow-right" size={12} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleJumpToUnlock(true)}
                className="hidden sm:inline-flex btn-swiss btn-sm text-xs font-semibold whitespace-nowrap"
              >
                <span>Unlock</span>
                <PixelIcon name="arrow-right" size={12} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label="Toggle navigation menu"
              className="lg:hidden btn-swiss-outline btn-sm text-xs font-mono-tech font-semibold"
            >
              {menuOpen ? 'Close' : 'Menu'}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {menuOpen && (
          <div
            ref={mobileDrawerRef}
            className="lg:hidden border-t border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] px-6 py-6 space-y-4"
          >
            <div className="flex flex-col divide-y divide-white/20">
              {NAV_LINKS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    scrollToSection(item.id);
                  }}
                  className="py-3 text-left text-base font-semibold flex items-center justify-between cursor-pointer"
                >
                  <span>{item.label}</span>
                  <PixelIcon name="arrow-right" size={12} />
                </button>
              ))}
            </div>
            <div className="pt-2 flex flex-col gap-2">
              {patreonUrl && (
                <a
                  href={patreonUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-swiss w-full justify-center text-sm !bg-[var(--rust)] !text-[var(--paper)] !border-[var(--rust)]"
                >
                  <span>Unlock on Patreon · $5/mo</span>
                  <PixelIcon name="arrow-ur" size={12} />
                </a>
              )}
              <a
                href={buyWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-swiss w-full justify-center text-sm !bg-[#15803d] !text-white !border-[#15803d]"
              >
                <span>Buy via WhatsApp · {DEFAULT_WHATSAPP_LOCAL_DISPLAY}</span>
                <PixelIcon name="arrow-ur" size={12} />
              </a>
              <button
                type="button"
                onClick={() => handleJumpToUnlock(true)}
                className="btn-swiss-outline w-full justify-center text-sm !text-[var(--paper)] !border-[var(--paper)]"
              >
                {isUnlocked ? 'License Status' : 'Enter License Key'}
              </button>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* BAND 1 — HERO (SODIUM) */}
        <section
          id="hero"
          data-surface="sodium"
          data-pager="01 Overview"
          className="relative overflow-hidden bg-[var(--sodium)] text-[var(--ink)] border-b border-[var(--ink)]"
        >
          <PixelKineticBackdrop variant="hero" />
          <div className="swiss-container relative pt-6 pb-12 lg:pt-8 lg:pb-16 space-y-6 lg:space-y-8">
            {/* Editorial Metadata Strip */}
            <div
              data-gsap-hero-item
              className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-4 border-b border-[var(--ink)] text-xs font-mono-tech"
            >
              <div>
                <p className="font-semibold text-[var(--ink)]">SCHOLAR OS</p>
                <p className="text-[var(--ink)]/80">Made by Muhammad Aaliyan Adnan</p>
              </div>
              <div>
                <p className="font-semibold text-[var(--ink)]">ALL BOARDS, CURRICULA &amp; UNIVERSITIES</p>
                <p className="text-[var(--ink)]/80">Offline-first. Zero internet after load.</p>
              </div>
              <div className="sm:text-right">
                <p className="font-semibold text-[var(--rust-text)]">PATREON OR WHATSAPP · $5 / MONTH</p>
                <p className="text-[var(--ink)]/80">1-device license · All boards included</p>
              </div>
            </div>

            {/* Generative Interactive Pixel Wordmark */}
            <div data-gsap-hero-item data-gsap-parallax="18">
              <HeroPixelCanvas
                activeIdx={heroIdx}
                onSelectCycle={(nextIdx) => {
                  setHeroIdx(nextIdx);
                  const item = HERO_CYCLE[nextIdx];
                  if (item) setActivePillar(item.id);
                }}
              />
            </div>

            {/* Main Headline + Spotlight Card */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end pt-2">
              <div className="lg:col-span-7 space-y-4">
                <p
                  data-gsap-hero-item
                  className="font-mono-tech text-xs font-semibold tracking-wide text-[var(--rust-text)]"
                >
                  GEMINI HYDROGEN · CLAUDE · CHATGPT · + OFFLINE LOCAL AI
                </p>
                <h1
                  data-gsap-hero-item
                  className="t-h1 font-semibold tracking-tight text-[var(--ink)]"
                >
                  One calm, offline study OS built for every board on Earth.
                </h1>
                <p
                  data-gsap-hero-item
                  className="t-lead text-[var(--ink)]/90 max-w-2xl"
                >
                  103 indexed global boards, 10,000+ universities, 35 degree programs, plus any custom
                  curriculum — powered by Gemini Hydrogen, Claude, ChatGPT, and real on-device AI,
                  plus Scholar Code, 2D/3D STEM labs, and a universal offline file viewer.
                </p>

                <div data-gsap-hero-item className="flex flex-wrap items-center gap-3 pt-1">
                  {patreonUrl ? (
                    <a
                      href={patreonUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-gsap-magnetic
                      className="btn-swiss text-sm font-semibold"
                    >
                      <span>Unlock on Patreon · $5/mo</span>
                      <PixelIcon name="arrow-ur" size={13} />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleJumpToUnlock(false)}
                      data-gsap-magnetic
                      className="btn-swiss text-sm font-semibold"
                    >
                      <span>Unlock on Patreon · $5/mo</span>
                      <PixelIcon name="arrow-ur" size={13} />
                    </button>
                  )}

                  <a
                    href={buyWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="hero-whatsapp-buy-link"
                    data-gsap-magnetic
                    className="btn-swiss text-sm font-semibold !bg-[#15803d] !text-white !border-[var(--ink)] hover:!bg-[#166534]"
                  >
                    <span>Buy via WhatsApp</span>
                    <PixelIcon name="arrow-ur" size={13} />
                  </a>

                  {isUnlocked && onReturnToOs ? (
                    <button
                      type="button"
                      onClick={onReturnToOs}
                      data-gsap-magnetic
                      className="btn-swiss-outline text-sm font-semibold"
                    >
                      <span>Return to Scholar OS</span>
                      <PixelIcon name="arrow-right" size={13} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleJumpToUnlock(true)}
                      data-gsap-magnetic
                      className="btn-swiss-outline text-sm font-semibold"
                    >
                      <span>Enter License Key</span>
                      <PixelIcon name="arrow-right" size={13} />
                    </button>
                  )}
                </div>
              </div>

              {/* 3-Mode Interactive Spotlight Card */}
              <div
                data-gsap-hero-item
                className="lg:col-span-5 border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)]"
              >
                <div className="grid grid-cols-3 border-b border-[var(--ink)] text-xs font-mono-tech">
                  {(
                    [
                      { id: 'patreon', label: 'Unlock $5/mo' },
                      { id: 'boards', label: 'All Boards' },
                      { id: 'pillar', label: `Pillar ${currentPillarObj.num}` },
                    ] as const
                  ).map((tab, idx) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSpotlightMode(tab.id)}
                      aria-pressed={spotlightMode === tab.id}
                      className={`px-2 py-2.5 font-semibold text-center cursor-pointer transition-colors ${
                        idx < 2 ? 'border-r border-[var(--ink)]' : ''
                      } ${
                        spotlightMode === tab.id
                          ? 'bg-[var(--ink)] text-[var(--sodium)]'
                          : 'bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--sodium)]/40'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div
                  ref={spotlightBodyRef}
                  className="p-5 space-y-3 min-h-[188px] flex flex-col justify-between"
                >
                  {spotlightMode === 'patreon' && (
                    <>
                      <div className="space-y-2">
                        <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                          PATREON OR WHATSAPP · 1 DEVICE
                        </p>
                        <p className="text-base font-semibold leading-snug">
                          Join on Patreon ($5/mo) or buy a 1-device license key directly on WhatsApp
                          ({DEFAULT_WHATSAPP_LOCAL_DISPLAY}).
                        </p>
                        <p className="text-xs text-[var(--ink)]/80 leading-relaxed">
                          Verified server-side and locked to the first device you activate. No free
                          tier, no re-downloading AI weights on updates.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJumpToUnlock(true)}
                        className="u-anim text-xs font-mono-tech font-semibold self-start cursor-pointer"
                      >
                        {isUnlocked ? 'View active license ↓' : 'Go to license activation ↓'}
                      </button>
                    </>
                  )}

                  {spotlightMode === 'boards' && (
                    <>
                      <div className="space-y-2">
                        <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                          EVERY CURRICULUM WORLDWIDE
                        </p>
                        <p className="text-base font-semibold leading-snug">
                          Cambridge, Edexcel, IB, AP, FBISE, BISE, CBSE, ICSE, WAEC, ATAR, OSSD &amp;
                          universities.
                        </p>
                        <p className="text-xs text-[var(--ink)]/80 leading-relaxed">
                          Pick High School, University, or Self-Learner — or enter any custom board
                          inside Settings &gt; Academic Profile after unlocking.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => scrollToSection('boards')}
                        className="u-anim text-xs font-mono-tech font-semibold self-start cursor-pointer"
                      >
                        Search all 191+ entries ↓
                      </button>
                    </>
                  )}

                  {spotlightMode === 'pillar' && (
                    <>
                      <div className="space-y-2">
                        <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                          {currentPillarObj.num} · {currentPillarObj.name.toUpperCase()}
                        </p>
                        <p className="text-base font-semibold leading-snug">
                          {currentPillarObj.heroTitle}
                        </p>
                        <p className="text-xs text-[var(--ink)]/80 leading-relaxed">
                          {currentPillarObj.illustrationLines.join(' · ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => scrollToSection('workspace')}
                        className="u-anim text-xs font-mono-tech font-semibold self-start cursor-pointer"
                      >
                        Inspect interactive lab ↓
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Compact Animated Coverage Strip */}
            <div
              data-gsap-stagger-group
              className="grid grid-cols-2 md:grid-cols-4 border border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)]"
            >
              {[
                { count: '103', suffix: '', prefix: '', label: 'Indexed Global Boards' },
                { count: '10000', suffix: '+', prefix: '', label: 'World Universities' },
                { count: '35', suffix: '', prefix: '', label: 'Degree Programs' },
                { count: '5', suffix: '/mo', prefix: '$', label: '1-Device Full Pass' },
              ].map((stat, idx) => (
                <div
                  key={stat.label}
                  data-gsap-stagger
                  className={`p-3.5 sm:p-4 ${
                    idx < 3 ? 'md:border-r border-[var(--ink)]' : ''
                  } ${idx % 2 === 0 ? 'border-r md:border-r border-[var(--ink)]' : ''} ${
                    idx < 2 ? 'border-b md:border-b-0 border-[var(--ink)]' : ''
                  }`}
                >
                  <p
                    className="font-mono-tech text-2xl sm:text-3xl font-bold leading-none text-[var(--rust-text)] tnum"
                    data-gsap-count={stat.count}
                    data-gsap-suffix={stat.suffix}
                    data-gsap-prefix={stat.prefix}
                  >
                    {stat.prefix}
                    {Number(stat.count).toLocaleString()}
                    {stat.suffix}
                  </p>
                  <p className="font-mono-tech text-[11px] text-[var(--ink)]/80 mt-1.5 uppercase">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* TICKER STRIP (INK) */}
        <MotionTickerStrip />

        {/* BAND 2 — 5 CORE PILLARS + INTERACTIVE MODULE (INK) */}
        <section
          id="workspace"
          data-surface="ink"
          data-pager="02 Workspace"
          className="bg-[var(--ink)] text-[var(--paper)] sec-pad border-b border-white/20"
        >
          <div className="swiss-container space-y-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 relative">
              <div className="space-y-2 max-w-2xl">
                <p className="font-mono-tech text-xs text-[var(--sodium)] font-semibold">
                  01 / INSIDE SCHOLAR OS
                </p>
                <h2 className="t-h2 font-semibold" data-gsap-kinetic>
                  Five focused apps engineered for lag-free offline study.
                </h2>
              </div>
              <p className="t-small text-white/75 max-w-md" data-gsap-slide-right>
                Select any pillar below to preview its interactive workflow. Full access unlocks
                once your Patreon or WhatsApp license is verified on this device.
              </p>
              <div data-gsap-rule className="absolute bottom-0 left-0 right-0 h-px bg-white/20" />
            </div>

            <div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 border border-white/25"
              data-gsap-stagger-group
            >
              {CORE_PILLARS.map((pillar, idx) => {
                const isActive = pillar.id === activePillar;
                return (
                  <button
                    key={pillar.id}
                    type="button"
                    data-gsap-stagger
                    onClick={() => setActivePillar(pillar.id)}
                    aria-pressed={isActive}
                    className={`text-left border-b lg:border-b-0 ${
                      idx < CORE_PILLARS.length - 1 ? 'sm:border-r border-white/25' : ''
                    } flex flex-col justify-between transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--paper)] text-[var(--ink)]'
                        : 'bg-transparent text-[var(--paper)] hover:bg-white/5'
                    }`}
                  >
                    <ServicePixelArt
                      serviceId={pillar.id}
                      accentClass={pillar.accentClass}
                      fg={pillar.accentFg}
                    />
                    <div className="p-4 space-y-1.5 flex-1 flex flex-col justify-between">
                      <div>
                        <p
                          className={`font-mono-tech text-xs ${
                            isActive ? 'text-[var(--rust-text)] font-semibold' : 'text-[var(--sodium)]'
                          }`}
                        >
                          {pillar.num}
                        </p>
                        <h3 className="text-base font-semibold mt-0.5">{pillar.name}</h3>
                        <p
                          className={`text-xs mt-1 leading-relaxed ${
                            isActive ? 'text-[var(--ink)]/85' : 'text-white/75'
                          }`}
                        >
                          {pillar.cardHeading}
                        </p>
                      </div>
                      <span className="font-mono-tech text-[11px] pt-3 inline-flex items-center gap-1">
                        {isActive ? 'Active preview' : 'Inspect'}
                        <PixelIcon name="arrow-right" size={10} />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div
              data-gsap-clip
              className="border border-white/25 bg-[var(--paper)] text-[var(--ink)] p-5 md:p-7 space-y-5"
            >
              <div ref={pillarPreviewRef} className="space-y-5">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-[var(--ink)] pb-4">
                  <div>
                    <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                      PREVIEW · {currentPillarObj.num} {currentPillarObj.name.toUpperCase()}
                    </p>
                    <h3 className="text-xl font-semibold mt-1">{currentPillarObj.heroTitle}</h3>
                  </div>
                  <p className="text-xs text-[var(--ink)]/80 max-w-md">
                    {currentPillarObj.labSubtitle}
                  </p>
                </div>

                {activePillar === 'local-ai' && (
                  <LocalAiRuntimeVisualizer onLaunch={isUnlocked ? onReturnToOs : undefined} />
                )}
                {activePillar === 'scholar-code' && <ScholarScriptStepper />}
                {activePillar === 'labs-2d3d' && <LabWaveformSimulator />}
                {activePillar === 'finder' && <FinderFormatMatrix />}
                {activePillar === 'app-store' && <StudyWorkflowReplay />}
              </div>
            </div>

            <div data-gsap-pop>
              <PixelSignalEqualizer />
            </div>
          </div>
        </section>

        {/* BAND 3 — REAL ON-DEVICE LOCAL AI (PAPER) */}
        <section
          id="local-ai"
          data-surface="paper"
          data-pager="03 Local AI"
          className="bg-[var(--paper)] text-[var(--ink)] sec-pad border-b border-[var(--ink)]"
        >
          <div className="swiss-container space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-4" data-gsap-slide-left>
                <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                  02 / MULTI-MODEL &amp; ON-DEVICE AI
                </p>
                <h2 className="t-h2 font-semibold" data-gsap-kinetic>
                  Gemini Hydrogen, Claude, ChatGPT — plus real offline weights.
                </h2>
                <p className="t-body text-[var(--ink)]/85">
                  Switch between Gemini 4 Hydrogen, Claude, ChatGPT (OpenAI-compatible), Groq, or
                  OpenRouter when online — or run real Hugging Face weights locally via
                  Transformers.js v4 inside a Web Worker on WebGPU or CPU (WASM) with live MB/MB
                  progress and clear error messages.
                </p>
                <p className="text-xs font-mono-tech text-[var(--ink)]/75 border-t border-[var(--ink)] pt-3">
                  Local model cache keys use canonical Hugging Face URLs — never tied to the OS
                  version or build hash — and request persistent storage so weights survive updates.
                </p>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 border border-[var(--ink)]" data-gsap-stagger-group>
                {LOCAL_AI_MODELS.map((m, idx) => (
                  <div
                    key={m.id}
                    data-gsap-stagger
                    className={`p-5 flex flex-col justify-between gap-4 bg-[var(--paper)] ${
                      idx < LOCAL_AI_MODELS.length - 1 ? 'border-b sm:border-b-0 sm:border-r border-[var(--ink)]' : ''
                    }`}
                  >
                    <div className="space-y-2">
                      <p className="font-mono-tech text-[11px] font-semibold text-[var(--rust-text)]">
                        {m.label}
                      </p>
                      <h3 className="text-base font-semibold leading-snug break-words">{m.repo}</h3>
                      <p className="font-mono-tech text-[11px] bg-[var(--sodium)]/60 border border-[var(--ink)] px-2 py-1 inline-block">
                        {m.runtime}
                      </p>
                      <p className="text-xs text-[var(--ink)]/85 leading-relaxed pt-1">
                        {m.detail}
                      </p>
                    </div>
                    <p className="font-mono-tech text-[11px] text-[var(--ink)]/70 border-t border-[var(--ink)]/30 pt-2">
                      Requires active license
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* BAND 4 — ALL BOARDS & UNIVERSITIES (SODIUM) */}
        <section
          id="boards"
          data-surface="sodium"
          data-pager="04 All Boards"
          className="relative overflow-hidden bg-[var(--sodium)] text-[var(--ink)] sec-pad border-b border-[var(--ink)]"
        >
          <PixelKineticBackdrop variant="boards" />
          <div className="swiss-container relative space-y-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 relative">
              <div className="space-y-2 max-w-2xl">
                <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                  03 / ALL BOARDS &amp; HIGHER EDUCATION
                </p>
                <h2 className="t-h2 font-semibold" data-gsap-kinetic>
                  Not locked to one syllabus. Built for every student worldwide.
                </h2>
              </div>
              <p className="t-small text-[var(--ink)]/85 max-w-md" data-gsap-slide-right>
                Click any region poster to inspect coverage, or search the live catalog of education
                boards, 10,000+ universities, and degree programs below.
              </p>
              <div data-gsap-rule className="absolute bottom-0 left-0 right-0 h-px bg-[var(--ink)]" />
            </div>

            <div data-gsap-clip>
              <AllBoardsPosterWall
                onOpenAuth={handleBoardCta}
                ctaLabel={isUnlocked ? 'Choose my board on Sign Up' : 'Unlock to choose your board'}
                emptyCtaLabel={isUnlocked ? 'Enter custom board on Sign Up' : 'Unlock to enter custom board'}
              />
            </div>
          </div>
        </section>

        {/* BAND 5 — HOW IT WORKS (INK) */}
        <section
          id="how-it-works"
          data-surface="ink"
          data-pager="05 How It Works"
          className="bg-[var(--ink)] text-[var(--paper)] sec-pad border-b border-white/20"
        >
          <div className="swiss-container space-y-10">
            <div className="space-y-2 max-w-2xl pb-6 relative">
              <p className="font-mono-tech text-xs text-[var(--sodium)] font-semibold">
                04 / ARCHITECTURE &amp; WORKFLOW
              </p>
              <h2 className="t-h2 font-semibold" data-gsap-kinetic>
                Activate once on your device. Study offline every day after.
              </h2>
              <div data-gsap-rule className="absolute bottom-0 left-0 right-0 h-px bg-white/20" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-white/25" data-gsap-stagger-group>
              {FOUR_STEPS.map((st, idx) => (
                <div
                  key={st.num}
                  data-gsap-stagger
                  className={`p-5 flex flex-col justify-between gap-5 ${
                    idx < FOUR_STEPS.length - 1 ? 'border-b lg:border-b-0 sm:border-r border-white/25' : ''
                  }`}
                >
                  <div className="space-y-2">
                    <div data-gsap-rule className="h-0.5 w-10 bg-[var(--sodium)]" />
                    <p className="font-mono-tech text-xs text-[var(--sodium)] font-semibold pt-1">
                      {st.num}
                    </p>
                    <h3 className="text-lg font-semibold leading-snug">{st.title}</h3>
                    <p className="text-xs text-white/80 leading-relaxed">{st.desc}</p>
                  </div>
                  <div className="border-t border-white/20 pt-3 space-y-2 font-mono-tech text-[11px]">
                    <div>
                      <span className="text-white/55">{st.inputLabel}: </span>
                      <span className="text-white">{st.inputText}</span>
                    </div>
                    <div>
                      <span className="text-[var(--sodium)]">{st.outputLabel}: </span>
                      <span className="text-white">{st.outputText}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div data-gsap-clip>
              <SystemArchitectureGraphic />
            </div>
          </div>
        </section>

        {/* BAND 6 — FAQ (PAPER) */}
        <section
          id="faq"
          data-surface="paper"
          data-pager="06 FAQ"
          className="bg-[var(--paper)] text-[var(--ink)] sec-pad border-b border-[var(--ink)]"
        >
          <div className="swiss-container grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-4 space-y-3" data-gsap-slide-left>
              <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                05 / QUESTIONS
              </p>
              <h2 className="t-h2 font-semibold" data-gsap-kinetic>
                Clear answers, zero fine print.
              </h2>
              <p className="t-small text-[var(--ink)]/80">
                Everything about Patreon or WhatsApp access, 1-device locking, investing, and
                real offline AI caching.
              </p>
            </div>

            <div
              data-gsap-stagger-group
              className="lg:col-span-8 border-t border-b border-[var(--ink)] divide-y divide-[var(--ink)]"
            >
              {FAQS.map((item, idx) => (
                <FaqAccordionItem
                  key={item.q}
                  question={item.q}
                  answer={item.a}
                  isOpen={openFaqIdx === idx}
                  onToggle={() => setOpenFaqIdx(openFaqIdx === idx ? null : idx)}
                />
              ))}
            </div>
          </div>
        </section>

        {/* BAND 7 — STRICT PATREON-ONLY PAYWALL & 1-DEVICE UNLOCK (SODIUM) */}
        <section
          id="unlock"
          data-surface="sodium"
          data-pager="07 Unlock"
          className="relative overflow-hidden bg-[var(--sodium)] text-[var(--ink)] py-14 lg:py-16 border-b border-[var(--ink)]"
        >
          <PixelKineticBackdrop variant="unlock" />
          <div className="swiss-container relative space-y-8">
            <div className="space-y-2 max-w-2xl pb-5 relative">
              <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                06 / LICENSE ACCESS &amp; DEVICE ACTIVATION
              </p>
              <h2 className="t-h2 font-semibold" data-gsap-kinetic>
                Unlock Scholar OS for $5 / month.
              </h2>
              <p className="t-body text-[var(--ink)]/85">
                Access to the main desktop and Local AI stays locked until your license is verified
                for this device. Subscribe on Patreon or buy a license key directly on WhatsApp — no
                free bypasses.
              </p>
              <div data-gsap-rule className="absolute bottom-0 left-0 right-0 h-px bg-[var(--ink)]" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left Panel: Patreon Membership */}
              <div
                data-gsap-slide-left
                className="lg:col-span-6 border-2 border-[var(--ink)] bg-[var(--paper)] p-6 md:p-8 flex flex-col justify-between gap-6"
              >
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-4 border-b border-[var(--ink)] pb-4">
                    <div>
                      <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                        STEP 01 · GET YOUR KEY
                      </p>
                      <h3 className="text-xl font-semibold mt-1">Scholar OS Full Pass</h3>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-3xl font-semibold font-mono-tech leading-none">$5</p>
                      <p className="font-mono-tech text-xs text-[var(--ink)]/75 mt-1">/ month</p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {patreonUrl ? (
                      <a
                        href={patreonUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-swiss w-full justify-center text-sm font-semibold py-3.5"
                        data-testid="patreon-unlock-link"
                      >
                        <span>Unlock on Patreon ($5/mo)</span>
                        <PixelIcon name="arrow-ur" size={14} />
                      </a>
                    ) : (
                      <div className="space-y-2">
                        <button
                          type="button"
                          disabled
                          className="btn-swiss w-full justify-center text-sm font-semibold py-3.5 opacity-60 cursor-not-allowed"
                          data-testid="patreon-unlock-disabled"
                        >
                          <span>Unlock on Patreon ($5/mo)</span>
                          <PixelIcon name="arrow-ur" size={14} />
                        </button>
                      </div>
                    )}

                    <a
                      href={buyWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="whatsapp-buy-link"
                      className="btn-swiss w-full justify-center text-sm font-semibold py-3.5 !bg-[#15803d] !text-white !border-[var(--ink)] hover:!bg-[#166534]"
                    >
                      <span>Buy License Key via WhatsApp</span>
                      <PixelIcon name="arrow-ur" size={14} />
                    </a>
                    <p className="font-mono-tech text-[11px] text-[var(--ink)]/80 text-center">
                      WhatsApp: <span className="font-semibold text-[var(--ink)]">{DEFAULT_WHATSAPP_LOCAL_DISPLAY}</span>{' '}
                      ({DEFAULT_WHATSAPP_INTL_DISPLAY})
                    </p>
                  </div>

                  <ul className="space-y-2.5 pt-2">
                    {PATREON_INCLUDED.map((line) => (
                      <li key={line} className="flex items-start gap-2.5 text-sm text-[var(--ink)]/90">
                        <span className="mt-1 shrink-0 w-4 h-4 bg-[var(--ink)] text-[var(--sodium)] inline-flex items-center justify-center">
                          <PixelIcon name="check" size={10} />
                        </span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="font-mono-tech text-xs text-[var(--ink)]/75 border-t border-[var(--ink)] pt-4">
                  Patreon or WhatsApp · 1-device server lock · All boards included
                </p>
              </div>

              {/* Right Panel: 1-Device Activation Gate */}
              <div
                data-gsap-slide-right
                className="lg:col-span-6 border-2 border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] p-6 md:p-8 flex flex-col justify-between gap-6"
              >
                <div className="space-y-5">
                  <div className="border-b border-white/25 pb-4 space-y-2">
                    <p className="font-mono-tech text-xs font-semibold text-[var(--sodium)]">
                      STEP 02 · ACTIVATE THIS DEVICE
                    </p>
                    <h3 className="text-xl font-semibold">
                      {isUnlocked
                        ? 'License Active on This Device'
                        : 'Activate Your License Key'}
                    </h3>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 bg-white/5 border border-white/20 px-3 py-2">
                      <div className="font-mono-tech text-xs">
                        <span className="text-white/60">DEVICE ID: </span>
                        <span
                          className="text-[var(--sodium)] font-semibold"
                          data-testid="license-device-id"
                          title={deviceId || undefined}
                        >
                          {deviceId ? maskDeviceId(deviceId) : 'Generating…'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyDeviceId()}
                        disabled={!deviceId}
                        className="font-mono-tech text-[11px] underline text-white/85 hover:text-white cursor-pointer disabled:opacity-40"
                      >
                        {copiedDevice ? 'Copied' : 'Copy full ID'}
                      </button>
                    </div>
                  </div>

                  {licenseStatus === 'checking' && (
                    <div className="border border-white/25 bg-white/5 p-4 text-sm font-mono-tech text-[var(--sodium)]">
                      Checking saved license receipt for this device…
                    </div>
                  )}

                  {isUnlocked && license && (
                    <div className="space-y-4">
                      <div className="border border-[var(--mint)] bg-white/5 p-4 space-y-2 text-xs font-mono-tech">
                        <p className="text-[var(--mint)] font-semibold">STATUS: VERIFIED &amp; BOUND</p>
                        <p>TIER: {license.tier}</p>
                        <p>METHOD: {license.method === 'patreon' ? 'Patreon OAuth' : 'License Key'}</p>
                        <p>KEY: {license.keyHint}</p>
                        <p>
                          MODE:{' '}
                          {license.verifiedOffline
                            ? 'Offline (prior verified server receipt)'
                            : 'Online server-verified'}
                        </p>
                        <p>VALID UNTIL: {license.expiresAt.slice(0, 10)}</p>
                      </div>

                      <div className="flex flex-wrap gap-3">
                        {onReturnToOs && (
                          <button
                            type="button"
                            onClick={onReturnToOs}
                            className="btn-swiss text-sm font-semibold flex-1 justify-center !bg-[var(--sodium)] !text-[var(--ink)] !border-[var(--sodium)]"
                          >
                            <span>Return to Scholar OS</span>
                            <PixelIcon name="arrow-right" size={13} />
                          </button>
                        )}
                        {onClearLicense && (
                          <button
                            type="button"
                            onClick={onClearLicense}
                            className="btn-swiss-outline text-sm font-semibold !text-[var(--paper)] !border-white/45"
                          >
                            Lock / Switch Key
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {licenseStatus === 'locked' && (
                    <div className="space-y-4">
                      {/* Unlock Method Toggle */}
                      <div className="grid grid-cols-2 border border-white/30 text-xs font-mono-tech">
                        <button
                          type="button"
                          onClick={() => setUnlockTab('key')}
                          aria-pressed={unlockTab === 'key'}
                          className={`py-2.5 font-semibold border-r border-white/30 cursor-pointer ${
                            unlockTab === 'key'
                              ? 'bg-[var(--sodium)] text-[var(--ink)]'
                              : 'bg-transparent text-white hover:bg-white/10'
                          }`}
                        >
                          License Key
                        </button>
                        <button
                          type="button"
                          onClick={() => setUnlockTab('patreon')}
                          aria-pressed={unlockTab === 'patreon'}
                          className={`py-2.5 font-semibold cursor-pointer ${
                            unlockTab === 'patreon'
                              ? 'bg-[var(--sodium)] text-[var(--ink)]'
                              : 'bg-transparent text-white hover:bg-white/10'
                          }`}
                        >
                          Patreon OAuth
                        </button>
                      </div>

                      <div ref={unlockBodyRef}>
                      {unlockTab === 'key' ? (
                        <form onSubmit={(e) => void handleKeySubmit(e)} className="space-y-3">
                          <div className="space-y-1.5">
                            <label
                              htmlFor="scholar-license-key-input"
                              className="block font-mono-tech text-xs text-white/85"
                            >
                              LICENSE KEY (PATREON OR WHATSAPP)
                            </label>
                            <input
                              ref={keyInputRef}
                              id="scholar-license-key-input"
                              type="text"
                              value={licenseKeyInput}
                              onChange={(e) => setLicenseKeyInput(e.target.value)}
                              placeholder="SCHOLAR-XXXX-XXXX-XXXX"
                              autoComplete="off"
                              autoCapitalize="characters"
                              spellCheck={false}
                              disabled={isVerifying}
                              className="w-full border border-white/40 bg-black/50 px-3.5 py-3 font-mono-tech text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[var(--sodium)]"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={isVerifying || !deviceId || licenseKeyInput.trim().length === 0}
                            className="btn-swiss w-full justify-center text-sm font-semibold py-3 disabled:opacity-50 !bg-[var(--sodium)] !text-[var(--ink)] !border-[var(--sodium)]"
                          >
                            <span>{isVerifying ? 'Verifying with server…' : 'Verify & Unlock This Device'}</span>
                            <PixelIcon name="arrow-right" size={13} />
                          </button>
                        </form>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-xs text-white/80 leading-relaxed">
                            Sign in with Patreon to confirm your active membership and bind this
                            device server-side. A one-time CSRF state token protects the callback.
                          </p>
                          <button
                            type="button"
                            onClick={onStartPatreonOAuth}
                            disabled={isVerifying || !deviceId || !patreonOAuthReady}
                            className="btn-swiss w-full justify-center text-sm font-semibold py-3 disabled:opacity-50 !bg-[var(--rust)] !text-[var(--paper)] !border-[var(--rust)]"
                          >
                            <span>{isVerifying ? 'Verifying Patreon…' : 'Continue with Patreon'}</span>
                            <PixelIcon name="arrow-ur" size={13} />
                          </button>
                          {!patreonOAuthReady && (
                            <p className="font-mono-tech text-[11px] text-white/65">
                              Configure <code>VITE_PATREON_CLIENT_ID</code> and{' '}
                              <code>VITE_LICENSE_API_URL</code> to enable Patreon OAuth sign-in.
                            </p>
                          )}
                        </div>
                      )}
                      </div>

                      {!licenseApiUrl && (
                        <div className="border border-white/25 bg-white/5 p-3 font-mono-tech text-[11px] text-white/80 leading-relaxed">
                          Backend verification endpoint not connected yet. Deploy{' '}
                          <code className="text-[var(--sodium)]">/api/verify-license.ts</code>{' '}
                          (Cloudflare Worker or Supabase Edge Function) and set{' '}
                          <code className="text-[var(--sodium)]">VITE_LICENSE_API_URL</code>.
                        </div>
                      )}

                      {licenseError && (
                        <div
                          role="alert"
                          data-testid="license-error-alert"
                          className="border-2 border-[var(--coral)] bg-[var(--coral)]/15 p-3.5 text-xs text-white leading-relaxed font-medium"
                        >
                          {licenseError}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <p className="font-mono-tech text-[11px] text-white/65 border-t border-white/20 pt-4 leading-relaxed">
                  1-device lock: your key binds to the first persistent Device ID verified by the
                  server. A second device receives HTTP 403 and cannot unlock with the same key.
                </p>
              </div>
            </div>

            {/* Invest & Partnerships Callout */}
            <div
              data-testid="invest-callout"
              data-gsap-pop
              className="border-2 border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] p-6 md:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1 max-w-2xl">
                <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                  INVEST &amp; PARTNERSHIPS
                </p>
                <h3 className="text-lg font-semibold">
                  Interested in investing in Scholar OS?
                </h3>
                <p className="text-sm text-[var(--ink)]/85">
                  Contact founder Muhammad Aaliyan Adnan directly on WhatsApp at{' '}
                  <span className="font-mono-tech font-semibold text-[var(--ink)]">
                    {DEFAULT_WHATSAPP_LOCAL_DISPLAY}
                  </span>{' '}
                  ({DEFAULT_WHATSAPP_INTL_DISPLAY}) for investment inquiries or partnerships.
                </p>
              </div>
              <a
                href={investWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="whatsapp-invest-link"
                data-gsap-magnetic
                className="btn-swiss shrink-0 justify-center text-sm font-semibold px-5 py-3"
              >
                <span>Invest · WhatsApp</span>
                <PixelIcon name="arrow-ur" size={13} />
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER (INK) */}
      <footer data-surface="ink" className="bg-[var(--ink)] text-[var(--paper)] pt-14 overflow-hidden">
        <div className="swiss-container space-y-12 pb-10">
          <div className="w-full overflow-hidden" data-gsap-parallax="16">
            <BitmapSvgText text="SCHOLAR OS" cellH={10} fill={TOKENS.sodium} bold fluid />
          </div>

          <div
            data-gsap-stagger-group
            className="grid grid-cols-1 md:grid-cols-12 gap-8 border-t border-white/20 pt-8 text-xs"
          >
            <div className="md:col-span-5 space-y-2" data-gsap-stagger>
              <p className="text-sm font-semibold text-white">
                Offline-first desktop study workspace for every board, curriculum, and university.
              </p>
              <p className="font-mono-tech text-[var(--sodium)]">
                Made by Muhammad Aaliyan Adnan
              </p>
              <p className="text-white/65">
                Patreon or WhatsApp access · $5/month · 1-device server-verified license.
              </p>
              <p className="text-white/80 font-mono-tech pt-1">
                WhatsApp (License Keys &amp; Investing):{' '}
                <a
                  href={investWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--sodium)] underline hover:text-white"
                >
                  {DEFAULT_WHATSAPP_LOCAL_DISPLAY} ({DEFAULT_WHATSAPP_INTL_DISPLAY})
                </a>
              </p>
            </div>

            <div className="md:col-span-2 space-y-2" data-gsap-stagger>
              <p className="font-mono-tech text-white/55 uppercase">Explore</p>
              <div className="flex flex-col gap-1.5 items-start">
                <button type="button" onClick={() => scrollToSection('workspace')} className="u-anim cursor-pointer">Workspace</button>
                <button type="button" onClick={() => scrollToSection('local-ai')} className="u-anim cursor-pointer">Local AI</button>
                <button type="button" onClick={() => scrollToSection('boards')} className="u-anim cursor-pointer">All Boards</button>
              </div>
            </div>

            <div className="md:col-span-2 space-y-2" data-gsap-stagger>
              <p className="font-mono-tech text-white/55 uppercase">Access</p>
              <div className="flex flex-col gap-1.5 items-start">
                <button type="button" onClick={() => scrollToSection('how-it-works')} className="u-anim cursor-pointer">How It Works</button>
                <button type="button" onClick={() => scrollToSection('faq')} className="u-anim cursor-pointer">FAQ</button>
                <button type="button" onClick={() => handleJumpToUnlock(true)} className="u-anim cursor-pointer">Unlock / Key</button>
              </div>
            </div>

            <div className="md:col-span-3 space-y-2 md:text-right" data-gsap-stagger>
              <p className="font-mono-tech text-white/55 uppercase">Display</p>
              <button
                type="button"
                onClick={toggleMotion}
                aria-pressed={motionOn}
                className="font-mono-tech border border-white/35 px-3 py-1.5 hover:bg-white/10 cursor-pointer"
              >
                Motion: {motionOn ? 'ON' : 'OFF'}
              </button>
              <p className="text-white/55 pt-2">
                © {new Date().getFullYear()} Scholar OS
              </p>
            </div>
          </div>
        </div>

        <FooterPixelStaircase />
      </footer>

      <FloatingSectionControls />
    </div>
  );
}

export const LandingPricingView: React.FC<LandingPricingViewProps> = (props) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  return (
    <div
      ref={scrollRef}
      className="scholar-landing-scope relative w-full h-full overflow-y-auto overflow-x-hidden bg-[var(--sodium)] text-[var(--ink)]"
    >
      <LandingMotionProvider scrollRef={scrollRef}>
        <LandingContent {...props} />
      </LandingMotionProvider>
    </div>
  );
};
