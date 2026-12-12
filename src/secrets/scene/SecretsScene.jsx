import { memo, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Environment, Lightformer, MeshReflectorMaterial } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, Vector3 } from 'three';
import AnimatedAsset from './AnimatedAsset.jsx';
import { GroundEffect, ProjectorEffect } from './Effects.jsx';

const SECTION_POSES = {
    home: [0, 0, 0],
    works: [-0.84, 0, -1.2],
    about: [0.55, 0, 0],
};

const StudioLighting = memo(() => (
    <>
        <hemisphereLight color="#b6cbc6" groundColor="#000203" intensity={0.45} />
        <directionalLight castShadow color="#d9e7e3" intensity={2.8} position={[-4, 7, 5]} shadow-mapSize-height={1024} shadow-mapSize-width={1024} />
        <directionalLight color="#9caaa7" intensity={0.9} position={[4, 3, 4]} />
        <directionalLight color="#49626d" intensity={1.4} position={[0, 5, -5]} />
        <Environment environmentIntensity={0.9} frames={1} resolution={128}>
            <Lightformer intensity={5} position={[-5, 6, 5]} scale={[4, 4]} target={[0, 1, 0]} />
            <Lightformer color="#aebbb8" intensity={2.4} position={[5, 2, 2]} scale={[2, 5]} target={[0, 1, 0]} />
            <Lightformer color="#65737e" intensity={2} position={[0, 3, -5]} scale={[6, 2]} target={[0, 1, 0]} />
        </Environment>
    </>
));

const SceneCamera = ({ aboutRevealed, intro, projectOpen, reducedMotion, section }) => {
    const { camera, size } = useThree();
    const target = useRef(new Vector3(0, 1, 0));
    const previousSection = useRef(section);
    const transition = useRef({ active: false, elapsed: 0, from: new Vector3() });
    useEffect(() => {
        if (reducedMotion) transition.current.active = false;
        if (previousSection.current !== section) {
            transition.current = { active: !reducedMotion && section === 'works', elapsed: 0, from: camera.position.clone() };
            previousSection.current = section;
        }
    }, [camera, reducedMotion, section]);
    useFrame((_, delta) => {
        const portrait = size.height > size.width;
        let desiredPosition;
        let desiredTarget;
        if (intro) {
            desiredPosition = new Vector3(0, 1.5, 2.35);
            desiredTarget = new Vector3(0, 1.25, 0);
        } else if (section === 'about') {
            desiredPosition = new Vector3(aboutRevealed ? 0.34 : 0.55, 1.45, portrait ? 1.8 : aboutRevealed ? 1.38 : 1.1);
            desiredTarget = new Vector3(aboutRevealed ? 0.34 : 0.55, aboutRevealed ? 1.62 : 1.68, 0);
        } else if (section === 'works') {
            desiredPosition = new Vector3(portrait ? 1.05 : 0, portrait ? 2.1 : 1.87, portrait ? 7 : 3.45);
            desiredTarget = new Vector3(portrait ? 1.05 : projectOpen ? 0 : -0.1, projectOpen ? 1.4 : portrait ? 1.25 : 1.65, -1);
        } else {
            desiredPosition = new Vector3(0, portrait ? 1.45 : 1.0, portrait ? 6.1 : 5.15);
            desiredTarget = new Vector3(0.1, portrait ? 1.15 : 1.29, 0);
        }
        if (transition.current.active) {
            transition.current.elapsed = Math.min(3.4, transition.current.elapsed + delta);
            const progress = transition.current.elapsed / 3.4;
            const behind = new Vector3(1.1, 1.65, 4.2);
            if (progress < .48) desiredPosition = transition.current.from.clone().lerp(behind, MathUtils.smootherstep(progress / .48, 0, 1));
            else desiredPosition = behind.lerp(desiredPosition, MathUtils.smootherstep((progress - .48) / .52, 0, 1));
            desiredTarget = new Vector3(-.4, 1.05, .25);
            if (progress >= 1) transition.current.active = false;
        }
        const amount = reducedMotion ? 1 : 1 - Math.exp(-delta * 2.8);
        camera.position.lerp(desiredPosition, amount);
        target.current.lerp(desiredTarget, amount);
        camera.lookAt(target.current);
    }, -1);
    return null;
};

