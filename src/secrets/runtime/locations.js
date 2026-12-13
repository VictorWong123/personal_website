export const HOME_LOCATIONS = [
    { id: 'works', label: 'Projects', position: [-0.9, 0, -1.35] },
    { id: 'about', label: 'About', position: [1.05, 0, -1.25] },
    { id: 'experience', label: 'Experience', position: [-1.35, 0, 0.15] },
    { id: 'education', label: 'Education', position: [0.7, 0, -2.3] },
    { id: 'skills', label: 'Skills', position: [1.4, 0, 0.25] },
];

export const findHomeLocationAt = ([x, , z], radius = 0.23) => HOME_LOCATIONS.find(location => (
    Math.hypot(location.position[0] - x, location.position[2] - z) <= radius
));

export const SECTION_POSES = {
    home: [0, 0, 0],
    works: [-0.84, 0, -1.2],
    about: [1.05, 0, -1.25],
    experience: [-1.35, 0, 0.15],
    education: [0.7, 0, -2.3],
    skills: [1.4, 0, 0.25],
    signbook: [0, 0, -0.35],
};
