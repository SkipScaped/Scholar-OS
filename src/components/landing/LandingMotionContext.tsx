import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

const MOTION_STORAGE_KEY = 'scholar-landing-motion';

interface LandingMotionContextValue {
  motionOn: boolean;
  setMotionOn: (val: boolean) => void;
  toggleMotion: () => void;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  scrollToSection: (sectionId: string) => void;
  scrollToTop: () => void;
}

const fallbackRef: React.RefObject<HTMLDivElement | null> = { current: null };

const LandingMotionContext = createContext<LandingMotionContextValue>({
  motionOn: true,
  setMotionOn: () => {},
  toggleMotion: () => {},
  scrollRef: fallbackRef,
  scrollToSection: () => {},
  scrollToTop: () => {},
});

export function LandingMotionProvider({
  scrollRef,
  children,
}: {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  const lenisRef = useRef<Lenis | null>(null);
  const [motionOn, setMotionOnState] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(MOTION_STORAGE_KEY);
      if (saved !== null) return JSON.parse(saved) === true;
    } catch {
      // Ignore storage access restrictions
    }
    if (typeof window !== 'undefined' && window.matchMedia) {
      return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return true;
  });

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.dataset.motion = motionOn ? 'on' : 'off';
    }
    try {
      window.localStorage.setItem(MOTION_STORAGE_KEY, JSON.stringify(motionOn));
    } catch {
      // Ignore storage access restrictions
    }
    ScrollTrigger.refresh();
  }, [motionOn, scrollRef]);

  // Lenis inertial smooth scrolling synchronized with GSAP ScrollTrigger ticker
  useEffect(() => {
    const scroller = scrollRef.current;
    const content = scroller?.firstElementChild as HTMLElement | null;
    if (!scroller || !content || !motionOn) {
      lenisRef.current?.destroy();
      lenisRef.current = null;
      return;
    }

    const lenis = new Lenis({
      wrapper: scroller,
      content,
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.25,
    });
    lenisRef.current = lenis;

    const onScroll = () => ScrollTrigger.update();
    lenis.on('scroll', onScroll);

    const tickerCb = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tickerCb);
    gsap.ticker.lagSmoothing(500, 33);

    return () => {
      gsap.ticker.remove(tickerCb);
      lenis.off('scroll', onScroll);
      lenis.destroy();
      if (lenisRef.current === lenis) lenisRef.current = null;
    };
  }, [motionOn, scrollRef]);

  const setMotionOn = useCallback((val: boolean) => {
    setMotionOnState(Boolean(val));
  }, []);

  const toggleMotion = useCallback(() => {
    setMotionOnState((prev) => !prev);
  }, []);

  const scrollToSection = useCallback(
    (sectionId: string) => {
      const scroller = scrollRef.current;
      const target = scroller?.querySelector<HTMLElement>(`#${sectionId}`) ?? document.getElementById(sectionId);
      if (!target) return;
      if (lenisRef.current && motionOn) {
        lenisRef.current.scrollTo(target, { offset: -68 });
        return;
      }
      if (scroller) {
        const scrollerRect = scroller.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const top = scroller.scrollTop + (targetRect.top - scrollerRect.top) - 68;
        scroller.scrollTo({
          top: Math.max(0, top),
          behavior: motionOn ? 'smooth' : 'auto',
        });
      } else {
        target.scrollIntoView({ behavior: motionOn ? 'smooth' : 'auto', block: 'start' });
      }
    },
    [scrollRef, motionOn],
  );

  const scrollToTop = useCallback(() => {
    if (lenisRef.current && motionOn) {
      lenisRef.current.scrollTo(0);
      return;
    }
    const scroller = scrollRef.current;
    if (!scroller) return;
    scroller.scrollTo({ top: 0, behavior: motionOn ? 'smooth' : 'auto' });
  }, [scrollRef, motionOn]);

  return (
    <LandingMotionContext.Provider
      value={{ motionOn, setMotionOn, toggleMotion, scrollRef, scrollToSection, scrollToTop }}
    >
      {children}
    </LandingMotionContext.Provider>
  );
}

