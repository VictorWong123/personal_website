import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { AdditiveBlending, AnimationMixer, CanvasTexture, LoopOnce, LoopRepeat, MathUtils, Sprite, SpriteMaterial } from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { clampFrameDelta, locomotionTimeScale } from '../runtime/journey.js';
import { getReducedMotionSampleTime } from '../runtime/animationPose.js';

const oneShotActions = new Set(['intro', 'arrive', 'sit', 'stand', 'turnLeft', 'turnRight']);

const AnimatedAsset = ({
    actionName,
    asset,
    gesture = false,
    onActionFinished = null,
    pointer = null,
    reducedMotion = false,
    worldSpeedRef = null,
    ...groupProps
}) => {
    const { scene, animations } = /** @type {import('three-stdlib').GLTF} */ (
        /** @type {unknown} */ (useGLTF(asset.url))
    );
    const root = useMemo(() => {
        const clonedRoot = SkeletonUtils.clone(scene);
        const materialClones = new Map();
        const cloneMaterial = material => {
            if (!materialClones.has(material)) {
                materialClones.set(material, material.clone());
            }
            return materialClones.get(material);
        };

        clonedRoot.traverse(object => {
            if ('isMesh' in object) {
                const mesh = /** @type {import('three').Mesh} */ (object);
                mesh.material = Array.isArray(mesh.material)
                    ? mesh.material.map(cloneMaterial)
                    : cloneMaterial(mesh.material);
            }
        });
        return clonedRoot;
    }, [scene]);
    const mixer = useMemo(() => new AnimationMixer(root), [root]);
    const gestureBlend = useRef(0);
    const lookOffset = useRef({ x: 0, y: 0, z: 0 });
    const headBaseRotation = useRef({ initialized: false, x: 0, y: 0, z: 0 });
    const glowSprites = useRef([]);
    const glowTexture = useMemo(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const context = canvas.getContext('2d');
        const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 31);
        gradient.addColorStop(0, 'rgba(225,255,249,1)');
        gradient.addColorStop(0.16, 'rgba(130,255,225,.82)');
        gradient.addColorStop(0.48, 'rgba(68,230,196,.24)');
        gradient.addColorStop(1, 'rgba(68,230,196,0)');
        context.fillStyle = gradient;
        context.fillRect(0, 0, 64, 64);
        return new CanvasTexture(canvas);
    }, []);
    const activeAction = useRef(null);
    const finishedCallback = useRef(onActionFinished);
    finishedCallback.current = onActionFinished;
    const clipName = asset.clips[actionName];
    const clip = useMemo(() => {
        const matchingClip = animations.find(animation => animation.name === clipName);
        if (!matchingClip) {
            throw new Error(`Missing animation clip ${clipName} in ${asset.url}`);
        }
        return matchingClip;
    }, [animations, asset.url, clipName]);

    useEffect(() => {
        root.traverse(object => {
            if ('isMesh' in object) {
                const mesh = /** @type {import('three').Mesh} */ (object);
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                materials.forEach(material => {
                    const emissiveMaterial = /** @type {import('three').MeshStandardMaterial} */ (material);
                    if ('emissiveIntensity' in emissiveMaterial && emissiveMaterial.emissiveIntensity > 0) {
                        emissiveMaterial.emissiveIntensity = emissiveMaterial.name.includes('Restrained inset')
                            ? 1
                            : Math.min(8, Math.max(2.4, emissiveMaterial.emissiveIntensity));
                    }
                });
            }
        });
    }, [root]);

    useEffect(() => {
        const targets = /** @type {Array<[string, number, [number, number, number], string]>} */ ([
            ['head', 0.08, [-0.028, 0.071, 0.091], 'Left eye'],
            ['head', 0.08, [0.028, 0.071, 0.091], 'Right eye'],
            ['handL', 0.13, [0, 0, 0], 'Left hand'],
            ['handR', 0.13, [0, 0, 0], 'Right hand'],
            ['footL', 0.11, [0, 0.32, 0], 'Left foot'],
            ['footR', 0.11, [0, 0.32, 0], 'Right foot'],
        ]);
        const sprites = [];
        targets.forEach(([name, scale, position, label]) => {
            const target = root.getObjectByName(name);
            if (!target) return;
            const material = new SpriteMaterial({
                blending: AdditiveBlending,
                color: '#8fffe3',
                depthWrite: false,
                map: glowTexture,
                opacity: label.includes('eye') ? 0.72 : 0.46,
                transparent: true,
            });
            const sprite = new Sprite(material);
            sprite.name = `${label} glow`;
            sprite.position.fromArray(position);
            sprite.scale.setScalar(scale);
            sprite.userData.baseScale = scale;
            sprite.userData.eye = label.includes('eye');
            target.add(sprite);
            sprites.push(sprite);
        });
        glowSprites.current = sprites;
        return () => {
            sprites.forEach(sprite => {
                sprite.removeFromParent();
                sprite.material.dispose();
            });
            glowSprites.current = [];
        };
    }, [glowTexture, root]);

    useEffect(() => {
        const action = mixer.clipAction(clip);
        action.reset();
        action.enabled = true;
        action.clampWhenFinished = oneShotActions.has(actionName);
        action.setEffectiveWeight(1);
        action.setEffectiveTimeScale(1);

        if (oneShotActions.has(actionName)) {
            action.setLoop(LoopOnce, 1);
        } else {
            action.setLoop(LoopRepeat, Infinity);
        }

        if (reducedMotion) {
            activeAction.current?.stop();
        } else if (activeAction.current && activeAction.current !== action) {
            activeAction.current.crossFadeTo(action, 0.24, false);
        }

        action.play();
        if (reducedMotion) {
            action.time = getReducedMotionSampleTime(actionName, clip.duration);
            action.paused = true;
        }
        mixer.update(0);
        activeAction.current = action;
    }, [actionName, clip, mixer, reducedMotion]);

    useEffect(() => {
        const handleFinished = event => {
            if (event.action === activeAction.current) {
                finishedCallback.current?.(actionName);
            }
        };
        mixer.addEventListener('finished', handleFinished);
        return () => mixer.removeEventListener('finished', handleFinished);
    }, [actionName, mixer]);

    useEffect(() => () => {
        mixer.stopAllAction();
        mixer.uncacheRoot(root);
        const materials = new Set();
        root.traverse(object => {
            if ('isMesh' in object) {
                const material = /** @type {import('three').Mesh} */ (object).material;
                (Array.isArray(material) ? material : [material]).forEach(item => materials.add(item));
            }
        });
        materials.forEach(material => material.dispose());
        glowTexture.dispose();
    }, [glowTexture, mixer, root]);

    useFrame((state, delta) => {
        if (reducedMotion) {
            return;
        }

        if (activeAction.current && ['walk', 'run'].includes(actionName)) {
            activeAction.current.setEffectiveTimeScale(locomotionTimeScale(
                worldSpeedRef?.current ?? 0,
                asset.strides[actionName],
                clip.duration,
            ));
        }

        const animatedHead = root.getObjectByName('head');
        if (animatedHead && headBaseRotation.current.initialized) {
            animatedHead.rotation.set(
                headBaseRotation.current.x,
                headBaseRotation.current.y,
                headBaseRotation.current.z,
            );
        }
        mixer.update(clampFrameDelta(delta));
        if (animatedHead) {
            headBaseRotation.current = {
                initialized: true,
                x: animatedHead.rotation.x,
                y: animatedHead.rotation.y,
                z: animatedHead.rotation.z,
            };
        }
        const blinkPhase = state.clock.elapsedTime % 4.2;
        const blink = blinkPhase > 3.72 && blinkPhase < 3.9
            ? Math.max(0.08, Math.abs(blinkPhase - 3.81) / 0.09)
            : 1;
        glowSprites.current.forEach(sprite => {
            if (!sprite.userData.eye) return;
            const base = sprite.userData.baseScale;
            sprite.scale.set(base * (1 + (1 - blink) * 0.16), base * blink, base);
        });
        const head = animatedHead;
        if (head) {
            const look = pointer && actionName === 'idle'
                ? ('current' in pointer ? pointer.current : pointer)
                : [0, 0];
            lookOffset.current.x = MathUtils.damp(lookOffset.current.x, -look[1] * 0.14, 7, delta);
            lookOffset.current.y = MathUtils.damp(lookOffset.current.y, look[0] * 0.34, 7, delta);
            lookOffset.current.z = MathUtils.damp(lookOffset.current.z, -look[0] * 0.045, 7, delta);
            head.rotation.x += lookOffset.current.x;
            head.rotation.y += lookOffset.current.y;
            head.rotation.z += lookOffset.current.z;
        }
        gestureBlend.current = MathUtils.damp(gestureBlend.current, gesture ? 1 : 0, 5, delta);
        if (gestureBlend.current > 0.001) {
            const upperArm = root.getObjectByName('upper_armR');
            const forearm = root.getObjectByName('forearmR');
            if (upperArm && forearm) {
                upperArm.rotation.z = MathUtils.lerp(upperArm.rotation.z, 0.8, gestureBlend.current);
                upperArm.rotation.y = MathUtils.lerp(upperArm.rotation.y, 0.35, gestureBlend.current);
                forearm.rotation.z = MathUtils.lerp(forearm.rotation.z, 0.65, gestureBlend.current);
            }
        }
    });

    const forwardRotation = Math.atan2(asset.forward[0], asset.forward[2]);

    return (
        <group {...groupProps} scale={asset.scale} rotation-y={forwardRotation}>
            <primitive object={root} />
        </group>
    );
};

export default AnimatedAsset;
