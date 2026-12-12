import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { education, profile, projects, skillGroups, workExperience } from '../data/siteData.js';
import useDocumentVisibility from './hooks/useDocumentVisibility.js';
import usePrefersReducedMotion from './hooks/usePrefersReducedMotion.js';
import { projectCaptureUrls, secretsAssetManifest } from './runtime/assetManifest.js';
import SecretsCanvas from './scene/SecretsCanvas.jsx';
import './secrets.css';

const NAV_ITEMS = ['home', 'works', 'about'];
const UNLOCK_STORAGE_KEY = 'secrets-unlocks-v1';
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
const HOME_QUESTIONS = [
    ['What are you building?', 'I build thoughtful software where strong systems and expressive interfaces meet.'],
    ['What do you care about?', 'Clarity, useful motion, accessible interaction, and details that reward attention.'],
    ['What is your process?', 'I prototype the risky parts early, test with real constraints, then refine the whole experience.'],
    ['Where can I see the work?', 'Open Works to browse selected projects, tools, and the decisions behind them.'],
    ['How do we connect?', 'Use the links below or visit About. I am always glad to discuss an interesting problem.'],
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

const Header = ({ inactive, onNavigate, section, showSignbook, unlocks }) => (
    <header className="secrets-header" inert={inactive ? true : undefined}>
        <button className="secrets-wordmark" onClick={() => onNavigate('home')} type="button">
            Victor<br />Wong
        </button>
        <nav aria-label="3D portfolio">
            {(showSignbook ? ['home', 'works', 'signbook', 'about'] : NAV_ITEMS).map(item => (
                <button
                    aria-current={section === item ? 'page' : undefined}
                    key={item}
                    onClick={() => onNavigate(item)}
                    type="button"
                >
                    <span>{item}</span>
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

const Intro = ({ onComplete, reducedMotion, returning }) => {
    const message = returning
        ? "Welcome back, traveler. Victor's signal room remembers you."
        : "Welcome, traveler. You are standing in Victor's signal room.";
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
    const [qualityOpen, setQualityOpen] = useState(false);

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
            <button
                aria-expanded={qualityOpen}
                aria-haspopup="menu"
                aria-label="Graphics quality"
                disabled={inactive}
                onClick={() => setQualityOpen(open => !open)}
                type="button"
            >
                ▥
            </button>
            {qualityOpen && (
                <div aria-label="Graphics quality" className="secrets-quality-menu" role="menu">
                    {['auto', 'full', 'medium', 'low'].map(quality => (
                        <button
                            aria-checked={settings.quality === quality}
                            key={quality}
                            onClick={() => {
                                onChange({ ...settings, quality });
                                setQualityOpen(false);
                            }}
                            role="menuitemradio"
                            type="button"
                        >
                            {quality}
                        </button>
                    ))}
                </div>
            )}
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

const RobotDialogue = ({ onClose, onDiscover, reducedMotion }) => {
    const [activeQuestion, setActiveQuestion] = useState(0);
    const [answer, setAnswer] = useState(null);
    const answerText = answer === null ? '' : HOME_QUESTIONS[answer][1];
    const typedAnswer = useTypedLine(answerText, reducedMotion);
    const optionRefs = useRef([]);

    const chooseQuestion = useCallback(index => {
        setActiveQuestion(index);
        setAnswer(index);
        onDiscover();
    }, [onDiscover]);
    const returnToQuestions = useCallback(() => {
        setAnswer(null);
    }, []);

    useEffect(() => {
        const handleKeyDown = event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
                return;
            }
            if (answer !== null && event.key === 'Backspace') {
                event.preventDefault();
                returnToQuestions();
                return;
            }
            if (answer !== null || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
            event.preventDefault();
            const direction = event.key === 'ArrowDown' ? 1 : -1;
            const focusedIndex = optionRefs.current.findIndex(option => option === document.activeElement);
            const origin = focusedIndex >= 0 ? focusedIndex : activeQuestion;
            const next = (origin + direction + HOME_QUESTIONS.length) % HOME_QUESTIONS.length;
            setActiveQuestion(next);
            optionRefs.current[next]?.focus();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [activeQuestion, answer, onClose, returnToQuestions]);

    return (
        <section aria-label="Talk with Unit-01" aria-modal="false" className="secrets-robot-dialogue" role="dialog">
            <p><span>Unit-01</span>{answer === null ? 'Choose a signal. I will answer what I can.' : typedAnswer}</p>
            {answer === null ? (
                <div aria-label="Questions" role="menu">
                    {HOME_QUESTIONS.map(([question], index) => (
                        <button
                            aria-current={activeQuestion === index ? 'true' : undefined}
                            autoFocus={activeQuestion === index}
                            key={question}
                            onClick={() => chooseQuestion(index)}
                            onFocus={() => setActiveQuestion(index)}
                            onPointerMove={() => {
                                setActiveQuestion(index);
                                optionRefs.current[index]?.focus({ preventScroll: true });
                            }}
                            ref={element => { optionRefs.current[index] = element; }}
                            role="menuitem"
                            type="button"
                        >
                            <span>{String(index + 1).padStart(2, '0')}</span>{question}
                        </button>
                    ))}
                </div>
            ) : (
                <button autoFocus className="secrets-dialogue-return" onClick={returnToQuestions} type="button">Return to questions ↵</button>
            )}
            <button aria-label="Close conversation" className="secrets-dialogue-close" onClick={onClose} type="button">Esc / Close</button>
        </section>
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
                                    onFocus={() => onPreview(project)}
                                    onKeyDown={event => handleProjectKeyDown(event, project)}
                                    onPointerEnter={() => onPreview(project)}
                                    type="button"
                                >
                                    <span>{project.title}</span>
                                </button>
                            ) : (
                                <div
                                    className="secrets-project-clone"
                                    data-selected={selectedProject.title === project.title || undefined}
                                    onClick={() => onSelect(project)}
                                    onPointerEnter={() => onPreview(project)}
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

const DEFAULT_GUESTS = [
    { name: 'Mira', note: 'The archive feels alive. Keep making careful things.' },
    { name: 'Sol', note: 'Found the quiet details and stayed for the motion.' },
    { name: 'Ari', note: 'A small signal from another curious builder.' },
];

const Signbook = ({ onSelectionChange, selected }) => {
    const [guests, setGuests] = useState(() => {
        try {
            const saved = JSON.parse(window.localStorage.getItem('secrets-signbook-v1') || '[]');
            const valid = Array.isArray(saved)
                ? saved.filter(guest => (
                    guest
                    && typeof guest.name === 'string'
                    && typeof guest.note === 'string'
                    && guest.name.length <= 32
                    && guest.note.length <= 180
                )).slice(-9)
                : [];
            return [...DEFAULT_GUESTS, ...valid];
        } catch {
            return DEFAULT_GUESTS;
        }
    });
    const [draft, setDraft] = useState('');
    const lastWheelTime = useRef(0);
    const selectedIndex = ((selected % guests.length) + guests.length) % guests.length;

    useEffect(() => {
        onSelectionChange(0);
    }, [onSelectionChange]);

    const selectGuest = useCallback(index => {
        onSelectionChange(index);
    }, [onSelectionChange]);

    const moveSelection = useCallback(direction => {
        const next = (selectedIndex + direction + guests.length) % guests.length;
        selectGuest(next);
    }, [guests.length, selectGuest, selectedIndex]);

    useEffect(() => {
        const handleKeyDown = event => {
            const target = event.target;
            if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) return;
            if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            moveSelection(event.key === 'ArrowRight' ? 1 : -1);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [moveSelection]);

    useEffect(() => {
        const handleWheel = event => {
            const target = event.target;
            if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) return;
            if (Math.abs(event.deltaY) < 8 && Math.abs(event.deltaX) < 8) return;
            const now = performance.now();
            if (now - lastWheelTime.current < 280) return;
            lastWheelTime.current = now;
            moveSelection(event.deltaY + event.deltaX > 0 ? 1 : -1);
        };
        window.addEventListener('wheel', handleWheel, { passive: true });
        return () => window.removeEventListener('wheel', handleWheel);
    }, [moveSelection]);

    const saveGreeting = event => {
        event.preventDefault();
        const note = draft.trim();
        if (!note) return;
        const guest = { name: 'You', note };
        const localGuests = [...guests.slice(DEFAULT_GUESTS.length), guest].slice(-9);
        try {
            window.localStorage.setItem('secrets-signbook-v1', JSON.stringify(localGuests));
        } catch {
            // The greeting still remains available for this session.
        }
        const nextGuests = [...DEFAULT_GUESTS, ...localGuests];
        setGuests(nextGuests);
        selectGuest(nextGuests.length - 1);
        setDraft('');
    };

    return (
        <section className="secrets-signbook">
            <p className="secrets-location"><span>Location</span>The signbook</p>
            <div className="secrets-guest-reader">
                <p>{guests[selectedIndex].note}</p>
                <span>— {guests[selectedIndex].name}</span>
            </div>
            <div aria-label="Guest signals" className="secrets-guest-list">
                <button aria-label="Previous guest" onClick={() => moveSelection(-1)} type="button">←</button>
                <div>
                    {guests.map((guest, index) => (
                        <button aria-pressed={selectedIndex === index} key={`${guest.name}-${index}`} onClick={() => selectGuest(index)} type="button">{guest.name}</button>
                    ))}
                </div>
                <button aria-label="Next guest" onClick={() => moveSelection(1)} type="button">→</button>
            </div>
            <form onSubmit={saveGreeting}>
                <label htmlFor="secrets-greeting">Leave a greeting</label>
                <textarea id="secrets-greeting" maxLength={180} onChange={event => setDraft(event.target.value)} placeholder="A short local note" value={draft} />
                <button disabled={!draft.trim()} type="submit">Save on this device</button>
            </form>
        </section>
    );
};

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

const ProjectDetail = ({ imageUrl, onClose, project }) => (
    <section className="secrets-project-detail">
        <div>
            <p>{project.category}</p>
            <h1>{project.title}</h1>
            <p>{project.description}</p>
            <p>{project.tech.join(' · ')}</p>
            {project.url && <a href={project.url}>View project ↗</a>}
        </div>
        <button className="secrets-selected-project" onClick={onClose} type="button">
            {imageUrl && <img alt="" src={imageUrl} />}
            <span><small>{project.category}</small>{project.title}<b>Change project</b></span>
        </button>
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
    const [unlocks, setUnlocks] = useState(() => {
        try {
            const stored = JSON.parse(window.localStorage.getItem(UNLOCK_STORAGE_KEY) || '[]');
            const validIds = new Set(ACHIEVEMENTS.map(([id]) => id));
            return new Set(stored.filter(id => validIds.has(id)));
        } catch {
            return new Set();
        }
    });
    const unlocksRef = useRef(unlocks);
    const returningVisitor = useRef(unlocks.size > 0);
    const [unlockToast, setUnlockToast] = useState(null);
    const [settings, setSettings] = useState({ music: false, quality: 'auto', sound: true });
    const [companionReaction, setCompanionReaction] = useState(0);
    const [aboutRevealed, setAboutRevealed] = useState(false);
    const [archiveArrived, setArchiveArrived] = useState(true);
    const [archiveCue, setArchiveCue] = useState(false);
    const [aboutArrived, setAboutArrived] = useState(true);
    const [talking, setTalking] = useState(false);
    const [signbookSelection, setSignbookSelection] = useState(0);
    const pointer = useRef([0, 0]);
    const arrivalTimer = useRef(0);
    const introDismissed = useRef(false);
    const mainRef = useRef(null);
    const experienceRef = useRef(null);
    const unlockToastTimer = useRef(0);

    const focusInterface = useCallback(() => {
        window.requestAnimationFrame(() => mainRef.current?.focus());
    }, []);

    useEffect(() => {
        const title = document.title;
        document.title = `${profile.name} — 3D portfolio`;
        return () => {
            document.title = title;
            window.clearTimeout(arrivalTimer.current);
            window.clearTimeout(unlockToastTimer.current);
        };
    }, []);

    useEffect(() => {
        if (!reducedMotion) return;
        window.clearTimeout(arrivalTimer.current);
        setArchiveArrived(true);
        setAboutArrived(true);
    }, [reducedMotion]);

    useEffect(() => {
        if (section !== 'works' || !archiveArrived || projectOpen) {
            setArchiveCue(false);
            return undefined;
        }
        setArchiveCue(true);
        const timer = window.setTimeout(() => setArchiveCue(false), 1900);
        return () => window.clearTimeout(timer);
    }, [archiveArrived, projectOpen, section]);

    useEffect(() => {
        if (ready || failed) return undefined;
        const timer = window.setTimeout(() => setLoadingStalled(true), 12000);
        return () => window.clearTimeout(timer);
    }, [failed, ready]);

    const unlock = useCallback(id => {
        const achievement = ACHIEVEMENTS.find(([achievementId]) => achievementId === id);
        if (!achievement || unlocksRef.current.has(id)) return;
        const next = new Set([...unlocksRef.current, id]);
        unlocksRef.current = next;
        setUnlocks(next);
        try {
            window.localStorage.setItem(UNLOCK_STORAGE_KEY, JSON.stringify([...next]));
        } catch {
            // Storage can be unavailable in strict privacy modes. The session still tracks progress.
        }
        setUnlockToast(achievement[1]);
        window.clearTimeout(unlockToastTimer.current);
        unlockToastTimer.current = window.setTimeout(() => setUnlockToast(null), 2600);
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
        setTalking(false);
        setProjectOpen(false);
        setSection(next);
        if (next === 'about') setAboutRevealed(failed);
        window.clearTimeout(arrivalTimer.current);
        if (next === 'works' && !reducedMotion) {
            setArchiveArrived(false);
            arrivalTimer.current = window.setTimeout(() => setArchiveArrived(true), 3400);
            setAboutArrived(true);
        } else if (next === 'about' && !reducedMotion && !failed) {
            setAboutArrived(false);
            setArchiveArrived(true);
            arrivalTimer.current = window.setTimeout(() => setAboutArrived(true), 3200);
        } else {
            setArchiveArrived(true);
            setAboutArrived(true);
        }
        if (next !== 'home') unlock(next);
        playInterfaceTone(settings.sound, 460);
    }, [failed, reducedMotion, settings.sound, unlock]);

    const selectProject = useCallback(project => {
        setSelectedProject(project);
        setProjectOpen(true);
        unlock('project');
        playInterfaceTone(settings.sound, 680);
    }, [settings.sound, unlock]);

    const closeProject = useCallback(() => {
        setProjectOpen(false);
        window.clearTimeout(arrivalTimer.current);
        if (reducedMotion) {
            setArchiveArrived(true);
            return;
        }
        setArchiveArrived(false);
        arrivalTimer.current = window.setTimeout(() => setArchiveArrived(true), 1450);
    }, [reducedMotion]);

    const greetCompanion = useCallback(() => {
        setCompanionReaction(value => value + 1);
        unlock('companion');
        playInterfaceTone(settings.sound, 880);
    }, [settings.sound, unlock]);

    const closeConversation = useCallback(() => {
        setTalking(false);
        window.requestAnimationFrame(() => {
            const talkButton = document.querySelector('.secrets-talk');
            if (talkButton instanceof HTMLElement) talkButton.focus();
        });
    }, []);

    const finishIntro = useCallback(() => {
        if (introDismissed.current) return;
        introDismissed.current = true;
        setIntro(false);
        playInterfaceTone(settings.sound, 620);
        focusInterface();
    }, [focusInterface, settings.sound]);

    const handleActorPosition = useCallback((actor, position) => {
        const root = experienceRef.current;
        if (!root) return;
        root.style.setProperty(`--${actor}-x`, `${position.x}px`);
        root.style.setProperty(`--${actor}-y`, `${position.y}px`);
        root.dataset[`${actor}Position`] = `${Math.round(position.x)},${Math.round(position.y)}`;
    }, []);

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
        quality: settings.quality,
        intro,
        onActorPosition: handleActorPosition,
        onHomeMove: () => unlock('home'),
        onSignbookSelect: setSignbookSelection,
        onError: handleSceneError,
        onReady: handleReady,
        pointer,
        projectImage: captureUrls[selectedProject.title],
        projectOpen,
        projectReady: archiveArrived,
        reducedMotion,
        section,
        selectedProject,
        signbookSelection: signbookSelection % DEFAULT_GUESTS.length,
        talking,
        visible,
    }), [aboutRevealed, archiveArrived, assetManifest, captureUrls, companionReaction, handleActorPosition, handleReady, handleSceneError, intro, projectOpen, reducedMotion, section, selectedProject, settings.quality, signbookSelection, talking, unlock, visible]);

    return (
        <div
            className={`secrets-experience secrets-experience--${section}${projectOpen ? ' secrets-experience--project' : ''}`}
            ref={experienceRef}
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
            <Header inactive={intro && !failed} onNavigate={navigate} section={section} showSignbook={unlocks.has('works') && unlocks.has('about')} unlocks={unlocks} />
            <main id="secrets-interface" inert={intro && !failed ? true : undefined} ref={mainRef} tabIndex={-1}>
                {section === 'home' && !projectOpen && !intro && !failed && !talking && (
                    <HomeOverlay
                        onPet={greetCompanion}
                        onTalk={() => setTalking(true)}
                        petResponse={companionReaction > 0}
                    />
                )}
                {section === 'home' && talking && !intro && !failed && (
                    <RobotDialogue
                        onClose={closeConversation}
                        onDiscover={() => unlock('contacted')}
                        reducedMotion={reducedMotion}
                    />
                )}
                {section === 'works' && !projectOpen && archiveArrived && (
                    <WorksOverlay
                        onPreview={setSelectedProject}
                        onSelect={selectProject}
                        selectedProject={selectedProject}
                    />
                )}
                {archiveCue && <p aria-live="polite" className="secrets-archive-cue">Unit-01 // Archive link established.</p>}
                {section === 'about' && aboutArrived && !aboutRevealed && (
                    <AboutDialogue onComplete={() => setAboutRevealed(true)} reducedMotion={reducedMotion} />
                )}
                {section === 'about' && aboutArrived && aboutRevealed && <AboutOverlay />}
                {section === 'signbook' && <Signbook onSelectionChange={setSignbookSelection} selected={signbookSelection} />}
                {projectOpen && <ProjectDetail imageUrl={captureUrls[selectedProject.title]} onClose={closeProject} project={selectedProject} />}
                {failed && (
                    <>
                        <p className="secrets-fallback" role="status">3D signal unavailable. Navigation and portfolio records remain available.</p>
                        <AccessibleData />
                    </>
                )}
            </main>
            <SoundControls inactive={intro && !failed} onChange={setSettings} onUnlock={unlock} settings={settings} />
            {unlockToast && <p aria-live="polite" className="secrets-unlock-toast"><span>New signal recovered</span>{unlockToast}</p>}
            {intro && ready && !failed && <Intro onComplete={finishIntro} reducedMotion={reducedMotion} returning={returningVisitor.current} />}
        </div>
    );
};

export default SecretsExperience;