export function useLandingMotion() {
  return useContext(LandingMotionContext);
}

export function useGsapRevealKey(
  containerRef: React.RefObject<HTMLElement | null>,
  key: string | number,
) {
  const { motionOn } = useLandingMotion();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!motionOn) {
      gsap.set(el, { clearProps: 'transform,opacity,clipPath' });
      return;
    }
    const tween = gsap.fromTo(
      el,
      { opacity: 0, y: 12 },
      {
        opacity: 1,
        y: 0,
        duration: 0.34,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      },
    );
    return () => {
      tween.kill();
    };
  }, [containerRef, key, motionOn]);
}

const CHOREOGRAPHY_SELECTOR = [
  '[data-gsap-hero-item]',
  '[data-gsap-clip]',
  '[data-gsap-stagger]',
  '[data-gsap-kinetic]',
  '[data-gsap-rule]',
  '[data-gsap-slide-left]',
  '[data-gsap-slide-right]',
  '[data-gsap-pop]',
  '[data-gsap-parallax]',
  '[data-gsap-drift]',
  '[data-gsap-float]',
  '[data-gsap-scrub-scale]',
].join(', ');

export function useGsapLandingChoreography(
  containerRef: React.RefObject<HTMLElement | null>,
) {
  const { motionOn, scrollRef } = useLandingMotion();

  useEffect(() => {
    const container = containerRef.current;
    const scroller = scrollRef.current;
    if (!container || !scroller) return;

    const allTargets = container.querySelectorAll<HTMLElement>(CHOREOGRAPHY_SELECTOR);
    const counters = Array.from(container.querySelectorAll<HTMLElement>('[data-gsap-count]'));

    const setCountersToFinal = () => {
      counters.forEach((el) => {
        const target = Number(el.dataset.gsapCount || 0);
        const suffix = el.dataset.gsapSuffix || '';
        const prefix = el.dataset.gsapPrefix || '';
        el.textContent = `${prefix}${Math.round(target).toLocaleString()}${suffix}`;
      });
    };

    if (!motionOn) {
      gsap.killTweensOf(allTargets);
      gsap.set(allTargets, { clearProps: 'transform,opacity,clipPath' });
      setCountersToFinal();
      return;
    }

    const magneticCleanup: Array<() => void> = [];
    ScrollTrigger.config({ ignoreMobileResize: true });

    const ctx = gsap.context(() => {
      // 1. Hero staggered mount timeline (GPU transform + opacity, silky 60fps)
      const heroItems = gsap.utils.toArray<HTMLElement>('[data-gsap-hero-item]');
      if (heroItems.length) {
        gsap.fromTo(
          heroItems,
          { y: 18, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.48,
            stagger: 0.045,
            ease: 'power3.out',
            force3D: true,
            clearProps: 'transform,opacity',
          },
        );
      }

      // 2. Smooth panel reveal (replaces paint-heavy clipPath wipe)
      const clipEls = gsap.utils.toArray<HTMLElement>('[data-gsap-clip]');
      clipEls.forEach((item) => {
        gsap.fromTo(
          item,
          { y: 20, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.46,
            ease: 'power3.out',
            force3D: true,
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: item,
              scroller,
              start: 'top 94%',
              once: true,
            },
          },
        );
      });

      // 3. Staggered card / grid groups
      const staggerGroups = gsap.utils.toArray<HTMLElement>('[data-gsap-stagger-group]');
      staggerGroups.forEach((group) => {
        const items = group.querySelectorAll<HTMLElement>('[data-gsap-stagger]');
        if (!items.length) return;
        gsap.fromTo(
          items,
          { y: 18, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.38,
            stagger: 0.04,
            ease: 'power2.out',
            force3D: true,
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: group,
              scroller,
              start: 'top 94%',
              once: true,
            },
          },
        );
      });

      // 4. Smooth editorial heading entrances (zero clipPath / steps stutter)
      const kineticEls = gsap.utils.toArray<HTMLElement>('[data-gsap-kinetic]');
      kineticEls.forEach((kEl) => {
        gsap.fromTo(
          kEl,
          { y: 16, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.42,
            ease: 'power3.out',
            force3D: true,
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: kEl,
              scroller,
              start: 'top 95%',
              once: true,
            },
          },
        );
      });

      // 5. Horizontal rule / divider draw animations
      const ruleEls = gsap.utils.toArray<HTMLElement>('[data-gsap-rule]');
      ruleEls.forEach((rEl) => {
        gsap.fromTo(
          rEl,
          { scaleX: 0, transformOrigin: 'left center' },
          {
            scaleX: 1,
            duration: 0.5,
            ease: 'power3.out',
            force3D: true,
            clearProps: 'transform',
            scrollTrigger: {
              trigger: rEl,
              scroller,
              start: 'top 96%',
              once: true,
            },
          },
        );
      });

      // 6. Directional slide-ins (left / right columns & cards)
      gsap.utils.toArray<HTMLElement>('[data-gsap-slide-left]').forEach((el) => {
        gsap.fromTo(
          el,
          { x: -22, opacity: 0 },
          {
            x: 0,
            opacity: 1,
            duration: 0.44,
            ease: 'power3.out',
            force3D: true,
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              scroller,
              start: 'top 94%',
              once: true,
            },
          },
        );
      });

      gsap.utils.toArray<HTMLElement>('[data-gsap-slide-right]').forEach((el) => {
        gsap.fromTo(
          el,
          { x: 22, opacity: 0 },
          {
            x: 0,
            opacity: 1,
            duration: 0.44,
            ease: 'power3.out',
            force3D: true,
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              scroller,
              start: 'top 94%',
              once: true,
            },
          },
        );
      });

      // 7. Tactile pop callouts
      gsap.utils.toArray<HTMLElement>('[data-gsap-pop]').forEach((el) => {
        gsap.fromTo(
          el,
          { scale: 0.96, y: 14, opacity: 0 },
          {
            scale: 1,
            y: 0,
            opacity: 1,
            duration: 0.42,
            ease: 'power3.out',
            force3D: true,
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              scroller,
              start: 'top 95%',
              once: true,
            },
          },
        );
      });

      // 8. Animated numeric counters
      counters.forEach((el) => {
        const target = Number(el.dataset.gsapCount || 0);
        const suffix = el.dataset.gsapSuffix || '';
        const prefix = el.dataset.gsapPrefix || '';
        const state = { val: 0 };
        el.textContent = `${prefix}0${suffix}`;
        gsap.to(state, {
          val: target,
          duration: 0.85,
          ease: 'power2.out',
          onUpdate: () => {
            el.textContent = `${prefix}${Math.round(state.val).toLocaleString()}${suffix}`;
          },
          onComplete: () => {
            el.textContent = `${prefix}${Math.round(target).toLocaleString()}${suffix}`;
          },
          scrollTrigger: {
            trigger: el,
            scroller,
            start: 'top 98%',
            once: true,
          },
        });
      });

      // 9. Smooth scroll-linked vertical parallax (direct GPU sync, zero lag)
      gsap.utils.toArray<HTMLElement>('[data-gsap-parallax]').forEach((el) => {
        const distance = Number(el.dataset.gsapParallax || 16);
        gsap.fromTo(
          el,
          { y: -distance * 0.25 },
          {
            y: distance,
            ease: 'none',
            force3D: true,
            scrollTrigger: {
              trigger: el.closest('section, footer') || el,
              scroller,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true,
            },
          },
        );
      });

      // 10. Scroll-linked geometric rotation accents
      gsap.utils.toArray<HTMLElement>('[data-gsap-drift]').forEach((el) => {
        const deg = Number(el.dataset.gsapDrift || 90);
        gsap.to(el, {
          rotation: deg,
          ease: 'none',
          force3D: true,
          scrollTrigger: {
            trigger: el.closest('section, footer') || el,
            scroller,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
          },
        });
      });

      // 11. Continuous subtle breathing float accents
      gsap.utils.toArray<HTMLElement>('[data-gsap-float]').forEach((el, idx) => {
        const amp = Number(el.dataset.gsapFloat || 7);
        gsap.to(el, {
          y: -amp,
          duration: 2.6 + (idx % 3) * 0.45,
          ease: 'sine.inOut',
          yoyo: true,
          repeat: -1,
          force3D: true,
        });
      });

      // 12. Scroll-linked subtle scale reveal for key showcase containers
      gsap.utils.toArray<HTMLElement>('[data-gsap-scrub-scale]').forEach((el) => {
        gsap.fromTo(
          el,
          { scale: 0.965 },
          {
            scale: 1,
            ease: 'none',
            force3D: true,
            scrollTrigger: {
              trigger: el,
              scroller,
              start: 'top 95%',
              end: 'top 45%',
              scrub: true,
            },
          },
        );
      });

      // 13. Subtle magnetic pointer-follow on primary CTAs & gentle 3D tilt (desktop fine pointers only)
      const isFinePointer =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(pointer: fine)').matches;

      if (isFinePointer) {
        gsap.utils.toArray<HTMLElement>('[data-gsap-magnetic]').forEach((btn) => {
          const xTo = gsap.quickTo(btn, 'x', { duration: 0.2, ease: 'power3.out' });
          const yTo = gsap.quickTo(btn, 'y', { duration: 0.2, ease: 'power3.out' });
          const onMove = (e: PointerEvent) => {
            const rect = btn.getBoundingClientRect();
            const relX = (e.clientX - (rect.left + rect.width / 2)) / rect.width;
            const relY = (e.clientY - (rect.top + rect.height / 2)) / rect.height;
            xTo(relX * 6);
            yTo(relY * 5);
          };
          const onLeave = () => {
            xTo(0);
            yTo(0);
          };
          btn.addEventListener('pointermove', onMove);
          btn.addEventListener('pointerleave', onLeave);
          magneticCleanup.push(() => {
            btn.removeEventListener('pointermove', onMove);
            btn.removeEventListener('pointerleave', onLeave);
            gsap.set(btn, { clearProps: 'transform' });
          });
        });

        gsap.utils.toArray<HTMLElement>('[data-gsap-tilt]').forEach((card) => {
          const rxTo = gsap.quickTo(card, 'rotationX', { duration: 0.28, ease: 'power3.out' });
          const ryTo = gsap.quickTo(card, 'rotationY', { duration: 0.28, ease: 'power3.out' });
          gsap.set(card, { transformPerspective: 900, transformStyle: 'preserve-3d' });
          const onMove = (e: PointerEvent) => {
            const rect = card.getBoundingClientRect();
            const px = (e.clientX - rect.left) / rect.width - 0.5;
            const py = (e.clientY - rect.top) / rect.height - 0.5;
            rxTo(-py * 5);
            ryTo(px * 6);
          };
          const onLeave = () => {
            rxTo(0);
            ryTo(0);
          };
          card.addEventListener('pointermove', onMove);
          card.addEventListener('pointerleave', onLeave);
          magneticCleanup.push(() => {
            card.removeEventListener('pointermove', onMove);
            card.removeEventListener('pointerleave', onLeave);
            gsap.set(card, { clearProps: 'transform' });
          });
        });
      }
    }, containerRef);

    const rafId = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      magneticCleanup.forEach((fn) => fn());
      ctx.revert();
    };
  }, [motionOn, containerRef, scrollRef]);
}


