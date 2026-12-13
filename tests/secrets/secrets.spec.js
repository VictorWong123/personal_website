import { expect, test } from '@playwright/test';

const enterExperience = async page => {
    await page.goto('/secrets');
    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.getByText('Establishing link')).toHaveCount(0, { timeout: 20000 });
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
};

test('startup survives delayed shader completion without eager Works media', async ({ page }) => {
    const pageErrors = [];
    const worksImageRequests = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('request', request => {
        if (request.url().includes('flexflow-public.jpg')) worksImageRequests.push(request.url());
    });
    await page.addInitScript(() => {
        const completionStatus = 0x91b1;
        const original = WebGL2RenderingContext.prototype.getProgramParameter;
        WebGL2RenderingContext.prototype.getProgramParameter = function getProgramParameter(program, parameter) {
            if (parameter === completionStatus) return false;
            return original.call(this, program, parameter);
        };
    });
    await page.route('**/flexflow-public.jpg', async route => {
        await new Promise(resolve => setTimeout(resolve, 550));
        await route.continue();
    });

    await page.goto('/secrets');
    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.getByText('Establishing link')).toHaveCount(0, { timeout: 10000 });
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Talk to Unit-01' })).toBeVisible();
    expect(worksImageRequests).toEqual([]);
    expect(pageErrors).toEqual([]);
    await page.getByRole('button', { name: 'projects', exact: true }).click();
    await expect.poll(() => worksImageRequests.length).toBe(1);
});

test('intro, spatial navigation, archive preview, and project detail work', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enterExperience(page);
    await expect(page.getByText('The signal room')).toBeVisible();

    await page.getByRole('button', { name: 'projects', exact: true }).click();
    const list = page.getByRole('list', { name: 'Projects' });
    await expect(list).toBeVisible();
    const selectedProject = list.getByRole('listitem').filter({ hasText: 'FlexFlow' }).getByRole('button');
    await expect(selectedProject).toHaveAttribute('aria-pressed', 'true');
    await expect(list.getByRole('button')).toHaveCount(13);
    const centerDelta = await selectedProject.evaluate(button => {
        const listBox = button.closest('ul').getBoundingClientRect();
        const buttonBox = button.getBoundingClientRect();
        return Math.abs((listBox.top + listBox.bottom) / 2 - (buttonBox.top + buttonBox.bottom) / 2);
    });
    expect(centerDelta).toBeLessThan(3);
    await selectedProject.focus();
    await page.keyboard.press('ArrowDown');
    await expect(list.getByRole('button', { name: 'strengthOS' })).toBeFocused();
    const wrapped = await list.evaluate(element => {
        element.scrollTop = element.scrollHeight;
        element.dispatchEvent(new Event('scroll'));
        return element.scrollTop < element.scrollHeight - element.clientHeight;
    });
    expect(wrapped).toBe(true);
    await list.getByRole('button', { name: 'strengthOS' }).click();
    await expect(page.getByRole('heading', { name: 'strengthOS' })).toBeVisible();
    await page.getByRole('button', { name: 'Change project' }).click();
    await expect(list).toBeVisible();
});

