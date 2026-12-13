import { memo, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Environment, Lightformer, MeshReflectorMaterial } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, Plane, Raycaster, Vector3 } from 'three';
import AnimatedAsset from './AnimatedAsset.jsx';
import { GroundEffect, HomeFloorSignal, ProjectorEffect } from './Effects.jsx';
import { advanceFollower, clampFloorTarget, clipFloorRayToDepth, dampAngle, stopShortOfTarget } from '../runtime/journey.js';
import { findHomeLocationAt, HOME_LOCATIONS, SECTION_POSES } from '../runtime/locations.js';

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

const SceneCamera = ({ aboutRevealed, actorWorld, intro, pointer, projectOpen, reducedMotion, section, signbookSelection, talking }) => {
    const { camera, size } = useThree();
    const target = useRef(new Vector3(0, 1, 0));
    const previousSection = useRef(section);
    const transition = useRef({ active: false, elapsed: 0, from: new Vector3(), kind: section });
    useEffect(() => {
        if (reducedMotion) transition.current.active = false;
        if (previousSection.current !== section) {
            transition.current = { active: !reducedMotion && ['works', 'about'].includes(section), elapsed: 0, from: camera.position.clone(), kind: section };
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
            const pose = SECTION_POSES.about;
            desiredPosition = new Vector3(pose[0] + (portrait ? -0.8 : aboutRevealed ? -0.35 : 0), portrait ? 1.35 : 1.45, pose[2] + (portrait ? 4.8 : aboutRevealed ? 3.1 : 2.55));
            desiredTarget = new Vector3(pose[0] + (portrait ? -0.55 : -0.2), portrait ? 1.08 : aboutRevealed ? 1.5 : 1.62, pose[2]);
        } else if (section === 'works') {
            desiredPosition = new Vector3(portrait ? 1.05 : 0, portrait ? 2.1 : 1.87, portrait ? 7 : 3.45);
            desiredTarget = new Vector3(portrait ? 1.05 : projectOpen ? 0 : -0.1, projectOpen ? 1.4 : portrait ? 1.25 : 1.65, -1);
        } else if (section === 'signbook') {
            const selectedX = [-1.25, 0, 1.25][signbookSelection] || 0;
            desiredPosition = new Vector3(selectedX * 0.38, portrait ? 1.6 : 1.25, portrait ? 7.2 : 5.8);
            desiredTarget = new Vector3(selectedX * 0.72, 0.82, -0.55);
        } else if (['experience', 'education', 'skills'].includes(section)) {
            const pose = SECTION_POSES[section];
            const composition = {
                experience: [-0.55, 1.55, 4.9, -0.58, 1.08],
                education: [0.9, 2.05, 5.5, -0.42, 1.0],
                skills: [-1.15, 1.2, 4.25, -0.62, 1.18],
            }[section];
            desiredPosition = new Vector3(pose[0] + composition[0], portrait ? 1.55 : composition[1], pose[2] + (portrait ? 6.3 : composition[2]));
            desiredTarget = new Vector3(pose[0] + composition[3], composition[4], pose[2]);
        } else {
            const look = 'current' in pointer ? pointer.current : pointer;
            const parallax = reducedMotion ? 0 : look[0] * (portrait ? 0.16 : 0.26);
            const heroPosition = talking ? actorWorld.current.hero : [0, 0, 0];
            desiredPosition = new Vector3(heroPosition[0] + parallax, portrait ? 1.45 : talking ? 1.22 : 1.0, heroPosition[2] + (portrait ? (talking ? 4.65 : 6.1) : (talking ? 3.72 : 5.15)));
            desiredTarget = new Vector3(heroPosition[0] + 0.1 + parallax * 0.35, portrait ? 1.15 : talking ? 1.38 : 1.29, heroPosition[2]);
        }
        if (transition.current.active) {
            const duration = transition.current.kind === 'about' ? 3.2 : 3.4;
            transition.current.elapsed = Math.min(duration, transition.current.elapsed + delta);
            const progress = transition.current.elapsed / duration;
            const waypoint = transition.current.kind === 'about'
                ? new Vector3(-1.6, 4.1, 3.25)
                : new Vector3(1.1, 1.65, 4.2);
            if (progress < .48) desiredPosition = transition.current.from.clone().lerp(waypoint, MathUtils.smootherstep(progress / .48, 0, 1));
            else desiredPosition = waypoint.lerp(desiredPosition, MathUtils.smootherstep((progress - .48) / .52, 0, 1));
            desiredTarget = transition.current.kind === 'about'
                ? new Vector3(0.4, 1.25, 0)
                : new Vector3(-.4, 1.05, .25);
            if (progress >= 1) transition.current.active = false;
        }
        const amount = reducedMotion ? 1 : 1 - Math.exp(-delta * 2.8);
        camera.position.lerp(desiredPosition, amount);
        target.current.lerp(desiredTarget, amount);
        camera.lookAt(target.current);
    }, -1);
    return null;
};

