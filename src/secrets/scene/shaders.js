export const groundVertexShader = `
    varying vec2 vWorldXZ;

    void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldXZ = worldPosition.xz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
`;

export const groundFragmentShader = `
    varying vec2 vWorldXZ;
    uniform float uTime;

    float hash(vec2 point) {
        return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
    }

    float noise(vec2 point) {
        vec2 cell = floor(point);
        vec2 fraction = smoothstep(0.0, 1.0, fract(point));
        return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), fraction.x),
            mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0)), fraction.x), fraction.y);
    }

    float terrainNoise(vec2 point) {
        float value = 0.0;
        float amplitude = 0.56;
        for (int octave = 0; octave < 4; octave++) {
            value += noise(point) * amplitude;
            point = point * 2.07 + vec2(7.3, 3.9);
            amplitude *= 0.48;
        }
        return value;
    }

    void main() {
        vec2 gridPosition = vWorldXZ * 3.5;
        vec2 gridWidth = fwidth(gridPosition);
        vec2 grid = 1.0 - smoothstep(gridWidth, gridWidth * 2.2, abs(fract(gridPosition - 0.5) - 0.5));
        float gridLine = max(grid.x, grid.y) * 0.045;
        vec2 ripple = vec2(
            sin(vWorldXZ.y * 0.42 + uTime * 0.24),
            cos(vWorldXZ.x * 0.37 - uTime * 0.2)
        ) * 0.045;
        float terrain = terrainNoise((vWorldXZ + ripple) * 0.23);
        float contourField = terrain * 18.0;
        float contourDistance = abs(fract(contourField) - 0.5);
        float contourWidth = max(fwidth(contourField) * 0.22, 0.004);
        float contour = 1.0 - smoothstep(contourWidth, contourWidth * 1.55, contourDistance);
        float distanceFade = 1.0 - smoothstep(5.0, 16.0, length(vWorldXZ));
        float signal = (gridLine + contour * 0.32) * distanceFade;
        vec3 color = vec3(0.66, 0.72, 0.70);
        gl_FragColor = vec4(color, clamp(signal, 0.0, 0.34));
    }
`;

export const hologramVertexShader = `
    varying vec2 vUv;
    uniform float uTime;

    void main() {
        vUv = uv;
        vec3 displaced = position;
        displaced.x += sin(position.y * 24.0 + uTime * 2.0) * 0.006;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
    }
`;

export const hologramFragmentShader = `
    uniform sampler2D uTexture;
    uniform float uTime;
    varying vec2 vUv;

    float hash(vec2 point) {
        return fract(sin(dot(point, vec2(41.0, 289.0))) * 45758.5453);
    }

    void main() {
        float jitter = (hash(vec2(floor(vUv.y * 180.0), floor(uTime * 14.0))) - 0.5) * 0.012;
        vec4 image = texture2D(uTexture, vec2(vUv.x + jitter, vUv.y));
        float scanline = 0.82 + sin(vUv.y * 650.0 + uTime * 7.0) * 0.1;
        float verticalNoise = hash(vec2(floor(vUv.x * 170.0), floor(uTime * 10.0)));
        vec3 tinted = mix(image.rgb, image.rgb * vec3(0.56, 1.0, 0.92), 0.14) * scanline * 1.3;
        float streak = smoothstep(0.87, 1.0, verticalNoise) * 0.18;
        gl_FragColor = vec4(tinted + vec3(0.1, 0.8, 0.66) * streak, image.a * 0.96);
    }
`;

export const beamVertexShader = `
    varying vec3 vPosition;

    void main() {
        vPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

export const beamFragmentShader = `
    uniform float uTime;
    varying vec3 vPosition;

    float hash(vec2 point) {
        return fract(sin(dot(point, vec2(91.7, 263.3))) * 43758.5453);
    }

    void main() {
        float height = 1.0 - clamp((vPosition.y + 0.64) / 1.28, 0.0, 1.0);
        float flicker = 0.84 + hash(vec2(floor(vPosition.y * 36.0), floor(uTime * 12.0))) * 0.16;
        float edgeFade = 1.0 - smoothstep(0.2, 1.0, length(vPosition.xz) / 0.82);
        float alpha = height * edgeFade * flicker * 0.13;
        gl_FragColor = vec4(vec3(0.35, 0.92, 0.82), alpha);
    }
`;
