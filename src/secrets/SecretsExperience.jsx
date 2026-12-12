import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { education, profile, projects, skillGroups, workExperience } from '../data/siteData.js';
import useDocumentVisibility from './hooks/useDocumentVisibility.js';
import usePrefersReducedMotion from './hooks/usePrefersReducedMotion.js';
import { projectCaptureUrls, secretsAssetManifest } from './runtime/assetManifest.js';
import SecretsCanvas from './scene/SecretsCanvas.jsx';
import './secrets.css';

const NAV_ITEMS = ['home', 'works', 'about'];
const ACHIEVEMENTS = [
    ['scene', 'Scene initialized'],
    ['contacted', 'Unit contacted'],
    ['companion', 'Companion found'],
    ['works', 'Archive opened'],
    ['project', 'Project decoded'],
    ['home', 'Map crossed'],
    ['about', 'Profile read'],
    ['audio', 'Audio channel tested'],
    ['night', 'Night shift'],
];

const playInterfaceTone = (enabled, frequency = 520) => {
    if (!enabled) return;
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.025, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.075);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.08);
    oscillator.addEventListener('ended', () => context.close());
};

const useTypedLine = (message, reducedMotion) => {
    const [line, setLine] = useState(() => reducedMotion ? message : '');

    useEffect(() => {
        if (reducedMotion) {
            setLine(message);
            return undefined;
        }

        let index = 0;
        setLine('');
        const timer = window.setInterval(() => {
            index += 1;
            setLine(message.slice(0, index));
            if (index >= message.length) window.clearInterval(timer);
        }, 34);
        return () => window.clearInterval(timer);
    }, [message, reducedMotion]);

    return line;
};

const Header = ({ inactive, onNavigate, section, unlocks }) => (
    <header className="secrets-header" inert={inactive ? true : undefined}>
        <button className="secrets-wordmark" onClick={() => onNavigate('home')} type="button">
            Victor<br />Wong
        </button>
        <nav aria-label="3D portfolio">
            {NAV_ITEMS.map(item => (
                <button
                    aria-current={section === item ? 'page' : undefined}
                    key={item}
                    onClick={() => onNavigate(item)}
                    type="button"
                >
                    {item}
                </button>
            ))}
        </nav>
        <button className="secrets-unlocks" popoverTarget="secrets-achievements" type="button">Unlocks</button>
        <div className="secrets-achievements" id="secrets-achievements" popover="auto">
            <p>{unlocks.size} / {ACHIEVEMENTS.length} signals recovered</p>
            {ACHIEVEMENTS.map(([id, label]) => (
                <span className={unlocks.has(id) ? 'is-unlocked' : ''} key={id}>
                    {unlocks.has(id) ? '◆' : '◇'} {label}
                </span>
            ))}
        </div>
    </header>
);

const Intro = ({ onComplete, reducedMotion }) => {
    const message = "Welcome, traveler. You are standing in Victor's signal room.";
    const line = useTypedLine(message, reducedMotion);

    useEffect(() => {
        const skip = event => {
            if (event.key === 'Escape' || event.key === 'Enter') onComplete();
        };
        window.addEventListener('keydown', skip);
        return () => window.removeEventListener('keydown', skip);
    }, [onComplete]);

    return (
        <div aria-labelledby="secrets-intro-title" aria-modal="true" className="secrets-intro" onClick={onComplete} role="dialog">
            <div className="secrets-dialogue">
                <p>Unit-01</p>
                <h1 id="secrets-intro-title">{line}<span aria-hidden="true" /></h1>
            </div>
            <button autoFocus onClick={event => { event.stopPropagation(); onComplete(); }} type="button">Esc / Skip</button>
        </div>
    );
};

const LoadingScreen = ({ onContinue, stalled }) => (
    <div className="secrets-boot" role="status">
        <p>Establishing link</p>
        <span>UNIT-01 // VISUAL CORE</span>
        <span>MAP MATRIX // ONLINE</span>
        <span>RIG TELEMETRY // SYNCING</span>
        <span>ARCHIVE // MOUNTED</span>
        {stalled && <button onClick={onContinue} type="button">Continue without 3D</button>}
    </div>
);

