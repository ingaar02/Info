import { useEffect, useRef } from "react";
import { createGlassRenderer } from "./glassRenderer";

export function useGlass(active) {
    const ref = useRef(null);
    const api = useRef(null);

    useEffect(() => {
        if (!ref.current) return;

        api.current = createGlassRenderer(ref.current);

        return () => api.current?.dispose();
    }, []);

    useEffect(() => {
        if (!api.current) return;

        let start = performance.now();

        function animate() {
            const t = Math.min((performance.now() - start) / 600, 1);

            api.current.material.uniforms.uProgress.value = active ? t : 1 - t;

            if (t < 1) requestAnimationFrame(animate);
        }

        animate();
    }, [active]);

    return ref;
}