test('intro text and skip link dismiss the modal and move focus into the interface', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/secrets');
    const intro = page.getByRole('dialog');
    await expect(intro).toContainText("Welcome, traveler. You are standing in Victor's signal room.");
    await intro.getByRole('heading').click();
    await expect(intro).toHaveCount(0);
    await expect(page.locator('#secrets-interface')).toBeFocused();

    await page.reload();
    await page.getByRole('link', { name: 'Skip 3D scene' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('#secrets-interface')).toBeFocused();
    await page.getByRole('link', { name: 'Skip 3D scene' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#secrets-interface')).toBeFocused();
});

test('about information and the discovered Signbook remain available without Unlocks UI', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enterExperience(page);
    await expect(page.getByRole('button', { name: 'Unlocks' })).toHaveCount(0);
    await page.getByRole('button', { name: 'projects', exact: true }).click();
    await page.getByRole('button', { name: 'about', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Software Engineer.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Download résumé' })).toHaveAttribute('href', /Victor_wong_resume\.pdf/);
    await expect(page.getByRole('button', { name: 'signbook', exact: true })).toBeVisible();
});

test('legacy visit progress preserves returning welcome and Signbook discovery', async ({ page }) => {
    await page.addInitScript(() => {
        window.localStorage.setItem('secrets-unlocks-v1', JSON.stringify(['works', 'about', 'companion']));
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/secrets');
    await expect(page.getByRole('dialog')).toContainText('Welcome back, traveler.');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'signbook', exact: true })).toBeVisible();
});

test('enabling reduced motion during archive travel settles immediately', async ({ page }) => {
    await enterExperience(page);
    await page.getByRole('button', { name: 'projects', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Projects' })).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.getByRole('list', { name: 'Projects' })).toBeVisible();
});

test('Home location beacons reveal real experience, education, and skills content', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enterExperience(page);

    await page.getByRole('button', { name: 'Experience', exact: true }).click();
    await expect(page.getByRole('region', { name: 'experience' })).toContainText('The First Electronics Corporation');
    await page.getByRole('button', { name: 'home', exact: true }).click();
    await page.getByRole('button', { name: 'Education', exact: true }).click();
    await expect(page.getByRole('region', { name: 'education' })).toContainText('Union College');
    await page.getByRole('button', { name: 'home', exact: true }).click();
    await page.getByRole('button', { name: 'Skills', exact: true }).click();
    await expect(page.getByRole('region', { name: 'skills' })).toBeVisible();
});

test('companion, audio, and graphics controls change real experience state', async ({ page }) => {
    await page.addInitScript(() => {
        window.createdAudioContexts = 0;
        window.AudioContext = class MockAudioContext {
            constructor() {
                window.createdAudioContexts += 1;
                this.currentTime = 0;
                this.destination = {};
            }

            close() {}

            createGain() {
                return {
                    connect() { return this; },
                    gain: {
                        exponentialRampToValueAtTime() {},
                        setValueAtTime() {},
                        value: 0,
                    },
                };
            }

            createOscillator() {
                return {
                    addEventListener() {},
                    connect() { return this; },
                    frequency: { value: 0 },
                    start() {},
                    stop() {},
                    type: 'sine',
                };
            }
        };
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enterExperience(page);
    await page.getByRole('button', { name: /Greet companion/ }).click();
    await expect(page.getByRole('button', { name: /Signal received/ })).toBeVisible();

    const quality = page.getByRole('button', { name: 'Graphics quality' });
    const audioContextsBeforeQuality = await page.evaluate(() => window.createdAudioContexts);
    await quality.click();
    await expect(page.getByRole('menuitemradio', { name: 'auto' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('menuitemradio', { name: 'low' }).click();
    await expect(quality).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(() => page.evaluate(() => window.createdAudioContexts)).toBe(audioContextsBeforeQuality);

    const sound = page.getByRole('button', { name: 'Interface sounds' });
    const audioContextsBeforeMute = await page.evaluate(() => window.createdAudioContexts);
    await sound.click();
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => page.evaluate(() => window.createdAudioContexts)).toBe(audioContextsBeforeMute);
    await page.getByRole('button', { name: 'projects', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.createdAudioContexts)).toBe(audioContextsBeforeMute);

    await page.getByRole('button', { name: 'Background music' }).click();
    await expect(page.getByRole('button', { name: 'Background music' })).toHaveAttribute('aria-pressed', 'true');
});

test('Home contact controls copy complete values without navigating', async ({ page }) => {
    await page.addInitScript(() => {
        window.clipboardWrites = [];
        Object.defineProperty(Navigator.prototype, 'clipboard', {
            configurable: true,
            get() {
                return {
                    writeText(value) {
                        window.clipboardWrites.push(value);
                        return Promise.resolve();
                    },
                };
            },
        });
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enterExperience(page);
    const initialUrl = page.url();

    await page.getByRole('button', { name: 'Copy Email' }).click();
    await expect(page.getByRole('button', { name: 'Copy Email' })).toContainText('Copied');
    await page.getByRole('button', { name: 'Copy GitHub' }).click();
    await page.getByRole('button', { name: 'Copy LinkedIn' }).click();

    await expect.poll(() => page.evaluate(() => window.clipboardWrites)).toEqual([
        'victorwong315@gmail.com',
        'https://github.com/VictorWong123',
        'https://www.linkedin.com/in/victorw12/',
    ]);
    expect(page.url()).toBe(initialUrl);
});

test('clipboard denial exposes the original selectable URL casing', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, 'clipboard', {
            configurable: true,
            get() {
                return { writeText: () => Promise.reject(new Error('denied')) };
            },
        });
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enterExperience(page);
    const github = page.getByRole('button', { name: 'Copy GitHub' });
    await github.click();
    const fallback = github.locator('.is-fallback');
    await expect(fallback).toHaveText('https://github.com/VictorWong123');
    await expect(fallback).toHaveCSS('user-select', 'text');
    await page.keyboard.press('Escape');
    await expect(fallback).toHaveCount(0);
});

test('home floor movement retargets the hero and dialogue supports keyboard questions', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enterExperience(page);
    const experience = page.locator('.secrets-experience');
    await expect.poll(() => experience.getAttribute('data-hero-position')).not.toBeNull();
    const before = await experience.getAttribute('data-hero-position');
    const canvas = page.locator('canvas');
    const canvasBox = await canvas.boundingBox();
    await canvas.click({ position: { x: canvasBox.width * 0.18, y: canvasBox.height * 0.82 } });
    await expect.poll(() => experience.getAttribute('data-hero-position')).not.toBe(before);
    const firstTarget = await experience.getAttribute('data-hero-position');
    await canvas.click({ position: { x: canvasBox.width * 0.72, y: canvasBox.height * 0.8 } });
    await expect.poll(() => experience.getAttribute('data-hero-position')).not.toBe(firstTarget);
    await canvas.hover({ position: { x: canvasBox.width * 0.03, y: canvasBox.height * 0.7 } });
    await expect.poll(async () => {
        const target = await experience.getAttribute('data-floor-target');
        return Math.abs(Number(target?.split(',')[0]));
    }).toBeGreaterThan(1.55);

    await page.getByRole('button', { name: 'Talk to Unit-01' }).click();
    const dialogue = page.getByRole('dialog', { name: 'Talk with Unit-01' });
    await expect(dialogue.getByRole('menuitem')).toHaveCount(5);
    await dialogue.getByRole('menuitem').first().focus();
    await page.keyboard.press('ArrowDown');
    await expect(dialogue.getByRole('menuitem').nth(1)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialogue).toContainText('Engineering Intern at The First Electronics Corporation. Reduced manual data entry time by building an OCR pipeline');
    await page.keyboard.press('Escape');
    await expect(dialogue).toHaveCount(0);
});

test('model failure leaves navigation and field notes available', async ({ page }) => {
    await page.route('**/hooded-robot-refined.glb', route => route.abort());
    await page.goto('/secrets');
    await expect(page.getByText(/3D signal unavailable/)).toBeVisible({ timeout: 20000 });
    await page.getByRole('button', { name: 'about', exact: true }).click();
    await expect(page.getByText(/Always Learning/)).toBeVisible();
    await page.getByText('Open field notes').click();
    await expect(page.getByRole('heading', { name: 'Experience' })).toBeVisible();
});

test('phones are gated before models or Three.js load', async ({ page }) => {
    const modelRequests = [];
    page.on('request', request => {
        if (request.url().includes('/secrets/models/')) modelRequests.push(request.url());
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/secrets');
    await expect(page.getByRole('heading', { name: /desktop or tablet/i })).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(modelRequests).toEqual([]);
});