const reportScreenPosition = (object, localHeight, camera, size, onActorPosition, actor) => {
    if (!object || !onActorPosition) return;
    const position = new Vector3(0, localHeight, 0);
    object.localToWorld(position);
    const distance = camera.position.distanceTo(position);
    position.project(camera);
    onActorPosition(actor, {
        scale: MathUtils.clamp(5 / distance, 0.45, 1.5),
        x: (position.x * 0.5 + 0.5) * size.width,
        y: (-position.y * 0.5 + 0.5) * size.height,
    });
};

const Traveler = ({ actorWorld, assetManifest, homeTarget, intro, onActorPosition, pointer, projectOpen, reducedMotion, section, talking }) => {
    const { camera, size } = useThree();
    const hero = useRef(null);
    const travelSpeed = useRef(1.35);
    const previousPosition = useRef(new Vector3());
    const previousDestination = useRef(`${section}:${projectOpen}`);
    const travel = useRef({ active: false, elapsed: 0, from: new Vector3(), to: new Vector3() });
    const homeMotion = useRef({ arrived: true, position: [0, 0, 0], speed: 0, version: 0 });
    const [action, setAction] = useState(intro ? 'intro' : 'idle');
    const actionRef = useRef(action);
    const setNextAction = next => {
        if (actionRef.current === next) return;
        actionRef.current = next;
        setAction(next);
    };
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
            setNextAction('intro');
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
            setNextAction(section === 'works' ? 'arrive' : 'idle');
            return undefined;
        }
        if (previousDestination.current !== destinationKey) {
            previousDestination.current = destinationKey;
            setNextAction('run');
            if (hero.current) travel.current = { active: !reducedMotion, elapsed: 0, from: hero.current.position.clone(), to: new Vector3(...destination) };
            const timer = window.setTimeout(() => setNextAction(section === 'works' ? 'arrive' : 'idle'), reducedMotion ? 0 : section === 'works' ? 3400 : 1450);
            return () => window.clearTimeout(timer);
        }
        setNextAction(section === 'works' ? 'arrive' : 'idle');
        return undefined;
    }, [destination, intro, projectOpen, reducedMotion, section]);

    useFrame((_, delta) => {
        if (!hero.current) return;
        previousPosition.current.copy(hero.current.position);
        if (section === 'home' && !intro && !travel.current.active) {
            const target = homeTarget.current;
            if (target.reset || (reducedMotion && homeMotion.current.version !== target.version)) {
                hero.current.position.fromArray(target.position);
                homeMotion.current = { arrived: true, position: [...target.position], speed: 0, version: target.version };
                target.reset = false;
            } else if (!reducedMotion) {
                homeMotion.current.position = hero.current.position.toArray();
                homeMotion.current = {
                    ...advanceFollower(homeMotion.current, target.position, delta, {
                        acceleration: 4.2,
                        deceleration: 5.8,
                        maxSpeed: 2.35,
                        stopDistance: 0.035,
                    }),
                    version: target.version,
                };
                hero.current.position.fromArray(homeMotion.current.position);
            }
            const speed = homeMotion.current.speed;
            if (speed > 0.055) {
                const directionX = target.position[0] - hero.current.position.x;
                const directionZ = target.position[2] - hero.current.position.z;
                const heading = Math.atan2(directionX, directionZ);
                hero.current.rotation.y = dampAngle(hero.current.rotation.y, heading, 9, delta);
                setNextAction(speed > 1.55 ? 'run' : 'walk');
            } else {
                hero.current.rotation.y = reducedMotion ? 0 : dampAngle(hero.current.rotation.y, 0, 4.5, delta);
                setNextAction('idle');
            }
        } else if (travel.current.active) {
            const duration = section === 'works' ? 3.4 : 1.45;
            travel.current.elapsed = Math.min(duration, travel.current.elapsed + delta);
            const raw = travel.current.elapsed / duration;
            hero.current.position.lerpVectors(travel.current.from, travel.current.to, MathUtils.smootherstep(raw, 0, 1));
            const finalHeading = section === 'works' && !projectOpen ? 2.68 : 0;
            const travelHeading = Math.atan2(
                travel.current.to.x - travel.current.from.x,
                travel.current.to.z - travel.current.from.z,
            );
            const targetHeading = raw > 0.78
                ? travelHeading + Math.atan2(Math.sin(finalHeading - travelHeading), Math.cos(finalHeading - travelHeading)) * MathUtils.smootherstep((raw - 0.78) / 0.22, 0, 1)
                : travelHeading;
            hero.current.rotation.y = dampAngle(hero.current.rotation.y, targetHeading, 11, delta);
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
        actorWorld.current.hero = hero.current.position.toArray();
        reportScreenPosition(hero.current, 1.05, camera, size, onActorPosition, 'hero');
    });

    return (
        <>
            <group ref={hero}>
                <AnimatedAsset
                    actionName={action}
                    asset={assetManifest.hero}
                    gesture={(section === 'works' && !projectOpen && action === 'arrive' && !reducedMotion) || talking}
                    onActionFinished={finishedAction => {
                        if (finishedAction === 'arrive') setNextAction('idle');
                    }}
                    pointer={pointer}
                    reducedMotion={reducedMotion}
                    worldSpeedRef={travelSpeed}
                />
            </group>
        </>
    );
};