const SoundControls = ({ inactive, onChange, onUnlock, settings }) => {
    const musicRef = useRef(null);

    useEffect(() => {
        if (!settings.music) return undefined;
        const AudioContextClass = window.AudioContext;
        if (!AudioContextClass) return undefined;
        const context = new AudioContextClass();
        const gain = context.createGain();
        gain.gain.value = 0.012;
        gain.connect(context.destination);
        const oscillators = [55, 82.5].map(frequency => {
            const oscillator = context.createOscillator();
            oscillator.type = 'sine';
            oscillator.frequency.value = frequency;
            oscillator.connect(gain);
            oscillator.start();
            return oscillator;
        });
        musicRef.current = { context, oscillators };
        return () => {
            oscillators.forEach(oscillator => oscillator.stop());
            context.close();
            musicRef.current = null;
        };
    }, [settings.music]);

    const toggle = key => {
        const enabled = !settings[key];
        onChange({ ...settings, [key]: enabled });

        if (key === 'music') {
            onUnlock('audio');
            playInterfaceTone(settings.sound, 330);
        } else if (key === 'sound') {
            if (enabled) onUnlock('audio');
            playInterfaceTone(enabled, 520);
        }
    };

    const controls = [
        ['music', '♫', 'Background music'],
        ['sound', '◖', 'Interface sounds'],
        ['quality', '▥', 'Graphics quality'],
    ];

    return (
        <div aria-label="Experience controls" className="secrets-controls">
            {controls.map(([key, icon, label]) => (
                <button
                    aria-label={label}
                    aria-pressed={settings[key]}
                    disabled={inactive}
                    key={key}
                    onClick={() => toggle(key)}
                    type="button"
                >
                    {icon}
                </button>
            ))}
        </div>
    );
};

const HomeOverlay = ({ onPet, onTalk, petResponse }) => {
    const [showLocation, setShowLocation] = useState(true);

    useEffect(() => {
        const timer = window.setTimeout(() => setShowLocation(false), 3200);
        return () => window.clearTimeout(timer);
    }, []);

    return (
        <>
            <p className={`secrets-location${showLocation ? '' : ' is-hidden'}`}><span>Location</span>The signal room</p>
            <button aria-label="Talk to Unit-01" className="secrets-talk" onClick={onTalk} type="button">
                <span><small>Unit-01</small><b>Click to talk</b></span>
            </button>
            <button aria-label={petResponse ? 'Signal received' : 'Greet companion'} className="secrets-pet" onClick={onPet} type="button">
                <span><small>Unit-02</small>{petResponse ? 'Signal received' : 'Greet companion'}</span>
            </button>
            <p className="secrets-role"><span>Creative developer</span>Available for work</p>
            <div className="secrets-socials">
                <a href={`mailto:${profile.email}`}>Email</a>
                <a href={profile.links.github}>GitHub</a>
                <a href={profile.links.linkedin}>LinkedIn</a>
            </div>
        </>
    );
};

