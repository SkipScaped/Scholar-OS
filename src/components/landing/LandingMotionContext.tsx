import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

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

export function useGsapLandingChoreography(
  containerRef: React.RefObject<HTMLElement | null>,
) {
  const { motionOn, scrollRef } = useLandingMotion();

  useEffect(() => {
    const container = containerRef.current;
    const scroller = scrollRef.current;
    if (!container || !scroller) return;

    const allTargets = container.querySelectorAll<HTMLElement>(
      '[data-gsap-clip], [data-gsap-stagger], [data-gsap-kinetic]',
    );

    if (!motionOn) {
      gsap.set(allTargets, { clearProps: 'all', opacity: 1 });
      return;
    }

    const ctx = gsap.context(() => {
      const clipEls = gsap.utils.toArray<HTMLElement>('[data-gsap-clip]');
      clipEls.forEach((item) => {
        gsap.fromTo(
          item,
          { clipPath: 'inset(0 100% 0 0)', opacity: 0.2 },
          {
            clipPath: 'inset(0 0% 0 0)',
            opacity: 1,
            duration: 0.48,
            ease: 'steps(10)',
            clearProps: 'clipPath',
            scrollTrigger: {
              trigger: item,
              scroller,
              start: 'top 94%',
              once: true,
            },
          },
        );
      });

      const staggerGroups = gsap.utils.toArray<HTMLElement>('[data-gsap-stagger-group]');
      staggerGroups.forEach((group) => {
        const items = group.querySelectorAll<HTMLElement>('[data-gsap-stagger]');
        if (!items.length) return;
        gsap.fromTo(
          items,
          { y: 16, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.38,
            stagger: 0.05,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: group,
              scroller,
              start: 'top 92%',
              once: true,
            },
          },
        );
      });

      const kineticEls = gsap.utils.toArray<HTMLElement>('[data-gsap-kinetic]');
      kineticEls.forEach((kEl) => {
        gsap.fromTo(
          kEl,
          { y: 14, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.36,
            ease: 'steps(6)',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: kEl,
              scroller,
              start: 'top 92%',
              once: true,
            },
          },
        );
      });
    }, containerRef);

    const rafId = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      ctx.revert();
    };
  }, [motionOn, containerRef, scrollRef]);
}
