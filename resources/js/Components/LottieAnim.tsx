import React, { useEffect, useRef } from 'react';
import dumpTruck from '@/assets/lottie/dump-truck.json?url';
import ecology from '@/assets/lottie/ecology.json?url';
import emptyState from '@/assets/lottie/empty-state.json?url';
import mapPin from '@/assets/lottie/map-pin.json?url';

// Free LottieFiles animations (Lottie Simple License), recoloured to the WellTrash palette:
// dump-truck: lottiefiles.com/free-animation/garbage-dump-truck-constuctions-vBDXLtGr1B (MD Abdur)
// ecology: lottiefiles.com/99922-ecology · empty-state: lottiefiles.com/98121-empty-state (Pablo Gringas)
// map-pin: lottiefiles.com/free-animation/map-pin-location-GrWWn3q3Ft (Animated SVG)
const SOURCES = {
    'dump-truck': dumpTruck,
    ecology,
    'empty-state': emptyState,
    'map-pin': mapPin,
};

interface Props {
    name: keyof typeof SOURCES;
    className?: string;
    loop?: boolean;
}

export default function LottieAnim({ name, className = 'w-24 h-24', loop = true }: Props) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let anim: { destroy: () => void } | undefined;
        let cancelled = false;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        // lottie_light (svg only) is loaded on demand so pages without an animation don't pay for it
        import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
            if (cancelled || !ref.current) return;
            const a = lottie.loadAnimation({
                container: ref.current,
                renderer: 'svg',
                loop: loop && !still,
                autoplay: !still,
                path: SOURCES[name],
            });
            if (still) a.addEventListener('DOMLoaded', () => a.goToAndStop(Math.floor(a.totalFrames * 0.6), true));
            anim = a;
        });

        return () => {
            cancelled = true;
            anim?.destroy();
        };
    }, [name, loop]);

    return <div ref={ref} className={className} aria-hidden="true" />;
}