const Companion = ({ asset, cursorTarget, onActorPosition, reaction, reducedMotion }) => {
    const { camera, size } = useThree();
    const dog = useRef(null);
    const speed = useRef(0);
    const worldSpeed = useRef(0);
    const reactionUntil = useRef(0);
    const previousReaction = useRef(reaction);
    const [action, setAction] = useState('look');
    const actionRef = useRef('look');
    const setNextAction = next => {
        if (actionRef.current === next) return;
        actionRef.current = next;
        setAction(next);
    };

    useEffect(() => {
        if (reaction === previousReaction.current) return;
        previousReaction.current = reaction;
        reactionUntil.current = performance.now() + 1200;
        speed.current = 0;
        setNextAction(reaction % 2 ? 'sit' : 'stand');
    }, [reaction]);

    useEffect(() => {
        if (!dog.current) return;
        dog.current.position.set(size.height > size.width ? -0.75 : 2.1, 0, -2.7);
        speed.current = 0;
        worldSpeed.current = 0;
    }, [size.height, size.width]);

    useFrame((_, delta) => {
        if (!dog.current) return;
        const reacting = performance.now() < reactionUntil.current;
        if (!reducedMotion && cursorTarget.current.active && !reacting) {
            const current = dog.current.position.toArray();
            const target = stopShortOfTarget(current, cursorTarget.current.position, 0.58);
            const next = advanceFollower({ position: current, speed: speed.current }, target, delta, {
                acceleration: 3.8,
                deceleration: 5.2,
                maxSpeed: 2.65,
                stopDistance: 0.025,
            });
            dog.current.position.fromArray(next.position);
            speed.current = next.speed;
            worldSpeed.current = next.speed;
            if (next.speed > 0.04) {
                const heading = Math.atan2(target[0] - current[0], target[2] - current[2]);
                dog.current.rotation.y = dampAngle(dog.current.rotation.y, heading, 10, delta);
                setNextAction(next.speed > 1.5 ? 'run' : 'walk');
            } else {
                setNextAction('look');
            }
        } else if (!reacting) {
            speed.current = 0;
            worldSpeed.current = 0;
            setNextAction('look');
        }
        reportScreenPosition(dog.current, 0.42, camera, size, onActorPosition, 'dog');
    });

    return (
        <group position={[size.height > size.width ? -0.75 : 2.1, 0, -2.7]} ref={dog}>
            <AnimatedAsset actionName={action} asset={asset} reducedMotion={reducedMotion} worldSpeedRef={worldSpeed} />
        </group>
    );
};

