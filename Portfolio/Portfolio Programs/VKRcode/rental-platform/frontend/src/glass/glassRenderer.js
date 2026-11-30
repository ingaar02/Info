import * as THREE from "three";

export function createGlassRenderer(container) {
    const scene = new THREE.Scene();

    const camera = new THREE.OrthographicCamera(
        -1, 1, 1, -1, 0, 1
    );

    const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true
    });

    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(window.devicePixelRatio);

    container.appendChild(renderer.domElement);

    const geometry = new THREE.PlaneGeometry(2, 2);

    const material = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uProgress: { value: 0 },
            uTexture: { value: null },
            uResolution: {
                value: new THREE.Vector2(
                    container.clientWidth,
                    container.clientHeight
                )
            }
        },
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            precision highp float;

            uniform sampler2D uTexture;
            uniform float uTime;
            uniform float uProgress;
            uniform vec2 uResolution;

            varying vec2 vUv;

            float wave(vec2 uv) {
                return sin(uv.x * 10.0 + uTime) * 0.02
                     + cos(uv.y * 12.0 + uTime * 1.2) * 0.02;
            }

            void main() {
                vec2 uv = vUv;

                float distortion = wave(uv) * uProgress;

                vec2 displaced = uv + vec2(distortion);

                vec4 color = texture2D(uTexture, displaced);

                float edgeFade = smoothstep(0.0, 0.2, uProgress);

                gl_FragColor = vec4(color.rgb, edgeFade);
            }
        `
    });

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    let animationId;

    function render() {
        material.uniforms.uTime.value += 0.016;
        renderer.render(scene, camera);
        animationId = requestAnimationFrame(render);
    }

    render();

    return {
        renderer,
        material,
        dispose: () => cancelAnimationFrame(animationId)
    };
}