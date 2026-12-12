import { Component, Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { AdditiveBlending, CanvasTexture, DoubleSide, SRGBColorSpace } from 'three';
import {
    beamFragmentShader,
    beamVertexShader,
    groundFragmentShader,
    groundVertexShader,
    hologramFragmentShader,
    hologramVertexShader,
} from './shaders.js';

export const GroundEffect = () => {
    const uniforms = useMemo(() => ({}), []);

    return (
        <mesh position-y={0.008} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[30, 22, 1, 1]} />
            <shaderMaterial
                fragmentShader={groundFragmentShader}
                depthWrite={false}
                transparent
                uniforms={uniforms}
                vertexShader={groundVertexShader}
            />
        </mesh>
    );
};

const HologramSurface = ({ position, texture }) => {
    const mesh = useRef(/** @type {import('three').Mesh | null} */ (null));
    const { camera } = useThree();
    const aspect = texture.image?.width && texture.image?.height
        ? texture.image.width / texture.image.height
        : 16 / 9;
    const uniforms = useMemo(() => ({
        uTexture: { value: texture },
        uTime: { value: 0 },
    }), [texture]);

    useFrame((_, delta) => {
        uniforms.uTime.value += delta;
        mesh.current?.lookAt(camera.position);
    });

    return (
        <mesh position={[position[0], position[1] + 1.34, position[2]]} ref={mesh}>
            <planeGeometry args={[2, 2 / aspect, 20, 12]} />
            <shaderMaterial
                blending={AdditiveBlending}
                depthWrite={false}
                fragmentShader={hologramFragmentShader}
                side={DoubleSide}
                transparent
                uniforms={uniforms}
                vertexShader={hologramVertexShader}
            />
        </mesh>
    );
};

const HologramImage = ({ position, url }) => <HologramSurface position={position} texture={useTexture(url)} />;

const HologramTypography = ({ position, project }) => {
    const texture = useMemo(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 576;
        const context = canvas.getContext('2d');
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.strokeStyle = 'rgba(130, 236, 218, 0.45)';
        context.strokeRect(34, 34, 956, 508);
        context.fillStyle = '#d8fff8';
        context.font = '500 66px monospace';
        context.fillText(project.title.toUpperCase(), 76, 276, 870);
        context.fillStyle = 'rgba(216, 255, 248, 0.65)';
        context.font = '28px monospace';
        context.fillText(project.category.toUpperCase(), 78, 336, 860);
        const canvasTexture = new CanvasTexture(canvas);
        canvasTexture.colorSpace = SRGBColorSpace;
        return canvasTexture;
    }, [project.category, project.title]);

    useEffect(() => () => texture.dispose(), [texture]);

    return <HologramSurface position={position} texture={texture} />;
};

const ProjectorBeam = ({ position }) => {
    const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
    useFrame((_, delta) => {
        uniforms.uTime.value += delta;
    });

    return (
        <mesh position={[position[0], position[1] + 0.64, position[2]]} rotation-x={Math.PI}>
            <coneGeometry args={[0.82, 1.28, 32, 1, true]} />
            <shaderMaterial
                blending={AdditiveBlending}
                depthWrite={false}
                fragmentShader={beamFragmentShader}
                side={DoubleSide}
                transparent
                uniforms={uniforms}
                vertexShader={beamVertexShader}
            />
        </mesh>
    );
};

class HologramErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { failed: false };
    }

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        return this.state.failed ? this.props.fallback : this.props.children;
    }
}

const HologramMedia = ({ imageUrl, position, project }) => {
    const fallback = <HologramTypography position={position} project={project} />;

    if (!imageUrl) {
        return fallback;
    }

    return (
        <HologramErrorBoundary fallback={fallback} key={imageUrl}>
            <Suspense fallback={fallback}>
                <HologramImage position={position} url={imageUrl} />
            </Suspense>
        </HologramErrorBoundary>
    );
};

const HologramParticles = ({ position }) => {
    const points = useRef(null);
    const positions = useMemo(() => {
        const values = new Float32Array(180 * 3);
        for (let index = 0; index < 180; index += 1) {
            const side = index % 4;
            const progress = ((index * 0.6180339) % 1) - 0.5;
            values[index * 3] = side < 2 ? progress * 2.1 : (side === 2 ? -1.04 : 1.04);
            values[index * 3 + 1] = side >= 2 ? progress * 1.28 : (side === 0 ? -0.63 : 0.63);
            values[index * 3 + 2] = ((index * 0.37) % 1 - 0.5) * 0.08;
        }
        return values;
    }, []);
    useFrame(state => {
        if (!points.current) return;
        points.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.7) * 0.008;
        points.current.material.opacity = 0.26 + Math.sin(state.clock.elapsedTime * 4.1) * 0.08;
    });
    return (
        <points position={[position[0], position[1] + 1.34, position[2]]} ref={points}>
            <bufferGeometry>
                <bufferAttribute args={[positions, 3]} attach="attributes-position" />
            </bufferGeometry>
            <pointsMaterial blending={AdditiveBlending} color="#72efd5" depthWrite={false} opacity={0.32} size={0.022} transparent />
        </points>
    );
};

export const ProjectorEffect = ({ imageUrl, position = [5.5, 0, 3.5], project }) => (
    <group>
        <mesh position={[position[0], position[1] + 0.08, position[2]]} receiveShadow>
            <cylinderGeometry args={[0.34, 0.44, 0.12, 48]} />
            <meshStandardMaterial color="#050807" emissive="#247c69" emissiveIntensity={0.12} metalness={0.82} roughness={0.25} />
        </mesh>
        <mesh position={[position[0], position[1] + 0.18, position[2]]} rotation-x={-Math.PI / 2}>
            <torusGeometry args={[0.27, 0.018, 10, 64]} />
            <meshBasicMaterial color="#84ffe9" />
        </mesh>
        {[0.38, 0.52, 0.68].map(radius => (
            <mesh key={radius} position={[position[0], position[1] + 0.012, position[2]]} rotation-x={-Math.PI / 2}>
                <torusGeometry args={[radius, 0.006, 6, 64]} />
                <meshBasicMaterial color="#5ee4cb" opacity={0.32} transparent />
            </mesh>
        ))}
        <ProjectorBeam position={position} />
        <HologramMedia imageUrl={imageUrl} position={position} project={project} />
        <HologramParticles position={position} />
    </group>
);
