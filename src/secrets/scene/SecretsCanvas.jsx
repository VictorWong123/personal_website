import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import SecretsScene from './SecretsScene.jsx';
import { validateAssetManifest } from '../runtime/assetManifest.js';
import { getFrameLoop } from '../runtime/experienceState.js';

class SceneErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { failed: false };
    }

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(error) {
        this.props.onError(error);
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}

const FrameLoopController = ({ mode, viewKey }) => {
    const { invalidate, setFrameloop } = useThree();

    useEffect(() => {
        setFrameloop(mode);
        if (mode === 'demand') {
            invalidate();
        }
    }, [invalidate, mode, setFrameloop, viewKey]);

    return null;
};

const ContextEvents = ({ onError }) => {
    const { gl } = useThree();

    useEffect(() => {
        const canvas = gl.domElement;
        const handleLost = event => {
            event.preventDefault();
            onError(new Error('WebGL context lost'));
        };
        canvas.addEventListener('webglcontextlost', handleLost);
        return () => canvas.removeEventListener('webglcontextlost', handleLost);
    }, [gl, onError]);

    return null;
};

const InitialFrameSignal = ({ onReady }) => {
    const signaled = useRef(false);
    const readyFrame = useRef(0);

    useFrame(() => {
        if (signaled.current) return;
        signaled.current = true;
        readyFrame.current = window.requestAnimationFrame(onReady);
    });

    useEffect(() => () => {
        window.cancelAnimationFrame(readyFrame.current);
    }, []);

    return null;
};

const ValidatedCanvas = ({ assetManifest, onError, onReady, projectImage, quality = 'auto', selectedProject, ...sceneProps }) => {
    const [prepared, setPrepared] = useState(false);
    const validatedManifest = useMemo(() => validateAssetManifest(assetManifest), [assetManifest]);
    const motionActive = !sceneProps.reducedMotion;
    const requestedFrameLoop = getFrameLoop({
        reducedMotion: sceneProps.reducedMotion,
        visible: sceneProps.visible,
    }, motionActive);
    const frameLoop = prepared ? requestedFrameLoop : 'always';
    const dprByQuality = {
        auto: /** @type {[number, number]} */ ([1, 1.5]),
        full: /** @type {[number, number]} */ ([1.5, 2]),
        low: 1,
        medium: 1.25,
    };
    const dpr = /** @type {number | [number, number]} */ (dprByQuality[quality] || dprByQuality.auto);
    const handlePrepared = useCallback(() => {
        setPrepared(true);
        onReady();
    }, [onReady]);

    return (
        <>
            <Canvas
                camera={{ fov: 42, near: 0.1, far: 80, position: [0, 1.6, 6] }}
                dpr={dpr}
                frameloop={frameLoop}
                gl={{ alpha: false, antialias: true, powerPreference: 'high-performance' }}
                onCreated={({ gl }) => {
                    const canvas = gl.domElement;
                    gl.toneMappingExposure = 1.12;
                    canvas.setAttribute('aria-hidden', 'true');
                    canvas.tabIndex = -1;
                }}
                shadows={false}
            >
                <FrameLoopController
                    mode={frameLoop}
                    viewKey={`${sceneProps.section}:${sceneProps.projectOpen}:${projectImage}`}
                />
                <ContextEvents onError={onError} />
                <Suspense fallback={null}>
                    <SecretsScene
                        {...sceneProps}
                        assetManifest={validatedManifest}
                        selectedProject={selectedProject}
                        projectImage={projectImage}
                    />
                    <InitialFrameSignal onReady={handlePrepared} />
                </Suspense>
            </Canvas>
        </>
    );
};

const SecretsCanvas = props => (
    <SceneErrorBoundary onError={props.onError}>
        <ValidatedCanvas {...props} />
    </SceneErrorBoundary>
);

export default SecretsCanvas;