const WorksOverlay = ({ onPreview, onSelect, selectedProject }) => {
    const listRef = useRef(null);
    const initialTitle = useRef(selectedProject.title);

    useEffect(() => {
        const list = listRef.current;
        if (!list) return;
        const index = projects.findIndex(project => project.title === initialTitle.current);
        const row = list.children[projects.length + index];
        list.scrollTop = row.offsetTop + row.offsetHeight / 2 - list.clientHeight / 2;
    }, []);

    const handleScroll = event => {
        const list = event.currentTarget;
        const rows = Array.from(list.children);
        const span = rows[projects.length].offsetTop - rows[0].offsetTop;
        const viewportCenter = list.scrollTop + list.clientHeight / 2;
        if (viewportCenter < span) list.scrollTop += span;
        else if (viewportCenter > span * 2) list.scrollTop -= span;
        const recenteredViewport = list.scrollTop + list.clientHeight / 2;
        const centeredRow = rows.reduce((closestIndex, row, index) => {
            const distance = Math.abs(row.offsetTop + row.offsetHeight / 2 - recenteredViewport);
            const closest = rows[closestIndex];
            const closestDistance = Math.abs(closest.offsetTop + closest.offsetHeight / 2 - recenteredViewport);
            return distance < closestDistance ? index : closestIndex;
        }, 0);
        const index = ((centeredRow % projects.length) + projects.length) % projects.length;
        onPreview(projects[index]);
    };

    const handleProjectKeyDown = (event, project) => {
        if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
        event.preventDefault();
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        const currentIndex = projects.findIndex(item => item.title === project.title);
        const nextProject = projects[(currentIndex + direction + projects.length) % projects.length];
        onPreview(nextProject);
        const nextButton = listRef.current?.querySelector(`[data-project="${CSS.escape(nextProject.title)}"]`);
        nextButton?.focus();
        nextButton?.scrollIntoView({ block: 'center' });
    };

    return (
        <>
            <p className="secrets-location"><span>Location</span>The archive</p>
            <ul aria-label="Projects" className="secrets-project-list" onScroll={handleScroll} ref={listRef}>
                {[...projects, ...projects, ...projects].map((project, index) => {
                    const isAccessibleCopy = Math.floor(index / projects.length) === 1;
                    return (
                        <li aria-hidden={isAccessibleCopy ? undefined : true} key={`${project.title}-${index}`}>
                            {isAccessibleCopy ? (
                                <button
                                    aria-pressed={selectedProject.title === project.title}
                                    data-project={project.title}
                                    onClick={() => onSelect(project)}
                                    onKeyDown={event => handleProjectKeyDown(event, project)}
                                    type="button"
                                >
                                    <span>{project.title}</span>
                                </button>
                            ) : (
                                <div
                                    className="secrets-project-clone"
                                    data-selected={selectedProject.title === project.title || undefined}
                                    onClick={() => onSelect(project)}
                                >
                                    <span>{project.title}</span>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
        </>
    );
};

const AboutOverlay = () => (
    <section className="secrets-about-panel">
        <div>
            <p className="secrets-kicker">About the operator</p>
            <h1>{profile.name}</h1>
            <p>{profile.intro}</p>
            <p>{profile.note}</p>
            <div className="secrets-about-links">
                <a href={profile.resumeHref}>Download résumé</a>
                <a href={`mailto:${profile.email}`}>Start a conversation</a>
                <a href={profile.links.linkedin}>LinkedIn</a>
                <a href={profile.links.github}>GitHub</a>
            </div>
        </div>
    </section>
);

const AboutDialogue = ({ onComplete, reducedMotion }) => {
    const message = 'Let me tell you about the operator behind this signal.';
    const line = useTypedLine(message, reducedMotion);

    useEffect(() => {
        const advance = event => {
            if (event.key === 'Escape' || event.key === 'Enter') onComplete();
        };
        window.addEventListener('keydown', advance);
        return () => window.removeEventListener('keydown', advance);
    }, [onComplete]);

    return (
        <div className="secrets-about-dialogue">
            <p className="secrets-location"><span>Location</span>Unit-01</p>
            <button className="secrets-dialogue" onClick={onComplete} type="button">
                <span>Unit-01</span>
                {line}
            </button>
        </div>
    );
};

const ProjectDetail = ({ onClose, project }) => (
    <section className="secrets-project-detail">
        <div>
            <p>{project.category}</p>
            <h1>{project.title}</h1>
            <p>{project.description}</p>
            <p>{project.tech.join(' · ')}</p>
            {project.url && <a href={project.url}>View project ↗</a>}
        </div>
        <button onClick={onClose} type="button">Change project</button>
    </section>
);

const AccessibleData = () => (
    <details className="secrets-data">
        <summary>Open field notes</summary>
        <div>
            <h2>Experience</h2>
            {workExperience.map(item => <p key={item.company}>{item.title} · {item.company} · {item.date}</p>)}
            <h2>Education</h2>
            {education.map(item => <p key={item.school}>{item.degree} · {item.school}</p>)}
            <h2>Skills</h2>
            {skillGroups.map(item => <p key={item.title}>{item.title}: {item.skills.join(', ')}</p>)}
        </div>
    </details>
);

const SecretsExperience = ({ assetManifest = secretsAssetManifest, captureUrls = projectCaptureUrls }) => {
    const reducedMotion = usePrefersReducedMotion();
    const visible = useDocumentVisibility();
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    const [loadingStalled, setLoadingStalled] = useState(false);
    const [intro, setIntro] = useState(true);
    const [section, setSection] = useState('home');
    const [selectedProject, setSelectedProject] = useState(() => projects.find(project => project.title === 'FlexFlow') || projects[0]);
    const [projectOpen, setProjectOpen] = useState(false);
    const [unlocks, setUnlocks] = useState(() => new Set());
    const [settings, setSettings] = useState({ music: false, quality: true, sound: true });
    const [companionReaction, setCompanionReaction] = useState(0);
    const [aboutRevealed, setAboutRevealed] = useState(false);
    const [archiveArrived, setArchiveArrived] = useState(true);
    const pointer = useRef([0, 0]);
    const arrivalTimer = useRef(0);
    const introDismissed = useRef(false);
    const mainRef = useRef(null);

    const focusInterface = useCallback(() => {
        window.requestAnimationFrame(() => mainRef.current?.focus());
    }, []);

    useEffect(() => {
        const title = document.title;
        document.title = `${profile.name} — 3D portfolio`;
        return () => {
            document.title = title;
            window.clearTimeout(arrivalTimer.current);
        };
    }, []);

    useEffect(() => {
        if (!reducedMotion) return;
        window.clearTimeout(arrivalTimer.current);
        setArchiveArrived(true);
    }, [reducedMotion]);

    useEffect(() => {
        if (ready || failed) return undefined;
        const timer = window.setTimeout(() => setLoadingStalled(true), 12000);
        return () => window.clearTimeout(timer);
    }, [failed, ready]);

    const unlock = useCallback(id => {
        setUnlocks(current => new Set([...current, id]));
    }, []);

    const handleReady = useCallback(() => {
        setReady(true);
        unlock('scene');
        const hour = new Date().getHours();
        if (hour >= 20 || hour < 5) unlock('night');
    }, [unlock]);

    const handleSceneError = useCallback(() => {
        setFailed(true);
        setIntro(false);
    }, []);

    const navigate = useCallback(next => {
        setProjectOpen(false);
        setSection(next);
        if (next === 'about') setAboutRevealed(failed);
        window.clearTimeout(arrivalTimer.current);
        if (next === 'works' && !reducedMotion) {
            setArchiveArrived(false);
            arrivalTimer.current = window.setTimeout(() => setArchiveArrived(true), 3400);
        } else {
            setArchiveArrived(true);
        }
        unlock(next);
        playInterfaceTone(settings.sound, 460);
    }, [failed, reducedMotion, settings.sound, unlock]);

    const selectProject = useCallback(project => {
        setSelectedProject(project);
        setProjectOpen(true);
        unlock('project');
        playInterfaceTone(settings.sound, 680);
    }, [settings.sound, unlock]);

    const greetCompanion = useCallback(() => {
        setCompanionReaction(value => value + 1);
        unlock('companion');
        playInterfaceTone(settings.sound, 880);
    }, [settings.sound, unlock]);

    const finishIntro = useCallback(() => {
        if (introDismissed.current) return;
        introDismissed.current = true;
        setIntro(false);
        unlock('contacted');
        unlock('home');
        playInterfaceTone(settings.sound, 620);
        focusInterface();
    }, [focusInterface, settings.sound, unlock]);

    const continueWithoutScene = useCallback(() => {
        introDismissed.current = true;
        setFailed(true);
        setIntro(false);
        unlock('home');
        focusInterface();
    }, [focusInterface, unlock]);

    const sceneProps = useMemo(() => ({
        assetManifest,
        companionReaction,
        aboutRevealed,
        highQuality: settings.quality,
        intro,
        onError: handleSceneError,
        onReady: handleReady,
        pointer,
        projectImage: captureUrls[selectedProject.title],
        projectOpen,
        reducedMotion,
        section,
        selectedProject,
        visible,
    }), [aboutRevealed, assetManifest, captureUrls, companionReaction, handleReady, handleSceneError, intro, projectOpen, reducedMotion, section, selectedProject, settings.quality, visible]);

    return (
        <div
            className={`secrets-experience secrets-experience--${section}${projectOpen ? ' secrets-experience--project' : ''}`}
            onPointerMove={event => {
                pointer.current = [
                    (event.clientX / window.innerWidth) * 2 - 1,
                    -(event.clientY / window.innerHeight) * 2 + 1,
                ];
            }}
        >
            <a
                className="secrets-skip-link"
                href="#secrets-interface"
                onClick={event => {
                    event.preventDefault();
                    if (!ready) continueWithoutScene();
                    else if (intro) finishIntro();
                    else focusInterface();
                }}
            >
                Skip 3D scene
            </a>
            {!failed && <div className="secrets-canvas-layer"><SecretsCanvas {...sceneProps} /></div>}
            {!ready && !failed && <LoadingScreen onContinue={continueWithoutScene} stalled={loadingStalled} />}
            <Header inactive={intro && !failed} onNavigate={navigate} section={section} unlocks={unlocks} />
            <main id="secrets-interface" inert={intro && !failed ? true : undefined} ref={mainRef} tabIndex={-1}>
                {section === 'home' && !projectOpen && !intro && !failed && (
                    <HomeOverlay
                        onPet={greetCompanion}
                        onTalk={() => navigate('about')}
                        petResponse={companionReaction > 0}
                    />
                )}
                {section === 'works' && !projectOpen && archiveArrived && (
                    <WorksOverlay
                        onPreview={setSelectedProject}
                        onSelect={selectProject}
                        selectedProject={selectedProject}
                    />
                )}
                {section === 'about' && !aboutRevealed && (
                    <AboutDialogue onComplete={() => setAboutRevealed(true)} reducedMotion={reducedMotion} />
                )}
                {section === 'about' && aboutRevealed && <AboutOverlay />}
                {projectOpen && <ProjectDetail onClose={() => setProjectOpen(false)} project={selectedProject} />}
                {failed && (
                    <>
                        <p className="secrets-fallback" role="status">3D signal unavailable. Navigation and portfolio records remain available.</p>
                        <AccessibleData />
                    </>
                )}
            </main>
            <SoundControls inactive={intro && !failed} onChange={setSettings} onUnlock={unlock} settings={settings} />
            {intro && ready && !failed && <Intro onComplete={finishIntro} reducedMotion={reducedMotion} />}
        </div>
    );
};

export default SecretsExperience;