const HomeInteraction = ({ cursorTarget, homeTarget, onNavigate, onTarget }) => {
    const { camera, invalidate, pointer, size } = useThree();
    const raycaster = useMemo(() => new Raycaster(), []);
    const floorPlane = useMemo(() => new Plane(new Vector3(0, 1, 0), 0), []);
    const rayTarget = useMemo(() => new Vector3(), []);
    const placeCursorFromRay = () => {
        raycaster.setFromCamera(pointer, camera);
        if (!raycaster.ray.intersectPlane(floorPlane, rayTarget)) return false;
        const clipped = clipFloorRayToDepth(
            /** @type {[number, number, number]} */ (raycaster.ray.origin.toArray()),
            /** @type {[number, number, number]} */ (raycaster.ray.direction.toArray()),
            /** @type {[number, number, number]} */ (rayTarget.toArray()),
        );
        cursorTarget.current.position = clampFloorTarget(/** @type {[number, number, number]} */ (clipped), {
            maxX: 30,
            maxZ: 4.4,
            minZ: -9,
        });
        onTarget?.(cursorTarget.current.position);
        return true;
    };
    useFrame(() => {
        if (pointer.y > 0.18) {
            cursorTarget.current.active = false;
            return;
        }
        if (!cursorTarget.current.active) return;
        placeCursorFromRay();
    });
    const updateCursor = () => {
        if (pointer.y > 0.18) {
            cursorTarget.current.active = false;
            invalidate();
            return false;
        }
        cursorTarget.current.active = true;
        if (!placeCursorFromRay()) return false;
        invalidate();
        return true;
    };
    const deactivateCursor = () => {
        cursorTarget.current.active = false;
        invalidate();
    };
    const moveHero = event => {
        event.stopPropagation();
        const location = findHomeLocationAt([event.point.x, 0, event.point.z]);
        if (location) {
            cursorTarget.current.active = false;
            onNavigate?.(location.id);
            invalidate();
            return;
        }
        if (!updateCursor()) return;
        const portrait = size.height > size.width;
        const safeTarget = clampFloorTarget([event.point.x, 0, event.point.z], portrait
            ? { maxX: 0.82, maxZ: 0.86, minZ: -0.42 }
            : { maxX: Math.min(1.85, size.width / size.height * 1.3), maxZ: 1.25, minZ: -1.0 });
        homeTarget.current = {
            position: safeTarget,
            reset: false,
            version: homeTarget.current.version + 1,
        };
        invalidate();
    };

    return (
        <>
            <mesh
                onPointerDown={moveHero}
                onPointerOut={deactivateCursor}
                onPointerMove={updateCursor}
                position-y={0.012}
                rotation-x={-Math.PI / 2}
            >
                <planeGeometry args={[80, 40]} />
                <meshBasicMaterial color="#000000" colorWrite={false} depthWrite={false} transparent />
            </mesh>
            <HomeFloorSignal target={cursorTarget} />
        </>
    );
};

