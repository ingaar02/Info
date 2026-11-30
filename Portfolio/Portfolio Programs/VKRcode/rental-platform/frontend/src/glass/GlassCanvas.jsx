import { useEffect, useRef } from "react";
import { useTheme } from "../context/ThemeContext";

export default function GlassCanvas() {
    const ref = useRef(null);
    const { theme } = useTheme();

    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;

        // Request WebGL context with alpha (transparent background)
        const gl = canvas.getContext("webgl", { alpha: true });
        if (!gl) return;

        // Vertex shader – same as before
        const vsSource = `
            attribute vec2 p;
            void main() {
                gl_Position = vec4(p, 0.0, 1.0);
            }
        `;

        // Fragment shader – now uses uniform colors
        const fsSource = `
            precision mediump float;
            uniform float uTime;
            uniform vec2 uResolution;
            uniform vec3 uColorStart;
            uniform vec3 uColorEnd;

            void main() {
                vec2 uv = gl_FragCoord.xy / uResolution;
                float wave = sin(uv.x * 6.0 + uTime) * 0.02;
                vec3 col = mix(uColorStart, uColorEnd, uv.y + wave);
                gl_FragColor = vec4(col, 1.0);
            }
        `;

        const compile = (type, src) => {
            const s = gl.createShader(type);
            gl.shaderSource(s, src);
            gl.compileShader(s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
                console.error(gl.getShaderInfoLog(s));
                gl.deleteShader(s);
                return null;
            }
            return s;
        };

        const vs = compile(gl.VERTEX_SHADER, vsSource);
        const fs = compile(gl.FRAGMENT_SHADER, fsSource);
        if (!vs || !fs) return;

        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            console.error(gl.getProgramInfoLog(prog));
            return;
        }
        gl.useProgram(prog);

        // Set up vertex buffer
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([
                -1, -1, 1, -1, -1, 1,
                -1, 1, 1, -1, 1, 1
            ]),
            gl.STATIC_DRAW
        );
        const loc = gl.getAttribLocation(prog, "p");
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

        // Uniform locations
        const uTimeLoc = gl.getUniformLocation(prog, "uTime");
        const uResLoc = gl.getUniformLocation(prog, "uResolution");
        const uColorStartLoc = gl.getUniformLocation(prog, "uColorStart");
        const uColorEndLoc = gl.getUniformLocation(prog, "uColorEnd");

        // Helper to update colors based on current theme
        const updateColors = () => {
            if (theme === "dark") {
                // Dark theme: deep navy to dark purple/blue
                gl.uniform3f(uColorStartLoc, 0.07, 0.07, 0.15);   // #121226
                gl.uniform3f(uColorEndLoc, 0.02, 0.05, 0.12);   // #050c1f
            } else {
                // Light theme: soft light blue to slightly warmer blue
                gl.uniform3f(uColorStartLoc, 0.92, 0.95, 1.00);   // #ebf0ff
                gl.uniform3f(uColorEndLoc, 0.75, 0.85, 1.00);   // #bfd9ff
            }
        };

        // Resize handler
        const resize = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.uniform2f(uResLoc, canvas.width, canvas.height);
        };

        window.addEventListener("resize", resize);
        resize();

        // Initial color set
        updateColors();

        let time = 0;
        let animationId;

        const loop = () => {
            time += 0.01;
            gl.uniform1f(uTimeLoc, time);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
            animationId = requestAnimationFrame(loop);
        };
        loop();

        return () => {
            window.removeEventListener("resize", resize);
            cancelAnimationFrame(animationId);
            // Cleanup WebGL resources (optional but good practice)
            gl.deleteProgram(prog);
            gl.deleteShader(vs);
            gl.deleteShader(fs);
            gl.deleteBuffer(buf);
        };
    }, [theme]); // Re-run when theme changes – updates colors inside the effect

    return <canvas ref={ref} className="glass-layer" />;
}