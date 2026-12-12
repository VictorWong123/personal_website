import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import SiteLayout from './components/SiteLayout';
import Home from './pages/Home';
import Work from './pages/Work';
import Projects from './pages/Projects';
import ThemedNotFound from './pages/ThemedNotFound';

const SecretsExperience = lazy(() => import('./secrets/SecretsExperience'));

const isPhoneViewport = () => {
    if (typeof window === 'undefined') return false;
    const shortEdge = Math.min(window.innerWidth, window.innerHeight);
    return window.innerWidth < 600 || (shortEdge < 600 && window.matchMedia('(pointer: coarse)').matches);
};

const SecretsRouteGate = () => {
    const [blocked, setBlocked] = useState(isPhoneViewport);
    useEffect(() => {
        const update = () => setBlocked(isPhoneViewport());
        window.addEventListener('resize', update);
        return () => window.removeEventListener('resize', update);
    }, []);
    if (blocked) return <main className="secrets-device-gate"><p>3D signal room</p><h1>Open this experience on a desktop or tablet.</h1><p>The full scene uses detailed models, animation, and a wide spatial interface.</p><a href="/">Return to portfolio</a></main>;
    return <Suspense fallback={<main className="secrets-device-gate"><p role="status">Loading 3D portfolio…</p><a href="/">Return to portfolio</a></main>}><SecretsExperience /></Suspense>;
};

function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route element={<SiteLayout />}>
                    <Route path="/" element={<Home />} />
                    <Route path="/work" element={<Work />} />
                    <Route path="/projects" element={<Projects />} />
                    <Route path="*" element={<ThemedNotFound />} />
                </Route>
                <Route
                    path="/secrets"
                    element={<SecretsRouteGate />}
                />
            </Routes>
        </BrowserRouter>
    );
}

export default App;