const HomeBeacons = ({ onNavigate, onPosition }) => {
    const { camera, size } = useThree();
    const beacons = useRef(new Map());
    useFrame(state => {
        camera.updateMatrixWorld(true);
        HOME_LOCATIONS.forEach(location => {
            const beacon = beacons.current.get(location.id);
            if (!beacon) return;
            beacon.rotation.y = state.clock.elapsedTime * 0.24;
            const position = new Vector3(0, 0.2, 0);
            beacon.localToWorld(position);
            position.project(camera);
            onPosition?.(location.id, {
                x: (position.x * 0.5 + 0.5) * size.width,
                y: (-position.y * 0.5 + 0.5) * size.height,
            });
        });
    });

    return HOME_LOCATIONS.map(location => (
        <group
            key={location.id}
            onClick={event => {
                event.stopPropagation();
                onNavigate?.(location.id);
            }}
            position={/** @type {[number, number, number]} */ (location.position)}
            ref={element => {
                if (element) beacons.current.set(location.id, element);
                else beacons.current.delete(location.id);
            }}
        >
            <mesh position-y={0.025} rotation-x={-Math.PI / 2}>
                <torusGeometry args={[0.14, 0.009, 6, 28]} />
                <meshBasicMaterial color="#7af2d7" opacity={0.72} transparent toneMapped={false} />
            </mesh>
            <mesh position-y={0.12}>
                <octahedronGeometry args={[0.055, 0]} />
                <meshBasicMaterial color="#9effe9" toneMapped={false} />
            </mesh>
        </group>
    ));
};

const SignbookFigures = ({ asset, onSelect, reducedMotion, selected }) => (
    <group position={[0, 0, -0.85]}>
        {[
            [-1.45, 0.1],
            [0, -0.65],
            [1.45, 0.36],
        ].map(([x, z], index) => (
            <group
                key={x}
                onClick={event => {
                    event.stopPropagation();
                    onSelect?.(index);
                }}
                position={[x, selected === index ? 0.08 : 0, z]}
                rotation-y={(index - 1) * -0.18}
                scale={selected === index ? 0.86 : 0.7}
            >
                <AnimatedAsset actionName="idle" asset={asset} reducedMotion={reducedMotion} />
            </group>
        ))}
    </group>
);

const LocationLandmark = ({ section }) => {
    const position = SECTION_POSES[section];
    return (
        <group position={/** @type {[number, number, number]} */ (position)}>
            {section === 'experience' && (
                <group position={[-0.58, 0, -0.18]}>
                    <mesh position-y={0.32}>
                        <cylinderGeometry args={[0.008, 0.008, 0.64, 8]} />
                        <meshBasicMaterial color="#4c9d8d" transparent opacity={0.65} />
                    </mesh>
                    {[0.08, 0.32, 0.56].map((y, index) => (
                        <mesh key={y} position={[index % 2 ? 0.1 : -0.08, y, 0]}>
                            <octahedronGeometry args={[0.045, 0]} />
                            <meshBasicMaterial color="#8df7df" toneMapped={false} />
                        </mesh>
                    ))}
                </group>
            )}
            {section === 'education' && (
                <group position={[0.55, 0.25, -0.18]} rotation-x={0.65}>
                    {[0.18, 0.31, 0.45].map((radius, index) => (
                        <mesh key={radius} rotation-y={index * 0.7}>
                            <torusGeometry args={[radius, 0.008, 6, 48]} />
                            <meshBasicMaterial color="#77d8c4" opacity={0.4 + index * 0.14} transparent toneMapped={false} />
                        </mesh>
                    ))}
                </group>
            )}
            {section === 'skills' && (
                <mesh position={[-0.58, 0.28, -0.15]} rotation={[0.2, 0.55, 0]}>
                    <boxGeometry args={[0.45, 0.45, 0.45]} />
                    <meshBasicMaterial color="#8df7df" opacity={0.42} transparent wireframe toneMapped={false} />
                </mesh>
            )}
        </group>
    );
};