const Traveler = ({ assetManifest, intro, pointer, projectOpen, reducedMotion, section }) => {
    const { size } = useThree();
    const hero = useRef(null);
    const travelSpeed = useRef(1.35);
    const previousPosition = useRef(new Vector3());
    const previousDestination = useRef(`${section}:${projectOpen}`);
    const travel = useRef({ active: false, elapsed: 0, from: new Vector3(), to: new Vector3() });
    const [action, setAction] = useState(intro ? 'intro' : 'idle');
    const destination = useMemo(() => {
        if (projectOpen) {
            const aspect = size.width / size.height;
            const responsiveX = Math.min(1.95, Math.max(0.85, 0.32 * aspect * 0.767 * 5.15));
            return [responsiveX, 0, -1.7];
        }
        return SECTION_POSES[section];
    }, [projectOpen, section, size.height, size.width]);

    useEffect(() => {
        if (intro) {
            setAction('intro');
            return undefined;
        }
        const destinationKey = `${section}:${projectOpen}`;
        if (reducedMotion) {
            previousDestination.current = destinationKey;
            travel.current.active = false;
            if (hero.current) {
                hero.current.position.set(...destination);
                hero.current.rotation.y = section === 'works' && !projectOpen ? 2.68 : 0;
            }
            setAction(section === 'works' ? 'arrive' : 'idle');
            return undefined;
        }
        if (previousDestination.current !== destinationKey) {
            previousDestination.current = destinationKey;
            setAction('run');
            if (hero.current) travel.current = { active: !reducedMotion, elapsed: 0, from: hero.current.position.clone(), to: new Vector3(...destination) };
            const timer = window.setTimeout(() => setAction(section === 'works' ? 'arrive' : 'idle'), reducedMotion ? 0 : section === 'works' ? 3400 : 1450);
            return () => window.clearTimeout(timer);
        }
        setAction(section === 'works' ? 'arrive' : 'idle');
        return undefined;
    }, [destination, intro, projectOpen, reducedMotion, section]);

    useFrame((_, delta) => {
        if (!hero.current) return;
        previousPosition.current.copy(hero.current.position);
        if (travel.current.active) {
            const duration = section === 'works' ? 3.4 : 1.45;
            travel.current.elapsed = Math.min(duration, travel.current.elapsed + delta);
            const raw = travel.current.elapsed / duration;
            hero.current.position.lerpVectors(travel.current.from, travel.current.to, MathUtils.smootherstep(raw, 0, 1));
            const worksHeading = projectOpen ? 0 : 2.68;
            hero.current.rotation.y = section === 'works' ? worksHeading : Math.sin(raw * Math.PI) * .8;
            if (raw >= 1) travel.current.active = false;
        } else {
            const amount = reducedMotion ? 1 : 1 - Math.exp(-delta * 2.6);
            hero.current.position.lerp(new Vector3(...destination), amount);
            const targetRotation = section === 'works' && !projectOpen ? 2.68 : 0;
            hero.current.rotation.y = reducedMotion
                ? targetRotation
                : MathUtils.damp(hero.current.rotation.y, targetRotation, 5, delta);
        }
        travelSpeed.current = previousPosition.current.distanceTo(hero.current.position) / Math.max(delta, 0.001);
    });

    return (
        <>
            <group ref={hero}>
                <AnimatedAsset actionName={action} asset={assetManifest.hero} gesture={section === 'works' && !projectOpen && action !== 'run'} pointer={pointer} reducedMotion={reducedMotion} worldSpeedRef={travelSpeed} />
            </group>
        </>
    );
};

const Companion = ({ asset, reaction, reducedMotion }) => (
    <group position={[1.5, 0, 0.05]}>
        <AnimatedAsset actionName={reaction % 2 ? 'sit' : reaction ? 'stand' : 'look'} asset={asset} reducedMotion={reducedMotion} />
    </group>
);

const SecretsScene = ({ aboutRevealed = false, assetManifest, companionReaction = 0, intro = false, pointer = [0, 0], projectImage, projectOpen = false, reducedMotion = false, section = 'home', selectedProject }) => (
    <>
        <color args={['#020406']} attach="background" />
        <fog args={['#020406', 12, 30]} attach="fog" />
        <StudioLighting />
        <SceneCamera aboutRevealed={aboutRevealed} intro={intro} projectOpen={projectOpen} reducedMotion={reducedMotion} section={section} />
        {!intro && (
            <group>
                <mesh position-y={-0.018} receiveShadow rotation-x={-Math.PI / 2}>
                    <planeGeometry args={[45, 34]} />
                    <MeshReflectorMaterial blur={[180, 64]} color="#020506" depthScale={0.18} maxDepthThreshold={1.2} metalness={0.38} minDepthThreshold={0.55} mixBlur={0.9} mixStrength={0.26} mirror={0.08} resolution={256} roughness={0.72} />
                </mesh>
                <GroundEffect />
            </group>
        )}
        <Traveler assetManifest={assetManifest} intro={intro} pointer={pointer} projectOpen={projectOpen} reducedMotion={reducedMotion} section={section} />
        {section === 'home' && !intro && (
            <Suspense fallback={null}>
                <Companion asset={assetManifest.dog} reaction={companionReaction} reducedMotion={reducedMotion} />
            </Suspense>
        )}
        {section === 'works' && (
            <group>
                <ProjectorEffect imageUrl={projectImage} position={[0, 0, -2.6]} project={selectedProject} />
                <pointLight color="#59ffdd" distance={4} intensity={2.4} position={[0, 1, -2.6]} />
            </group>
        )}
    </>
);

export default SecretsScene;