const SecretsScene = ({ aboutRevealed = false, assetManifest, companionReaction = 0, intro = false, onActorPosition = null, onBeaconPosition = null, onFloorTarget = null, onNavigate = null, onSignbookSelect = null, pointer = [0, 0], projectImage, projectOpen = false, projectReady = true, reducedMotion = false, section = 'home', selectedProject, signbookSelection = 0, talking = false }) => {
    const { invalidate, size } = useThree();
    const cursorTarget = useRef({ active: false, position: [1.5, 0, 0.05] });
    const homeTarget = useRef({ position: [0, 0, 0], reset: false, version: 0 });
    const actorWorld = useRef({ hero: [0, 0, 0] });
    const previousSection = useRef(section);

    useEffect(() => {
        if (section !== 'home' || talking) cursorTarget.current.active = false;
        if (section === 'home' && previousSection.current !== 'home') {
            homeTarget.current = { position: [0, 0, 0], reset: false, version: homeTarget.current.version + 1 };
        }
        previousSection.current = section;
    }, [section, talking]);

    useEffect(() => {
        homeTarget.current = { position: [0, 0, 0], reset: true, version: homeTarget.current.version + 1 };
        cursorTarget.current.active = false;
        invalidate();
    }, [invalidate, size.height, size.width]);

    return (
        <>
        <color args={['#020406']} attach="background" />
        <fog args={['#020406', 12, 30]} attach="fog" />
        <StudioLighting />
        <SceneCamera aboutRevealed={aboutRevealed} actorWorld={actorWorld} intro={intro} pointer={pointer} projectOpen={projectOpen} reducedMotion={reducedMotion} section={section} signbookSelection={signbookSelection} talking={talking} />
        {!intro && (
            <group>
                <mesh position-y={-0.018} receiveShadow rotation-x={-Math.PI / 2}>
                    <planeGeometry args={[45, 34]} />
                    <MeshReflectorMaterial blur={[180, 64]} color="#020506" depthScale={0.18} maxDepthThreshold={1.2} metalness={0.38} minDepthThreshold={0.55} mixBlur={0.9} mixStrength={0.26} mirror={0.08} resolution={256} roughness={0.72} />
                </mesh>
                <GroundEffect />
            </group>
        )}
        {section !== 'signbook' && (
            <Traveler actorWorld={actorWorld} assetManifest={assetManifest} homeTarget={homeTarget} intro={intro} onActorPosition={onActorPosition} pointer={pointer} projectOpen={projectOpen} reducedMotion={reducedMotion} section={section} talking={talking} />
        )}
        {section === 'home' && !intro && (
            <>
                {!talking && <HomeInteraction cursorTarget={cursorTarget} homeTarget={homeTarget} onNavigate={onNavigate} onTarget={onFloorTarget} />}
                {!talking && <HomeBeacons onNavigate={onNavigate} onPosition={onBeaconPosition} />}
                <Suspense fallback={null}>
                    <Companion asset={assetManifest.dog} cursorTarget={cursorTarget} onActorPosition={onActorPosition} reaction={companionReaction} reducedMotion={reducedMotion} />
                </Suspense>
            </>
        )}
        {section === 'works' && (
            <group>
                <ProjectorEffect imageUrl={projectImage} position={[0, 0, -2.6]} project={selectedProject} revealed={projectReady} />
                <pointLight color="#59ffdd" distance={4} intensity={2.4} position={[0, 1, -2.6]} />
            </group>
        )}
        {section === 'signbook' && (
            <Suspense fallback={null}>
                <SignbookFigures asset={assetManifest.hero} onSelect={onSignbookSelect} reducedMotion={reducedMotion} selected={signbookSelection} />
            </Suspense>
        )}
        {['experience', 'education', 'skills'].includes(section) && <LocationLandmark section={section} />}
        </>
    );
};

export default SecretsScene;
